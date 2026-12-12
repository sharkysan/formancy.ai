import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { createFormEngine, engineRefusal } from '@formancy/core'
import type { FieldDef, FormSchema } from '@formancy/spec'

/**
 * What `concepts/logic.md` says a dependency is, held to the engine: every rule the page says is
 * accepted or refused, and the cycle it quotes for a field reading its group whole. Each is taken
 * out of the page and built, so the page cannot go on offering an example the engine refuses,
 * promise a refusal the engine does not make, or quote a cycle the engine names otherwise.
 */
const here = dirname(fileURLToPath(import.meta.url))
const page = readFileSync(join(here, 'content', 'docs', 'concepts', 'logic.md'), 'utf8')

const CLOCK = { now: () => 0, today: () => '2026-11-22', random: () => 0.5 }

/** The page's paragraphs on what a dependency is, up to the one on what changed, on one line. */
function passage(): string {
  const from = page.indexOf('\nA dependency is a field')
  const to = page.indexOf('\nBefore 2026-11-22 a dependency', from)
  expect(from, 'the paragraphs on what a dependency is are gone from logic.md').toBeGreaterThan(-1)
  expect(to, 'the paragraph on what changed is gone from logic.md').toBeGreaterThan(from)
  return page.slice(from, to).replaceAll('\n', ' ')
}

/** The first match of `pattern` in the passage, its groups as written. */
function quoted(pattern: RegExp): string[] {
  const match = pattern.exec(passage())
  expect(match, `logic.md's passage no longer quotes ${String(pattern)}`).not.toBeNull()
  return match!.slice(1)
}

/**
 * Every field the page's examples name, where it puts them: a group of an address, a list inside an
 * order and the same list at the top level. A field the page names and this lacks makes its rule
 * read nothing, which the cases below would report as the page being wrong, so it is added here.
 */
const lines: FieldDef = {
  key: 'lines',
  type: 'repeater',
  fields: [
    { key: 'qty', type: 'number' },
    { key: 'count', type: 'number' },
  ],
}
const FIELDS: FieldDef[] = [
  {
    key: 'addr',
    type: 'group',
    fields: [
      { key: 'city', type: 'text' },
      { key: 'label', type: 'text' },
    ],
  },
  { key: 'order', type: 'group', fields: [{ key: 'note', type: 'text' }, lines] },
  lines,
]

const withRule = (target: string, cel: string): FormSchema => ({
  specVersion: '1',
  id: 'dependencies',
  title: 'Dependencies',
  model: { fields: FIELDS },
  logic: { rules: [{ target, kind: 'computed', cel }] },
})

describe('what logic.md says a dependency is', () => {
  test('every rule it says is accepted the engine opens, and every rule it says is refused it refuses', () => {
    // Inside a group a row may read its own list whole and at the top level it may not; a page that
    // said either the other way round would send an author to write a form that does not open, or
    // away from one that does.
    const claims = [...passage().matchAll(/`([\w.[\]]+)` computed as `([^`]+)` is (accepted|refused)/g)]
    expect(claims.length, 'logic.md names no rule as accepted or refused').toBeGreaterThan(3)
    expect(new Set(claims.map((claim) => claim[3])), 'logic.md names no rule of one kind').toEqual(new Set(['accepted', 'refused']))

    for (const [, target, cel, verdict] of claims) {
      const refusal = engineRefusal(withRule(target!, cel!))
      if (verdict === 'accepted') expect(refusal, `${target} = ${cel}`).toBeUndefined()
      else expect(refusal, `${target} = ${cel}`).toMatch(/^Dependency cycle: /)
    }
  })

  test('a computed field in a group reads another field of the group, as the page shows', () => {
    // The page's own example, refused as "addr -> addr" while a dependency was a top-level name.
    const [target, cel] = quoted(/`(addr\.\w+)` computed as `([^`]+)` is accepted/) as [string, string]
    const engine = createFormEngine({ schema: withRule(target, cel), capabilities: CLOCK, initialValue: { addr: { city: 'Bern' } } })

    expect(engine.getFieldSnapshot(target.split('.')).value).toBe('in Bern')
  })

  test('one reading its group whole is refused with the cycle the page quotes', () => {
    // The page names the read and the trace; the engine has to agree on both, so a trace that
    // went back to naming the group fails here rather than in a reader's head.
    const [whole] = quoted(/`(size\(\w+\))` reads the whole group/) as [string]
    const [cycle] = quoted(/named by its fields: `([^`]+)`/) as [string]

    expect(engineRefusal(withRule(cycle.split(' -> ')[0]!, `string(${whole})`))).toBe(`Dependency cycle: ${cycle}`)
  })
})

describe('the pair logic.md shows', () => {
  /** The rules of each pair the page's section shows, in its order: the pair, then the one that empties the other. */
  function pairs(): Array<Array<{ target: string; kind: 'suggest'; cel: string }>> {
    const from = page.indexOf('### Two suggestions that read each other are a pair')
    const to = page.indexOf('\n## ', from)
    expect(from, 'the section on a pair is gone from logic.md').toBeGreaterThan(-1)
    return [...page.slice(from, to).matchAll(/```jsonc\n([\s\S]*?)```/g)].map(([, block]) =>
      block!
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line) as { target: string; kind: 'suggest'; cel: string }),
    )
  }

  /** A form of the pair's two fields, in the order its rules name them, and an engine for it. */
  function opened(rules: Array<{ target: string; kind: 'suggest'; cel: string }>): { first: string; second: string; schema: FormSchema } {
    expect(rules.map((rule) => rule.kind)).toEqual(['suggest', 'suggest'])
    const [first, second] = rules.map((rule) => rule.target) as [string, string]
    const schema: FormSchema = {
      specVersion: '7',
      id: 'pair',
      title: 'Pair',
      model: { fields: [first, second].map((key) => ({ key, type: 'number' })) },
      logic: { rules },
    }
    return { first, second, schema }
  }

  test('opens, and whichever of its two fields is typed fills the other', () => {
    // A pair is the one loop a form may have; a page offering one the engine refused as a cycle, or
    // one whose second field never follows the first, sends an author to write a form that does not
    // do what the page says. Each typed figure is worked back from the other, so any conversion and
    // its inverse pass, and a field left unfilled or filled once and never again fails.
    const { first, second, schema } = opened(pairs()[0]!)
    expect(engineRefusal(schema)).toBeUndefined()
    const engine = createFormEngine({ schema, capabilities: CLOCK })
    const read = (key: string): number => engine.getFieldSnapshot([key]).value as number

    engine.setValue([first], 2000)
    const converted = read(second)
    expect(typeof converted).toBe('number')
    engine.setValue([second], converted * 3)
    expect(read(first)).toBeCloseTo(6000)
    engine.setValue([first], 1000)
    expect(read(second)).toBeCloseTo(converted / 2)
  })

  test('and the pair it offers for emptying empties the other field, whichever is emptied, where the plain one does not', () => {
    // The page tells an author that a plain pair keeps the last conversion beside an emptied field,
    // and offers rules that empty the other. Both claims are the engine's to keep: a guard that
    // the type check refused, or that left the conversion, would send an author to a fix that
    // does not fix, and a plain pair that emptied the other would make the warning wrong.
    const all = pairs()
    expect(all.length, 'logic.md shows no pair that empties the other').toBeGreaterThan(1)
    for (const [rules, empties] of [
      [all[0]!, false],
      [all[1]!, true],
    ] as const) {
      const { first, second, schema } = opened(rules)
      expect(engineRefusal(schema)).toBeUndefined()
      for (const [typed, other] of [
        [first, second],
        [second, first],
      ] as const) {
        const engine = createFormEngine({ schema, capabilities: CLOCK })
        engine.setValue([typed], 2000)
        engine.setValue([typed], null)
        const left = engine.getFieldSnapshot([other]).value ?? null
        expect(left === null, `${other} after ${typed} was emptied, ${empties ? 'guarded' : 'plain'}`).toBe(empties)
      }
    }
  })
})
