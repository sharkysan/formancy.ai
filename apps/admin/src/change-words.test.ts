import { describe, expect, test } from 'vitest'
import { diffSchemas } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { changesInWords, refusalInWords } from './change-words.js'

/**
 * What a publish would change, said to somebody who knows the form and not the format (0306).
 *
 * Each case is a change made to a real document and compared by the real comparison, so a sentence cannot be about a path or a kind
 * that the comparison does not give.
 */
const form: FormSchema = {
  specVersion: '7',
  id: 'visit',
  title: 'Visit',
  model: {
    fields: [
      {
        key: 'you',
        type: 'page',
        label: 'You',
        fields: [
          { key: 'phone', type: 'text', label: 'Telephone', maxLength: 20 },
          { key: 'town', type: 'select', label: 'Town', options: ['Bern', 'Basel'].map((label) => ({ value: label.toLowerCase(), label })) },
        ],
      },
      {
        key: 'they',
        type: 'page',
        label: 'They',
        fields: [
          { key: 'people', type: 'repeater', label: 'People', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
          { key: 'reason', type: 'textarea', label: { $t: 'reason' } },
          { key: 'photo', type: 'file', label: 'Photo', maxFileSize: 5_000_000 },
          { key: 'note', type: 'static', label: 'We come between eight and ten.' },
        ],
      },
    ],
  },
  logic: { rules: [{ target: 'phone', kind: 'visible', cel: 'town == "bern"' }] },
  i18n: { defaultLocale: 'en', messages: { en: { reason: 'Reason' }, fr: { reason: 'Motif' } } },
  layouts: [{ name: 'web', nodes: [{ kind: 'field', path: 'town' }] }],
}

const after = (edit: (draft: FormSchema) => void): string[] => {
  const draft = structuredClone(form)
  edit(draft)
  return changesInWords(diffSchemas(form, draft), form, draft).map(({ said }) => said)
}
type Edit = (draft: FormSchema) => void
const pages = (draft: FormSchema) => draft.model.fields
const at = (draft: FormSchema, page: 0 | 1) => pages(draft)[page]!.fields!
const phone = (draft: FormSchema) => at(draft, 0).find(({ key }) => key === 'phone')!
const town = (draft: FormSchema) => at(draft, 0).find(({ key }) => key === 'town')!
const field = (key: string, label: string, more: object = {}) => ({ key, type: 'text' as const, label, ...more })

describe('a change in words', () => {
  test.each<[string, Edit, string[]]>([
    ['a question more', (d) => void at(d, 1).push(field('more', 'More')), ['New question: “More”.']],
    ['one that has to be answered', (d) => void at(d, 1).push(field('more', 'More', { required: true })), ['New question: “More”, which has to be answered.']],
    ['a question less', (d) => void at(d, 0).pop(), ['“Town” is no longer asked. The answers given so far are kept.']],
    ['one in a list', (d) => void (at(d, 1)[0]!.fields![0]!.required = true), ['“Name” in “People” has to be answered.']],
    [
      'another key',
      (d) => void (Object.assign(phone(d), { key: 'mobile', renamedFrom: 'phone' }), (d.logic!.rules[0]!.target = 'mobile')),
      ['“Telephone” is stored under “mobile” now, and its answers go with it.'],
    ],
    ['another kind', (d) => void Object.assign(town(d), { type: 'radio' }), ['“Town” is another kind of question now: Radio buttons. It was: Dropdown.']],
    ['another wording', (d) => void (phone(d).label = 'Mobile'), ['“Telephone” is asked as “Mobile”.']],
    [
      'a text that asks nothing',
      (d) => void (at(d, 1)[3]!.label = 'We come at nine.'),
      ['The text “We come between eight and ten.” reads “We come at nine.” now.'],
    ],
    ['an option less', (d) => void town(d).options!.pop(), ['“Town” no longer offers “Basel”.']],
    [
      'two options more',
      (d) => void town(d).options!.push({ value: 'zug', label: 'Zug' }, { value: 'chur', label: 'Chur' }),
      ['“Town” also offers “Zug” and “Chur”.'],
    ],
    ['an option that says something else', (d) => void (town(d).options![0]!.label = 'Berne'), ['In “Town”, “Bern” reads “Berne” now.']],
    ['a tighter limit', (d) => void (phone(d).maxLength = 10), ['“Telephone”: the most characters is 10 now, and was 20.']],
    ['a limit less', (d) => void delete phone(d).maxLength, ['“Telephone”: the most characters is no longer limited, and was 20.']],
    [
      'one looser and one tighter',
      (d) => void Object.assign(phone(d), { maxLength: 30, minLength: 5 }),
      ['“Telephone”: the fewest characters is 5 now.', '“Telephone”: the most characters is 30 now, and was 20.'],
    ],
    ['a smaller file', (d) => void (at(d, 1)[2]!.maxFileSize = 2_000_000), ['“Photo”: the largest file is 2 MB now, and was 5 MB.']],
    ['a shape for the answer', (d) => void (phone(d).format = 'email'), ['“Telephone”: it has to be an email address.']],
    ['a help text', (d) => void (phone(d).description = 'With the area code.'), ['“Telephone” has another help text: “With the area code.”.']],
    ['what becomes of a hidden answer', (d) => void (phone(d).clearOnHide = false), ['“Telephone” keeps its answer while it is hidden.']],
    [
      'a question in a list that is renamed',
      (d) => void Object.assign(at(d, 1)[0]!, { key: 'persons', renamedFrom: 'people', fields: [field('name', 'Full name')] }),
      ['“People” is stored under “persons” now, and its answers go with it.', '“Name” is asked as “Full name”.'],
    ],
    [
      'what nobody is asked for',
      (d) => void at(d, 1).push({ key: 'campaign', type: 'hidden', label: 'Campaign' }),
      ['New in the form, and no question: “Campaign”.'],
    ],
    ['a language by a name of its own', (d) => void (d.i18n!.messages['de_CH'] = { reason: 'Grund' }), ['The form can be read in “de_CH”.']],
    ['a rule less', (d) => void (d.logic!.rules = []), ['“Telephone” loses a rule: when it is asked.']],
    ['another rule', (d) => void Object.assign(d.logic!.rules[0]!, { cel: 'true' }), ['“Telephone” has a changed rule: when it is asked.']],
    ['a rule for a page', (d) => void d.logic!.rules.push({ target: 'you', kind: 'skip', cel: 'false' }), ['“You” has a new rule: when it is passed over.']],
    [
      'a question that takes its rule along',
      (d) => void (at(d, 0).shift(), (d.logic!.rules = [])),
      ['“Telephone” is no longer asked. The answers given so far are kept.'],
    ],
    ['a list that takes its questions along', (d) => void at(d, 1).shift(), ['“People” is no longer asked. The answers given so far are kept.']],
    ['another title', (d) => void (d.title = 'House call'), ['The form is called “House call” now. It was “Visit”.']],
    ['a word in the language it is written in', (d) => void (d.i18n!.messages['en']!['reason'] = 'Why we come'), ['“Reason” reads “Why we come” now.']],
    ['a word in another', (d) => void (d.i18n!.messages['fr']!['reason'] = 'Raison'), ['In French, “Motif” reads “Raison” now.']],
    ['a language more', (d) => void (d.i18n!.messages['de'] = { reason: 'Grund' }), ['The form can be read in German.']],
    ['a translation more', (d) => void Object.assign(d.i18n!.messages['fr']!, { a: 'x', b: 'y' }), ['2 texts more in French.']],
    ['another arrangement', (d) => void d.layouts![0]!.nodes.push({ kind: 'field', path: 'phone' }), ['The questions are arranged another way.']],
    // Nothing to an answer, so the comparison says nothing of them, and somebody who had moved a question read a heading and no change.
    ['questions in another order', (d) => void at(d, 0).reverse(), ['The questions are in another order.']],
    ['options in another order', (d) => void town(d).options!.reverse(), ['“Town” lists its options in another order.']],
    ['pages in another order', (d) => void pages(d).reverse(), ['The pages are in another order.']],
    ['another name for a page', (d) => void (pages(d)[0]!.label = 'About you'), ['The page “You” is called “About you” now.']],
    ['a question on another page', (d) => void at(d, 1).push(at(d, 0).pop()!), ['“Town” stands on the page “They” now.']],
    [
      'a question on another page, and those it leaves in another order',
      (d) => (at(d, 0).push(field('street', 'Street')), at(d, 0).reverse(), void at(d, 1).push(at(d, 0).splice(1, 1)[0]!)),
      ['New question: “Street”.', '“Town” stands on the page “They” now.'],
    ],
    [
      'one moved away and two that change places',
      (d) => (at(d, 1).push(at(d, 0).pop()!), void at(d, 1).unshift(at(d, 1).splice(1, 1)[0]!)),
      ['“Town” stands on the page “They” now.', 'The questions are in another order.'],
    ],
    ['no pages any more', (d) => void (d.model.fields = [...at(d, 0), ...at(d, 1)]), ['The form is no longer divided into pages.']],
  ])('is said by the name of the question: %s', (_what, edit, said) => {
    expect(after(edit)).toEqual(said)
  })

  test('says which question a rule is for, where a question in a group has the name of a kind of rule', () => {
    // The path of the one begins as the path of the other, and the group was told to have a changed rule.
    const grouped = (cel: string): FormSchema => ({
      specVersion: '7',
      id: 'g',
      title: 'G',
      model: { fields: [{ key: 'g', type: 'group', label: 'Lamp', fields: [{ key: 'visible', type: 'number', label: 'Seen from' }] }] },
      logic: {
        rules: [
          { target: 'g', kind: 'visible', cel: 'true' },
          { target: 'g.visible', kind: 'validate', cel, code: 'far' },
        ],
      },
    })
    const [one, other] = [grouped('g.visible > 1.0'), grouped('g.visible > 2.0')]
    expect(changesInWords(diffSchemas(one, other), one, other).map(({ said }) => said)).toEqual([
      '“Seen from” in “Lamp” has a changed rule: which answers are accepted.',
    ])
  })

  test('says what may matter to the responses first', () => {
    const draft = structuredClone(form)
    phone(draft).label = 'Mobile'
    phone(draft).description = 'Your own.'
    town(draft).required = true
    expect(changesInWords(diffSchemas(form, draft), form, draft).map(({ said, matters }) => [said, matters])).toEqual([
      ['“Town” has to be answered.', true],
      ['“Mobile” has another help text: “Your own.”.', false],
      ['“Telephone” is asked as “Mobile”.', false],
    ])
  })

  test('has a sentence for each kind of change the comparison knows', () => {
    // Read out of the comparison itself: a kind added there and not here would be said in the format's words, to somebody who does not
    // know the format, and nothing would fail. `document.changed` is the comparison's own word for what it does not know either.
    const sources = Object.values(
      import.meta.glob<string>('../../../packages/spec/src/{diff,diff-fields,diff-rules}.ts', { query: '?raw', import: 'default', eager: true }),
    )
    const kinds = new Set(sources.flatMap((source) => [...source.matchAll(/kind: '([a-zA-Z.]+)'/g)].map(([, kind]) => kind!)))
    expect(kinds.size).toBeGreaterThan(15)
    const path = (kind: string): string =>
      kind.startsWith('field.')
        ? 'model.fields.phone'
        : kind.startsWith('rule.')
          ? 'logic.rules.phone.visible'
          : kind === 'text.changed'
            ? 'i18n.messages.en'
            : kind === 'layout.changed'
              ? 'layouts.web'
              : 'title'
    const without = [...kinds].filter((kind) =>
      changesInWords([{ kind, path: path(kind), severity: 'lossy', detail: 'DETAIL' }], form, form).some(({ said }) => said.includes('DETAIL')),
    )
    expect(without).toEqual(['document.changed'])
  })

  test('and one that it does not know is said in the comparison’s words, not left out', () => {
    expect(changesInWords([{ kind: 'field.unheardOf', path: 'model.fields.phone', severity: 'lossy', detail: 'Something else.' }], form, form)).toEqual([
      { said: 'model.fields.phone: Something else.', matters: true },
    ])
  })

  test('knows a question by where it came from, though another stands where it stood', () => {
    // "City" takes over the key that "Fax" had, and "Fax" is gone. By its key it was told as Fax, asked as City.
    const of = (fields: FormSchema['model']['fields']): FormSchema => ({ specVersion: '7', id: 'visit', title: 'Visit', model: { fields } })
    const [was, now] = [of([field('fax', 'Fax'), field('town', 'Town')]), of([field('fax', 'City', { renamedFrom: 'town' })])]
    expect(changesInWords(diffSchemas(was, now), was, now).map(({ said }) => said)).toEqual([
      '“Fax” is no longer asked. The answers given so far are kept.',
      '“Town” is asked as “City”.',
      '“City” is stored under “fax” now, and its answers go with it.',
    ])
  })

  test('never says that something changes and then nothing', () => {
    // Two forms that differ, and a comparison that found nothing: whoever reads a heading over an empty list does not know what they publish.
    const draft = structuredClone(form)
    Object.assign(draft, { somethingNew: true })
    expect(changesInWords([], form, draft)).toEqual([{ said: 'Something changed that there is no sentence for. The JSON view shows it.', matters: true }])
  })
})

describe('what stands in the way of an answer', () => {
  test('is said as whoever fills the form in would read it, by the author’s own words where there are some', () => {
    const own: FormSchema = {
      ...form,
      logic: { rules: [{ target: 'phone', kind: 'validate', cel: 'false', code: 'tooYoung', message: 'Travellers must be 18 or older.' }] },
    }
    expect(refusalInWords(own, 'phone', 'tooYoung')).toBe('“Telephone”: Travellers must be 18 or older.')
    expect(refusalInWords(own, 'people[].name', 'required')).toBe('“Name” in “People”: This question needs an answer.')
  })
})
