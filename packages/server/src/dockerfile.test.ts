import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * The image has to contain every workspace package the server imports.
 *
 * The Dockerfile copies an explicit list, because copying the whole repository
 * would invalidate the dependency layer on every source change and make the
 * build minutes longer. The cost of that choice is this: **adding a workspace
 * dependency silently breaks the container**, and nothing else notices.
 *
 * It has already happened once. `@formancy/server-core` grew a dependency on
 * `@formancy/challenge`, the Dockerfile was not told, and the image built
 * cleanly, passed every test, and then died on startup with
 * `ERR_MODULE_NOT_FOUND`. The build says nothing because the missing package
 * is only needed at runtime, and the test suite says nothing because it never
 * runs the container.
 *
 * So the list is checked against the dependency graph rather than maintained
 * by memory. This runs in milliseconds and would have caught it the moment the
 * dependency was added.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

interface Manifest {
  name: string
  dependencies?: Record<string, string>
}

const read = (directory: string): Manifest => JSON.parse(readFileSync(join(repo, directory, 'package.json'), 'utf8')) as Manifest

/** Every workspace package `from` needs, transitively and itself included, by its directory. */
function workspaceClosure(from: string): Set<string> {
  const found = new Set<string>()
  const pending = [from]

  while (pending.length > 0) {
    const directory = pending.pop()!
    if (found.has(directory)) continue
    found.add(directory)

    for (const [name, range] of Object.entries(read(directory).dependencies ?? {})) {
      // `workspace:` is what makes it ours. A published dependency comes from
      // the registry and needs no COPY.
      if (!name.startsWith('@formancy/') || !range.startsWith('workspace:')) continue
      pending.push(`packages/${name.slice('@formancy/'.length)}`)
    }
  }

  return found
}

describe('the container build', () => {
  const dockerfile = readFileSync(join(repo, 'packages', 'server', 'Dockerfile'), 'utf8')

  /** The server, and the admin it serves (0291), which is built in the same image. */
  const needed = [...new Set([...workspaceClosure('packages/server'), ...workspaceClosure('apps/admin')])].sort()

  test('copies every workspace package the server and the admin depend on', () => {
    const missing = needed.filter((directory) => !dockerfile.includes(`COPY ${directory}/ `))

    // The failure this prevents is not a build error. The image builds, the
    // suite is green, and the container exits on startup with a module it
    // cannot find.
    expect(missing).toEqual([])
  })

  test('copies each one twice: the manifest early, the source late', () => {
    // The manifests are copied before `pnpm install` so a source change does
    // not invalidate the dependency layer, which is most of the build time.
    // A package copied only once has lost one of those, and the symptom is
    // either a failed install or a build that is minutes slower for everyone.
    const manifestless = needed.filter((directory) => !dockerfile.includes(`COPY ${directory}/package.json`))

    expect(manifestless).toEqual([])
  })

  // A COPY of what the context leaves out fails the build, in CI's container job and not before.
  // `apps` was left out whole while the image had nothing of it.
  test('and finds each in the build context', () => {
    const lines = readFileSync(join(repo, '.dockerignore'), 'utf8').split(/\r?\n/)
    const leftOut = needed.filter((directory) => {
      const above = directory.slice(0, directory.indexOf('/'))
      return lines.includes(directory) || lines.includes(above) || (lines.includes(`${above}/*`) && !lines.includes(`!${directory}`))
    })

    expect(leftOut).toEqual([])
  })

  // The admin's templates are files of the repository and no package's, so no manifest names them (0298). Left
  // out, their catalogue fails the build in CI's container job; what is found by a pattern is only missing.
  test('copies what the admin takes from outside itself', () => {
    const sources = join(repo, 'apps', 'admin', 'src')
    const outside = readdirSync(sources)
      .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'))
      .flatMap((name) => [...readFileSync(join(sources, name), 'utf8').matchAll(/['"`](?:\.\.\/){3}([\w-]+)\//g)].map(([, directory]) => directory!))

    expect(new Set(outside)).toContain('templates')
    expect([...new Set(outside)].filter((directory) => !new RegExp(`^COPY ${directory}/ `, 'm').test(dockerfile))).toEqual([])
  })

  test('the closure is actually being computed, not empty', () => {
    // A guard on the guard: a typo that made `workspaceClosure` return nothing
    // would make both tests above pass forever.
    expect(needed).toContain('packages/server-core')
    expect(needed).toContain('packages/spec')
    expect(needed).toContain('packages/builder-react')
    expect(needed.length).toBeGreaterThan(8)
  })
})
