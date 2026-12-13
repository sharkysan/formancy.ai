import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'

const schema: FormSchema = {
  specVersion: '7',
  id: 'n',
  title: 'N',
  model: { fields: [{ key: 'amount', type: 'number', grouping: true, decimals: 2 }] },
}

/**
 * What the engine does with an entry a grouped number box could not read (0254).
 *
 * Both renderers hand the engine the text as typed when it is no number in the form's separators —
 * `12,5` where the decimal separator is `.` — so that validation says so rather than the box
 * guessing. That holds only while the engine stores text as text.
 */
describe('a number field handed text', () => {
  // Coerced, "12,5" would be stored as some number the person did not type — 125, or 12.5 — and the
  // field would read as answered.
  test('stores it as typed and reports a type error, never a number', () => {
    const engine = createFormEngine({ schema })
    engine.setValue(['amount'], '12,5')
    expect(engine.getFieldSnapshot(['amount']).value).toBe('12,5')
    expect(engine.validate().errors['amount']).toEqual(['type'])
  })

  // The answer is the number, whatever the field shows: grouping and places are no part of it.
  test('stores a number as the number, with no places added', () => {
    const engine = createFormEngine({ schema })
    engine.setValue(['amount'], 1234.5)
    expect(engine.submission()).toEqual({ amount: 1234.5 })
  })
})
