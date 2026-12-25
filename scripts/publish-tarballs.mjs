// Publishes the packages of a release from the tarballs another job packed (0309).
//
//   node scripts/publish-tarballs.mjs <directory> [--dry-run]
//
// What `pnpm publish -r` did from the packages' folders: each package after the ones it depends on, so that nobody installs one whose
// dependency is not there yet, and none that npm has at this version, so that a release that broke off can be run again. A folder is packed as
// it is published, by whatever stands in it then; a tarball is what it is. Nothing here reads anything but the manifests of this
// repository, and it runs nothing but `pnpm publish`.
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { publishable, run } from './pack.mjs'

/** The packages, each after those of them it needs, with its version and the name `pnpm pack` gives its tarball. */
export function inOrder(all) {
  const manifests = new Map(all.map(({ name, dir }) => [name, JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))]))
  const ordered = []
  const visit = (name, through) => {
    if (ordered.some((entry) => entry.name === name)) return
    if (through.includes(name)) throw new Error(`${name} depends on itself, through ${through.join(', ')}`)
    const { version, dependencies = {}, peerDependencies = {} } = manifests.get(name)
    for (const needed of Object.keys({ ...dependencies, ...peerDependencies })) if (manifests.has(needed)) visit(needed, [...through, name])
    ordered.push({ name, version, file: `${name.replaceAll('@', '').replaceAll('/', '-')}-${version}.tgz` })
  }
  for (const { name } of all) visit(name, [])
  return ordered
}

/** What keeps a directory from being this release: a package without its tarball, or a tarball that is none of its packages'. */
export function problems(packages, files) {
  const expected = packages.map(({ file }) => file)
  return [
    ...expected.filter((file) => !files.includes(file)).map((file) => `${file} is missing`),
    ...files.filter((file) => !expected.includes(file)).map((file) => `${file} is no package of this release`),
  ]
}

async function isPublished({ name, version }) {
  const answer = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`)
  if (answer.status === 200) return true
  if (answer.status === 404) return false
  throw new Error(`npm answered ${String(answer.status)} when asked for ${name}@${version}`)
}

if (basename(process.argv[1] ?? '') === 'publish-tarballs.mjs') {
  const [given, dry] = process.argv.slice(2)
  if (given === undefined || (dry !== undefined && dry !== '--dry-run')) throw new Error('usage: publish-tarballs.mjs <directory> [--dry-run]')
  const directory = resolve(given)
  const packages = inOrder(publishable())
  const wrong = problems(packages, readdirSync(directory))
  if (wrong.length > 0) throw new Error(wrong.join('\n'))

  for (const entry of packages) {
    if (dry === undefined && (await isPublished(entry))) {
      console.log(`${entry.name}@${entry.version} is on npm already`)
      continue
    }
    // Provenance is a statement about the run that publishes, which a rehearsal has no identity to make.
    const how = dry === undefined ? ['--provenance'] : ['--dry-run']
    console.log(run('pnpm', ['publish', join(directory, entry.file), '--access', 'public', '--no-git-checks', ...how], directory))
    console.log(`${entry.name}@${entry.version} ${dry === undefined ? 'published' : 'could be published'}`)
  }
}
