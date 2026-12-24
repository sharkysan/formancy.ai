import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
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
        about: 'Über dich',
      },
    },
  },
})

const opened = (schema: FormSchema = translated()) => createBuilderSession(schema)
type Session = ReturnType<typeof opened>
const fieldAt = (session: Session, index: number): Record<string, unknown> => session.document().model.fields[index] as unknown as Record<string, unknown>
const says = (session: Session, locale: string, id: string): string | undefined => session.document().i18n?.messages[locale]?.[id]

describe('what a panel shows of a translated text', () => {
  test('is what it says in the language the form is written in, however deep it lies', () => {
    const session = opened()
    const words = (index: number, property: string): unknown => inWords(session.document(), fieldAt(session, index)[property])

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

  test('is one step to undo', () => {
    const session = opened()

    offerFieldWords(session, ['name'], 'label', 'Full name')
    session.undo()

    expect(session.document()).toEqual(translated())
  })

  test('changes one choice’s label and leaves the list’s references alone', () => {
    const session = opened()
    const shown = inWords(session.document(), fieldAt(session, 1)['options']) as Array<Record<string, unknown>>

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
    const shown = inWords(session.document(), fieldAt(session, 1)['options']) as Array<Record<string, unknown>>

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
    const shown = inWords(session.document(), fieldAt(session, 1)['options']) as unknown[]

    offerFieldWords(session, ['kind'], 'options', shown.slice(1))

    expect(fieldAt(session, 1)['options']).toEqual([
      { value: 'other', label: { $t: 'kind.other' } },
      { value: 'none', label: 'None' },
    ])
    expect(says(session, 'en', 'kind.other')).toBe('Other')
  })

  test('adding a choice keeps the references of those there', () => {
    const session = opened()
    const shown = inWords(session.document(), fieldAt(session, 1)['options']) as unknown[]

    offerFieldWords(session, ['kind'], 'options', [...shown, { value: 'option-4', label: 'New choice' }])

    expect(fieldAt(session, 1)['options']).toEqual([...translated().model.fields[1]!.options!, { value: 'option-4', label: 'New choice' }])
  })

  test('reaches a column’s heading and a section’s', () => {
    const session = opened()

    offerFieldWords(session, ['days'], 'columns', [{ field: 'date', header: 'Day', width: 2 }])
    offerLayoutWords(session, { layout: 'web', path: [0] }, 'label', 'You')

    expect(fieldAt(session, 2)['columns']).toEqual([{ field: 'date', header: { $t: 'days.date' }, width: 2 }])
    expect(says(session, 'en', 'days.date')).toBe('Day')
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
      rows: [{ value: 'food', label: { $t: 'name' } }],
      options: [
        { value: 'good', label: 'Good' },
        { value: 'bad', label: 'Bad' },
      ],
    })
    const session = opened(schema)

    offerFieldWords(session, ['rate'], 'rows', [{ value: 'food', label: 'The food' }])

    expect(fieldAt(session, 3)['rows']).toEqual([{ value: 'food', label: { $t: 'name' } }])
    expect(says(session, 'en', 'name')).toBe('The food')
    expect(says(session, 'de', 'name')).toBe('Name')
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
    const cleared = [
      { value: 'holiday', label: 'Holiday', image: { src: 'https://example.com/sun.png' } },
      { value: 'other', label: 'Other' },
      { value: 'none', label: 'None' },
    ]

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
