import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import semver from 'semver'
import { describe, expect, test } from 'vitest'
import { parse, parseAllDocuments } from 'yaml'

/**
 * The versions formancy says it supports are the versions it runs (0134).
 *
 * A peer range is a promise to every consumer below it, and `^22.0.0` said "Angular 22.0"
 * while nothing had ever run on anything but 22.1. So the tested versions are one
 * file, `compatibility.json`, which CI reads as its job matrices; this holds that file to
 * the ranges the packages declare, the workflow to that file, and the page to both.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

const read = (path: string): string => readFileSync(join(repo, path), 'utf8')
const json = <T>(path: string): T => JSON.parse(read(path)) as T

interface Manifest {
  name?: string
  private?: boolean
  engines?: Record<string, string>
  peerDependencies?: Record<string, string>
}

const tested = json<Record<'react' | 'angular' | 'vue' | 'node', string[]>>('compatibility.json')

/** Every manifest of a publishable package, by directory. */
const published = (): Manifest[] =>
  readdirSync(join(repo, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      try {
        return [json<Manifest>(`packages/${entry.name}/package.json`)]
      } catch {
        return []
      }
    })
    .filter((manifest) => manifest.private !== true && manifest.name !== undefined)

/** The lowest version a `^`, `~` or `>=` range admits. */
const lowestOf = (range: string): string | undefined => /^(?:\^|~|>=)\s*(\d+\.\d+\.\d+)$/.exec(range.trim())?.[1]

/** The range every publishable package declares for a peer — refused if they disagree, or if none declares it. */
function declaredPeer(name: string): string {
  const ranges = new Set(
    published().flatMap((manifest) => {
      const range = manifest.peerDependencies?.[name]
      return range === undefined ? [] : [range]
    }),
  )
  expect([...ranges], `the packages declare ${name} at no range, or disagree about it`).toHaveLength(1)
  return [...ranges][0]!
}

/** What `pnpm-lock.yaml` records of a workspace package and of a package from the registry. */
interface Lockfile {
  importers: Record<string, Partial<Record<'dependencies' | 'optionalDependencies', Record<string, { version: string }>>>>
  packages: Record<string, { engines?: { node?: string } }>
  snapshots: Record<string, Partial<Record<'dependencies' | 'optionalDependencies', Record<string, string>>>>
}

/**
 * The packages CI's `node` job runs on each Node of the list: the ones the Node range is a
 * promise about. Read from the job's own filters, so a package added to the run is held here.
 *
 * And from the step that builds, which names the same ones with what they are built from: a package
 * tested and not built there would be tested as whatever its `dist` last was, or not found.
 */
function runOnNode(): string[] {
  const workflow = parse(read('.github/workflows/ci.yml')) as { jobs: Record<string, { steps: { run?: string }[] }> }
  const filters = (task: string): string[] =>
    workflow.jobs
      .node!.steps.filter((step) => step.run?.startsWith(`pnpm turbo run ${task} `))
      .flatMap((step) => [...step.run!.matchAll(/--filter=(\S+)/g)].map((match) => match[1]!))
  const names = filters('test')
  expect(names, 'the node job runs no package').not.toHaveLength(0)
  expect(filters('build'), 'the node job builds other packages than it tests').toEqual(names.map((name) => `${name}...`))
  return names
}

/**
 * Every package from the registry that the named workspace packages install, transitively, with
 * the Node its manifest declares: their `dependencies` and `optionalDependencies`, never a
 * `devDependency`, read as pnpm resolved them. A workspace link is walked as the package it is.
 */
function installedBy(names: string[]): Map<string, string | undefined> {
  // pnpm writes its own installation, the environment, as a document before the project's.
  const lock = parseAllDocuments(read('pnpm-lock.yaml')).at(-1)?.toJS() as Lockfile | undefined
  if (lock?.importers === undefined || lock.snapshots === undefined) throw new Error("pnpm-lock.yaml's last document is not a project's")

  const byName = new Map<string | undefined, string>(
    readdirSync(join(repo, 'packages')).flatMap((directory) => {
      try {
        return [[json<Manifest>(`packages/${directory}/package.json`).name, `packages/${directory}`] as const]
      } catch {
        return []
      }
    }),
  )
  const importers = names.map((name) => {
    const path = byName.get(name)
    if (path === undefined) throw new Error(`no workspace package is named ${name}`)
    return path
  })
  const found = new Map<string, string | undefined>()
  const seen = new Set<string>()
  const pending: string[] = []

  /** A version as the lockfile writes it: a release, perhaps with its peers, or a link. */
  const follow = (name: string, version: string, from: string): void => {
    if (version.startsWith('link:')) importers.push(posix.join(from, version.slice('link:'.length)))
    else if (/^\d/.test(version)) pending.push(`${name}@${version}`)
    // An alias, `name@version`, or a tarball: a form this reader has not met, so it stops here
    // rather than passing a package it did not read.
    else throw new Error(`${name} is resolved as ${version}, which this reader does not know`)
  }

  while (importers.length > 0 || pending.length > 0) {
    const importer = importers.pop()
    if (importer !== undefined) {
      if (seen.has(importer)) continue
      seen.add(importer)
      const entry = lock.importers[importer]
      if (entry === undefined) throw new Error(`the lockfile has no importer ${importer}`)
      for (const [name, { version }] of Object.entries({ ...entry.dependencies, ...entry.optionalDependencies })) follow(name, version, importer)
      continue
    }
    const key = pending.pop()!
    if (seen.has(key)) continue
    seen.add(key)
    const snapshot = lock.snapshots[key]
    // The package without its peers, `name@1.2.3(peer@4.5.6)` read as `name@1.2.3`.
    const release = key.replace(/\(.*$/, '')
    if (snapshot === undefined || lock.packages[release] === undefined) throw new Error(`the lockfile has no entry for ${key}`)
    found.set(release, lock.packages[release].engines?.node)
    for (const [name, version] of Object.entries({ ...snapshot.dependencies, ...snapshot.optionalDependencies })) follow(name, version, '')
  }
  return found
}

/** Read inside each test, so a disagreement fails a named case rather than the file's load. */
const declared = () => ({
  react: declaredPeer('react'),
  angular: declaredPeer('@angular/core'),
  vue: declaredPeer('vue'),
  node: json<Manifest>('package.json').engines?.node ?? '',
})

/**
 * Every Node 26 with CVE-2026-143945: JSON a request without a login can send corrupts its memory.
 * The images of 0.15.0 and 0.16.0 shipped one.
 */
const FLAWED_NODE = '>=26.0.0 <26.15.1'

describe('the versions formancy says it supports', () => {
  test('start at the lowest each declared range admits, so the bound has a run', () => {
    // A range widened to ^19.0.0 without a run at 19.0.0 is a promise nothing checked.
    const ranges = declared()
    for (const name of ['react', 'angular', 'vue', 'node'] as const) {
      expect(tested[name][0], name).toBe(lowestOf(ranges[name]))
    }
  })

  test("and Node's are ones every package the engine and the server install declares it runs on", () => {
    // Every release of undici 8 declares Node >=22.19.0, and the server depended on it while
    // this list began at 22.12: the run at 22.12 passed, because 8.10.2 happened to load there,
    // and 8.12.2, the release fixing its advisories, does not. A run proves the releases the
    // lockfile holds; this holds the promise to what every package the run installs makes (0256).
    // The lowest of the list, then the first release of each major after it, up to the newest.
    const lowest = tested.node[0]!
    const newest = semver.coerce(tested.node.at(-1))!.major
    const nodes = [lowest]
    for (let major = semver.major(lowest) + 1; major <= newest; major += 1) nodes.push(`${major}.0.0`)

    const refusing = [...installedBy(runOnNode())].flatMap(([release, engines]) =>
      engines === undefined ? [] : nodes.filter((node) => !semver.satisfies(node, engines)).map((node) => `${release}, ${engines}, refuses Node ${node}`),
    )
    expect(refusing).toEqual([])
  })

  test('and the image runs one exact Node at its digest, which the range admits and the node job runs the major of', () => {
    // The image ran 22.12.0 for a year, a tag nothing moved, while Node published ten security
    // releases of 22. Pinned to an exact release at its index's digest, a bump is a reviewed
    // change of two lines and the image a release builds is the one CI built; held to the
    // range, and to a Node the node job runs the server's suites on, its integration tests
    // included, so no image runs a major nothing here ran the server on (0257, 0259). A newer
    // release than the pin is not seen here: that needs the network.
    const bases = read('packages/server/Dockerfile')
      .split('\n')
      .filter((line) => line.startsWith('FROM '))
      .map((line) => line.split(/\s+/)[1])
    expect(bases).toHaveLength(2)
    expect(new Set(bases).size, 'the build and the runtime stage build on one image').toBe(1)
    const pinned = /^node:(\d+\.\d+\.\d+)-alpine\d+\.\d+@sha256:[0-9a-f]{64}$/.exec(bases[0]!)
    expect(pinned, `${bases[0]} is not an exact Node on an exact Alpine at its digest`).not.toBeNull()

    const node = pinned![1]!
    expect(semver.satisfies(node, declared().node), `Node ${node} is outside ${declared().node}`).toBe(true)
    expect(semver.satisfies(node, FLAWED_NODE), `Node ${node} has CVE-2026-143945`).toBe(false)
    const majors = tested.node.map((version) => semver.minVersion(version)!.major)
    expect(majors, `the node job runs no Node ${semver.major(node)}`).toContain(semver.major(node))
  })

  test('and CI asks for no Node a release with CVE-2026-143945 would satisfy, and names the least it takes', () => {
    // setup-node takes the release the runner has cached where that satisfies what it is asked for, and
    // asked for `26` it took 26.15.0 for days after 26.15.1 was out: CI built and tested on the flawed
    // one, and the next release would have been made on it. A major alone says nothing about which.
    const asked = read('.github/node-version').trim()
    expect(asked, '.github/node-version names no least release').toMatch(/^\^\d+\.\d+\.\d+$/)
    expect([asked, ...tested.node].filter((range) => semver.intersects(range, FLAWED_NODE))).toEqual([])
  })

  test('and every job that runs Node or pnpm runs the image’s major and the pnpm pinned, but the one that runs each of the list', () => {
    // CI built and tested on 22 what the image ran on 26, and each step named its Node itself, so one
    // left behind when the line moves is a release built on a Node past its end. The file is the one
    // place, and the image is what it follows (0285). Asked of the jobs and not of the steps that set
    // Node up: a job with no such step runs the runner's own, whatever that is that month.
    const image = /^FROM node:(\d+\.\d+\.\d+)-/m.exec(read('packages/server/Dockerfile'))?.[1] ?? ''
    const setUp = { 'node-version-file': '.github/node-version' }
    const install = 'npm install --global --allow-scripts=pnpm "$(node -p "require(\'./package.json\').packageManager")"'
    interface Job {
      steps?: { uses?: string; run?: string; with?: Record<string, unknown> }[]
    }
    const jobs = readdirSync(join(repo, '.github', 'workflows')).flatMap((file) =>
      Object.entries((parse(read(`.github/workflows/${file}`)) as { jobs: Record<string, Job> }).jobs).map(([name, { steps = [] }]) => ({
        job: `${file}: ${name}`,
        runs: steps.flatMap(({ run }) => (run === undefined ? [] : [run.trim()])),
        node: steps.flatMap((step) => {
          if (step.uses?.startsWith('actions/setup-node@') !== true) return []
          const { 'node-version': version, 'node-version-file': from } = step.with ?? {}
          return [version === undefined ? { 'node-version-file': from } : { 'node-version': version }]
        }),
      })),
    )
    const needs = (pattern: RegExp): typeof jobs => jobs.filter(({ runs }) => runs.some((run) => pattern.test(run)))
    const onNode = needs(/\b(?:node|npm|npx|pnpm)\b/)
    // Wherever in a command pnpm is named, `npx pnpm` too, which would run one nothing pins; and the scripts that run it (0309).
    const onPnpm = jobs.filter(({ runs }) => runs.some((run) => run !== install && /\bpnpm\b|\bscripts\/(?:pack|publish-tarballs)\.mjs\b/.test(run)))

    const asked = read('.github/node-version').trim()
    expect(semver.satisfies(image, asked), `CI asks for ${asked}, and the image runs ${image}`).toBe(true)
    expect(onPnpm.map(({ job }) => job)).toEqual(
      expect.arrayContaining(['ci.yml: verify', 'ci.yml: node', 'release.yml: gates', 'release.yml: pack', 'release.yml: release']),
    )
    expect(Object.fromEntries(onNode.filter(({ node }) => !isDeepStrictEqual(node, [setUp])).map(({ job, node }) => [job, node]))).toEqual({
      // Reads compatibility.json for the others, on the runner's own Node.
      'ci.yml: matrix': [],
      'ci.yml: node': [{ 'node-version': '${{ matrix.node }}' }],
    })
    expect(onPnpm.filter(({ runs }) => runs.filter((run) => run === install).length !== 1).map(({ job }) => job)).toEqual([])
  })

  test('and the image installs the pnpm the root package.json pins', () => {
    // Node 25 and later ship no corepack, which read the pin from package.json itself; so the
    // image names pnpm's version, and a pin moved in one place alone would build the image with
    // a pnpm the lockfile was not written by (0259).
    const pin = /^pnpm@(\d+\.\d+\.\d+)$/.exec(json<{ packageManager: string }>('package.json').packageManager)
    expect(pin, 'the root package.json pins no exact pnpm').not.toBeNull()
    const installs = [...read('packages/server/Dockerfile').matchAll(/^RUN npm install (?:--global|-g) --ignore-scripts pnpm@(\S+)$/gm)].map(
      (match) => match[1],
    )
    expect(installs).toEqual([pin![1]])
  })

  test('and Angular Material and @angular/common are promised at the range Angular is', () => {
    // Angular refuses siblings at different versions, so Material's range is Angular's, and so is
    // @angular/common's, which both Angular packages import and which a range of its own would let a
    // consumer's install pair with an @angular/core the runs never tried.
    expect(declaredPeer('@angular/material')).toBe(declared().angular)
    expect(declaredPeer('@angular/cdk')).toBe(declared().angular)
    expect(declaredPeer('@angular/common')).toBe(declared().angular)
  })

  test('are what the workflow runs, each list as a job matrix', () => {
    const workflow = read('.github/workflows/ci.yml')

    expect(workflow).toContain("require('./compatibility.json')")
    for (const name of ['react', 'angular', 'vue', 'node'] as const) {
      expect(workflow, name).toContain(`fromJSON(needs.matrix.outputs.${name})`)
    }
  })

  test('and are what the compatibility page says, with the range it says', () => {
    const page = read('apps/docs/src/content/docs/start/compatibility.md')
    const rows = new Map(
      page
        .split('\n')
        .map((line) => line.split('|').map((cell) => cell.trim()))
        .filter((cells) => cells.length === 6)
        .map(([, label, range, lowest, others]) => [label, { range, lowest, others }]),
    )
    const labels = { react: 'React', angular: 'Angular', vue: 'Vue', node: 'Node.js' } as const
    const ranges = declared()

    for (const name of ['react', 'angular', 'vue', 'node'] as const) {
      const row = rows.get(labels[name])
      expect(row, `no ${labels[name]} row`).toBeDefined()
      expect(row?.lowest, name).toBe(tested[name][0])
      expect(row?.range, name).toContain(ranges[name])
      // The least release CI takes is raised by hand, and the page would go on naming the one before.
      for (const version of tested[name].slice(1)) expect(row?.others, name).toContain(version.replace('^', ''))
    }
  })
})
