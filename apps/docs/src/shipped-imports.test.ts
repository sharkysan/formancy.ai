import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, test } from 'vitest'

/**
 * A published package's shipped source imports a package only if it depends on it at runtime.
 *
 * **The defect this exists for.** `@formancy/mcp` takes `@formancy/server` as a devDependency, to run
 * its tools against a real one ([0264](../../../docs/decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).
 * One `import { SCHEMA_HASH_HEADER } from '@formancy/server'` in its `tools.ts` then type-checked,
 * passed every guard in this directory, and built: tsdown bundles a package that is not a dependency,
 * so the server and what it imports went into MCP's `dist`, and nothing reads the `dist`. The isolated
 * linker refuses an import a package does not declare at all; a devDependency is declared, so it
 * resolves, and nothing asked which kind it is.
 *
 * So the source is read, not the build, since a bundled package leaves no import in the output to
 * find. Every package that a published package's shipped source names must be in its `dependencies`,
 * `peerDependencies` or `optionalDependencies`. This is the guard for every published package. MCP's
 * build refuses the same import as well (its `tsdown.config.ts`), which no other package's does.
 *
 * **Every package, not only formancy's own.** The same devDependency is wrong in another way where
 * the build leaves the import in place. `@formancy/angular` from `0.2.0`, and `@formancy/builder-angular`
 * from its first release, `0.3.0`, through `0.15.0`, imported `@angular/common` from shipped source
 * while their manifests named it only as a devDependency, and ng-packagr, which leaves a package's
 * imports in place, wrote manifests for npm that did not name it at all: a consumer's install was
 * never told the package needs it. The guard first written read `@formancy/*` names alone, and passed
 * both packages. A Node built-in imported as `node:` is no package. A bare built-in name is one: in
 * a browser package `events`, `buffer` or `util` is npm's polyfill, which the manifest must declare,
 * and a package for Node writes `node:`, as every shipped import of a built-in here does. A subpath
 * names its package, with the scope part of the name: `@angular/core/testing` is `@angular/core`,
 * `rxjs/operators` is `rxjs`.
 *
 * **Every import form, by TypeScript's own scanner.** `ts.preProcessFile` reads `import … from`, a
 * side-effect `import '…'`, `export … from`, `import type`, `import x = require(…)` and a dynamic
 * `import(…)`, and skips strings and comments. A pattern written here would know the spelling its
 * author expected, the failure `published-packages.test.ts` records seven times. A type-only import
 * counts: the declarations a package publishes can keep it, and a consumer type-checking them needs it.
 *
 * **Shipped means reached from an entry the build is given**, through relative imports: tsdown's
 * `entry`, ng-packagr's `entryFile`, and a manifest's `exports` or `bin` naming a source file itself,
 * and with a JavaScript file the declarations written beside it, which the declaration build reads in
 * its place: the spec's generated validator has one, importing `ajv`. That leaves out tests, the setup
 * files a test runner loads, and the renderers' conformance drivers, which import
 * `@formancy/conformance`, a devDependency, and which only conformance tests import. A package whose
 * entries cannot be read is refused rather than passed.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

const SOURCE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs|vue)$/

/** What of a file is a module: all of it, or the scripts of a `.vue` file, whose template imports nothing by itself. */
function moduleTextOf(name: string, text: string): string {
  if (!name.endsWith('.vue')) return text
  return [...text.matchAll(/^<script\b[^>]*>\n(.*?)^<\/script>/gms)].map(([, script]) => script).join('\n')
}

/** Every module specifier `text` names, in every import form, comments and strings excluded. */
function specifiersOf(text: string): string[] {
  return ts.preProcessFile(text, true, true).importedFiles.map(({ fileName }) => fileName)
}

/**
 * The package a module specifier names, or `undefined` for a file of the package's own or a `node:`
 * built-in. A scoped name is two segments and any other one: `@formancy/core/authoring` names
 * `@formancy/core`, and `rxjs/operators` names `rxjs`. A bare `events` names a package, since that is
 * what a browser's bundler takes it for.
 */
function packageNamedBy(specifier: string): string | undefined {
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('node:')) return undefined
  return specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/')
}

/** Where a relative specifier lands among `files`, as TypeScript's NodeNext resolution finds it. */
function resolveRelative(from: string, specifier: string, files: ReadonlySet<string>): string | undefined {
  const target = posix.normalize(posix.join(posix.dirname(from), specifier))
  const stem = target.replace(/\.[cm]?js$/, '')
  const candidates = [target, ...['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs'].map((extension) => stem + extension), `${stem}/index.ts`, `${stem}/index.tsx`]
  return candidates.find((candidate) => files.has(candidate))
}

/**
 * Of `sources` (path → text, paths with `/`), the files reached from `entries` through relative imports.
 * A JavaScript file brings the declarations written beside it, `v.d.ts` for `v.js`, which the declaration
 * build reads in its place. A declaration file no import reaches, an ambient one for tests, is not read.
 */
function reached(entries: readonly string[], sources: ReadonlyMap<string, string>): Set<string> {
  const files = new Set(sources.keys())
  const seen = new Set<string>()
  const pending = [...entries]
  while (pending.length > 0) {
    const file = pending.pop()!
    if (seen.has(file)) continue
    if (!files.has(file)) throw new Error(`${file} is an entry and no source file`)
    seen.add(file)
    const declarations = file.replace(/\.([cm]?)js$/, '.d.$1ts')
    if (declarations !== file && files.has(declarations)) pending.push(declarations)
    for (const specifier of specifiersOf(sources.get(file)!)) {
      if (!specifier.startsWith('.')) continue
      const target = resolveRelative(file, specifier, files)
      // Not skipped: whatever lies past a hop the reader cannot follow would ship unread.
      if (target === undefined)
        throw new Error(`${file} imports '${specifier}', which is none of the package's source files: teach this reader where it resolves`)
      pending.push(target)
    }
  }
  return seen
}

interface Manifest {
  name?: string
  private?: boolean
  exports?: unknown
  bin?: string | Record<string, string>
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

const relativeToRepo = (full: string): string => full.slice(repo.length + 1).replaceAll('\\', '/')

/** Every source file of the package at `directory`, outside its dependencies and output, and its text. */
function sourcesUnder(directory: string): Map<string, string> {
  const found = new Map<string, string>()
  const walk = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const full = join(at, entry.name)
      if (entry.isDirectory()) {
        if (!['node_modules', 'dist', 'coverage', 'out-tsc'].includes(entry.name) && !entry.name.startsWith('.')) walk(full)
      } else if (SOURCE.test(entry.name)) {
        found.set(relativeToRepo(full), moduleTextOf(entry.name, readFileSync(full, 'utf8')))
      }
    }
  }
  walk(directory)
  return found
}

/** The string literals of the `entry` array in a tsdown configuration, read from its syntax tree. */
function tsdownEntries(file: string, text = readFileSync(file, 'utf8')): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
  let entries: string[] | undefined
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === 'entry') {
      // One list per file, since a second build in the same file would otherwise go unread.
      if (entries !== undefined) throw new Error(`${file} names more than one entry, which this reader cannot follow`)
      if (!ts.isArrayLiteralExpression(node.initializer) || !node.initializer.elements.every(ts.isStringLiteral)) {
        throw new Error(`${file}: an entry that is not a list of strings, which this reader cannot follow`)
      }
      entries = node.initializer.elements.map((element) => (element as ts.StringLiteral).text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  if (entries === undefined) throw new Error(`${file} names no entry`)
  return entries
}

/** The source files a package's build starts from, paths from the repository root. */
function entriesOf(dir: string, manifest: Manifest, sources: ReadonlyMap<string, string>): string[] {
  const root = join(repo, dir)
  const found: string[] = []
  const tsdown = join(root, 'tsdown.config.ts')
  if (existsSync(tsdown)) found.push(...tsdownEntries(tsdown).map((entry) => posix.join(dir, entry)))
  const ngPackages: string[] = []
  const findNg = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      if (entry.isDirectory() && !['node_modules', 'dist'].includes(entry.name) && !entry.name.startsWith('.')) findNg(join(at, entry.name))
      else if (entry.name === 'ng-package.json') ngPackages.push(join(at, entry.name))
    }
  }
  findNg(root)
  for (const ngPackage of ngPackages) {
    const entryFile = (JSON.parse(readFileSync(ngPackage, 'utf8')) as { lib?: { entryFile?: string } }).lib?.entryFile
    if (entryFile === undefined) throw new Error(`${ngPackage} names no lib.entryFile`)
    found.push(posix.join(relativeToRepo(dirname(ngPackage)), entryFile))
  }
  // A manifest pointing at a source file ships that file as it is, as `@formancy/code-style` does.
  const targets = [JSON.stringify(manifest.exports ?? {}), JSON.stringify(manifest.bin ?? {})].join(' ')
  for (const [, target] of targets.matchAll(/"\.\/([^"]+)"/g)) {
    const file = posix.join(dir, target!)
    if (sources.has(file)) found.push(file)
  }
  return found
}

/** Each published package with source: its directory, manifest, sources and the files its build ships. */
function publishedPackages(): Array<{ dir: string; manifest: Manifest & { name: string }; sources: Map<string, string>; ships: Set<string> }> {
  return readdirSync(join(repo, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(repo, 'packages', entry.name, 'package.json')))
    .flatMap((entry) => {
      const dir = `packages/${entry.name}`
      const manifest = JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8')) as Manifest
      if (manifest.private === true || manifest.name === undefined) return []
      const sources = sourcesUnder(join(repo, dir))
      if (sources.size === 0) return []
      const entries = entriesOf(dir, manifest, sources)
      if (entries.length === 0) throw new Error(`${manifest.name} has source and no entry this reader can find: teach it the package's build`)
      return [{ dir, manifest: { ...manifest, name: manifest.name }, sources, ships: reached(entries, sources) }]
    })
}

/**
 * The packages, read once for the file: walking every package's sources takes long enough under
 * coverage that doing it per test ran close to the test timeout.
 */
let readOnce: ReturnType<typeof publishedPackages> | undefined
const thePublishedPackages = (): ReturnType<typeof publishedPackages> => (readOnce ??= publishedPackages())

/** A sentence for each package a published package's shipped source imports without depending on it at runtime. */
function strayImports(packages: ReturnType<typeof publishedPackages>): string[] {
  return packages.flatMap(({ manifest, sources, ships }) => {
    const runtime = new Set(Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies }))
    const development = new Set(Object.keys(manifest.devDependencies ?? {}))
    return [...ships].flatMap((file) =>
      [...new Set(specifiersOf(sources.get(file)!).map(packageNamedBy))]
        .filter((name): name is string => name !== undefined && name !== manifest.name && !runtime.has(name))
        .map(
          (name) =>
            `${file} imports ${name}, which ${manifest.name} ${development.has(name) ? 'has only as a devDependency, so its build carries it inside or a consumer is never told it needs it' : 'does not declare'}`,
        ),
    )
  })
}

describe('what a published package’s shipped source imports', () => {
  test('reads every import form, and nothing in a string or a comment', () => {
    // The failure this repository has recorded seven times: a guard knowing one spelling of a thing
    // that has several. A side-effect import or a dynamic one bundles a package as surely as a named one.
    const text = [
      "import a from '@formancy/a'",
      "import '@formancy/b/theme.css'",
      "export { c } from '@formancy/c'",
      "export * from '@formancy/d'",
      "import type { E } from '@formancy/e'",
      "const f = await import('@formancy/f')",
      "import g = require('@formancy/g')",
      'const s = \'from "@formancy/in-a-string"\'',
      "// import z from '@formancy/in-a-comment'",
    ].join('\n')

    expect(specifiersOf(text)).toEqual(['@formancy/a', '@formancy/b/theme.css', '@formancy/c', '@formancy/d', '@formancy/e', '@formancy/f', '@formancy/g'])
  })

  test('names the package a specifier imports, its scope included, and no `node:` built-in', () => {
    // Two segments for every name, the rule this guard had while it read `@formancy/*` alone, takes
    // `ajv/dist/runtime/equal.js`, which the spec's generated validator imports, for a package `ajv/dist`
    // that no manifest declares, and fails one that is right; one segment takes `@angular/core/testing`
    // for `@angular`. A `node:` built-in taken for a package fails every file of the server that
    // imports one. A bare `events` or `fs` is a package's name: in a browser package it is npm's
    // polyfill, which a manifest must declare, and a Node package writes `node:`.
    const named = [
      '@angular/core/testing',
      '@formancy/core/authoring',
      '@angular/common',
      'rxjs/operators',
      'uqr',
      'uqr/x',
      'node:fs',
      'node:fs/promises',
      'node:test',
      'events',
      'fs/promises',
      './a.js',
      '../b.js',
    ]

    expect(named.map(packageNamedBy)).toEqual([
      '@angular/core',
      '@formancy/core',
      '@angular/common',
      'rxjs',
      'uqr',
      'uqr',
      undefined,
      undefined,
      undefined,
      'events',
      'fs',
      undefined,
      undefined,
    ])
  })

  test('reports every package shipped source imports and the manifest does not depend on, its own scope or not', () => {
    // The widening itself: the guard this replaced kept only `@formancy/*` names, and passed a
    // devDependency of any other name imported from shipped source, `@angular/common` among them. A
    // declared dependency, a peer, an optional one, the package itself and a `node:` built-in are not
    // reported; a test file's import is not shipped, so is not read. A bare `events` is a package: in a
    // browser it is npm's, and nothing here installs it.
    const sentence = (name: string, kind: string) => `p/src/index.ts imports ${name}, which @formancy/p ${kind}`
    const devDependency = 'has only as a devDependency, so its build carries it inside or a consumer is never told it needs it'
    const shipped = [
      "import { a } from 'tool/sub/deep.js'",
      "import type { B } from '@other/b/types'",
      "import '@formancy/dev-only'",
      "import 'undeclared'",
      "import '@formancy/core/authoring'",
      "import { signal } from '@angular/core'",
      "import 'optional-thing'",
      "import '@formancy/p/sub'",
      "import { readFile } from 'node:fs/promises'",
      "import { EventEmitter } from 'events'",
    ].join('\n')
    const p = {
      dir: 'packages/p',
      manifest: {
        name: '@formancy/p',
        dependencies: { '@formancy/core': 'workspace:*' },
        peerDependencies: { '@angular/core': '^22.0.0' },
        optionalDependencies: { 'optional-thing': '^1.0.0' },
        devDependencies: { tool: '^1.0.0', '@other/b': '^1.0.0', '@formancy/dev-only': 'workspace:*' },
      },
      sources: new Map([
        ['p/src/index.ts', shipped],
        ['p/src/index.test.ts', "import 'vitest'"],
      ]),
      ships: new Set(['p/src/index.ts']),
    }

    expect(strayImports([p])).toEqual([
      sentence('tool', devDependency),
      sentence('@other/b', devDependency),
      sentence('@formancy/dev-only', devDependency),
      sentence('undeclared', 'does not declare'),
      sentence('events', 'does not declare'),
    ])
  })

  test('follows an entry through every relative hop, and no further', () => {
    // Short of a hop, an import two files from the entry would ship unread; past the entries, a test's
    // helper importing a devDependency would be reported as shipped.
    const sources = new Map([
      ['p/src/index.ts', "export * from './shared.js'"],
      ['p/src/shared.ts', "import './deeper/index.js'"],
      ['p/src/deeper/index.ts', "import '@formancy/x'"],
      ['p/src/driver.ts', "import '@formancy/y'"],
      ['p/src/a.test.ts', "import './driver.js'\nimport './index.js'"],
    ])

    expect([...reached(['p/src/index.ts'], sources)].sort()).toEqual(['p/src/deeper/index.ts', 'p/src/index.ts', 'p/src/shared.ts'])
  })

  test('reads the script of a Vue component, and nothing its template says', () => {
    // A renderer of `.vue` files is reached through them alone: read as nothing, what the whole package imports would ship
    // unread, and read as text, a word in a template would be taken for an import.
    const component = [
      '<script setup lang="ts">',
      "import { h } from 'vue'",
      "import Other from './other.vue'",
      '</script>',
      '',
      '<template>',
      "  <p>import x from '@formancy/in-a-template'</p>",
      '</template>',
    ].join('\n')
    const sources = new Map([
      ['p/src/index.ts', "export { default as Form } from './form.vue'"],
      ['p/src/form.vue', moduleTextOf('form.vue', component)],
      ['p/src/other.vue', moduleTextOf('other.vue', component.replace("import Other from './other.vue'", ''))],
    ])

    expect(specifiersOf(sources.get('p/src/form.vue')!)).toEqual(['vue', './other.vue'])
    expect([...reached(['p/src/index.ts'], sources)].sort()).toEqual(['p/src/form.vue', 'p/src/index.ts', 'p/src/other.vue'])
  })

  test('reads the declarations written beside a JavaScript file it reaches, and what they import', () => {
    // The spec's generated validator is JavaScript with a hand-written `.d.ts` beside it, which the
    // declaration build reads in the JavaScript's place and which imports `ajv`: the walk took the
    // `.js` alone, so the `.d.ts`, and whatever only it imports, shipped unread.
    const sources = new Map([
      ['p/src/index.ts', "export * from './generated/v.js'"],
      ['p/src/generated/v.js', "import 'ajv/dist/runtime/equal.js'"],
      ['p/src/generated/v.d.ts', "import type { V } from 'ajv/dist/2020.js'\nimport type { T } from '../types.js'"],
      ['p/src/types.ts', 'export type T = 1'],
      ['p/src/other.d.ts', "declare module '*?raw'"],
    ])

    expect([...reached(['p/src/index.ts'], sources)].sort()).toEqual(['p/src/generated/v.d.ts', 'p/src/generated/v.js', 'p/src/index.ts', 'p/src/types.ts'])
  })

  test('refuses a relative import it cannot find, rather than stopping there', () => {
    // A hop the reader cannot follow is a file it does not read: everything past it would ship unread,
    // and the walk would report a clean package it never finished.
    const sources = new Map([['p/src/index.ts', "export * from './moved.js'"]])

    expect(() => reached(['p/src/index.ts'], sources)).toThrow("p/src/index.ts imports './moved.js'")
  })

  test('refuses a tsdown configuration naming more than one entry, rather than reading only the last', () => {
    // Two configurations in one file, each with its own `entry`: keeping one list would leave the other
    // build's sources out of the walk, and a stray import there would pass.
    const text = "export default defineConfig([{ entry: ['src/a.ts'] }, { entry: ['src/b.ts'] }])"

    expect(() => tsdownEntries('p/tsdown.config.ts', text)).toThrow('more than one entry')
  })

  test('is asking about the real packages, from the entries their builds are given', () => {
    // A guard on the guard: the assertion below is about absence, so a walk that found nothing would
    // pass it. Each kind of entry is named, so a reader that stopped finding one fails here.
    const packages = thePublishedPackages()
    const named = (name: string) => packages.find(({ manifest }) => manifest.name === name)!
    expect(packages.length).toBeGreaterThan(10)
    // tsdown's `entry`, two of them for a package with a command.
    expect(named('@formancy/mcp').ships).toContain('packages/mcp/src/main.ts')
    expect(named('@formancy/mcp').ships).toContain('packages/mcp/src/tools.ts')
    expect(named('@formancy/mcp').ships).not.toContain('packages/mcp/src/real-server.test.ts')
    // The renderer's driver, which imports a devDependency and which only tests import.
    const react = named('@formancy/react')
    expect([...react.ships].some((file) => specifiersOf(react.sources.get(file)!).includes('@formancy/core'))).toBe(true)
    expect(react.sources.has('packages/react/src/conformance-driver.tsx')).toBe(true)
    expect(react.ships).not.toContain('packages/react/src/conformance-driver.tsx')
    // ng-packagr's secondary entry, outside the package's own `src`.
    expect([...named('@formancy/angular').ships].some((file) => file.startsWith('packages/angular/material/src/'))).toBe(true)
    // A hand-written declaration file beside the JavaScript an import reaches.
    expect(named('@formancy/spec').ships).toContain('packages/spec/src/generated/document-validator.d.ts')
    // A manifest that ships a source file as it is.
    expect(named('@formancy/code-style').ships).toContain('packages/code-style/src/code-style.mjs')
    // A third party's import is judged on the real packages, not only formancy's: with its peer taken
    // back out, the Angular renderer is reported for `@angular/common`, the package a guard reading
    // `@formancy/*` alone passed undeclared, in its main entry and in `/material`.
    const angular = named('@formancy/angular')
    const peers = Object.fromEntries(Object.entries(angular.manifest.peerDependencies ?? {}).filter(([name]) => name !== '@angular/common'))
    const reported = strayImports([{ ...angular, manifest: { ...angular.manifest, peerDependencies: peers } }])
    const because = 'which @formancy/angular has only as a devDependency, so its build carries it inside or a consumer is never told it needs it'
    expect(reported).toContain(`packages/angular/src/form.ts imports @angular/common, ${because}`)
    expect(reported).toContain(`packages/angular/material/src/input-fields.ts imports @angular/common, ${because}`)
    expect(reported.every((line) => line.includes(' imports @angular/common, '))).toBe(true)
  })

  test('is a runtime dependency of the package, never only a devDependency', () => {
    // The defect: a devDependency imported from shipped source resolves, type-checks and is bundled.
    // `@formancy/server` imported by MCP's `tools.ts` built into 7.51 MB of MCP with every other
    // gate green, and `@formancy/server-core` into MCP's bundle past tsdown's `onlyBundle`. Where the
    // build leaves the import in place, it is left to a consumer's install that was never told of it:
    // `@angular/common` in both Angular packages, a devDependency of each until it was made a peer.
    expect(strayImports(thePublishedPackages())).toEqual([])
  })
})
