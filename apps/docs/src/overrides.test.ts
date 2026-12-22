import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import semver from 'semver'
import { describe, expect, test } from 'vitest'
import { parse, parseAllDocuments } from 'yaml'

/**
 * Every override in `pnpm-workspace.yaml` is one something still needs (0284).
 *
 * An override gives a package a version it did not ask for, because the version it asks for has an
 * advisory and no release of it asks for a fixed one. That is a promise nobody made: the package was
 * never tested with it. So it is worth having for exactly as long as it is needed, and nothing says
 * when that ends — the parent's next release admits the fix, the override stays, and years later it
 * is what holds the package back.
 *
 * Asked of the manifests as they were published, which pnpm installs unchanged: an override is needed
 * while some package it reaches asks for a range that no version the override admits is in.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

interface Override {
  readonly key: string
  readonly parent?: { readonly name: string; readonly range: string }
  readonly name: string
  /** The versions asked for that the override replaces; every one when it names none. */
  readonly range: string
  readonly to: string
}

/** `name` and `name@range`, where a scope's own `@` is no separator. */
function named(selector: string): { name: string; range: string } {
  const at = selector.indexOf('@', 1)
  return at < 0 ? { name: selector, range: '*' } : { name: selector.slice(0, at), range: selector.slice(at + 1) }
}

function overrides(): Override[] {
  const { overrides: all = {} } = parse(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8')) as { overrides?: Record<string, string> }
  return Object.entries(all).map(([key, to]) => {
    const parts = key.split('>')
    if (parts.length > 2) throw new Error(`${key}: this reads a package, or one under another, and no deeper`)
    const own = named(parts.at(-1)!)
    return { key, to, ...own, ...(parts.length === 2 ? { parent: named(parts[0]!) } : {}) }
  })
}

interface Manifest {
  readonly name: string
  readonly version: string
  readonly dependencies?: Record<string, string>
  readonly optionalDependencies?: Record<string, string>
}

/**
 * The manifest of every package installed, each read once from the directory pnpm keeps it in. Which
 * package an entry of the store is for is read from what lies in it and not from its name, which pnpm
 * shortens where a path would be too long: the package itself is a directory there, and everything
 * it depends on a link. Only what the lockfile holds, because pnpm keeps a package for days after
 * the last thing that asked for it moved on, and the old one would go on needing its override here
 * and nowhere else.
 */
function installed(): Manifest[] {
  const store = join(root, 'node_modules', '.pnpm')
  // pnpm writes its own installation as a document before the project's.
  const lock = parseAllDocuments(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'))
    .at(-1)
    ?.toJS() as { packages: Record<string, unknown> }
  const held = new Set(Object.keys(lock.packages))
  const own = (directory: string): string[] =>
    readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => (entry.name.startsWith('@') ? own(join(directory, entry.name)) : [join(directory, entry.name)]))
  return readdirSync(store)
    .map((entry) => join(store, entry, 'node_modules'))
    .filter((directory) => directory !== join(store, 'node_modules', 'node_modules') && existsSync(directory))
    .flatMap(own)
    .map((directory) => join(directory, 'package.json'))
    .filter(existsSync)
    .map((file) => JSON.parse(readFileSync(file, 'utf8')) as Manifest)
    .filter(({ name, version }) => held.has(`${name}@${version}`))
}

/** What each package the override reaches asks for, where the override admits nothing of it. */
function neededBy({ parent, name, range, to }: Override, packages: readonly Manifest[]): string[] {
  return packages
    .filter((each) => parent === undefined || (each.name === parent.name && semver.satisfies(each.version, parent.range)))
    .flatMap((each) => {
      const asked = each.dependencies?.[name] ?? each.optionalDependencies?.[name]
      if (asked === undefined || semver.validRange(asked) === null) return []
      return semver.intersects(asked, range) && !semver.intersects(asked, to) ? [`${each.name}@${each.version} asks for ${name} ${asked}`] : []
    })
}

describe('an override in the workspace', () => {
  const packages = installed()

  test('is asked of the packages installed, which are there to ask', () => {
    // A guard on the guard: a store in another place would leave nothing to ask, and every override
    // would be called unneeded, or, asked the other way round, needed.
    expect(packages.length).toBeGreaterThan(500)
  })

  test('is still needed by a package it reaches', () => {
    expect(
      overrides()
        .filter((override) => neededBy(override, packages).length === 0)
        .map(({ key }) => key),
      'every package this reaches admits the fix by itself now: take it out and run pnpm install',
    ).toEqual([])
  })

  test('says which package or which versions it is about, so that it moves nothing else', () => {
    // `dompurify: ^3.5.2` alone would give that version to a package that asks for 4, silently.
    expect(
      overrides()
        .filter(({ parent, range }) => parent === undefined && range === '*')
        .map(({ key }) => key),
    ).toEqual([])
  })
})

describe('a library that must be one', () => {
  test('is in the lockfile once, since two copies do not know each other’s objects', () => {
    // ProseMirror tells its own steps and decorations by `instanceof`. An update moved
    // `@tiptap/pm` to a newer view and transform and left the rest of ProseMirror on the old ones: both
    // editors were bundled with two, every suite passed, and a plugin's decoration mapped through the
    // other copy's steps threw. React and Angular keep their state in a module the same way.
    const lock = parseAllDocuments(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'))
      .at(-1)
      ?.toJS() as { packages: Record<string, unknown> }
    const versions = new Map<string, string[]>()
    for (const key of Object.keys(lock.packages)) {
      const { name, range: version } = named(key)
      if (!/^(?:prosemirror-|@tiptap\/|react$|react-dom$|@angular\/(?:core|common|forms|cdk)$)/.test(name)) continue
      versions.set(name, [...(versions.get(name) ?? []), version])
    }

    expect([...versions.keys()]).toEqual(expect.arrayContaining(['prosemirror-view', 'prosemirror-transform', '@tiptap/pm', 'react', '@angular/core']))
    expect([...versions].filter(([, found]) => found.length > 1)).toEqual([])
  })
})
