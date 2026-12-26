import { expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './index.js'

/**
 * What a list costs grows with its rows, and not with its rows times all there is in the form.
 *
 * A rule for a row is worked out once for each row. Handed the whole form each time, or with each value it writes compared with every
 * field, it takes a hundred times as long for ten times the rows. Compared with a tenth of the rows on the same machine, so that how fast
 * the machine is does not matter. And in the time the processor worked for it, not on the clock: beside other suites, one that takes a
 * second waits for its turn and one that takes thirty milliseconds does not, and by the clock it had taken fifty times as long.
 */
declare const process: { cpuUsage(): { readonly user: number; readonly system: number } }
const worked = (): number => {
  const { user, system } = process.cpuUsage()
  return (user + system) / 1_000
}

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f']
const schemaWith = (rules: NonNullable<FormSchema['logic']>['rules']): FormSchema => ({
  specVersion: '7',
  id: 'rows',
  title: 'Rows',
  model: {
    fields: [
      { key: 'limit', type: 'text', label: 'Limit' },
      { key: 'items', type: 'repeater', label: 'Items', maxItems: 5, fields: KEYS.map((key) => ({ key, type: 'number', label: key })) },
    ],
  },
  logic: { rules },
})

function took(schema: FormSchema, rows: number, limit: unknown): number {
  const initialValue = { limit, items: Array.from({ length: rows }, (_, at) => ({ _id: `r${String(at)}`, a: at, b: 1, c: 1, d: 1, e: 1 })) }
  const start = worked()
  const outcome = createFormEngine({
    schema,
    mode: 'server',
    capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 },
    initialValue,
  }).submit()
  expect(outcome.ok).toBe(false)
  return worked() - start
}

// The best of three, since the first ones are run before the code is compiled.
const best = (schema: FormSchema, rows: number, limit: unknown): number => Math.min(...[1, 2, 3].map(() => took(schema, rows, limit)))

test('a rule that looks through the whole list for each row costs no more once the budget of a pass is spent', () => {
  // It grows with the rows times the rows, and that is its author's doing, up to some three hundred of them. Without the budget a thousand
  // would take eleven times what three hundred do.
  const schema = schemaWith([{ target: 'items[].a', kind: 'validate', cel: 'items.filter(x, x.a == item.a).size() <= 1', code: 'twice' }])
  took(schema, 100, '5')
  const [some, many] = [best(schema, 300, '5'), best(schema, 1_000, '5')]
  expect(many, `${some.toFixed(0)} ms for 300 rows, ${many.toFixed(0)} ms for 1000`).toBeLessThan(some * 4 + 200)
}, 120_000)

test.each([
  [
    'rules that read their own row',
    [
      { target: 'items[].f', kind: 'computed', cel: 'item.a * 2.0' },
      { target: 'items[].b', kind: 'visible', cel: 'item.a > 1.0' },
      { target: 'items[].c', kind: 'required', cel: 'item.a > 2.0' },
      { target: 'items[].d', kind: 'validate', cel: 'item.d == null || item.d > 0.0', code: 'x' },
    ],
    '5',
  ],
  [
    'a rule that reads a long amount for each row',
    [{ target: 'items[].a', kind: 'validate', cel: 'limit == null || dec(limit) > dec("1")', code: 'x' }],
    '9'.repeat(16_000),
  ],
  [
    'twenty rules in rows of which nothing is answered',
    Array.from({ length: 20 }, (_, at) => ({ target: `items[].${KEYS[at % 3]!}`, kind: 'validate', cel: 'item.d == null', code: `c${String(at)}` })),
    '5',
  ],
  [
    'a rule that reads an answer over a limit for each row',
    [{ target: 'items[].a', kind: 'validate', cel: 'limit == null || limit != "x"', code: 'x' }],
    Object.fromEntries(Array.from({ length: 20_000 }, (_, at) => [`k${String(at)}`, 1])),
  ],
] as const)(
  'ten times the rows take about ten times as long: %s',
  (_what, rules, limit) => {
    const schema = schemaWith(rules as never)
    took(schema, 100, limit)
    const [few, many] = [best(schema, 100, limit), best(schema, 1_000, limit)]
    expect(many, `${few.toFixed(0)} ms for 100 rows, ${many.toFixed(0)} ms for 1000`).toBeLessThan(few * 20 + 200)
    // Under coverage a thousand rows take seconds.
  },
  120_000,
)
