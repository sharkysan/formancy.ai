import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import { agreementHash, readRecord, unsigned } from '../../../scripts/check-cla.mjs'

/**
 * That a pull request Dependabot opens here can be green (0284).
 *
 * Two things made every one of them red, and neither shows until the bot has opened one: the CLA
 * check, which knew no such author, and the coverage upload, which fails without a secret GitHub
 * withholds from the bot's runs. A security fix that arrives red for a reason that is not about it
 * teaches whoever reads it to look away, which is the state this was meant to end.
 *
 * What GitHub does with the file, that a repository setting is on, and what the bot opens cannot be
 * asked here: they are GitHub's, and need the network.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (...path: string[]): string => readFileSync(join(root, ...path), 'utf8')

/** The bot's account number and name, which GitHub makes its commits' address from. */
const BOT = '49699333+dependabot[bot]@users.noreply.github.com'

interface Update {
  'package-ecosystem': string
  directory: string
  schedule: { interval: string }
  cooldown?: { 'default-days'?: number }
  'versioning-strategy'?: string
  groups?: Record<string, { patterns?: string[]; 'exclude-patterns'?: string[]; 'update-types'?: string[] }>
  ignore?: { 'dependency-name': string; 'update-types'?: string[]; versions?: string[] }[]
}
const updates = (): Update[] => (parse(read('.github', 'dependabot.yml')) as { updates: Update[] }).updates
const updatesOf = (ecosystem: string): Update => {
  const found = updates().filter((update) => update['package-ecosystem'] === ecosystem)
  expect(found, `the updates of ${ecosystem}`).toHaveLength(1)
  return found[0]!
}

describe('a pull request of Dependabot’s', () => {
  test('passes the CLA check, and one with a stranger’s commit beside the bot’s does not', () => {
    // The exemption is the bot's address and not the pull request: matched by who opened it, a
    // commit pushed onto the bot's branch by anybody would have come in under its name.
    const record = readRecord(root)
    const hash = agreementHash(read('CLA.md'))

    expect(unsigned({ authors: [BOT], record, hash })).toEqual([])
    expect(unsigned({ authors: [BOT, 'stranger@example.com'], record, hash })).toEqual([{ email: 'stranger@example.com', reason: 'unsigned' }])
  })

  test('meets nothing that needs a secret, since GitHub gives the bot’s runs none', () => {
    // Of every workflow a pull request starts, so that a step added to any of them is held to it;
    // and of a job's and a workflow's own settings, where an `env` reaches every step under it.
    interface Job {
      if?: string
      steps?: { name?: string; if?: string }[]
    }
    const workflows = join(root, '.github', 'workflows')
    const parts = readdirSync(workflows)
      .filter((name) => /\.ya?ml$/.test(name))
      .flatMap((file) => {
        const { jobs, ...workflow } = parse(read('.github', 'workflows', file)) as { on: unknown; jobs: Record<string, Job> }
        const events = typeof workflow.on === 'string' ? [workflow.on] : Array.isArray(workflow.on) ? workflow.on : Object.keys(workflow.on as object)
        if (!events.includes('pull_request')) return []
        return [
          { where: file, runsIf: undefined as string | undefined, part: workflow },
          ...Object.entries(jobs).flatMap(([name, { steps = [], ...job }]) => [
            { where: `${file}: ${name}`, runsIf: job.if, part: job },
            ...steps.map((step) => ({ where: `${file}: ${name}: ${step.name ?? ''}`, runsIf: step.if ?? job.if, part: step })),
          ]),
        ]
      })
    // `secrets.X`, `secrets['X']` and a called workflow's `secrets:`. GITHUB_TOKEN is not one the
    // repository keeps: the bot's runs have it, and it only reads.
    const secret = parts.filter(({ part }) => /\bsecrets\s*(?:\.\s*(?!GITHUB_TOKEN\b)|\[(?!'GITHUB_TOKEN'\]))|"secrets":/.test(JSON.stringify(part)))

    // The upload is one, so the search finds what it is for.
    expect(secret.map(({ where }) => where)).toContain('ci.yml: verify: Upload coverage to Codecov')
    // Kept from the bot, or from every pull request: `release.yml` rehearses on one that changes it, but for the jobs that publish (0309).
    const kept = ["github.actor != 'dependabot[bot]'", "github.event_name == 'push'"]
    expect(secret.filter(({ runsIf }) => runsIf === undefined || !kept.includes(runsIf)).map(({ where }) => where)).toEqual([])
  })
})

describe('what Dependabot is asked to keep up', () => {
  test('is the packages, the actions and the server’s image, each where it is', () => {
    // A directory that moved is not an error to Dependabot that anybody here would see: it stops.
    expect(existsSync(join(root, updatesOf('npm').directory, 'pnpm-lock.yaml'))).toBe(true)
    expect(existsSync(join(root, updatesOf('docker').directory, 'Dockerfile'))).toBe(true)
    expect(updatesOf('github-actions').directory).toBe('/')
  })

  test('waits for a release to have been out a week, but for the image’s Node, which is offered the day after', () => {
    // GitHub's security updates do not reach an image. Node 26.15.1 went out as an ordinary release and
    // was called the fix for a request that crashes the server, or runs code in it, only then: a week's
    // wait and the Monday after it would have been eleven days on the Node it fixes (0285).
    const waits = Object.fromEntries(updates().map((update) => [update['package-ecosystem'], [update.schedule.interval, update.cooldown?.['default-days']]]))

    expect(waits).toEqual({ npm: ['weekly', 7], 'github-actions': ['weekly', 7], docker: ['daily', 1] })
  })

  test('puts a major in with others only where they have to move together', () => {
    // A group without `update-types` takes every major with it, so the actions' majors came as one
    // pull request where each is to be read on its own.
    const together = updates().flatMap(({ 'package-ecosystem': ecosystem, groups = {} }) =>
      Object.entries(groups)
        .filter(([, group]) => group['update-types'] === undefined || group['update-types'].includes('major'))
        .map(([name]) => `${ecosystem}: ${name}`),
    )

    expect(together).toEqual(['npm: lint', 'npm: angular'])
  })

  test('names in the largest group what the others hold, since the first match did not keep it out', () => {
    // Dependabot documents that a package joins the first group it matches. When it renewed its pull
    // requests it put ESLint, Prettier and ng-packagr in with fifty others, which their lint findings
    // then held up (0284).
    const { 'minor-and-patch': rest, ...others } = updatesOf('npm').groups ?? {}

    expect(rest?.['exclude-patterns']).toEqual(Object.values(others).flatMap(({ patterns = [] }) => patterns))
  })

  test('raises no published range that already admits the release', () => {
    // The default raises the lower bound, which is what a host may keep: a weekly pull request
    // would have moved it in every package, and SOUP's table with it.
    expect(updatesOf('npm')['versioning-strategy']).toBe('increase-if-necessary')
  })

  test('ignores a version by its kind and never a package whole, so a security fix is never ignored', () => {
    // `update-types` is about version updates alone. An entry without it, or by `versions`, takes
    // the package's security fixes away too, and says so nowhere.
    const ignored = updates().flatMap((update) => update.ignore ?? [])

    expect(ignored.length).toBeGreaterThan(0)
    expect(ignored.filter((entry) => entry['update-types'] === undefined || entry.versions !== undefined)).toEqual([])
  })

  test('leaves TypeScript where Angular’s compiler needs it', () => {
    // Held to the catalog: the day the range there is widened, this entry is what would keep the
    // newer TypeScript from ever being offered.
    const { catalog } = parse(read('pnpm-workspace.yaml')) as { catalog: Record<string, string> }
    const typescript = updatesOf('npm').ignore?.find((entry) => entry['dependency-name'] === 'typescript')

    expect(catalog['typescript']).toMatch(/^~\d+\.\d+\.\d+$/)
    expect(typescript?.['update-types']).toEqual(['version-update:semver-major', 'version-update:semver-minor'])
  })
})
