import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * Every part a builder draws is dressed by the workbench.
 *
 * Asked: the playground's prompt pane "is really ugly". Measured, it was a textarea at the
 * browser's default size in the browser's default monospace, pale grey on a dark bench,
 * beside a grey native button — because nothing styled it. `workbench.css` dressed the
 * tree, the palettes and the inspector it was written for, and the parts that arrived after
 * it — describing a change in words, the scenarios, blocks, translations, a datagrid's
 * columns, a group inside a condition — had no rule anywhere except the admin's own
 * stylesheet, which dressed the translations for the admin and nobody else.
 *
 * Derived from the two builders' sources, so a part either one gains is in this list the
 * day it is written, and fails here until the workbench says how it looks.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

/** `source` with every span from `open` to the next `close` taken out. */
function without(source: string, open: string, close: string): string {
  let kept = ''
  let at = 0
  for (;;) {
    const start = source.indexOf(open, at)
    if (start < 0) return kept + source.slice(at)
    kept += source.slice(at, start)
    const end = source.indexOf(close, start + open.length)
    if (end < 0) return kept
    at = end + close.length
  }
}

/**
 * Comments out, in every syntax a builder source holds: a part named in prose is not drawn.
 *
 * Scanned rather than replaced by a regular expression, which CodeQL reads as an HTML
 * sanitiser that a nested comment can defeat. This is reading source, not cleaning markup
 * for a browser, and a scan says so without a loop to placate the query.
 */
const code = (source: string): string => without(without(source, '<!--', '-->'), '/*', '*/').replace(/^\s*\/\/.*$/gm, '')

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sources(path)
    if (!/\.tsx?$/.test(entry.name) || /\.(test|spec)\.tsx?$/.test(entry.name)) return []
    return [readFileSync(path, 'utf8')]
  })
}

/**
 * The parts a builder emits, in the spellings it uses: the literal attribute, and
 * Angular's bound one, whose expression names the part in quotes —
 * `[attr.data-formancy-part]="enabled() ? 'arrange-surface' : null"`. And either handed to a
 * component that draws it, `part="add-palette"` or `[part]="'builder-keys'"`: the two legends went
 * out of this list the day they became one component, and nothing said so.
 */
function emitted(): string[] {
  const parts = new Set<string>()
  for (const pkg of ['builder-react', 'builder-angular']) {
    for (const source of sources(join(repo, 'packages', pkg, 'src')).map(code)) {
      for (const [, part] of source.matchAll(/(?:data-formancy-|\s)part="([a-z-]+)"/g)) parts.add(part!)
      for (const [, bound] of source.matchAll(/\[(?:attr\.data-formancy-)?part\]="([^"]*)"/g)) {
        for (const [, part] of bound!.matchAll(/'([a-z-]+)'/g)) parts.add(part!)
      }
    }
  }
  return [...parts].sort()
}

/** The parts a rule in the workbench selects, by any attribute operator and either quote. */
function dressed(): Set<string> {
  const css = code(readFileSync(join(repo, 'packages', 'themes', 'workbench.css'), 'utf8'))
  return new Set([...css.matchAll(/data-formancy-part\s*[~|^$*]?=\s*['"]([a-z-]+)['"]/g)].map(([, part]) => part!))
}

describe('the workbench', () => {
  test('is reading the builders at all', () => {
    // A walk that found nothing would pass the case below with an empty list.
    expect(emitted()).toEqual(expect.arrayContaining(['builder-tree', 'property-panel', 'prompt-pane']))
  })

  test('dresses every part either builder draws', () => {
    const missing = emitted().filter((part) => !dressed().has(part))
    expect(missing).toEqual([])
  })

  test('dresses the panes outside the admin’s with one list of parts, and with no weight', () => {
    /*
     * Four rules — a button at rest, under the pointer and disabled, and the ring on anything in
     * the part with the keyboard on it — each naming the same parts. Written out four times because
     * CSS cannot name a selector list once, so a part added to three of them is dressed at rest and
     * never answers the pointer, which a review of the diff does not show. And each wholly under
     * :where(), state and all: with the button's state outside it the ring outweighed the admin's
     * own `:focus-visible` on the logic panel's fields, and the hover and ring were drawn over
     * the Angular starter's Material buttons. What the browser makes of that weight is read by
     * `scripts/builder-buttons-browser-test.mjs`; this holds the shape that gives it.
     */
    const css = code(readFileSync(join(repo, 'packages', 'themes', 'workbench.css'), 'utf8'))
    const rules = [...css.matchAll(/:where\(\s*((?:\[data-formancy-part='[a-z-]+'\],?\s*)+)\)\s*:where\(([^{}]*)\)\s*\{/g)]

    expect(rules.map(([, , state]) => state!.trim())).toEqual([
      'button',
      'button:hover:not(:disabled)',
      'button:disabled',
      ':is(button, input, select, textarea):focus-visible',
    ])
    const lists = rules.map(([, list]) => [...list!.matchAll(/'([a-z-]+)'/g)].map(([, part]) => part!).sort())
    for (const list of lists.slice(1)) expect(list).toEqual(lists[0])
  })

  test('and the themes README names every token an application sets, and no other', () => {
    // How an application changes the builders' look is the tokens, so a token the README
    // leaves out is one nobody knows to set — `--wb-caution` arrived with this test.
    const css = code(readFileSync(join(repo, 'packages', 'themes', 'workbench.css'), 'utf8'))
    const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    // And one read with something to fall back on, which is a token all the same.
    const declared = [...new Set([...root.matchAll(/(--wb-[a-z-]+)\s*:/g), ...css.matchAll(/var\((--wb-[a-z-]+),/g)].map(([, token]) => token!))].sort()
    const readme = readFileSync(join(repo, 'packages', 'themes', 'README.md'), 'utf8')
    // Up to the next heading, not to a named one: the room's section, which follows, names
    // the same tokens, and a token dropped here would pass on the strength of it.
    const start = readme.indexOf('## The builders')
    const section = readme.slice(start, readme.indexOf('\n## ', start + 1))
    const named = [...new Set([...section.matchAll(/`(--wb-[a-z-]+)`/g)].map(([, token]) => token!))].sort()

    expect(declared.length).toBeGreaterThan(5)
    expect(named).toEqual(declared)
  })

  test('an application that sets the signal says what is written on it, and the builders write in that', () => {
    // White by default, and unreadable on a signal light enough for a dark ground, which is what
    // the playground had until it took the room's. How well one reads on the other is measured for the room and the workbench
    // in `room.test.ts`; the Angular starter takes its own from variables a stylesheet does not hold.
    const styles = (directory: string): string[] =>
      readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name)
        if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : styles(path)
        return entry.name.endsWith('.css') ? [path] : []
      })
    const setting = [...styles(join(repo, 'apps')), join(repo, 'packages', 'themes', 'room.css')].filter((path) =>
      /--wb-signal\s*:/.test(code(readFileSync(path, 'utf8'))),
    )
    // The room, for the site, the admin and the playground, and the starter.
    expect(setting.length).toBeGreaterThan(1)
    for (const token of ['--wb-on-signal', '--wb-field-edge']) {
      expect(
        setting.filter((path) => !new RegExp(`${token}\\s*:`).test(code(readFileSync(path, 'utf8')))),
        token,
      ).toEqual([])
    }

    // The token was read by a class of the admin's alone, and the builders' own buttons wrote in the colour of a surface.
    const css = code(readFileSync(join(repo, 'packages', 'themes', 'workbench.css'), 'utf8'))
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body! }))
    const onSignal = rules.filter(({ body }) => /background:\s*var\(--wb-signal\)/.test(body) && /(?:^|[\s;])color:/.test(body))
    // On an element of its own a host may set the colours this is made of, and made on the root it was not of those.
    expect(/:root\s*\{[^}]*--wb-chosen\s*:/.test(css)).toBe(false)
    // A box to type in is bounded by the line that can be seen, and not by the one that parts things.
    const boxes = rules.filter(
      ({ selector, body }) => /\b(?:input|select|textarea)\b/.test(selector) && /border:[^;]*var\(--wb-(?:rule|field-edge)\)/.test(body),
    )
    expect(boxes.length).toBeGreaterThan(4)
    expect(boxes.filter(({ body }) => /border:[^;]*var\(--wb-rule\)/.test(body)).map(({ selector }) => selector)).toEqual([])

    expect(onSignal.length).toBeGreaterThan(3)
    expect(onSignal.filter(({ body }) => !/(?:^|[\s;])color:\s*var\(--wb-on-signal\)/.test(body)).map(({ selector }) => selector)).toEqual([])
  })

  test('and nothing in it, or in the admin, is written smaller than 13 pixels', () => {
    // A mark drawn beside a word is no word, and may be smaller.
    const small = ['packages/themes/workbench.css', 'apps/admin/src/admin.css'].flatMap((file) =>
      [...code(readFileSync(join(repo, file), 'utf8')).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selector]) => !selector!.includes('::before') && !selector!.includes('::after'))
        .flatMap(([, selector, body]) =>
          [...body!.matchAll(/font(?:-size)?:[^;]*?([\d.]+)(rem|px|em)\b/g)]
            .filter(([, size, unit]) => Number(size) * (unit === 'px' ? 1 : 16) < 13)
            .map(([declaration]) => `${file}: ${selector!.trim()} { ${declaration} }`),
        ),
    )
    expect(small).toEqual([])
  })
})
