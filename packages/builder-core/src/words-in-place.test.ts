import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { duplicateField } from './duplicate.js'
import { createBuilderSession } from './session.js'
import { inWords, offerFieldWords, offerLayoutWords, languageEdited } from './words-in-place.js'

/**
 * A property panel edits what a form says, and a translated form says it by reference (0288).
 * The panels showed an empty box for a reference and wrote what was typed over it, so one word
 * typed in one language took the words of every language away.
 */
const translated = (): FormSchema => ({
  specVersion: '5',
  id: 'leave',
  title: 'Leave',
  model: {
    fields: [
      { key: 'name', type: 'text', label: { $t: 'name' }, description: { $t: 'name.help' }, placeholder: 'Ada' },
      {
        key: 'kind',
        type: 'radio',
        label: { $t: 'kind' },
        options: [
          { value: 'holiday', label: { $t: 'kind.holiday' }, image: { src: 'https://example.com/sun.png', alt: { $t: 'kind.holiday.alt' } } },
          { value: 'other', label: { $t: 'kind.other' } },
          { value: 'none', label: 'None' },
        ],
      },
      {
        key: 'days',
        type: 'repeater',
        widget: 'datagrid',
        label: { $t: 'days' },
        columns: [{ field: 'date', header: { $t: 'days.date' }, width: 2 }],
        fields: [{ key: 'date', type: 'date', label: { $t: 'days.date.long' } }],
      },
    ],
  },
  layouts: [
    {
      name: 'web',
      nodes: [
        {
          kind: 'section',
          label: { $t: 'about' },
          children: [
            { kind: 'field', path: 'name' },
            { kind: 'field', path: 'kind' },
            { kind: 'field', path: 'days' },
          ],
        },
      ],
    },
  ],
  i18n: {
    defaultLocale: 'en',
    messages: {
      en: {
        name: 'Name',
        'name.help': 'As in your passport',
        kind: 'Kind of leave',
        'kind.holiday': 'Holiday',
        'kind.holiday.alt': 'A sun',
        'kind.other': 'Other',
        days: 'Days',
        'days.date': 'Date',
        'days.date.long': 'Which day',
        about: 'About you',
      },
      de: {
        name: 'Name',
        'name.help': 'Wie im Pass',
        kind: 'Abwesenheitsart',
        'kind.holiday': 'Ferien',
        'kind.holiday.alt': 'Eine Sonne',
        'kind.other': 'Andere',
        'days.date': 'Datum',
        about: 'Über dich',
      },
    },
  },
})

const opened = (schema: FormSchema = translated()) => createBuilderSession(schema)
type Session = ReturnType<typeof opened>
const fieldAt = (session: Session, index: number): Record<string, unknown> => session.document().model.fields[index] as unknown as Record<string, unknown>
/** A list as a panel edits it. */
const shownOf = (session: Session, index: number, property: string) =>
  inWords(session.document(), fieldAt(session, index)[property]) as Array<Record<string, unknown>>
/** As an editor and the session read it: what an item remembers of its origin is not in its JSON. */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value)) as unknown
const says = (session: Session, locale: string, id: string): string | undefined => session.document().i18n?.messages[locale]?.[id]

describe('what a panel shows of a translated text', () => {
  test('is what it says in the language the form is written in, however deep it lies', () => {
    const session = opened()
    const words = (index: number, property: string): unknown => plain(inWords(session.document(), fieldAt(session, index)[property]))

    expect(words(0, 'label')).toBe('Name')
    // A picture's description and a choice's label are texts too, and showed empty as well.
    expect(words(1, 'options')).toEqual([
      { value: 'holiday', label: 'Holiday', image: { src: 'https://example.com/sun.png', alt: 'A sun' } },
      { value: 'other', label: 'Other' },
      { value: 'none', label: 'None' },
    ])
    expect(words(2, 'columns')).toEqual([{ field: 'date', header: 'Date', width: 2 }])
  })

  test('leaves alone what is no reference, absent included', () => {
    const { model, i18n } = translated()
    expect(inWords({ i18n: i18n! }, model.fields[0]!.placeholder)).toBe('Ada')
    expect(inWords({ i18n: i18n! }, undefined)).toBeUndefined()
    expect(inWords({ i18n: i18n! }, 12)).toBe(12)
  })

  test('is empty for a message its language has not got, so a panel never shows an id', () => {
    const schema = translated()
    delete schema.i18n!.messages['en']!['name']
    expect(inWords(schema, schema.model.fields[0]!.label)).toBe('')
  })
})

describe('typing over a translated text', () => {
  test('changes the words of that language and keeps the others', () => {
    const session = opened()

    offerFieldWords(session, ['name'], 'label', 'Full name')

    expect(fieldAt(session, 0)['label']).toEqual({ $t: 'name' })
    expect(says(session, 'en', 'name')).toBe('Full name')
    expect(says(session, 'de', 'name')).toBe('Name')
  })

  test.each([
    { text: 'label', typed: 'Full name' },
    { text: 'description', typed: 'As on your card' },
    { text: 'placeholder', typed: 'Grace' },
  ])('does so for a $text', ({ text, typed }) => {
    const schema = translated()
    const name = schema.model.fields[0] as unknown as Record<string, unknown>
    name['placeholder'] = { $t: 'name.placeholder' }
    schema.i18n!.messages['en']!['name.placeholder'] = 'Ada'
    schema.i18n!.messages['de']!['name.placeholder'] = 'Heidi'
    const session = opened(schema)

    offerFieldWords(session, ['name'], text, typed)

    expect(fieldAt(session, 0)[text]).toEqual(name[text])
    expect(says(session, 'en', (name[text] as { $t: string }).$t)).toBe(typed)
    expect(session.document().i18n!.messages['de']).toEqual(schema.i18n!.messages['de'])
  })

  test('does so for a picture’s description', () => {
    const session = opened()
    const [holiday, ...rest] = shownOf(session, 1, 'options')

    offerFieldWords(session, ['kind'], 'options', [{ ...holiday, image: { src: 'https://example.com/sun.png', alt: 'A beach' } }, ...rest])

    expect(fieldAt(session, 1)['options']).toEqual(translated().model.fields[1]!.options)
    expect(says(session, 'en', 'kind.holiday.alt')).toBe('A beach')
    expect(session.document().i18n!.messages['de']).toEqual(translated().i18n!.messages['de'])
  })

  test('is one step to undo', () => {
    const session = opened()

    offerFieldWords(session, ['name'], 'label', 'Full name')
    session.undo()

    expect(session.document()).toEqual(translated())
  })

  test('changes one choice’s label and leaves the list’s references alone', () => {
    const session = opened()
    const shown = shownOf(session, 1, 'options')

    offerFieldWords(
      session,
      ['kind'],
      'options',
      shown.map((option, at) => (at === 0 ? { ...option, label: 'Annual leave' } : option)),
    )

    expect(fieldAt(session, 1)['options']).toEqual(translated().model.fields[1]!.options)
    expect(says(session, 'en', 'kind.holiday')).toBe('Annual leave')
    expect(says(session, 'de', 'kind.holiday')).toBe('Ferien')
  })

  test('a choice’s stored value changes without costing its translated label', () => {
    const session = opened()
    const shown = shownOf(session, 1, 'options')

    offerFieldWords(
      session,
      ['kind'],
      'options',
      shown.map((option, at) => (at === 1 ? { ...option, value: 'else' } : option)),
    )

    expect((fieldAt(session, 1)['options'] as unknown[])[1]).toEqual({ value: 'else', label: { $t: 'kind.other' } })
  })

  // By position, the choice after the removed one would have been given the removed one's
  // reference, and so its words in every language but the one on the screen.
  test('removing a choice leaves the ones after it their own translations', () => {
    const session = opened()
    const shown = shownOf(session, 1, 'options')

    offerFieldWords(session, ['kind'], 'options', shown.slice(1))

    expect(fieldAt(session, 1)['options']).toEqual([
      { value: 'other', label: { $t: 'kind.other' } },
      { value: 'none', label: 'None' },
    ])
    expect(says(session, 'en', 'kind.other')).toBe('Other')
  })

  test('adding a choice keeps the references of those there', () => {
    const session = opened()
    const shown = shownOf(session, 1, 'options')

    offerFieldWords(session, ['kind'], 'options', [...shown, { value: 'option-4', label: 'New choice' }])

    expect(fieldAt(session, 1)['options']).toEqual([...translated().model.fields[1]!.options!, { value: 'option-4', label: 'New choice' }])
  })

  test('reaches a column’s heading and a section’s', () => {
    const session = opened()

    offerFieldWords(session, ['days'], 'columns', [{ ...shownOf(session, 2, 'columns')[0], header: 'Day' }])
    offerLayoutWords(session, { layout: 'web', path: [0] }, 'label', 'You')

    expect(fieldAt(session, 2)['columns']).toEqual([{ field: 'date', header: { $t: 'days.date' }, width: 2 }])
    expect(says(session, 'en', 'days.date')).toBe('Day')
    expect(says(session, 'de', 'days.date')).toBe('Datum')
    expect(session.document().layouts?.[0]?.nodes[0]).toMatchObject({ kind: 'section', label: { $t: 'about' } })
    expect(says(session, 'en', 'about')).toBe('You')
    expect(says(session, 'de', 'about')).toBe('Über dich')
  })

  test('reaches a matrix’s row, which a list editor changes as it does a choice', () => {
    const schema = translated()
    schema.model.fields.push({
      key: 'rate',
      type: 'matrix',
      label: 'Rate',
      rows: [{ value: 'food', label: { $t: 'rate.food' } }],
      options: [
        { value: 'good', label: 'Good' },
        { value: 'bad', label: 'Bad' },
      ],
    })
    schema.i18n!.messages['en']!['rate.food'] = 'Food'
    schema.i18n!.messages['de']!['rate.food'] = 'Das Essen'
    const session = opened(schema)

    offerFieldWords(session, ['rate'], 'rows', [{ ...shownOf(session, 3, 'rows')[0], label: 'The food' }])

    expect(fieldAt(session, 3)['rows']).toEqual([{ value: 'food', label: { $t: 'rate.food' } }])
    expect(says(session, 'en', 'rate.food')).toBe('The food')
    expect(says(session, 'de', 'rate.food')).toBe('Das Essen')
  })

  test('a text that is no reference is written as it always was, and removed when emptied', () => {
    const session = opened()

    offerFieldWords(session, ['name'], 'placeholder', 'Grace')
    expect(fieldAt(session, 0)['placeholder']).toBe('Grace')

    offerFieldWords(session, ['name'], 'placeholder', undefined)
    expect('placeholder' in fieldAt(session, 0)).toBe(false)
  })
})

describe('emptying a translated text', () => {
  // Somebody who clears a box to type afresh passes through an empty one. Taken at its word, the
  // reference went with the last letter, and what came next was a literal in every language.
  test('takes nothing away while the box is still being typed in', () => {
    const session = opened()

    offerFieldWords(session, ['name'], 'description', undefined)
    expect(fieldAt(session, 0)['description']).toEqual({ $t: 'name.help' })

    offerFieldWords(session, ['name'], 'description', 'As on your card')
    expect(fieldAt(session, 0)['description']).toEqual({ $t: 'name.help' })
    expect(says(session, 'en', 'name.help')).toBe('As on your card')
    expect(says(session, 'de', 'name.help')).toBe('Wie im Pass')
  })

  test('and takes the text away, in every language, once the box is left empty', () => {
    const session = opened()

    offerFieldWords(session, ['name'], 'description', undefined, 'left')

    expect('description' in fieldAt(session, 0)).toBe(false)
    // Kept in the catalogue, as every message nothing refers to is (0084).
    expect(session.orphanedMessages()).toContain('name.help')
  })

  test('holds for a picture’s description inside a list too', () => {
    const session = opened()
    const [holiday, ...rest] = shownOf(session, 1, 'options')
    const cleared = [{ ...holiday, image: { src: 'https://example.com/sun.png' } }, ...rest]

    offerFieldWords(session, ['kind'], 'options', cleared)
    expect((fieldAt(session, 1)['options'] as Array<{ image?: unknown }>)[0]!.image).toEqual({
      src: 'https://example.com/sun.png',
      alt: { $t: 'kind.holiday.alt' },
    })

    offerFieldWords(session, ['kind'], 'options', cleared, 'left')
    expect((fieldAt(session, 1)['options'] as Array<{ image?: unknown }>)[0]!.image).toEqual({ src: 'https://example.com/sun.png' })
  })

  test('leaving a box nobody emptied is no edit, so it is nothing to undo', () => {
    const session = opened()
    offerFieldWords(session, ['name'], 'label', 'Name', 'left')
    offerFieldWords(session, ['name'], 'placeholder', undefined, 'left')
    expect(session.canUndo()).toBe(false)
  })
})

describe('which language a panel edits', () => {
  test('is said where a text is translated and there is another language to keep', () => {
    const session = opened()
    expect(languageEdited(session.document(), session.document().model.fields[0])).toBe('en')
  })

  test('is not said for plain words, nor where the form has one language', () => {
    const schema = translated()
    expect(languageEdited(schema, { key: 'plain', type: 'text', label: 'Plain' })).toBeUndefined()
    delete schema.i18n!.messages['de']
    expect(languageEdited(schema, schema.model.fields[0])).toBeUndefined()
  })
})

/** Each of these gave a text the words of another, or lost some, in the first version of this. */
describe('an item keeps its own words', () => {
  test('beside one with the same stored value, when that one goes', () => {
    const schema = translated()
    schema.model.fields[1]!.options![1]!.value = 'holiday'
    const session = opened(schema)

    offerFieldWords(session, ['kind'], 'options', shownOf(session, 1, 'options').slice(1))

    expect((fieldAt(session, 1)['options'] as unknown[])[0]).toEqual({ value: 'holiday', label: { $t: 'kind.other' } })
    expect(session.document().i18n).toEqual(schema.i18n)
  })

  test('and an added item starts with none, wherever the list was before', () => {
    const session = opened()
    const [, , none] = shownOf(session, 1, 'options')

    // Two gone and one new, in one edit: an editor whose document refused the steps between.
    offerFieldWords(session, ['kind'], 'options', [none, { value: 'new', label: 'New choice' }])

    expect(fieldAt(session, 1)['options']).toEqual([
      { value: 'none', label: 'None' },
      { value: 'new', label: 'New choice' },
    ])
    expect(session.document().i18n).toEqual(translated().i18n)
  })

  test('and a list put in another order takes its words along', () => {
    const session = opened()
    const [holiday, other, none] = shownOf(session, 1, 'options')

    offerFieldWords(session, ['kind'], 'options', [other, holiday, none])

    expect((fieldAt(session, 1)['options'] as Array<{ label: unknown }>).map(({ label }) => label)).toEqual([
      { $t: 'kind.other' },
      { $t: 'kind.holiday' },
      'None',
    ])
    expect(session.document().i18n).toEqual(translated().i18n)
  })

  test('an edit the validator refuses changes no words either, and is nothing to undo', () => {
    const session = opened()
    const [holiday, ...rest] = shownOf(session, 1, 'options')

    offerFieldWords(session, ['kind'], 'options', [{ ...holiday, label: 'Annual leave', value: '' }, ...rest])

    expect(session.document()).toEqual(translated())
    expect(session.canUndo()).toBe(false)
  })

  test('a word changed in a list is one step to undo, whatever order its keys come back in', () => {
    const session = opened()
    const [date] = shownOf(session, 2, 'columns')

    offerFieldWords(
      session,
      ['days'],
      'columns',
      [{ ...date, width: 2, header: 'Day' }].map(({ header, width, ...column }) => ({ ...column, width, header })),
    )
    session.undo()

    expect(session.document()).toEqual(translated())
    expect(session.canUndo()).toBe(false)
  })

  test('a key given as undefined is one that is not there, as in a list nobody translated', () => {
    const session = opened()
    const [date] = shownOf(session, 2, 'columns')

    offerFieldWords(session, ['days'], 'columns', [{ ...date, width: undefined }])

    expect(fieldAt(session, 2)['columns']).toEqual([{ field: 'date', header: { $t: 'days.date' } }])
  })

  test('an empty label leaves the picture’s description beside it free to go', () => {
    const session = opened()
    const [holiday, other, none] = shownOf(session, 1, 'options')

    offerFieldWords(session, ['kind'], 'options', [{ ...holiday, image: { src: 'https://example.com/sun.png' } }, { ...other, label: '' }, none], 'left')

    expect(fieldAt(session, 1)['options']).toEqual([
      { value: 'holiday', label: { $t: 'kind.holiday' }, image: { src: 'https://example.com/sun.png' } },
      { value: 'other', label: { $t: 'kind.other' } },
      { value: 'none', label: 'None' },
    ])
  })
})

describe('a text said in more than one place', () => {
  // Duplicating a field and rewording the copy is what duplicating is for, and the copy refers to
  // the original's messages: the original's question changed with it, on a panel showing the copy.
  test('changes in the one place being edited, and brings every language along', () => {
    const session = opened()
    expect(duplicateField(session, ['kind']).ok).toBe(true)
    const copy = session.document().model.fields[2]!
    expect(copy.label).toEqual({ $t: 'kind' })

    offerFieldWords(session, [copy.key], 'label', 'Kind of absence')
    const [holiday, ...rest] = shownOf(session, 2, 'options')
    offerFieldWords(session, [copy.key], 'options', [{ ...holiday, label: 'Annual leave' }, ...rest])

    const original = session.document().model.fields[1]!
    expect(inWords(session.document(), original.label)).toBe('Kind of leave')
    expect(inWords(session.document(), original.options![0]!.label)).toBe('Holiday')
    expect(fieldAt(session, 2)['label']).toEqual({ $t: 'kind.2' })
    expect(says(session, 'en', 'kind.2')).toBe('Kind of absence')
    expect(says(session, 'de', 'kind.2')).toBe('Abwesenheitsart')
    expect(says(session, 'de', 'kind.holiday.2')).toBe('Ferien')
  })

  // Angular hands an editor its list with the next change detection, and a page drawing a live
  // preview can take longer than somebody takes to type the next letter.
  test('and goes on changing there when the next letter comes before the document it made', () => {
    const session = opened()
    duplicateField(session, ['kind'])
    const copy = session.document().model.fields[2]!
    const [holiday, ...rest] = shownOf(session, 2, 'options')

    offerFieldWords(session, [copy.key], 'options', [{ ...holiday, label: 'Holidays' }, ...rest])
    offerFieldWords(session, [copy.key], 'options', [{ ...holiday, label: 'Holidays!' }, ...rest])

    expect(says(session, 'en', 'kind.holiday')).toBe('Holiday')
    expect(says(session, 'en', 'kind.holiday.2')).toBe('Holidays!')
    expect((fieldAt(session, 2)['options'] as Array<{ label: unknown }>)[0]!.label).toEqual({ $t: 'kind.holiday.2' })

    // Undone, the copy refers to the shared message again, and a letter takes it apart anew.
    session.undo()
    session.undo()
    const [again, ...others] = shownOf(session, 2, 'options')
    offerFieldWords(session, [copy.key], 'options', [{ ...again, label: 'Leave' }, ...others])
    expect(says(session, 'en', 'kind.holiday')).toBe('Holiday')
    expect(says(session, 'de', 'kind.holiday.2')).toBe('Ferien')
  })

  // Undo brings back the very objects an entry was made for, and the id it names is free again.
  test('and an edit taken back leaves nothing behind for the next', () => {
    const schema = translated()
    schema.model.fields[1]!.options![1]!.label = { $t: 'kind.holiday' }
    const session = opened(schema)
    const [holiday, other, none] = shownOf(session, 1, 'options')
    offerFieldWords(session, ['kind'], 'options', [holiday, { ...other, label: 'Other' }, none])
    session.undo()

    const [first, second, third] = shownOf(session, 1, 'options')
    offerFieldWords(session, ['kind'], 'options', [{ ...first, label: 'Leave' }, second, third])
    offerFieldWords(session, ['kind'], 'options', [{ ...first, label: 'Leave!' }, second, third])

    expect(shownOf(session, 1, 'options').map(({ label }) => label)).toEqual(['Leave!', 'Holiday', 'None'])
    expect((fieldAt(session, 1)['options'] as Array<{ label: unknown }>)[1]!.label).toEqual({ $t: 'kind.holiday' })
  })

  test('under an id nothing asks for either', () => {
    const schema = translated()
    schema.model.fields[1]!.label = { $t: 'name' }
    schema.model.fields[1]!.description = { $t: 'name.2' }
    const session = opened(schema)

    offerFieldWords(session, ['name'], 'label', 'Full name')

    expect(fieldAt(session, 0)['label']).toEqual({ $t: 'name.3' })
  })

  test('under an id nobody’s kept words have', () => {
    const schema = translated()
    schema.model.fields[1]!.label = { $t: 'name' }
    schema.i18n!.messages['de']!['name.2'] = 'Von früher'
    const session = opened(schema)

    offerFieldWords(session, ['name'], 'label', 'Full name')

    expect(fieldAt(session, 0)['label']).toEqual({ $t: 'name.3' })
    expect(says(session, 'de', 'name.2')).toBe('Von früher')
  })
})

describe('a box that was empty to begin with', () => {
  // The validator asks for a label's message and not for a description's, so a box can be empty
  // over words another language has: tabbing through it took those away.
  test('is not emptied by being left', () => {
    const schema = translated()
    delete schema.i18n!.messages['en']!['name.help']
    const session = opened(schema)

    offerFieldWords(session, ['name'], 'description', undefined, 'left')

    expect(session.document()).toEqual(schema)
    expect(session.canUndo()).toBe(false)
  })

  test('and typing into it writes the message that was missing', () => {
    const schema = translated()
    delete schema.i18n!.messages['en']!['name.help']
    const session = opened(schema)

    offerFieldWords(session, ['name'], 'description', 'As on your card')

    expect(fieldAt(session, 0)['description']).toEqual({ $t: 'name.help' })
    expect(says(session, 'en', 'name.help')).toBe('As on your card')
    expect(says(session, 'de', 'name.help')).toBe('Wie im Pass')
  })
})

// An id is a name the author chooses (0185), and assigning to this one sets no message.
test('words typed under an id every object has a meaning for are written like any other', () => {
  const schema = translated()
  schema.model.fields[0]!.description = { $t: '__proto__' }
  const session = opened(schema)

  offerFieldWords(session, ['name'], 'description', 'As on your card')

  expect(Object.entries(session.document().i18n!.messages['en']!)).toContainEqual(['__proto__', 'As on your card'])
})

test('a value with no reference reaches a panel as the same object, so an untranslated form is edited as it always was', () => {
  const options = [{ value: 'a', label: 'A' }]
  expect(inWords({}, options)).toBe(options)
})
