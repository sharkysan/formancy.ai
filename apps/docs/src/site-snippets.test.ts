import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, test } from 'vitest'
import { EDITOR, INSTALL } from '../../site/src/angular-snippets.js'
import { START, runs } from '../../site/src/start-snippets.js'

/**
 * The code the Angular page writes by hand, held to the packages it names; and the self-hosting
 * page's snippet for a deployment composing the server itself, held to what `@formancy/server`
 * exports and to starting the work the image runs beside its routes.
 *
 * An install command and a component snippet go stale silently: a package renamed or made
 * private, an export moved, and the page goes on showing code that fails for everybody who
 * copies it. Here rather than beside the page because the page's app has no Node types on
 * purpose ([0008](../../../docs/decisions/0008-layered-packages.md)), and this needs the
 * repository.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

/** Every package in the workspace, by name: its directory and whether it is published. */
const packages = new Map(
  readdirSync(join(repo, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      try {
        const manifest = JSON.parse(readFileSync(join(repo, 'packages', entry.name, 'package.json'), 'utf8')) as { name?: string; private?: boolean }
        return manifest.name === undefined ? [] : [[manifest.name, { dir: entry.name, published: manifest.private !== true }] as const]
      } catch {
        return []
      }
    }),
)

/**
 * The names a package's entry exports, read by the compiler rather than by a pattern: this
 * codebase writes no semicolons, so a pattern from `export` to a name runs across every
 * export block in the file and finds any name at all.
 */
function exportsOf(name: string): Set<string> {
  const found = packages.get(name)
  if (found === undefined) throw new Error(`No package called ${name} in the workspace.`)
  const file = join(repo, 'packages', found.dir, 'src', 'index.ts')
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
  const names = new Set<string>()
  for (const statement of source.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause !== undefined && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) names.add(element.name.text)
    }
  }
  return names
}

/** `import { A, B } from '@formancy/x'` in a snippet, as `[name, package]` pairs. */
function formancyImports(snippet: string): Array<[string, string]> {
  return [...snippet.matchAll(/import \{([^}]*)\} from '(@formancy\/[^']+)'/g)].flatMap(([, names, from]) =>
    (names ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name !== '')
      .map((name): [string, string] => [name, from ?? '']),
  )
}

describe('the Angular page’s snippets', () => {
  test('install only packages that exist and are published', () => {
    const named = INSTALL.split(/\s+/).filter((word) => word.startsWith('@formancy/'))

    expect(named.length).toBeGreaterThan(0)
    for (const name of named) expect(packages.get(name)?.published, name).toBe(true)
  })

  test('and import only what those packages export, from packages the command installs', () => {
    const imports = formancyImports(EDITOR)

    expect(imports.map(([name]) => name)).toContain('FormancyBuilder')
    for (const [name, from] of imports) {
      expect(INSTALL.split(/\s+/), `${from} is imported but not installed`).toContain(from)
      expect(exportsOf(from).has(name), `${from} does not export ${name}`).toBe(true)
    }
  })
})

describe('the start page’s snippets', () => {
  const manifest = (name: string) =>
    JSON.parse(readFileSync(join(repo, 'packages', packages.get(name)?.dir ?? '', 'package.json'), 'utf8')) as { peerDependencies: Record<string, string> }

  test.each(START)('for $framework install what the component imports, and import what is exported', ({ install, code }) => {
    // The first code somebody copies. A name that moved, or a package that is not on npm, and it fails for each of them.
    const installed = install.split(/\s+/).filter((word) => word.startsWith('@formancy/'))
    expect(installed).toHaveLength(4)
    for (const name of installed) expect(packages.get(name)?.published, name).toBe(true)

    const imports = [...formancyImports(code), ...formancyImports(code.replaceAll('import type {', 'import {'))]
    expect(imports.map(([name]) => name)).toEqual(expect.arrayContaining(['createFormEngine', 'FormancyForm', 'SubmitOutcome', 'FormSchema']))
    for (const [name, from] of imports) {
      expect(installed, `${from} is imported but not installed`).toContain(from)
      expect(exportsOf(from).has(name), `${from} does not export ${name}`).toBe(true)
    }
  })

  test.each([
    ['React', 'react'],
    ['Angular', '@angular/core'],
    ['Vue', 'vue'],
  ])('say from which version of %s on it runs, as the package does', (framework, peer) => {
    const named = START.find((snippet) => snippet.framework === framework)?.from.split(' ')[1] ?? ''
    expect(manifest(`@formancy/${framework.toLowerCase()}`).peerDependencies[peer]).toContain(`^${named}`)
  })

  test('start the server with the files the self-hosting guide names', () => {
    // Somebody without a checkout, whose `docker compose up` finds no file and then no settings.
    const page = readFileSync(join(repo, 'apps', 'docs', 'src', 'content', 'docs', 'start', 'self-hosting.md'), 'utf8')
    const addresses = runs('1.2.3').match(/https:\/\/\S+/g) ?? []
    expect(addresses).toHaveLength(2)
    for (const address of addresses) {
      expect(page).toContain(address)
      expect(() => readFileSync(join(repo, address.split('/main/')[1] ?? ''))).not.toThrow()
    }
    expect(runs('1.2.3')).toContain('FORMANCY_VERSION=v1.2.3 docker compose -f compose.published.yaml up -d')
    expect(page).toContain('docker compose -f compose.published.yaml up -d')
  })
})

describe("the self-hosting page's snippet for composing the server", () => {
  test('imports only what @formancy/server exports', () => {
    // The one place a deployment composing `createApp` is shown how to open the database, which the
    // other pages link to: an export renamed or dropped would leave it showing code that fails for
    // everybody who copies it, as the Angular page's would.
    const page = readFileSync(join(repo, 'apps', 'docs', 'src', 'content', 'docs', 'start', 'self-hosting.md'), 'utf8')
    const section = page.slice(page.indexOf('### Composing the server yourself'))
    const snippet = /```ts\n([\s\S]*?)```/.exec(section)?.[1] ?? ''
    const imports = formancyImports(snippet)

    expect(imports.map(([name]) => name)).toEqual(expect.arrayContaining(['createApp', 'openDatabase']))
    for (const [name, from] of imports) expect(exportsOf(from).has(name), `${from} does not export ${name}`).toBe(true)
  })

  test('starts the work the image runs beside its routes', () => {
    // `createApp` starts none of it. A snippet without `startBackgroundWork` composed a server that
    // queued every webhook delivery for ever and answered as though nothing were wrong.
    const page = readFileSync(join(repo, 'apps', 'docs', 'src', 'content', 'docs', 'start', 'self-hosting.md'), 'utf8')
    const section = page.slice(page.indexOf('### Composing the server yourself'))
    const snippet = /```ts\n([\s\S]*?)```/.exec(section)?.[1] ?? ''

    expect(formancyImports(snippet).map(([name]) => name)).toContain('startBackgroundWork')
    expect(snippet).toMatch(/startBackgroundWork\(database\.storage\b/)
  })
})
