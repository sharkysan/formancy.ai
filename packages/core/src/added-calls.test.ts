import { describe, expect, test } from 'vitest'
import type { FieldDef, FormSchema, LogicRule, SpecVersion } from '@formancy/spec'
import { createFormEngine } from './engine.js'

/**
 * A version 6 document's `dec` of a number fails as it did on 0.14.0 (0255).
 *
 * 0.14.0, version 6's last reader, published `dec(price)` — a number field is `dyn` to the engine,
 * so it type-checks — and failed it at every evaluation. A published version is immutable, and a
 * response to it is judged by replaying its rules, so a release that came to evaluate the call would
 * change what the version does: a `visible` rule that failed open would hide its field and clear
 * what was typed into it, a `validate` rule that refused every response would accept one, a
 * `required` or a `disabled` rule would begin to apply, a `skip` would begin to walk past its page, and a computed
 * field would gain a value. Each case holds version 6 to the failure and version 7 to the working
 * call, at a price of 50, in the browser and in the server's replay.
 */
const capabilities = { now: () => 0, today: () => '2026-12-13', random: () => 0.5 }
const modes = ['client', 'server'] as const

const FIELDS: FieldDef[] = [
  { key: 'price', type: 'number', label: 'Price' },
  { key: 'note', type: 'text', label: 'Note' },
  { key: 'total', type: 'number', label: 'Total' },
]

function engineFor(rule: LogicRule, specVersion: SpecVersion, mode: (typeof modes)[number], fields: FieldDef[] = FIELDS) {
  const schema: FormSchema = { specVersion, id: 'order', title: 'Order', model: { fields }, logic: { rules: [rule] } }
  return createFormEngine({ schema, capabilities, mode, initialValue: { price: 50, note: 'typed' } })
}

describe('dec of a number, in a version 6 document and in a version 7 one', () => {
  test.each(modes)('a visible rule fails open in 6, keeping what was typed, and hides and clears in 7 (%s)', (mode) => {
    const rule: LogicRule = { target: 'note', kind: 'visible', cel: 'dec(price) > dec("100")' }

    const six = engineFor(rule, '6', mode)
    expect(six.getFieldSnapshot(['note']).visible).toBe(true)
    expect((six.value() as Record<string, unknown>).note).toBe('typed')

    const seven = engineFor(rule, '7', mode)
    expect(seven.getFieldSnapshot(['note']).visible).toBe(false)
    expect((seven.value() as Record<string, unknown>).note).toBeUndefined()
  })

  test.each(modes)('a validate rule fails closed in 6, refusing the response, and accepts it in 7 (%s)', (mode) => {
    const rule: LogicRule = { target: 'note', kind: 'validate', cel: 'dec(price) < dec("100")', code: 'tooDear' }

    expect(engineFor(rule, '6', mode).submit()).toEqual({ ok: false, errors: { note: ['tooDear'] } })
    expect(engineFor(rule, '7', mode).submit()).toEqual({ ok: true, errors: {} })
  })

  test.each(modes)('a required rule fails open in 6, asking nothing, and asks in 7 (%s)', (mode) => {
    const rule: LogicRule = { target: 'total', kind: 'required', cel: 'dec(price) < dec("100")' }

    expect(engineFor(rule, '6', mode).getFieldSnapshot(['total']).required).toBe(false)
    expect(engineFor(rule, '6', mode).submit().ok).toBe(true)
    expect(engineFor(rule, '7', mode).getFieldSnapshot(['total']).required).toBe(true)
    expect(engineFor(rule, '7', mode).submit()).toEqual({ ok: false, errors: { total: ['required'] } })
  })

  test.each(modes)('a disabled rule fails open in 6, leaving the control usable, and disables it in 7 (%s)', (mode) => {
    const rule: LogicRule = { target: 'note', kind: 'disabled', cel: 'dec(price) < dec("100")' }

    expect(engineFor(rule, '6', mode).getFieldSnapshot(['note']).disabled).toBe(false)
    expect(engineFor(rule, '7', mode).getFieldSnapshot(['note']).disabled).toBe(true)
  })

  test.each(modes)('a computed field holds nothing in 6, and the product in 7 (%s)', (mode) => {
    const rule: LogicRule = { target: 'total', kind: 'computed', cel: 'dec(price) * dec("2")' }

    expect(engineFor(rule, '6', mode).getFieldSnapshot(['total']).value).toBeUndefined()
    expect(engineFor(rule, '7', mode).getFieldSnapshot(['total']).value).toBe(100)
  })

  test.each(modes)('a skip rule does not skip in 6, so its page is asked, and skips it in 7 (%s)', (mode) => {
    const pages: FieldDef[] = [
      { key: 'p1', type: 'page', fields: [{ key: 'price', type: 'number', label: 'Price' }] },
      { key: 'p2', type: 'page', fields: [{ key: 'why', type: 'text', label: 'Why', required: true }] },
    ]
    const rule: LogicRule = { target: 'p2', kind: 'skip', cel: 'dec(price) < dec("100")' }

    expect(engineFor(rule, '6', mode, pages).submit()).toEqual({ ok: false, errors: { why: ['required'] } })
    expect(engineFor(rule, '7', mode, pages).submit()).toEqual({ ok: true, errors: {} })
  })
})
