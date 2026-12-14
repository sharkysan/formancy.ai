import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import { withoutWithdrawn } from './offered-options.js'

/**
 * An option a rule withdraws (0262): `{ target, kind: "offered", option, cel }` keeps one of a
 * field's own options on offer while its expression holds, and `FieldSnapshot.withdrawn` says
 * which are not on offer now. What is stored is never touched.
 */
const CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }

const STATUS = ['draft', 'approved', 'rejected']

const formWith = (cel: string): FormSchema => ({
  specVersion: '7',
  id: 'review',
  title: 'Review',
  model: {
    fields: [
      { key: 'status', type: 'select', options: STATUS.map((value) => ({ value, label: value })) },
      { key: 'note', type: 'text' },
    ],
  },
  logic: { rules: [{ target: 'status', kind: 'offered', option: 'rejected', cel }] },
})

const adminOnly = formWith('hasRole("admin")')

const engineFor = (roles: string[], schema: FormSchema = adminOnly, initialValue?: Record<string, unknown>) =>
  createFormEngine({ schema, capabilities: { ...CLOCK, roles: () => roles }, ...(initialValue === undefined ? {} : { initialValue }) })

describe('an offered rule', () => {
  // The rule the kind exists for: a reviewer is not offered «rejected», an administrator is.
  test('withdraws its option while its expression is false, and offers it while it holds', () => {
    expect(engineFor(['reviewer']).getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
    expect(engineFor(['admin']).getFieldSnapshot(['status']).withdrawn).toEqual([])
  })

  // A broken rule must not take a choice away: failing open, as `visible` does, leaves the option
  // on offer. The same rule withdrawing once it evaluates to false shows the empty list is the
  // error's doing and not a rule that never works.
  test('that cannot be evaluated withdraws nothing', () => {
    const sized = formWith('note.size() > 3')

    expect(engineFor([], sized, { note: 'ab' }).getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
    expect(engineFor([], sized).getFieldSnapshot(['status']).withdrawn).toEqual([])
  })

  // `hasRole` is what the kind is mostly for, and a host that cannot say who is filling the form in
  // is refused rather than answered "nobody" (0261): otherwise an administrator would lose the option
  // on every host that forgot to pass the roles, and nobody would be told why.
  test('reading the viewer’s roles is refused by a host that cannot say who they are', () => {
    expect(() => createFormEngine({ schema: adminOnly, capabilities: CLOCK })).toThrow(/roles/)
  })

  // Withdrawing is about what can be newly chosen: an engine that cleared a stored value would
  // empty a record somebody else set the moment another person opened it, and the next change
  // would store that emptiness.
  test('leaves a value already chosen as it is', () => {
    const engine = engineFor(['reviewer'], adminOnly, { status: 'rejected' })

    expect(engine.getFieldSnapshot(['status']).value).toBe('rejected')
    expect(engine.getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
    expect(engine.value()).toEqual({ status: 'rejected' })
  })

  // The cost 0262 states, held: only the control keeps a withdrawn value out. Set directly, or handed
  // to the server's engine, it is stored and passes validation, so a host that must refuse it
  // refuses it itself; an engine that began refusing it would make that sentence false without a word.
  test('neither refuses nor clears a withdrawn value set directly, on either side', () => {
    const client = engineFor(['reviewer'])
    client.setValue(['status'], 'rejected')
    const server = createFormEngine({
      schema: adminOnly,
      mode: 'server',
      capabilities: { ...CLOCK, roles: () => ['reviewer'] },
      initialValue: { status: 'rejected' },
    })

    expect(client.value()).toEqual({ status: 'rejected' })
    expect(client.validate().valid).toBe(true)
    expect(server.getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
    expect(server.validate().valid).toBe(true)
  })

  // A snapshot kept from before the answer it reads changed would go on withdrawing an option the
  // rule now offers, and a renderer reading it would never show the option again.
  test('follows the answers it reads, with a new snapshot when what it withdraws changes', () => {
    const engine = engineFor([], formWith('note == "checked"'))
    const before = engine.getFieldSnapshot(['status'])

    engine.setValue(['note'], 'checked')
    const after = engine.getFieldSnapshot(['status'])

    expect(before.withdrawn).toEqual(['rejected'])
    expect(after).not.toBe(before)
    expect(after.withdrawn).toEqual([])
  })

  // `useSyncExternalStore` and `OnPush` rely on a snapshot replaced only when something in it
  // changes: a fresh list on every pass would redraw the field on every keystroke anywhere.
  test('keeps the snapshot across a pass that changes nothing it withdraws', () => {
    const engine = engineFor(['reviewer'])
    const before = engine.getFieldSnapshot(['status'])

    engine.setValue(['note'], 'anything')

    expect(engine.getFieldSnapshot(['status'])).toBe(before)
  })

  // The snapshot is rebuilt when the field's own value changes, and its withdrawn list must not be
  // a new one when it says the same: a control comparing it by identity would rebuild its options
  // on every choice made in the field.
  test('keeps the withdrawn list itself when the field is rebuilt for another reason', () => {
    const engine = engineFor(['reviewer'])
    const before = engine.getFieldSnapshot(['status'])

    engine.setValue(['status'], 'draft')
    const after = engine.getFieldSnapshot(['status'])

    expect(after).not.toBe(before)
    // Said first, or two snapshots without the property would pass the identity below.
    expect(after.withdrawn).toEqual(['rejected'])
    expect(after.withdrawn).toBe(before.withdrawn)
  })

  // One frozen empty list, shared by every field with nothing withdrawn: a list made per snapshot
  // would be a new identity each time one is rebuilt, and a mutable one could be pushed into.
  test('gives every field with nothing withdrawn the same frozen empty list', () => {
    const engine = engineFor(['admin'])
    const withdrawn = engine.getFieldSnapshot(['status']).withdrawn

    // A list first: `Object.isFrozen` answers true for `undefined`, so a snapshot without the
    // property would pass the last line on its own.
    expect(withdrawn).toEqual([])
    expect(withdrawn).toBe(engine.getFieldSnapshot(['note']).withdrawn)
    expect(Object.isFrozen(withdrawn)).toBe(true)
  })

  // Two rules on one field withdraw two options, each by its own condition: a map keyed by field
  // that kept only the last rule's answer would offer the first option to everybody.
  test('next to another on the same field withdraws each option by its own condition', () => {
    const two: FormSchema = {
      ...adminOnly,
      logic: {
        rules: [
          { target: 'status', kind: 'offered', option: 'rejected', cel: 'hasRole("admin")' },
          { target: 'status', kind: 'offered', option: 'approved', cel: 'hasRole("reviewer") || hasRole("admin")' },
        ],
      },
    }

    expect(engineFor([], two).getFieldSnapshot(['status']).withdrawn).toEqual(['rejected', 'approved'])
    expect(engineFor(['reviewer'], two).getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
  })

  // A form opened read-only runs the rules that decide what is drawn (0258), and this is one: its
  // snapshot says what an editable one's would, and the stored value is shown as it was stored.
  test('is worked out in a form opened read-only, which shows the stored value', () => {
    const viewing = createFormEngine({
      schema: adminOnly,
      readOnly: true,
      capabilities: { ...CLOCK, roles: () => ['reviewer'] },
      initialValue: { status: 'rejected' },
    })

    expect(viewing.getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
    expect(viewing.getFieldSnapshot(['status']).value).toBe('rejected')
  })

  // The validator refuses one in a repeater's rows (`rule.offeredInRow`); an engine handed one
  // anyway withdraws nothing from any row, rather than one row's answers deciding every row's.
  test('aimed at a field in a repeater’s rows, which the validator refuses, withdraws nothing from a row', () => {
    const rows: FormSchema = {
      specVersion: '7',
      id: 'rows',
      title: 'Rows',
      model: {
        fields: [{ key: 'items', type: 'repeater', minItems: 1, fields: [{ key: 'phase', type: 'select', options: [{ value: 'draft', label: 'Draft' }] }] }],
      },
      logic: { rules: [{ target: 'items[].phase', kind: 'offered', option: 'draft', cel: 'false' }] },
    }

    expect(createFormEngine({ schema: rows, capabilities: CLOCK }).getFieldSnapshot(['items', 0, 'phase']).withdrawn).toEqual([])
  })
})

describe('what a control offers of a field’s options', () => {
  const options = STATUS.map((value) => ({ value, label: value }))

  // Nothing withdrawn is the common case, and handing back the same list lets a control that
  // memoises on it keep what it drew.
  test('is every option, as the same list, when nothing is withdrawn', () => {
    expect(withoutWithdrawn(options, { withdrawn: [], value: null })).toBe(options)
  })

  // Drawn anyway, a withdrawn option could be newly chosen by anybody, and the engine, which never
  // refuses one, would store it: the rule would do nothing a person could see.
  test('leaves a withdrawn option out', () => {
    expect(withoutWithdrawn(options, { withdrawn: ['rejected'], value: 'draft' }).map((option) => option.value)).toEqual(['draft', 'approved'])
  })

  // A record already holding the withdrawn value shows it, chosen: dropped, a select would show an
  // empty box over a stored answer, and the next change would look like the viewer cleared it.
  test('keeps a withdrawn option the field holds, as one answer or among several', () => {
    expect(withoutWithdrawn(options, { withdrawn: ['rejected'], value: 'rejected' }).map((option) => option.value)).toEqual(STATUS)
    expect(withoutWithdrawn(options, { withdrawn: ['approved', 'rejected'], value: ['rejected'] }).map((option) => option.value)).toEqual(['draft', 'rejected'])
  })
})
