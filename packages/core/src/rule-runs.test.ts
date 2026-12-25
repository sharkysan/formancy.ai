import { expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './index.js'

/**
 * What a rule for a row is handed: the row, with null for what nobody has answered in it, by its own list's questions.
 */
test('one row in two lists is read by the questions of each', () => {
  // A host copies a list into another, as "the delivery is as the order", and both hold the same rows. Filled up once for the first, the row had
  // none of the questions of the second, and a rule there failed over an answer that is not given.
  const list = (key: string, ...fields: string[]) => ({
    key,
    type: 'repeater',
    label: key,
    fields: fields.map((name) => ({ key: name, type: 'text', label: name })),
  })
  const schema = {
    specVersion: '7',
    id: 'lists',
    title: 'Lists',
    model: { fields: [list('xs', 'a'), list('ys', 'b', 'extra')] },
    logic: {
      rules: [
        { target: 'xs[].a', kind: 'visible', cel: 'item.a == null || item.a != "x"' },
        { target: 'ys[].b', kind: 'validate', cel: 'item.extra == null || item.extra == "fine"', code: 'bad' },
      ],
    },
  } as unknown as FormSchema
  const row = { _id: 'r1', a: 'one' }
  const engine = createFormEngine({
    schema,
    capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 },
    initialValue: { xs: [row], ys: [row] },
  })
  expect(engine.submit()).toEqual({ ok: true, errors: {} })
  engine.setValue(['ys', 0, 'extra'], 'wrong')
  expect(engine.submit().errors).toEqual({ 'ys[0].b': ['bad'] })
})
