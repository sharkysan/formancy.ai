import { expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './index.js'

/**
 * What a list costs grows with its rows, and not with its rows times all there is in the form.
 *
 * A rule for a row is worked out once for each row. Handed the whole form each time, or with each value it writes compared with every
 * field, it takes a hundred times as long for ten times the rows. Compared with a tenth of the rows on the same machine, so that how fast
 * the machine is does not matter.
 */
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
  const start = Date.now()
  const outcome = createFormEngine({
    schema,
    mode: 'server',
    capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 },
    initialValue,
  }).submit()
  expect(outcome.ok).toBe(false)
  return Date.now() - start
}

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
    'a rule that looks through the whole list for each row',
    [{ target: 'items[].a', kind: 'validate', cel: 'items.filter(x, x.a == item.a).size() <= 1', code: 'twice' }],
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
    // The best of three, since anything else on the machine only makes one slower.
    const best = (rows: number): number => Math.min(...[1, 2, 3].map(() => took(schema, rows, limit)))
    took(schema, 100, limit)
    const [few, many] = [best(100), best(1_000)]
    expect(many, `${few.toFixed(0)} ms for 100 rows, ${many.toFixed(0)} ms for 1000`).toBeLessThan(few * 20 + 200)
    // Six forms of a thousand rows, some with a million steps, each of them counted once more where coverage is measured.
  },
  120_000,
)
