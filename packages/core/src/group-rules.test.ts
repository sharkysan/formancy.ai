import { evaluate } from '@formancy/expressions'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { describe, expect, test, vi } from 'vitest'
import { createFormEngine } from './engine.js'
import type { FormEngineOptions } from './engine-contract.js'

// As it is, and counted: how often a rule is worked out is seen nowhere else.
vi.mock('@formancy/expressions', async (original) => {
  const real = await original<typeof import('@formancy/expressions')>()
  return { ...real, evaluate: vi.fn(real.evaluate) }
})

/*
 * A `validate` rule about a whole group (0323). The engine put what a rule finds wrong on a question or on a list, and a group is neither: the rule was compiled, offered by both
 * builders and never asked, so what it was to refuse was stored.
 */

const capabilities = { now: () => 0, today: () => '2026-12-27', random: () => 0.5 }

const contact: FieldDef = {
  key: 'contact',
  type: 'group',
  label: 'Contact',
  fields: [
    { key: 'phone', type: 'text', label: 'Phone' },
    { key: 'email', type: 'text', label: 'Email' },
  ],
}

/** "At least one of the two", which is what somebody asks of a group. */
const EITHER = '(has(contact.phone) && contact.phone != null && contact.phone != "") || (has(contact.email) && contact.email != null && contact.email != "")'
const either: LogicRule = { target: 'contact', kind: 'validate', cel: EITHER, code: 'one_of_them', message: 'Give us a phone number or an email address.' }

function form(fields: FieldDef[], rules: LogicRule[], options: Partial<FormEngineOptions> = {}) {
  const schema: FormSchema = { specVersion: '7', id: 'f', title: 'F', model: { fields }, logic: { rules } }
  return createFormEngine({ schema, capabilities, ...options })
}

describe('a validate rule about a group', () => {
  test('refuses the form, and is said at each of its questions, since a group has no place to say it', () => {
    const engine = form([contact], [either])
    expect(engine.submit()).toEqual({ ok: false, errors: { 'contact.phone': ['one_of_them'], 'contact.email': ['one_of_them'] } })
    expect(engine.firstInvalid()).toBe('contact.phone')
    expect(engine.getFieldSnapshot(['contact', 'email']).errors).toEqual(['one_of_them'])
  })

  test('is through as soon as what it asks is so, at every one of them', () => {
    // Said of both and mended in one: the other must not keep it.
    const engine = form([contact], [either])
    engine.submit()
    expect(engine.getFieldSnapshot(['contact', 'phone']).errors).toEqual(['one_of_them'])
    engine.setValue(['contact', 'email'], 'a@b.ch')
    expect(engine.getFieldSnapshot(['contact', 'phone']).errors).toEqual([])
    expect(engine.submit()).toMatchObject({ ok: true })
  })

  test('is asked on the server as well, which is what keeps it from being stored', () => {
    expect(form([contact], [either], { mode: 'server', initialValue: {} }).validate().valid).toBe(false)
    expect(form([contact], [either], { mode: 'server', initialValue: { contact: { phone: '1' } } }).validate().valid).toBe(true)
    expect(form([contact], [{ ...either, runsOn: 'server' }]).validate().valid, 'the browser is not to ask it').toBe(true)
  })

  test('brings its sentence to each of them', () => {
    // A code without its sentence is shown as the code.
    const engine = form([contact], [either])
    for (const key of ['phone', 'email']) {
      expect(engine.getFieldSnapshot(['contact', key]).messages).toEqual({ one_of_them: 'Give us a phone number or an email address.' })
    }
  })

  test('says the sentence of the rule that failed, where a question’s own has the same code', () => {
    // The condition editor gave every rule the code `condition`, so for forms made with it this is what happens: the question would say what is right about it, and not what is wrong.
    const own: LogicRule = { target: 'contact.phone', kind: 'validate', cel: 'contact.phone != "x"', code: 'one_of_them', message: 'Not this number.' }
    const engine = form([contact], [own, either], { initialValue: { contact: { phone: '' } } })
    const said = (): unknown => {
      const { errors, messages } = engine.getFieldSnapshot(['contact', 'phone'])
      return errors.map((code) => messages[code])
    }
    expect(said()).toEqual([])
    engine.submit()
    expect(said(), 'its own rule holds').toEqual(['Give us a phone number or an email address.'])
    engine.setValue(['contact', 'phone'], 'x')
    expect(said()).toEqual(['Not this number.'])
    engine.setValue(['contact', 'phone'], '1')
    expect(said()).toEqual([])
    // Both at once: once, and what is about the question alone.
    const both = form(
      [contact],
      [
        { ...own, cel: 'false' },
        { ...either, cel: 'false' },
      ],
    )
    expect(both.validate().errors['contact.phone']).toEqual(['one_of_them'])
    expect(both.getFieldSnapshot(['contact', 'phone']).messages).toEqual({ one_of_them: 'Not this number.' })
  })

  test('and says it as well where only the server asks the rule', () => {
    // The server sends the code and not the rule. The question's own rule ran here and holds, so it is not the one.
    const own: LogicRule = { target: 'contact.phone', kind: 'validate', cel: 'contact.phone != "x"', code: 'one_of_them', message: 'Not this number.' }
    const said = (rules: LogicRule[], phone = ''): string | undefined => {
      const engine = form([contact], rules, { initialValue: { contact: { phone } } })
      engine.validate()
      engine.applyServerErrors({ 'contact.phone': ['one_of_them'] })
      return engine.getFieldSnapshot(['contact', 'phone']).messages['one_of_them']
    }
    const onServer: LogicRule = { ...either, runsOn: 'server' }
    expect(said([own, onServer])).toBe('Give us a phone number or an email address.')
    expect(said([own, onServer], 'x'), 'its own rule fails too').toBe('Not this number.')
    // Where neither ran here nobody can tell, and what is about the question alone is said.
    expect(said([{ ...own, runsOn: 'server' }, onServer])).toBe('Not this number.')
  })

  test('is not said at a text or at a hidden answer, where nobody could be sent, while there is a question', () => {
    // An introduction first in a group is ordinary. The list of errors named it, with a link to nothing, and the first problem was where nothing can be focused.
    const intro: FieldDef = { key: 'intro', type: 'static', label: 'How can we reach you?' }
    const source: FieldDef = { key: 'source', type: 'hidden', label: 'Source' }
    const fields = [intro, source, ...contact.fields!]
    const engine = form([{ ...contact, fields }], [either])
    expect(Object.keys(engine.validate().errors)).toEqual(['contact.phone', 'contact.email'])
    expect(engine.firstInvalid()).toBe('contact.phone')
    // Where there is none it is said there all the same: said nowhere, it would refuse nothing.
    expect(form([{ ...contact, fields: [source] }], [{ ...either, cel: 'false' }]).validate().errors).toEqual({ 'contact.source': ['one_of_them'] })
    const hidden = [either, ...['phone', 'email'].map((key): LogicRule => ({ target: `contact.${key}`, kind: 'visible', cel: 'false' }))]
    expect(form([{ ...contact, fields: [source, ...contact.fields!] }], hidden).validate().errors).toEqual({ 'contact.source': ['one_of_them'] })
  })

  test('is asked in each row, of that row', () => {
    const rule: LogicRule = { target: 'people[].contact', kind: 'validate', cel: EITHER.replaceAll('contact.', 'item.contact.'), code: 'no' }
    const engine = form([{ key: 'people', type: 'repeater', label: 'People', fields: [contact] }], [rule], {
      initialValue: { people: [{ contact: { phone: '1' } }, { contact: { phone: '' } }] },
    })
    expect(engine.validate().errors).toEqual({ 'people[1].contact.phone': ['no'], 'people[1].contact.email': ['no'] })
  })

  test('reaches the questions of a group in it, and a list in it with its rows', () => {
    const fields: FieldDef[] = [
      {
        key: 'order',
        type: 'group',
        label: 'Order',
        fields: [contact, { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'qty', type: 'number', label: 'Qty' }] }],
      },
    ]
    const engine = form(fields, [{ target: 'order', kind: 'validate', cel: 'false', code: 'no' }], { initialValue: { order: { items: [{ qty: 1 }] } } })
    expect(Object.keys(engine.validate().errors).sort()).toEqual(['order.contact.email', 'order.contact.phone', 'order.items', 'order.items[0].qty'])
  })

  test('is not asked about a group that is hidden, and not said at a question that is', () => {
    const show = (target: string, cel: string): LogicRule => ({ target, kind: 'visible', cel })
    expect(form([contact], [either, show('contact', 'false')]).validate().valid).toBe(true)
    expect(form([contact], [either, show('contact.phone', 'false')]).validate().errors).toEqual({ 'contact.email': ['one_of_them'] })
  })

  test('fails closed: one that cannot be worked out refuses', () => {
    const engine = form([contact], [{ target: 'contact', kind: 'validate', cel: 'contact.nope == "x"' }])
    expect(engine.validate().errors).toEqual({ 'contact.phone': ['invalid'], 'contact.email': ['invalid'] })
  })

  test('is worked out once for a group, however many questions it has', () => {
    // Each evaluation costs, and the questions of a group would multiply it by themselves (0314).
    const many: FieldDef = { ...contact, fields: Array.from({ length: 40 }, (_, at) => ({ key: `q${String(at)}`, type: 'text' as const, label: 'Q' })) }
    const engine = form([many], [{ target: 'contact', kind: 'validate', cel: 'false', code: 'no' }])
    vi.mocked(evaluate).mockClear()
    expect(Object.keys(engine.validate().errors)).toHaveLength(40)
    expect(vi.mocked(evaluate)).toHaveBeenCalledTimes(1)
  })

  test('takes back what the server said at its other questions when one is mended', () => {
    // The rule may run on the server alone, so this is how it is heard of: said of all of them, and mended in one.
    for (const inRow of [false, true]) {
      const target = inRow ? 'people[].contact' : 'contact'
      const engine = form(inRow ? [{ key: 'people', type: 'repeater', label: 'People', fields: [contact] }] : [contact], [
        { target, kind: 'validate', cel: 'false', code: 'no', runsOn: 'server' },
      ])
      if (inRow) engine.addRow(['people'])
      const at = inRow ? ['people', 0, 'contact'] : ['contact']
      const wire = inRow ? 'people[0].contact' : 'contact'
      engine.applyServerErrors({ [`${wire}.phone`]: ['no'], [`${wire}.email`]: ['no'] })
      engine.setValue([...at, 'email'], 'a@b.ch')
      expect(engine.getFieldSnapshot([...at, 'phone']).errors).toEqual([])
      expect(engine.firstInvalid()).toBe(null)
    }
  })

  test('and leaves what the server said there of something else', () => {
    // An address that is taken is taken whatever stands in the box beside it. Forgotten, the person would have been told that it is fine.
    for (const [rule, stays] of [
      [either, ['taken']],
      // Never asked on the server, so nothing the server said is from it.
      [{ ...either, runsOn: 'client' }, ['one_of_them', 'taken']],
    ] as const) {
      const engine = form([contact], [rule])
      engine.applyServerErrors({ 'contact.email': ['one_of_them', 'taken'] })
      engine.setValue(['contact', 'phone'], '1')
      expect(engine.getFieldSnapshot(['contact', 'email']).errors).toEqual(stays)
    }
  })

  test('tells nobody of a change that is none: the other questions keep their snapshot', () => {
    // Each write told every question of the group, three hundred of them for a letter, and drew them again.
    const engine = form([contact], [either])
    const before = engine.getFieldSnapshot(['contact', 'email'])
    const told = vi.fn()
    engine.subscribeField(['contact', 'email'], told)
    engine.setValue(['contact', 'phone'], '1')
    engine.setValue(['contact', 'phone'], '12')
    expect(told).not.toHaveBeenCalled()
    expect(engine.getFieldSnapshot(['contact', 'email'])).toBe(before)
  })

  test('keeps somebody on the page the group is on, and on no other', async () => {
    const page = (key: string, fields: FieldDef[]): FieldDef => ({ key, type: 'page', label: key, fields })
    const engine = form([page('one', [{ key: 'name', type: 'text', label: 'Name' }]), page('two', [contact]), page('three', [])], [either])
    const wizard = engine.wizard()!
    expect(await wizard.next()).toBe(true)
    expect(await wizard.next()).toBe(false)
    engine.setValue(['contact', 'phone'], '1')
    expect(await wizard.next()).toBe(true)
  })
})
