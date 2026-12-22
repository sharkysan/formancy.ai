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
  cooldown?: { 'default-days'?: number }
  'versioning-strategy'?: string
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

  test('meets no step that needs a secret, since GitHub gives the bot’s runs none', () => {
    // Of every workflow a pull request starts, so that a step added to any of them is held to it.
    const workflows = join(root, '.github', 'workflows')
    const steps = readdirSync(workflows)
      .filter((name) => /\.ya?ml$/.test(name))
      .flatMap((file) => {
        const workflow = parse(read('.github', 'workflows', file)) as { on: unknown; jobs: Record<string, { steps?: { name?: string; if?: string }[] }> }
        const events = typeof workflow.on === 'string' ? [workflow.on] : Array.isArray(workflow.on) ? workflow.on : Object.keys(workflow.on as object)
        if (!events.includes('pull_request')) return []
        return Object.entries(workflow.jobs).flatMap(([job, { steps: all = [] }]) =>
          all.map((step) => ({ where: `${file}: ${job}: ${step.name ?? ''}`, step })),
        )
      })
    const secret = steps.filter(({ step }) => /\bsecrets\.(?!GITHUB_TOKEN\b)/.test(JSON.stringify(step)))

    // The upload is one, so the search finds what it is for.
    expect(secret.map(({ where }) => where)).toContain('ci.yml: verify: Upload coverage to Codecov')
    expect(secret.filter(({ step }) => step.if !== "github.actor != 'dependabot[bot]'").map(({ where }) => where)).toEqual([])
  })
})

describe('what Dependabot is asked to keep up', () => {
  test('is the packages, the actions and the server’s image, each where it is', () => {
    // A directory that moved is not an error to Dependabot that anybody here would see: it stops.
    expect(existsSync(join(root, updatesOf('npm').directory, 'pnpm-lock.yaml'))).toBe(true)
    expect(existsSync(join(root, updatesOf('docker').directory, 'Dockerfile'))).toBe(true)
    expect(updatesOf('github-actions').directory).toBe('/')
  })

  test('waits for a release to have been out a week, everywhere', () => {
    for (const update of updates()) {
      expect(update.cooldown?.['default-days'], update['package-ecosystem']).toBeGreaterThanOrEqual(7)
    }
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
