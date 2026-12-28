import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { fixedCapabilities } from './capabilities.js'
import { compile } from './compile.js'
import { evaluate } from './evaluate.js'
import { rewriteReadsThrough } from './reads-through.js'
import { rewritePath } from './rewrite.js'

/*
 * The one thing that matters of a rename: what a rule says of the same answers stays the same (0322). The cases of `reads-through.test.ts` are the ways somebody thought of. These are put
 * together by chance, out of what the language can do with a list, and each is worked out before and after over the same rows with the key changed in them.
 */

/** Some seconds' worth. */
const RUNS = 1500

const capabilities = fixedCapabilities({ nowMs: 0, today: '2026-12-27', random: 0 })
const variables = { items: 'list', others: 'list', item: 'map', b: 'bool' } as const

const row = (qty: number, width: number, ok = true) => ({ qty, ok, dims: { width } })
const answers = { items: [row(1, 5), row(3, 0, false), row(2, 2)], others: [row(9, 9), row(0, 1)], item: row(2, 7), b: true }

type Row = Record<string, unknown>
interface Move {
  readonly from: string
  readonly to: string
  readonly row: (row: Row) => Row
}
const MOVES: readonly Move[] = [
  { from: 'qty', to: 'amount', row: ({ qty, ...rest }) => ({ ...rest, amount: qty }) },
  { from: 'dims.width', to: 'dims.w', row: ({ dims, ...rest }) => ({ ...rest, dims: { w: (dims as Row)['width'] } }) },
  { from: 'dims', to: 'size', row: ({ dims, ...rest }) => ({ ...rest, size: dims }) },
  { from: 'dims.width', to: 'width', row: ({ dims, ...rest }) => ({ ...rest, width: (dims as Row)['width'], dims: {} }) },
  { from: 'qty', to: 'dims.qty', row: ({ qty, dims, ...rest }) => ({ ...rest, dims: { ...(dims as Row), qty } }) },
]

/** Lists of rows, a row and what is asked of one, each out of the others down to a depth. `names` are the rows that have a name there. */
const list = (depth: number, names: readonly string[]): fc.Arbitrary<string> =>
  depth === 0
    ? fc.constantFrom('items', 'items', 'others')
    : fc.oneof(
        fc.constantFrom('items', 'others'),
        fc.tuple(list(depth - 1, names), name).chain(([of, as]) => asked(depth - 1, [...names, as]).map((is) => `${of}.filter(${as}, ${is})`)),
        fc.tuple(list(depth - 1, names), name).map(([of, as]) => `${of}.map(${as}, ${as})`),
        fc.tuple(list(depth - 1, names), list(depth - 1, names)).map(([one, two]) => `(${one} + ${two})`),
        fc.tuple(list(depth - 1, names), list(depth - 1, names)).map(([one, two]) => `(b ? ${one} : ${two})`),
        list(depth - 1, names).map((of) => `dyn(${of})`),
        rowOf(depth - 1, names).map((of) => `[${of}]`),
      )
const name = fc.constantFrom('i', 'j', 'item', 'qty')
const rowOf = (depth: number, names: readonly string[]): fc.Arbitrary<string> =>
  fc.oneof(
    fc.constantFrom('item', ...names, 'items[0]', 'others[1]', 'items[size(items) - 1]'),
    ...(depth === 0
      ? []
      : [
          list(depth - 1, names).map((of) => `${of}[0]`),
          rowOf(depth - 1, names).map((of) => `dyn(${of})`),
          fc.constantFrom('(b ? item : items[0])', '{"r": items[0]}.r', '{"r": items[0], "s": others[0]}[b ? "r" : "s"]', '{(b ? "r" : "s"): items[0]}.r'),
        ]),
  )
const asked = (depth: number, names: readonly string[]): fc.Arbitrary<string> =>
  fc.oneof(
    rowOf(depth, names).chain((of) =>
      fc.constantFrom(
        `${of}.qty > 1.0`,
        `${of}["qty"] == 2.0`,
        `${of} . qty < 3.0`,
        `${of}.dims.width > 1.0`,
        `${of}["dims"].width > 1.0`,
        `has(${of}.dims.width)`,
        `"qty" in ${of}`,
        `"width" in ${of}.dims`,
        `${of}.ok`,
        `${of}.exists(k, k == "qty")`,
        `${of}["q" + "ty"] == 1.0`,
        `${of}[b ? "dims" : "ok"].width > 1.0`,
      ),
    ),
    ...(depth === 0
      ? []
      : [
          fc
            .tuple(list(depth - 1, names), name, fc.constantFrom('exists', 'all', 'exists_one'))
            .chain(([of, as, how]) => asked(depth - 1, [...names, as]).map((is) => `${of}.${how}(${as}, ${is})`)),
          fc.tuple(asked(depth - 1, names), fc.constantFrom('&&', '||'), asked(depth - 1, names)).map(([one, and, two]) => `(${one} ${and} ${two})`),
          asked(depth - 1, names).map((is) => `!(${is})`),
        ]),
  )

/** What a rule says: its value, or that it cannot be worked out. */
function said(cel: string, values: Record<string, unknown>): unknown {
  const compiled = compile(cel, { kind: 'validate', variables })
  if (!compiled.ok) return 'not compiled'
  const outcome = evaluate(compiled.program, values, { capabilities })
  return outcome.ok ? outcome.value : 'an error'
}

/** Both rewritings a builder runs, in its order: by the path in a rule of the row, and through the list. */
function followed(cel: string, { from, to }: Move): string | undefined {
  const ways = [
    [rewritePath, 'item.'],
    [rewriteReadsThrough, 'item.'],
    [rewriteReadsThrough, 'items[].'],
  ] as const
  let source = cel
  for (const [rewrite, prefix] of ways) {
    const outcome = rewrite(source, `${prefix}${from}`, `${prefix}${to}`)
    if (!outcome.ok) return undefined
    source = outcome.source
  }
  return source
}

describe('a rule that has followed a column', () => {
  test('says the same of the same answers', { timeout: 60_000 }, async () => {
    let [compared, changed] = [0, 0]
    await fc.assert(
      fc.property(asked(3, []), fc.constantFrom(...MOVES), (cel, move) => {
        const before = said(cel, answers)
        const source = followed(cel, move)
        if (before === 'not compiled' || source === undefined) return
        compared += 1
        if (source !== cel) changed += 1
        const moved = { ...answers, items: answers.items.map(move.row), item: move.row(answers.item) }
        expect(said(source, moved), `${cel}\nbecame\n${source}`).toEqual(before)
      }),
      { numRuns: RUNS, seed: 322 },
    )
    // Refusing everything would pass too.
    expect(compared).toBeGreaterThan(RUNS / 3)
    expect(changed).toBeGreaterThan(RUNS / 10)
  })
})
