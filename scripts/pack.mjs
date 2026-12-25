/**
 * Packing the publishable packages, for the tests that install them somewhere else
 * and for the release's SBOM.
 *
 * Shared by `install-test.mjs` (the React and isomorphic packages),
 * `angular-install-test.mjs` and `vue-install-test.mjs`: each needs the same tarballs
 * and a different project, and two copies of how a package is packed would be two
 * answers to what a release pushes. The release
 * workflow runs it as well, `node scripts/pack.mjs <directory>`, publishes what it packs
 * (0309) and makes its SBOM from it (0187); `apps/docs/src/sbom.test.ts` fails when what it finds is
 * not what a release publishes.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Every publishable package, as a name and the directory to pack from. */
export function publishable() {
  const root = join(repo, 'packages')
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const file = join(root, entry.name, 'package.json')
      let manifest
      try {
        manifest = JSON.parse(readFileSync(file, 'utf8'))
      } catch {
        return []
      }
      if (manifest.private === true || manifest.name === undefined) return []
      return [{ name: manifest.name, dir: join(root, entry.name) }]
    })
}

/** The named package and every workspace package it needs, transitively: what a consumer of that one installs. */
export function closure(all, start) {
  const byName = new Map(all.map((entry) => [entry.name, entry]))
  const needed = new Map()
  const visit = (name) => {
    if (needed.has(name)) return
    const entry = byName.get(name)
    if (entry === undefined) throw new Error(`${name} is not a publishable package`)
    needed.set(name, entry)
    const manifest = JSON.parse(readFileSync(join(entry.dir, 'package.json'), 'utf8'))
    for (const [dependency, range] of Object.entries(manifest.dependencies ?? {})) {
      if (String(range).startsWith('workspace:')) visit(dependency)
    }
  }
  visit(start)
  return [...needed.values()]
}

/**
 * Run a Node tool, on either platform.
 *
 * `pnpm`, `npm` and `npx` are `.cmd` shims on Windows, so the bare name is
 * `spawnSync ENOENT` there — and Node 20 and later refuse to spawn a `.cmd` at
 * all without a shell, which is `EINVAL`. Both were met, in that order. So
 * Windows gets a shell with every argument quoted, and everywhere else gets the
 * executable directly, which is the safer of the two and is what CI runs.
 */
const WINDOWS = process.platform === 'win32'

export const run = (command, args, cwd) => {
  const options = { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  if (!WINDOWS) return execFileSync(command, args, options)
  const quoted = args.map((arg) => (/[\s"]/.test(arg) ? `"${arg.replaceAll('"', '\\"')}"` : arg))
  return execFileSync(`${command}.cmd`, quoted, { ...options, shell: true })
}

/**
 * Pack the named packages into `work`, returning each one's tarball.
 *
 * `pnpm pack` honours `publishConfig.directory`, so an ng-packagr package packs its
 * `dist` and everything else packs its root — the same tarball a release would push.
 */
export function pack(packages, work) {
  const tarballs = new Map()
  for (const { name, dir } of packages) {
    const out = run('pnpm', ['pack', '--pack-destination', work], dir)
    const file = out.trim().split('\n').at(-1)
    if (file === undefined || !file.endsWith('.tgz')) {
      throw new Error(`pnpm pack said something unexpected for ${name}: ${out}`)
    }
    tarballs.set(name, file.startsWith(work) ? file : join(work, file))
  }
  return tarballs
}

// `node scripts/pack.mjs <directory>`: what a release publishes, packed for its SBOM.
if (basename(process.argv[1] ?? '') === 'pack.mjs') {
  const [destination] = process.argv.slice(2)
  if (destination === undefined) throw new Error('usage: pack.mjs <directory>')
  const work = resolve(destination)
  mkdirSync(work, { recursive: true })
  for (const [name, file] of pack(publishable(), work)) console.log(`${name}: ${file}`)
}
