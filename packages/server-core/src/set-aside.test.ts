import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import { migrateDraft } from './draft-migration.js'

/**
 * Which questions a respondent is told are no longer on the form.
 *
 * The report named every change by its path, so somebody coming back to a form that had gained a
 * question read that it was gone, and that their answer to it was kept.
 */
const text = (key: string, label: unknown, more = {}) => ({ key, type: 'text', label, ...more })
const choices = [
  { value: 'car', label: 'Car' },
  { value: 'train', label: 'Train' },
]
const FIELDS = [
  text('name', 'Your name'),
  text('fax', 'Fax number'),
  text('telex', 'Telex number'),
  { key: 'news', type: 'checkbox', label: 'Send me news' },
  { key: 'how', type: 'radio', label: 'How do you travel?', options: choices },
  { key: 'intro', type: 'static', label: 'Thank you' },
  { key: 'source', type: 'hidden', label: 'Where they came from' },
  { key: 'home', type: 'group', label: 'At home', fields: [text('street', 'Street'), text('floor', 'Floor')] },
  { key: 'guests', type: 'repeater', label: 'Guests', fields: [text('who', 'Name'), text('seat', { $t: 'seat' })] },
  { key: 'papers', type: 'file', label: 'Papers' },
  { key: 'days', type: 'selectboxes', label: 'Which days?', options: choices },
  { key: 'mood', type: 'matrix', label: 'How was it?', rows: [{ value: 'food', label: 'Food' }], options: choices },
  { key: 'signed', type: 'signature', label: 'Sign here' },
  { key: 'price', type: 'number', label: 'Price' },
  { key: 'total', type: 'number', label: 'Total' },
  { key: 'risk', type: 'text', label: 'Internal risk rating', default: 'high', clearOnHide: false },
]
const LOGIC = {
  rules: [
    { target: 'total', kind: 'computed', cel: 'price == null ? 0.0 : price * 2.0' },
    { target: 'risk', kind: 'visible', cel: 'name == "admin"' },
  ],
}

const form = (fields: unknown[], more: object = {}): FormSchema => {
  const document = {
    specVersion: '7',
    id: 'order',
    title: 'Order',
    model: { fields },
    i18n: { defaultLocale: 'en', messages: { en: { seat: 'Seat' }, de: { seat: 'Platz' } } },
    ...more,
  }
  // Of a document a server would publish, and not of one made up for the case.
  const checked = validateSchema(document)
  if (!checked.valid) throw new Error(checked.errors.map(({ path, message }) => `${path} ${message}`).join('; '))
  return checked.schema
}
const before = form(FIELDS, { logic: LOGIC })
const without = (...keys: string[]) => FIELDS.filter(({ key }) => !keys.includes(key))
const ANSWERS = {
  name: 'Ada',
  fax: '12',
  how: 'car',
  home: { street: 'Ring 1' },
  guests: [
    { _id: 'a', who: 'Bo' },
    { _id: 'b', who: 'Cy', seat: 'A1' },
  ],
}
const questionsSetAside = (was: FormSchema, now: FormSchema, data: unknown) => migrateDraft(was, now, data).setAside
/** What is told, by the words, of `data` when the form becomes one of these fields. */
const told = (fields: unknown[], data: unknown = ANSWERS): string[] => questionsSetAside(before, form(fields), data).map(({ label }) => label)

describe('the questions a draft answered that are no longer on the form', () => {
  test('are named by their words and their path, and nothing else that changed is', () => {
    // One question gone, one new, one that offers less: only the first is no longer there.
    const fields = without('fax').map((field) => (field.key === 'how' ? { ...field, options: choices.slice(0, 1) } : field))
    expect(questionsSetAside(before, form([...fields, { key: 'age', type: 'number', label: 'Age', required: true }]), ANSWERS)).toEqual([
      { path: 'fax', label: 'Fax number' },
    ])
  })

  // "Your answer to it is still kept" was said of a question nobody had answered. Each of these is how
  // its control leaves a question nobody touched.
  test('and only those, not the ones left empty', () => {
    const untouched = { ...ANSWERS, telex: '  ', news: false, how: null, papers: [], days: [], mood: {}, signed: { drawn: [] }, home: {}, guests: [] }
    expect(told([text('other', 'Other')], { ...untouched, name: undefined })).toEqual(['Fax number'])
    expect(told([text('other', 'Other')], { signed: { typed: '' }, days: ['car'], mood: { food: 'car' }, price: 0 })).toEqual([
      'Which days?',
      'How was it?',
      'Price',
    ])
  })

  // Billing and delivery each have a street. Said alone, the one that went is told as both.
  test('with what they stood in, a group as the rows of a list', () => {
    expect(told(without('home', 'guests'))).toEqual(['At home › Street', 'Guests › Name', 'Guests › Seat'])
    expect(questionsSetAside(before, form(without('guests')), ANSWERS).map(({ path }) => path)).toEqual(['guests[].who', 'guests[].seat'])
  })

  test('are found on a page, which is no part of a path', () => {
    const paged = form([{ key: 'one', type: 'page', label: 'One', fields: [text('fax', 'Fax number'), text('name', 'Your name')] }])
    expect(questionsSetAside(paged, form([text('name', 'Your name')]), ANSWERS)).toEqual([{ path: 'fax', label: 'Fax number' }])
  })

  // It stands there, empty, and the notice said it was gone.
  test('are not the ones that moved or were renamed: the form asks them still', () => {
    expect(told([...without('fax', 'home'), { key: 'home', type: 'group', label: 'At home', fields: [text('fax', 'Fax number')] }])).toEqual([
      'At home › Street',
    ])
    expect(told([...without('fax'), text('phone', 'Phone', { renamedFrom: 'fax' })])).toEqual([])
    const inGroup = { key: 'reach', type: 'group', label: 'Reach', fields: [text('phone', 'Phone', { renamedFrom: 'fax' })] }
    expect(told([...without('fax'), inGroup])).toEqual([])
    // Renamed before, and now again as it moved.
    const once = form([text('name', 'Your name'), text('tel', 'Telephone', { renamedFrom: 'fax' })])
    expect(questionsSetAside(once, form([text('name', 'Your name'), inGroup]), { tel: '12' })).toEqual([])
  })

  test('are the ones turned into something that asks nothing, too', () => {
    for (const type of ['static', 'hidden']) expect(told([...without('fax'), { key: 'fax', type, label: 'Fax number' }]), type).toEqual(['Fax number'])
    expect(told([...without('fax'), { key: 'fax', type: 'group', label: 'Fax', fields: [text('area', 'Area')] }])).toEqual(['Fax number'])
  })

  // "Your answer" to a total the form worked out, or to a rating an author keeps out of sight.
  test('are none the person did not answer: what a rule wrote, what was hidden, what a rule may have hidden and kept', () => {
    expect(told(without('source', 'intro', 'total', 'risk', 'price'), { price: 2, total: 4, source: 'ad', intro: 'x', risk: 'high' })).toEqual(['Price'])
  })

  // The rule is on the group, and so is what it does with the answers: a note for the office was told to a
  // respondent as theirs, and a remark they had typed was not.
  test('are judged by the field a rule hides, which may be the group they stand in', () => {
    const office = (more: object, inner: object = {}) =>
      form([text('name', 'Your name'), { key: 'office', type: 'group', label: 'Office', fields: [text('remark', 'Remark', inner)], ...more }], {
        logic: { rules: [{ target: 'office', kind: 'visible', cel: 'name == "admin"' }] },
      })
    const after = form([text('name', 'Your name')])
    const data = { name: 'Ada', office: { remark: 'late' } }
    expect(questionsSetAside(office({ clearOnHide: false }), after, data)).toEqual([])
    expect(questionsSetAside(office({}, { clearOnHide: false }), after, data)).toEqual([{ path: 'office.remark', label: 'Office › Remark' }])
  })

  test('are none where the draft holds nothing that could be read', () => {
    for (const data of [undefined, null, 'x', [], {}, [{ fax: '1' }]]) expect(questionsSetAside(before, form([text('other', 'Other')]), data)).toEqual([])
  })

  // A question without a label is asked by its key. And a key every object has is no answer (0185).
  test('and by their key where they have no words', () => {
    const bare = form([{ key: 'kind', type: 'text' }, text('name', 'Your name')])
    expect(questionsSetAside(bare, form([text('name', 'Your name')]), { kind: 'x' })).toEqual([{ path: 'kind', label: 'kind' }])
    const inherited = form([{ key: 'valueOf', type: 'text' }, text('name', 'Your name')])
    expect(questionsSetAside(inherited, form([text('name', 'Your name')]), {})).toEqual([])
  })
})
