import { describe, expect, test } from 'vitest'
import type { FormSchema, LogicRule } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import { prepareForm } from './prepared-form.js'

/**
 * A rule that asks who is filling the form in, with `hasRole` (0261), and the host that must say.
 */
const CLOCK = { now: () => 0, today: () => '2026-12-14', random: () => 0.5 }

const form = (rules: LogicRule[]): FormSchema => ({
  specVersion: '7',
  id: 'review',
  title: 'Review',
  model: {
    fields: [
      { key: 'one', type: 'page', fields: [{ key: 'status', type: 'text', label: 'Status' }] },
      { key: 'two', type: 'page', fields: [{ key: 'note', type: 'text', label: 'Note' }] },
    ],
  },
  logic: { rules },
})

const locked = form([{ target: 'status', kind: 'disabled', cel: '!hasRole("reviewer") && !hasRole("admin")' }])

describe('a rule that reads the viewer’s roles', () => {
  // The reason for the function: a field a reviewer or an admin may change and an author may not.
  test('locks the field for a viewer with neither role, and not for one with either', () => {
    const viewing = (roles: string[]) => createFormEngine({ schema: locked, capabilities: { ...CLOCK, roles: () => roles } })

    expect(viewing([]).getFieldSnapshot(['status']).disabled).toBe(true)
    expect(viewing(['author']).getFieldSnapshot(['status']).disabled).toBe(true)
    expect(viewing(['reviewer']).getFieldSnapshot(['status']).disabled).toBe(false)
    expect(viewing(['admin']).getFieldSnapshot(['status']).disabled).toBe(false)
  })

  // Pins what the documents say it is not: access control. A disabled field keeps its answer (B6a), so
  // an answer an author posted for the field locked to them is accepted by the replay. The day this
  // fails, the CHANGELOG, 0261, SAFETY-ANALYSIS A16 and arc42 §11.3 say something no longer true.
  test('is not access control: the replay keeps an answer posted for the field it locks', () => {
    const replay = createFormEngine({
      schema: locked,
      initialValue: { status: 'approved' },
      mode: 'server',
      capabilities: { ...CLOCK, roles: () => ['author'] },
    })

    expect(replay.getFieldSnapshot(['status']).disabled).toBe(true)
    expect(replay.submit().ok).toBe(true)
    expect(replay.submission()).toMatchObject({ status: 'approved' })
  })

  // Nor on the reading side. A `visible` rule asking for a role hides the field from the view, but a
  // stored answer is in the engine already, handed to the browser with the record, and readable there
  // (SAFETY-ANALYSIS C2 says the same of a form opened read-only, 0258). Who may read a record is the
  // server's to decide; the day this fails, the documents saying so are wrong.
  test('is not access control on reading: a record shows without the field, and still holds its answer', () => {
    const schema = form([{ target: 'note', kind: 'visible', cel: 'hasRole("admin")' }])
    const view = createFormEngine({
      schema,
      initialValue: { note: 'for administrators' },
      readOnly: true,
      capabilities: { ...CLOCK, roles: () => ['author'] },
    })

    expect(view.getFieldSnapshot(['note']).visible).toBe(false)
    expect(view.value()).toMatchObject({ note: 'for administrators' })
  })
})

describe('a host that cannot say who is viewing', () => {
  // A `disabled` rule that errors fails open: built over a host that never said, `!hasRole(..)` would
  // err on every pass and the field it was written to lock would be enabled. So the engine is refused
  // when it is built, once, rather than the rule failing each time it runs (0022, 0261).
  test('is refused when the engine is built, in words naming what to pass', () => {
    expect(() => createFormEngine({ schema: locked, capabilities: CLOCK })).toThrow(
      'Schema "review" calls hasRole(), so createFormEngine needs capabilities.roles: a host that cannot say who is filling the form in must not guess.',
    )
  })

  // The roles are the engine's, never the document's: one prepared form serves hosts with different
  // sources (0260), so the preparation finds the call and each engine is asked for the roles.
  test('is refused for an engine built from a prepared form, which serves one that can say', () => {
    const prepared = prepareForm(locked)

    expect(() => createFormEngine({ schema: locked, prepared, capabilities: CLOCK })).toThrow(/needs capabilities\.roles/)
    const able = createFormEngine({ schema: locked, prepared, capabilities: { ...CLOCK, roles: () => ['reviewer'] } })
    expect(able.getFieldSnapshot(['status']).disabled).toBe(false)
  })

  // The call is read from each compiled program's own calls, so it is found wherever a rule makes it:
  // a page's skip, which is compiled apart from the rules, a row's rule, and deep inside an expression.
  test.each<[string, FormSchema]>([
    ['a page’s skip', form([{ target: 'two', kind: 'skip', cel: 'hasRole("reviewer")' }])],
    ['a list’s test in a computed rule', form([{ target: 'note', kind: 'computed', cel: '["a", "b"].exists(r, hasRole(r)) ? "x" : ""' }])],
    ['a branch of a validate rule', form([{ target: 'note', kind: 'validate', cel: 'note == "" || (true ? hasRole("admin") : false)' }])],
    [
      'a row’s rule',
      {
        ...form([{ target: 'lines[].note', kind: 'visible', cel: 'hasRole("reviewer")' }]),
        model: { fields: [{ key: 'lines', type: 'repeater', fields: [{ key: 'note', type: 'text', label: 'Note' }] }] },
      },
    ],
  ])('is refused when the only call is in %s', (_, schema) => {
    expect(() => createFormEngine({ schema, capabilities: CLOCK })).toThrow(/calls hasRole\(\)/)
  })

  // A host with `roles` passes the check when the engine is built. One whose `roles()` then answers
  // nothing, as one reading a session not loaded yet does, made the call err, and the field it was
  // written to lock was enabled. The pass refuses the answer instead, here the first pass.
  test('is refused when its roles() answers nothing, rather than enabling the field', () => {
    const unsaid = { ...CLOCK, roles: () => undefined as unknown as readonly string[] }

    expect(() => createFormEngine({ schema: locked, capabilities: unsaid })).toThrow(/roles\(\) must answer a list of strings/)
  })
})

/**
 * A host whose `roles()` stops answering once the engine is built: the pass that asks is refused, and
 * the engine does what it does for any capability that fails on a later pass — a clock that throws
 * included, below. Pinned, not designed: what the documents say a host must avoid (0261, A16).
 */
describe('a host whose roles() stops answering after the engine is built', () => {
  const twoRules = form([
    { target: 'status', kind: 'disabled', cel: '!hasRole("reviewer") || note == "lock"' },
    { target: 'status', kind: 'required', cel: 'note == "lock"' },
  ])

  // The write is stored and the pass it starts is abandoned, so every rule keeps its last decision,
  // the one that never asks for a role too: `status` stays enabled and optional under "lock". And
  // validate and submit throw for as long as roles() does not answer, out of the renderer's handler
  // and past the host, which has no call around them. The engine takes up again on the first pass that gets a list.
  test('throws from the write, keeps every decision stale, refuses validate and submit, and recovers', () => {
    let roles: readonly string[] | undefined = ['reviewer']
    const engine = createFormEngine({ schema: twoRules, capabilities: { ...CLOCK, roles: () => roles as readonly string[] } })
    expect(engine.getFieldSnapshot(['status'])).toMatchObject({ disabled: false, required: false })

    roles = undefined
    expect(() => engine.setValue(['note'], 'lock')).toThrow(RangeError)
    expect(engine.getFieldSnapshot(['note']).value).toBe('lock')
    expect(engine.getFieldSnapshot(['status'])).toMatchObject({ disabled: false, required: false })
    expect(() => engine.validate()).toThrow(RangeError)
    expect(() => engine.submit()).toThrow(RangeError)

    roles = ['reviewer']
    engine.setValue(['note'], 'locked')
    engine.setValue(['note'], 'lock')
    expect(engine.getFieldSnapshot(['status'])).toMatchObject({ disabled: true, required: true })
    expect(engine.submit().ok).toBe(false)
  })

  // The same for the clock, on main before roles existed: this is the engine's behaviour for any
  // capability that fails on a later pass, not something hasRole brought.
  test('as a clock that throws does', () => {
    let failing = false
    const now = () => {
      if (failing) throw new Error('clock unavailable')
      return 0
    }
    const engine = createFormEngine({ schema: form([{ target: 'status', kind: 'required', cel: 'note == "lock"' }]), capabilities: { ...CLOCK, now } })

    failing = true
    expect(() => engine.setValue(['note'], 'lock')).toThrow('clock unavailable')
    expect(engine.getFieldSnapshot(['status']).required).toBe(false)
    expect(() => engine.submit()).toThrow('clock unavailable')

    failing = false
    engine.setValue(['note'], 'locked')
    engine.setValue(['note'], 'lock')
    expect(engine.getFieldSnapshot(['status']).required).toBe(true)
  })
})

describe('a document that never calls hasRole', () => {
  // The refusal must not become a requirement of every host with logic rules.
  test('builds without roles', () => {
    const plain = form([{ target: 'status', kind: 'visible', cel: 'note != "x"' }])

    expect(() => createFormEngine({ schema: plain, capabilities: CLOCK })).not.toThrow()
  })

  // With no capabilities source at all, the refusal a host has always had comes first, word for word.
  test('nor does one that does, without a source at all, change the refusal that comes first', () => {
    expect(() => createFormEngine({ schema: locked })).toThrow(
      'Schema "review" has logic rules, so createFormEngine needs a capabilities source: ' +
        'now()/today()/random() are injected, never ambient, or the server could not replay a submission.',
    )
  })
})
