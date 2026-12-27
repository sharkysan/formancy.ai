import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { type Document, isMap, isScalar, isSeq, parseDocument, visit, type YAMLMap } from 'yaml'

/**
 * Third-party actions run pinned to a commit, with the tag in a comment.
 *
 * `release.yml` states the rule and the reason: a tag is a mutable pointer, and
 * whoever controls an action's repository can move it to different code, which then
 * runs with the workflow's secrets. Nothing held the rule, so `ci.yml` handed
 * `CODECOV_TOKEN` to `codecov/codecov-action@v7` — found by CodeQL
 * (actions/unpinned-tag), not by anything here. This reads every workflow, so a step
 * added anywhere is held to it.
 *
 * GitHub's own actions (`actions/*`, `github/*`) are exempt, as CodeQL exempts them:
 * they are published by the platform the workflow already trusts with everything.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const workflows = join(root, '.github', 'workflows')
const named = (path: string): string => relative(root, path).replaceAll('\\', '/')

interface Step {
  readonly file: string
  readonly action: string
  readonly ref: string
  /** The comment on the same line, without its `#`. */
  readonly comment: string
}

interface Job {
  readonly file: string
  readonly name: string
  /** By its own `permissions`, else its workflow's, else the repository's default, which can write. */
  readonly canWrite: boolean
  /** A job's own `uses:`, when it calls a reusable workflow. */
  readonly uses: unknown
  readonly steps: readonly YAMLMap[]
  /** What the job says of itself, as plain values: its rights, its environment, its condition, what it waits for and what it hands on. */
  readonly says: Readonly<Record<string, unknown>>
}

/**
 * A workflow or an action, parsed, and refused when it cannot be read whole. A file the
 * parser recovers from reads as whatever it recovered — a tab-indented step as nothing at
 * all — and an alias puts a step's action somewhere other than the step, so either would let
 * an action past every test below unread. No workflow here has a reason for an alias.
 */
function parsed(path: string): Document.Parsed {
  const document = parseDocument(readFileSync(path, 'utf8'))
  if (document.errors.length > 0) {
    throw new Error(`${named(path)} does not parse: ${document.errors.map((error) => error.message).join('; ')}`)
  }
  let alias = false
  visit(document, {
    Alias: () => {
      alias = true
      return visit.BREAK
    },
  })
  if (alias) {
    throw new Error(`${named(path)} uses a YAML alias, which this reader refuses rather than resolves: no workflow here has a reason for one`)
  }
  return document
}

/** A job's or a composite action's `steps`, each a mapping, or an error saying where they are not. */
function stepsOf(where: string, node: unknown): YAMLMap[] {
  if (!isSeq(node)) throw new Error(`${where}: its steps are not a list`)
  return node.items.map((step) => {
    if (!isMap(step)) throw new Error(`${where}: a step is not a mapping`)
    return step
  })
}

/** Whether a token given these permissions can write; none given is the repository's default, which can. */
function canWrite(where: string, permissions: unknown): boolean {
  if (permissions === undefined) return true
  if (isScalar(permissions)) return permissions.value === 'write-all'
  if (isMap(permissions)) return permissions.items.some(({ value }) => isScalar(value) && value.value === 'write')
  throw new Error(`${where}: its permissions are neither a word nor a mapping`)
}

/** Every job of every workflow, read by a YAML parser rather than by a pattern. */
function jobs(): Job[] {
  const found: Job[] = []
  for (const file of readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
    const workflow = parsed(join(workflows, file))
    const all = workflow.get('jobs')
    if (!isMap(all)) throw new Error(`${file}: its jobs are not a mapping`)
    for (const { key, value: job } of all.items) {
      const name = String(isScalar(key) ? key.value : key)
      const where = `${file}: ${name}`
      if (!isMap(job)) throw new Error(`${where} is not a mapping`)
      found.push({
        file,
        name,
        canWrite: canWrite(where, job.has('permissions') ? job.get('permissions', true) : workflow.get('permissions', true)),
        uses: job.get('uses', true),
        steps: job.has('steps') ? stepsOf(where, job.get('steps')) : [],
        says: job.toJSON() as Record<string, unknown>,
      })
    }
  }
  return found
}

/** A step a job runs, with the file it is written in: the job's workflow, or a composite action's. */
interface Ran {
  readonly file: string
  readonly step: YAMLMap
}

/** The composite action of this repository at `directory`, with the file its steps are written in. */
function composite(directory: string): { readonly file: string; readonly steps: readonly YAMLMap[] } {
  const path = ['action.yml', 'action.yaml'].map((name) => join(root, directory, name)).find((candidate) => existsSync(candidate))
  if (path === undefined) throw new Error(`${directory} is run as an action and has no action.yml`)
  const runs = parsed(path).get('runs')
  // Only a composite action has steps; one that runs on Node or in a container is code, which this does not read.
  if (!isMap(runs) || runs.get('using') !== 'composite') throw new Error(`${named(path)} is not a composite action, the only kind this reads`)
  return { file: named(path), steps: stepsOf(named(path), runs.get('steps')) }
}

/**
 * Every step a job runs: its own, and the steps of each composite action of this repository
 * it runs, at any depth. A composite's steps run with the calling job's token, so they are
 * read once for each job that calls it rather than once for the repository.
 */
function ran(job: Job): Ran[] {
  const expand = (file: string, step: YAMLMap, through: readonly string[]): Ran[] => {
    const uses = step.get('uses')
    // A step's `./dir` is an action of this repository, run in the job's workspace with its token.
    if (typeof uses !== 'string' || !uses.startsWith('./')) return [{ file, step }]
    if (through.includes(uses)) throw new Error(`${uses} runs itself, through ${through.join(', ')}`)
    const inner = composite(uses)
    return [{ file, step }, ...inner.steps.flatMap((each) => expand(inner.file, each, [...through, uses]))]
  }
  return job.steps.flatMap((step) => expand(job.file, step, []))
}

/**
 * Every `uses:` of every job and of every step it runs. Read by a YAML parser, so the key is
 * found however it is spelled — quoted or not, in a flow mapping, its value folded onto the
 * next line — and a line in a `run:` script that happens to start with `uses:` is not taken
 * for one.
 */
function steps(): Step[] {
  const found: Step[] = []
  const take = (file: string, node: unknown): void => {
    if (node === undefined) return
    if (!isScalar(node) || typeof node.value !== 'string') throw new Error(`${file}: a uses: that is not a string`)
    const [action = '', ref = ''] = node.value.split('@')
    found.push({ file, action, ref, comment: node.comment ?? '' })
  }
  for (const job of jobs()) {
    take(job.file, job.uses)
    for (const { file, step } of ran(job)) take(file, step.get('uses', true))
  }
  return found
}

/** `github/codeql-action/init` is an action of the repository `github/codeql-action`, whose actions share one tag. */
const repository = (action: string): string => action.split('/').slice(0, 2).join('/').toLowerCase()
const publishedByGitHub = (action: string): boolean => /^(actions|github)\//i.test(action)
const firstParty = (action: string): boolean => action.startsWith('./') || action.startsWith('docker://') || publishedByGitHub(action)
const pinnedToCommit = (step: Step): boolean => /^[0-9a-f]{40}$/.test(step.ref)

describe('the actions the workflows run', () => {
  test('are found at all, so the rule below cannot pass by reading nothing', () => {
    // release.yml pins five third-party actions; a reader that missed them all would
    // report every workflow clean.
    expect(steps().filter((step) => !firstParty(step.action)).length).toBeGreaterThanOrEqual(5)
  })

  test('from a third party are pinned to a commit hash, with the tag they were in a comment', () => {
    const unpinned = steps()
      .filter((step) => !firstParty(step.action))
      .filter((step) => !pinnedToCommit(step) || !/^\s*v\d/.test(step.comment))
      .map((step) => `${step.file}: ${step.action}@${step.ref}`)

    expect(unpinned).toEqual([])
  })

  test('in the release are pinned to a commit hash, GitHub’s own as well', () => {
    // What any of its jobs runs ends in what is published: the packages, or the list of what is in them.
    const release = steps().filter((step) => step.file === 'release.yml' && !step.action.startsWith('./'))
    expect(release.length).toBeGreaterThan(5)
    expect(release.filter((step) => !pinnedToCommit(step) || !/^\s*v\d/.test(step.comment)).map((step) => `${step.action}@${step.ref}`)).toEqual([])
  })
})

/**
 * GitHub's own actions run at or above the first major of each that left Node 20.
 *
 * GitHub deprecated Node 20 for actions
 * (https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/)
 * and removed it from its runners on 2026-09-23, since when an action that declares it is run
 * on Node 24, with a warning on the run naming it
 * (https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/).
 * `main`'s CI run on 2026-12-21 carried it on every job, for `actions/checkout@v4`, and on
 * most for `actions/setup-node@v4` and `actions/cache@v4` as well, and nothing here noticed:
 * a major is a line nobody re-reads once it works.
 *
 * Each number is the first major whose `action.yml` declares `runs.using: node24`, read from
 * the action's repository on 2026-12-21 — the major before it declares `node20`. It is a
 * floor, not a pin: a workflow may run any major at or above it. An action of GitHub's that
 * is not in this table fails the test rather than passing it, so whoever adds one looks up
 * its runtime once, here, rather than nobody ever. A commit-pinned one, as `actions/attest`
 * is, is read by the tag in its comment; a branch, as `releases/v4` is, names no major
 * whatever its comment says.
 *
 * It reads the runtimes of GitHub's own actions only. A table of the third-party ones in
 * `release.yml` would have to be kept by hand beside the hashes; none declared Node 20 at the
 * commits pinned on 2026-12-22 (0286).
 */
const firstMajorOffNode20: ReadonlyMap<string, number> = new Map([
  ['actions/attest', 3],
  ['actions/cache', 5],
  ['actions/checkout', 5],
  ['actions/dependency-review-action', 5],
  ['actions/download-artifact', 7],
  ['actions/setup-node', 5],
  ['actions/upload-artifact', 6],
  ['github/codeql-action', 4],
])

/** The major the step runs: from its tag, or from the tag in its comment when it is pinned to a commit and only then. */
function major(step: Step): number | undefined {
  const tag = /^v(\d+)(?:\.|$)/.exec(step.ref) ?? (pinnedToCommit(step) ? /^\s*v(\d+)(?:[.\s]|$)/.exec(step.comment) : null)
  return tag === null ? undefined : Number(tag[1])
}

describe("GitHub's own actions the workflows run", () => {
  test('are found at all, so the floor below cannot pass by reading nothing', () => {
    // Every job checks out and most set up Node; a reader that found none of them would
    // report every workflow clean.
    expect(
      steps()
        .filter((step) => publishedByGitHub(step.action))
        .map((step) => repository(step.action)),
    ).toEqual(expect.arrayContaining(['actions/checkout', 'actions/setup-node', 'actions/cache']))
  })

  test('each have a first major off Node 20 stated here', () => {
    // An action this table does not know would otherwise pass on any major, Node 20's
    // included.
    const unknown = steps()
      .filter((step) => publishedByGitHub(step.action))
      .filter((step) => !firstMajorOffNode20.has(repository(step.action)))
      .map((step) => `${step.file}: ${step.action}@${step.ref}`)

    expect(unknown).toEqual([])
  })

  test('run at or above it, so none of them runs on Node 20', () => {
    // actions/checkout@v4, actions/setup-node@v4 and actions/cache@v4 declare node20, and
    // so does actions/checkout@releases/v4, a branch, whatever a comment beside it says.
    const below = steps()
      .filter((step) => publishedByGitHub(step.action))
      .flatMap((step) => {
        const floor = firstMajorOffNode20.get(repository(step.action))
        if (floor === undefined) return []
        const runs = major(step)
        if (runs === undefined) return [`${step.file}: ${step.action}@${step.ref} names no major`]
        return runs < floor ? [`${step.file}: ${step.action}@${step.ref} is v${runs}, below v${floor}`] : []
      })

    expect(below).toEqual([])
  })
})

/**
 * A checkout in a job whose token can write leaves no credentials behind.
 *
 * Unless told `persist-credentials: false`, `actions/checkout` keeps the job's token on disk
 * where git finds it, for every later step. `release.yml`'s token can write the repository,
 * and any code a later step runs could read the token, and no step there needs git to
 * authenticate. A job that does need it — one that pushes a tag, say —
 * keeps it with `persist-credentials: true` and its reason in a comment on the same line.
 * A checkout inside a composite action of this repository runs with the token of the job that
 * calls it, so it is judged once for each such job.
 */
function leavesTokenUnexplained(step: YAMLMap): boolean {
  const inputs = step.get('with')
  const persist = isMap(inputs) ? inputs.get('persist-credentials', true) : undefined
  if (!isScalar(persist)) return true
  if (persist.value === false || persist.value === 'false') return false
  return (persist.comment ?? '').trim() === ''
}

const checksOut = (step: YAMLMap): boolean => {
  const uses = step.get('uses')
  return typeof uses === 'string' && repository(uses.split('@')[0]!) === 'actions/checkout'
}

describe('a checkout in a job whose token can write', () => {
  test('is found at all, so the rule below cannot pass by reading nothing', () => {
    // The token of the job that makes the image can write packages and attestations.
    expect(
      jobs()
        .filter((job) => job.canWrite && job.steps.some(checksOut))
        .map((job) => `${job.file}: ${job.name}`),
    ).toContain('release.yml: image')
  })

  test('leaves no credentials behind, or says on the line why it keeps them', () => {
    // Its own steps and a composite action's alike: one that kept the token would keep it for
    // every later step of the job that called it.
    const kept = jobs()
      .filter((job) => job.canWrite)
      .flatMap((job) =>
        ran(job)
          .filter(({ step }) => checksOut(step) && leavesTokenUnexplained(step))
          .map(({ file }) => (file === job.file ? `${job.file}: ${job.name}` : `${job.file}: ${job.name}, through ${file}`)),
      )

    expect(kept).toEqual([])
  })
})

/**
 * A job that can publish, sign or write runs nothing that came with a dependency.
 *
 * Every step of a job has all of its rights: an identity token to ask for is a request away for any program, and so is what the next
 * step sends to the registry. So what is built, tested and listed is built, tested and listed by jobs that can do nothing with it, and handed
 * over by its digest ([0309](../../../docs/decisions/0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md)).
 */
const commandsOf = (step: YAMLMap): string[] => {
  const run = step.get('run')
  if (typeof run !== 'string') return []
  return run
    .replace(/\\\n\s*/g, ' ')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
}
/* pnpm but for `pnpm publish` of a file, npx, and npm where it installs or runs anything but the pnpm this repository names. */
const OF_A_DEPENDENCY =
  /\bpnpm\s+(?=[\w-])(?!publish\b|--version\b)|\b(?:npx|pnpx|corepack|yarn|bunx?)\s|\bnpm\s+(?:ci|exec|x|run|test|start)\b|\bnpm\s+(?:install|i|add)\b(?!.*packageManager)/

describe('a job that can publish, sign or write', () => {
  test('is found at all, and the pattern finds what the release used to run', () => {
    expect(
      jobs()
        .filter((job) => job.canWrite)
        .map((job) => `${job.file}: ${job.name}`),
    ).toContain('release.yml: publish')
    for (const command of [
      'pnpm install --frozen-lockfile',
      'pnpm build',
      'npx --yes @cyclonedx/cdxgen@12.8.4 .',
      'npm install --ignore-scripts x.tgz',
      'npm ci',
    ]) {
      expect(command).toMatch(OF_A_DEPENDENCY)
    }
    expect('npm install --global --allow-scripts=pnpm "$(node -p "require(\'./package.json\').packageManager")"').not.toMatch(OF_A_DEPENDENCY)
  })

  test('runs nothing that came with a dependency', () => {
    const found = jobs()
      .filter((job) => job.canWrite)
      .flatMap((job) =>
        ran(job).flatMap(({ step }) =>
          commandsOf(step)
            .filter((line) => OF_A_DEPENDENCY.test(line))
            .map((line) => `${job.file}: ${job.name}: ${line.trim()}`),
        ),
      )
    expect(found).toEqual([])
  })
})

const release = (): readonly Job[] => jobs().filter((job) => job.file === 'release.yml')
const job = (name: string): Job => {
  const found = release().find((each) => each.name === name)
  if (found === undefined) throw new Error(`release.yml has no job ${name}`)
  return found
}
const input = (step: YAMLMap, name: string): string => {
  const inputs = step.get('with')
  return String(isMap(inputs) ? inputs.get(name) : undefined)
}
const runs = (step: YAMLMap, pattern: RegExp): boolean => commandsOf(step).some((line) => pattern.test(line))
const uses = (step: YAMLMap, action: string): boolean => String(step.get('uses')).startsWith(`${action}@`)
/* An input is given the runner's directory by the one name, and a command by the other. */
const directory = (path: string): string => path.replace('${{ runner.temp }}', '${RUNNER_TEMP}')

/**
 * What goes from one job of a release to another is what the job that made it made.
 *
 * Any job of a run can write over an artifact, and none can change another's outputs. So the digests are an output of the job that made the
 * files, and whoever takes the files compares them before it does anything else. From `sign` on nothing rehearses this: a directory
 * named wrongly would be found in a release, and in its last job with the packages on npm.
 */
describe('what one job of a release hands to another', () => {
  const made = release().flatMap((each) =>
    each.steps.flatMap((step, at) =>
      uses(step, 'actions/upload-artifact') ? [{ by: each, at, artifact: input(step, 'name'), from: directory(input(step, 'path')) }] : [],
    ),
  )

  test('is the tarballs, the SBOM and its signature, with the digests of the very directory it comes from', () => {
    expect(made.map(({ by, artifact }) => [by.name, artifact])).toEqual([
      ['pack', 'tarballs'],
      ['sbom', 'sbom'],
      ['sign', 'signature'],
    ])
    for (const { by, at, from } of made) {
      expect(by.says['outputs'], by.name).toMatchObject({ digests: '${{ steps.digests.outputs.digests }}' })
      const says = by.steps[at - 1]!
      expect(says.get('id'), by.name).toBe('digests')
      expect(commandsOf(says).join('\n'), by.name).toContain(`node scripts/digests.mjs "${from}"\n`)
    }
  })

  test('is compared with those digests before the job that takes it does anything else', () => {
    const taken = release().flatMap((each) =>
      each.steps.flatMap((step, at) =>
        uses(step, 'actions/download-artifact')
          ? [{ by: each, artifact: input(step, 'name'), into: directory(input(step, 'path')), next: each.steps[at + 1]! }]
          : [],
      ),
    )
    for (const { by, artifact, into, next } of taken) {
      const maker = made.find((each) => each.artifact === artifact)
      expect(maker, `${by.name} takes ${artifact}`).toBeDefined()
      expect(commandsOf(next), `${by.name} takes ${artifact}`).toEqual([`node scripts/digests.mjs "${into}" --check`])
      expect((next.get('env') as YAMLMap).get('DIGESTS'), `${by.name} takes ${artifact}`).toBe(`\${{ needs.${maker!.by.name}.outputs.digests }}`)
      expect(by.says['needs'], `${by.name} takes ${artifact}`).toContain(maker!.by.name)
    }
    const of = (name: string): string[] => taken.filter(({ by }) => by.name === name).map(({ artifact }) => artifact)
    expect({ sign: of('sign'), image: of('image'), publish: of('publish'), 'github-release': of('github-release') }).toEqual({
      sign: ['sbom'],
      image: ['sbom'],
      publish: ['tarballs'],
      'github-release': ['sbom', 'signature'],
    })
  })

  test('is signed only once it names what the release publishes, and with a release text there is', () => {
    // Both refuse before anything is made that cannot be taken back.
    const { steps: all } = job('sign')
    const signs = all.findIndex((step) => runs(step, /\bcosign sign-blob\b/))
    expect(signs).toBeGreaterThan(-1)
    for (const checked of [/scripts\/sbom\.mjs/, /scripts\/release-notes\.mjs/]) {
      const at = all.findIndex((step) => runs(step, checked))
      expect(at, String(checked)).toBeGreaterThan(-1)
      expect(at, String(checked)).toBeLessThan(signs)
    }
  })
})

/**
 * What cannot be taken back is four jobs, each with the rights it needs
 * ([0318](../../../docs/decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
 *
 * GitHub gives an identity to a job and npm takes it from any step of one in the `npm` environment. The actions that install Cosign, build
 * the image and make the GitHub release stood in that job.
 */
describe('the jobs of a release that have a right', () => {
  const ON_A_TAG = "github.event_name == 'push'"

  test('have the ones they need and no other, on a tag alone', () => {
    const more: Readonly<Record<string, Readonly<Record<string, string>>>> = {
      'npm-identity': { contents: 'read', 'id-token': 'write' },
      sign: { contents: 'read', 'id-token': 'write' },
      image: { contents: 'read', 'id-token': 'write', packages: 'write', attestations: 'write' },
      publish: { contents: 'read', 'id-token': 'write' },
      'github-release': { contents: 'write' },
    }
    expect(release().map(({ name }) => name)).toEqual([
      'token',
      'npm-identity',
      'gates',
      'pack',
      'sbom',
      'rehearsal',
      'sign',
      'image',
      'publish',
      'github-release',
    ])
    for (const { name, says } of release()) {
      expect(says['permissions'], name).toEqual(more[name])
      if (name in more || name === 'token') expect(says['if'], name).toBe(ON_A_TAG)
    }
    // What a job is given that says nothing of it.
    expect(parsed(join(workflows, 'release.yml')).toJSON()).toMatchObject({ permissions: { contents: 'read' } })
  })

  test('name the npm environment where they read the token or show npm an identity, and nowhere else', () => {
    // npm trusts the environment by its name (0230), so a job that signs and named it could publish.
    expect(
      release()
        .filter(({ says }) => says['environment'] !== undefined)
        .map(({ name, says }) => [name, says['environment']]),
    ).toEqual([
      ['token', 'npm'],
      ['npm-identity', 'npm'],
      ['publish', 'npm'],
    ])
  })

  test('run nothing of somebody else’s where npm takes the identity', () => {
    const PNPM = 'npm install --global --allow-scripts=pnpm "$(node -p "require(\'./package.json\').packageManager")"'
    const does = (name: string): string[] =>
      job(name).steps.flatMap((step) => (step.has('uses') ? [String(step.get('uses')).split('@')[0]!] : commandsOf(step)))
    expect(does('npm-identity')).toEqual(['actions/checkout', 'actions/setup-node', 'node scripts/trust.mjs --token-stands-in'])
    expect(does('publish')).toEqual([
      'actions/checkout',
      'actions/setup-node',
      PNPM,
      'actions/download-artifact',
      'node scripts/digests.mjs "${RUNNER_TEMP}/formancy-tarballs" --check',
      'node scripts/publish-tarballs.mjs "${RUNNER_TEMP}/formancy-tarballs"',
    ])
  })

  test('come after every check, and npm, which nothing takes back, after the signature and the image', () => {
    expect(Object.fromEntries(['sign', 'image', 'publish', 'github-release'].map((name) => [name, job(name).says['needs']]))).toEqual({
      sign: ['token', 'npm-identity', 'gates', 'pack', 'sbom'],
      image: ['sbom', 'sign'],
      publish: ['pack', 'image'],
      'github-release': ['sbom', 'sign', 'publish'],
    })
    // A step with a condition of its own can be passed over with its job still green.
    expect(
      ['sign', 'image', 'publish', 'github-release'].flatMap((name) => job(name).steps.filter((step) => step.has('if') || step.has('continue-on-error'))),
    ).toEqual([])
  })

  test('take npm’s no for a warning exactly as long as one of them reads the token', () => {
    // With no token to go on with, a no that is found by the publish is a release in part.
    const asks = job('npm-identity').steps.flatMap(commandsOf).join('\n')
    expect(asks.includes('--token-stands-in')).toBe(JSON.stringify(job('publish').says).includes('secrets.NPM_TOKEN'))
  })

  test('are rehearsed by a pull request that changes any script the workflow runs', () => {
    const { on } = parsed(join(workflows, 'release.yml')).toJSON() as { on: { pull_request: { paths: string[] } } }
    const run = release().flatMap((each) =>
      each.steps.flatMap(commandsOf).flatMap((line) => [...line.matchAll(/\bnode (scripts\/[\w-]+\.mjs)/g)].map((match) => match[1]!)),
    )
    expect([...on.pull_request.paths].sort()).toEqual([...new Set(['.github/workflows/release.yml', ...run])].sort())
  })
})

describe('what signs a release', () => {
  test('is a Cosign named by its version, and not whichever the installer takes by default', () => {
    // The installer's fourth major moved its default from Cosign 2 to 3. Nothing before a release
    // runs it, so a new major would be tried first in one (0286).
    const versions = jobs()
      .flatMap((job) => ran(job).map(({ step }) => ({ job: `${job.file}: ${job.name}`, step })))
      .filter(({ step }) => String(step.get('uses')).startsWith('sigstore/cosign-installer@'))
      .map(({ job, step }) => {
        const inputs = step.get('with')
        return [job, isMap(inputs) ? inputs.get('cosign-release') : undefined]
      })

    expect(versions).toEqual([
      ['release.yml: sign', expect.stringMatching(/^v2\.\d+\.\d+$/)],
      ['release.yml: image', versions[0]?.[1]],
    ])
  })
})
