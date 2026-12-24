import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * The admin's room, published once.
 *
 * A dark bench, glass, a violet and a teal were the `:root` block of
 * `apps/admin/src/admin.css`, and an application's stylesheet is in no package. So
 * formancy.ai-report and formancy.ai-data each copied the block into their own apps by
 * hand, and each wrote a test pinning its copies to the values admin.css had at one
 * commit — a pin that cannot see admin.css move. Now the block is
 * `@formancy/themes/room.css`, the admin imports it like anybody else, and these hold
 * what a copy could not: that it is a palette and nothing more, that it sets every colour
 * of the workbench published beside it, and that the admin keeps no second copy
 * ([0178](../../../docs/decisions/0178-the-rooms-palette-is-published.md)). It became a light one
 * under the same names ([0292](../../../docs/decisions/0292-the-room-is-light-and-has-one-accent.md)).
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

const read = (...path: string[]): string => readFileSync(join(repo, ...path), 'utf8')

/** A stylesheet with its comments gone, so a name in prose is not a declaration. */
const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, ' ')

/** Every rule as its selector and its body. A palette has no nesting, so one level is enough. */
const rules = (css: string): Array<{ selector: string; body: string }> =>
  [...withoutComments(css).matchAll(/([^{}]*)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector!.trim(),
    body: body!,
  }))

/** A rule body's declarations, by property, each value with its whitespace collapsed. */
const declarations = (body: string): Map<string, string> =>
  new Map([...body.matchAll(/([\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name!, value!.replace(/\s+/g, ' ').trim()]))

/** The declarations of a stylesheet's first `:root` rule. */
const root = (css: string): Map<string, string> => declarations(rules(css).find(({ selector }) => selector === ':root')?.body ?? '')

const room = (): Map<string, string> => root(read('packages', 'themes', 'room.css'))

/** The custom properties the room declares. */
const palette = (): string[] => [...room().keys()].filter((name) => name.startsWith('--'))

/** Every file under `directory` whose name passes `keep`, as a path from the repository. */
function filesUnder(directory: string, keep: (name: string) => boolean): string[] {
  return readdirSync(join(repo, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : filesUnder(path, keep)
    return keep(entry.name) ? [path] : []
  })
}

describe("the room's palette", () => {
  test('is a palette: custom properties on :root, the scheme they are drawn for, and nothing else', () => {
    /*
     * Every page that wears the room imports this, pages that put a white sheet in it —
     * the admin's translation preview — among them. A rule for an element, a face loaded or
     * a media query here would change those pages beyond their colours, and nobody
     * importing a palette looks for that. `color-scheme` stays with the colours because it is a fact about
     * them: native controls and scrollbars are drawn for the ground they stand on only if the page
     * says which it is, and a copy that kept the colours and dropped it would not.
     */
    const css = read('packages', 'themes', 'room.css')

    expect(rules(css).map(({ selector }) => selector)).toEqual([':root'])
    expect(withoutComments(css), 'an at-rule: an @import, an @font-face or a query').not.toContain('@')
    expect([...room().keys()].filter((name) => !name.startsWith('--') && name !== 'color-scheme')).toEqual([])
    // A guard on the guard: the cases here are about absence, and a parse that read no
    // declaration would satisfy every one of them.
    expect(palette()).toEqual(expect.arrayContaining(['--ground', '--text', '--client', '--server', '--wb-signal']))
  })

  test('holds every value it publishes, so none moves without the changelog saying so', () => {
    /*
     * The room was published so that Formancy Report and Formancy Data import it rather
     * than copy it, and an importer takes a value with the next release it installs, not
     * by reading it here. A grey lightened in this file is then a change on their pages
     * that nobody there made, and the changelog is the only place they would learn of it
     * (0178). Nothing can read whether that line was written; this makes moving a value,
     * or adding or dropping a name, an edit to the map below as well, and its failure
     * says what the edit owes. Compared as written, whitespace collapsed, so a value
     * rewritten in another notation counts as moved: a pin that equated colours could
     * equate the wrong two.
     */
    expect(
      Object.fromEntries(room()),
      'A value in packages/themes/room.css moved, or a name came or went. That is a visible change ' +
        'for every importer, Formancy Report and Formancy Data among them, who get it with their ' +
        'next release of @formancy/themes: say so under Unreleased in CHANGELOG.md, then pin the ' +
        'new map here (0178).',
    ).toEqual({
      '--ground': '#e9e8f1',
      '--glass': '#fff',
      '--text': '#1c1929',
      '--muted': '#5f5b72',
      '--edge': '#dcd9e6',
      '--edge-strong': '#837d9a',
      '--client': '#5a43d6',
      '--on-client': '#fff',
      '--chosen': '#efecfc',
      '--server': '#0b6470',
      '--invalid': '#b3202a',
      '--ok': '#1d6b45',
      '--warn': '#8a4b00',
      '--display': "'Archivo', 'Archivo Variable', 'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif",
      '--wb-ink': 'var(--text)',
      '--wb-bench': 'var(--ground)',
      '--wb-panel': '#f7f6fb',
      '--wb-surface': '#fff',
      '--wb-rule': '#cbc6da',
      '--wb-muted': 'var(--muted)',
      '--wb-signal': 'var(--client)',
      '--wb-on-signal': 'var(--on-client)',
      '--wb-chosen': 'var(--chosen)',
      '--wb-field-edge': 'var(--edge-strong)',
      '--wb-derived': 'var(--server)',
      '--wb-invalid': 'var(--invalid)',
      '--wb-ok': 'var(--ok)',
      '--wb-caution': 'var(--warn)',
      'color-scheme': 'light',
    })
  })

  test("sets every colour the workbench declares, and only the workbench's", () => {
    /*
     * The builder's panes take their colours from the workbench's `--wb-*` and from
     * nothing else (0143). A colour the workbench declares and the room leaves unset is
     * drawn in the workbench's own default, which moves without the room, as
     * `--wb-caution` would have — and a `--wb-*` the workbench does not declare
     * recolours nothing, a typo that reads as a setting. The workbench's faces are left
     * as it sets them, and are told apart by their value, a stack ending in a generic
     * family, rather than by a list of names.
     */
    const css = read('packages', 'themes', 'workbench.css')
    // Declared, or read with something to fall back on: --wb-chosen is made of two others where nobody sets it.
    const workbench = new Map([...root(css), ...[...withoutComments(css).matchAll(/var\((--wb-[\w-]+),/g)].map(([, name]) => [name!, 'a fallback'] as const)])
    const face = (value: string): boolean => /\b(?:sans-serif|serif|monospace|system-ui)\s*$/.test(value)
    const colours = [...workbench].filter(([name, value]) => name.startsWith('--wb-') && !face(value)).map(([name]) => name)
    const set = palette().filter((name) => name.startsWith('--wb-'))

    expect(colours.length).toBeGreaterThan(5)
    expect({
      unset: colours.filter((name) => !set.includes(name)),
      unknown: set.filter((name) => !workbench.has(name)),
    }).toEqual({ unset: [], unknown: [] })
  })

  /*
   * Worked out from the values, so a grey lightened by eye is measured here before anybody has to
   * squint at it. 4.5 is WCAG 1.4.3 for text of any size, and 3 is 1.4.11 for the line that says
   * where a box to type in is. Every name is told by what it is for, below, and one that is not
   * told fails, so that a colour that arrives is asked about too.
   */
  const TEXT = [
    '--text',
    '--muted',
    '--client',
    '--server',
    '--invalid',
    '--ok',
    '--warn',
    '--wb-ink',
    '--wb-muted',
    '--wb-signal',
    '--wb-derived',
    '--wb-invalid',
    '--wb-ok',
    '--wb-caution',
  ]
  const GROUND = ['--ground', '--glass', '--chosen', '--wb-bench', '--wb-panel', '--wb-surface', '--wb-chosen']
  const EDGE = ['--edge-strong', '--wb-field-edge']
  const ON = { '--on-client': '--client', '--wb-on-signal': '--wb-signal' }
  /** A line between things, which nobody has to see to use the page, and what is no colour. */
  const NEITHER = ['--edge', '--wb-rule', '--display', '--wb-sans', '--wb-mono']

  test.each([
    ['the room', (): Map<string, string> => room()],
    ['the workbench as it comes', (): Map<string, string> => root(read('packages', 'themes', 'workbench.css'))],
  ])('%s can be read: every text on every ground, and the line round a control', (_what, read_) => {
    const colours = read_()
    const value = (name: string): string => {
      const said = colours.get(name) ?? ''
      const inner = /^var\((--[\w-]+)\)$/.exec(said)?.[1]
      return inner === undefined ? said : value(inner)
    }
    const light = (name: string): number => {
      const hex = value(name)
      // A colour with an alpha, or in another notation, depends on what is under it and is not told by its digits.
      if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) throw new Error(`${name} is ${hex}, which this cannot measure`)
      const digits = hex.length === 4 ? [...hex.slice(1)].map((digit) => digit + digit) : (hex.slice(1).match(/../g) ?? [])
      const [r, g, b] = digits.map((pair) => parseInt(pair, 16) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const contrast = (one: string, other: string): number => {
      const [high, low] = [light(one), light(other)].sort((a, b) => b - a)
      return (high! + 0.05) / (low! + 0.05)
    }
    const here = (names: string[]): string[] => names.filter((name) => colours.has(name))
    const short = (names: string[], grounds: string[], least: number): string[] =>
      here(names).flatMap((name) =>
        here(grounds)
          .filter((ground) => contrast(name, ground) < least)
          .map((ground) => `${name} on ${ground}: ${contrast(name, ground).toFixed(2)}`),
      )

    expect(
      [...colours.keys()].filter((name) => name.startsWith('--') && ![...TEXT, ...GROUND, ...EDGE, ...NEITHER, ...Object.keys(ON)].includes(name)),
    ).toEqual([])
    expect(here(TEXT).length).toBeGreaterThan(5)
    expect(short(TEXT, GROUND, 4.5)).toEqual([])
    expect(short(EDGE, GROUND, 3)).toEqual([])
    expect(Object.entries(ON).flatMap(([name, ground]) => short([name], [ground], 4.5))).toEqual([])
  })

  test('is what the workbench is by default, for a host that imports no room', () => {
    const colours = room()
    const value = (name: string): string => {
      const said = colours.get(name) ?? ''
      const inner = /^var\((--[\w-]+)\)$/.exec(said)?.[1]
      return inner === undefined ? said : value(inner)
    }
    const defaults = [...root(read('packages', 'themes', 'workbench.css'))].filter(([name]) => !['--wb-sans', '--wb-mono'].includes(name))
    expect(defaults.length).toBeGreaterThan(8)
    expect(Object.fromEntries(defaults)).toEqual(Object.fromEntries(defaults.map(([name]) => [name, value(name)])))
  })

  test('is declared nowhere in the admin again', () => {
    /*
     * The failure this exists to end, one repository in: a colour moved in the admin's
     * own stylesheet — a grey lightened for a contrast finding — and the room the admin
     * wears no longer the room the package publishes, with every other importer still on
     * the old one. The admin sets none of the palette's names itself, in any rule.
     */
    const palettes = palette()
    const again = filesUnder('apps/admin/src', (name) => name.endsWith('.css')).flatMap((path) =>
      rules(read(path)).flatMap(({ selector, body }) =>
        [...declarations(body).keys()].filter((name) => palettes.includes(name)).map((name) => `${path}: ${selector} sets ${name}`),
      ),
    )

    expect(again).toEqual([])
  })

  test('is imported after the workbench, wherever both are', () => {
    /*
     * Both say `:root`, so whichever comes later wins, and the room's `--wb-*` are only
     * a recolouring when they come after the workbench's defaults. Imported first, the
     * admin's panes keep the workbench's colours whatever the room says — and jsdom
     * applies no stylesheet, so no other test here would say so.
     */
    const imported = (source: string, file: string): number => source.indexOf(`'@formancy/themes/${file}'`)
    const importers = filesUnder('apps', (name) => /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name))
      .map((path) => ({ path, source: read(path) }))
      .filter(({ source }) => imported(source, 'room.css') >= 0)

    expect(importers.map(({ path }) => path)).toContain('apps/admin/src/app.tsx')
    expect(importers.filter(({ source }) => imported(source, 'workbench.css') > imported(source, 'room.css')).map(({ path }) => path)).toEqual([])
  })

  test('is what the admin tells the browser to paint around the page', () => {
    // A phone's bar and an installed page's frame take their colour from the document and from no
    // stylesheet, so a room that changes leaves the old one round it, and nothing that reads CSS sees it.
    const [, painted] = /^\s*<meta name="theme-color" content="([^"]+)" \/>$/m.exec(read('apps', 'admin', 'index.html')) ?? []
    expect(painted).toBe(room().get('--ground'))
  })

  test('is named in the themes README, every variable and no other', () => {
    // The names are what an importer writes `var()` around, so they are the package's
    // API: one the README leaves out is one nobody knows they may read.
    const readme = read('packages', 'themes', 'README.md')
    const start = readme.indexOf('## The room')
    const section = readme.slice(start, readme.indexOf('\n## ', start + 1))
    const named = [...new Set([...section.matchAll(/`(--[\w-]+)`/g)].map(([, name]) => name!))].sort()

    expect(start).toBeGreaterThanOrEqual(0)
    expect(named).toEqual(palette().sort())
  })
})
