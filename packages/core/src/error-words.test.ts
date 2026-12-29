import { describe, expect, test } from 'vitest'
import { parseNumberEntry } from '@formancy/spec'
import type { FieldDef } from '@formancy/spec'
import { errorSentence } from './error-words.js'
import type { BuiltInErrorCode } from './error-codes.js'
import { createFormText } from './words.js'

/**
 * What a field says for each of its errors (0191).
 *
 * The renderers drew the engine's codes — `required, minLength` under a question somebody
 * is answering, in English under a German form, and in the error summary set into a German
 * sentence. The codes stay the engine's vocabulary and the API's; this is what a person
 * reads instead, from the same catalogue as the renderers' other words, so a host changes
 * or adds a language for errors exactly as it does for the buttons.
 */
const english = createFormText({ locale: 'en' })
const german = createFormText({ locale: 'de' })
const french = createFormText({ locale: 'fr' })
const swiss = createFormText({ locale: 'en', separators: { group: "'", decimal: '.' } })

const text: FieldDef = { key: 'name', type: 'text', minLength: 5, maxLength: 40 }

/** Every code the engine reports of its own accord, with a field that could report it. */
const EVERY_CODE: Record<BuiltInErrorCode, FieldDef> = {
  required: text,
  invalid: text,
  check_unavailable: text,
  too_much: text,
  type: text,
  option: { key: 'c', type: 'select' },
  duplicate: { key: 'r', type: 'ranking' },
  exclusive: { key: 's', type: 'selectboxes' },
  row: { key: 'm', type: 'matrix' },
  min: { key: 'n', type: 'number', min: 1 },
  max: { key: 'n', type: 'number', max: 9 },
  step: { key: 'n', type: 'number', step: 5 },
  minLength: text,
  maxLength: text,
  pattern: { key: 'p', type: 'text', pattern: '[A-Z]{3}' },
  mask: { key: 'p', type: 'text', mask: '999' },
  email: { key: 'e', type: 'text', format: 'email' },
  url: { key: 'u', type: 'text', format: 'url' },
  uuid: { key: 'u', type: 'text', format: 'uuid' },
  shape: { key: 'd', type: 'date' },
  earliest: { key: 'd', type: 'date', earliest: '2027-05-03' },
  latest: { key: 'd', type: 'date', latest: '2027-05-03' },
  minItems: { key: 't', type: 'selectboxes', minItems: 2 },
  maxItems: { key: 't', type: 'selectboxes', maxItems: 2 },
  maxFileSize: { key: 'f', type: 'file', maxFileSize: 2_000_000 },
  accept: { key: 'f', type: 'file', accept: ['.pdf', 'image/*'] },
  box: { key: 's', type: 'signature', box: [100, 50] },
  maxPoints: { key: 's', type: 'signature', maxPoints: 500 },
}

describe('an error is said, not coded', () => {
  // A code with no sentence would be drawn as the code: the defect this exists to end, back
  // for one code in one language without anything noticing.
  test.each(['en', 'de', 'fr'])('every code the engine reports has a sentence in %s, with nothing left unfilled', (locale) => {
    const say = createFormText({ locale })
    for (const [code, def] of Object.entries(EVERY_CODE)) {
      const sentence = errorSentence(say, def, code)
      expect(sentence, `${code} in ${locale}`).not.toBe(code)
      expect(sentence, `${code} in ${locale}`).not.toMatch(/\{[a-z]+\}/i)
    }
  })

  test('in the reader’s language', () => {
    expect(errorSentence(english, text, 'required')).toBe('This question needs an answer.')
    expect(errorSentence(german, text, 'required')).toBe('Diese Frage braucht eine Antwort.')
    expect(errorSentence(french, text, 'required')).toBe('Cette question attend une réponse.')
  })

  // "Too short" says what is wrong and not what would be right; the field knows its bound.
  test('with the field’s own limit in it', () => {
    expect(errorSentence(english, text, 'minLength')).toBe('Enter at least 5 characters.')
    expect(errorSentence(english, { key: 'n', type: 'number', min: 1500 }, 'min')).toBe('Enter 1,500 or more.')
    expect(errorSentence(german, { key: 'n', type: 'number', min: 1500 }, 'min')).toBe('Geben Sie 1.500 oder mehr ein.')
    expect(errorSentence(english, EVERY_CODE.maxFileSize, 'maxFileSize')).toBe('A file can be at most 2 MB.')
    expect(errorSentence(english, EVERY_CODE.accept, 'accept')).toBe('Attach a file of one of these types: .pdf and image/*.')
  })

  // A bound was said through `Intl.NumberFormat`'s defaults, which keep three places: a `min` of
  // 0.0005 was said "0.001", a bound the field does not have, so a person entering 0.0007 was told
  // to enter 0.001 or more (Node 24.21, ICU 78.3). Every digit is said now (0254).
  test('a bound is said with every digit it has', () => {
    expect(errorSentence(english, { key: 'n', type: 'number', min: 0.0005 }, 'min')).toBe('Enter 0.0005 or more.')
    expect(errorSentence(english, { key: 'n', type: 'number', max: 12.3456 }, 'max')).toBe('Enter 12.3456 or less.')
    expect(errorSentence(english, { key: 'n', type: 'number', step: 0.0001 }, 'step')).toBe(
      errorSentence(english, { key: 'n', type: 'number', step: 1 }, 'step').replace('1', '0.0001'),
    )
  })

  // Somebody who types what the sentence shows them must not be refused again: "1,234" alone is, in an English form.
  test('a number that is refused is shown one its own box takes', () => {
    for (const words of [english, german, french, swiss]) {
      for (const look of [{}, { grouping: false }, { grouping: true }, { decimals: 2 }, { grouping: true, decimals: 0 }]) {
        const example = /[\d.,’'\s]*\d/.exec(errorSentence(words, { key: 'n', type: 'number', ...look }, 'type'))?.[0] ?? ''
        expect(parseNumberEntry(example, look, words.separators), JSON.stringify({ look, example })).toBe(1234.5)
      }
    }
    expect(errorSentence(german, { key: 'n', type: 'number' }, 'type')).toBe('Geben Sie eine Zahl ein, zum Beispiel 1234,5.')
    // As its box shows one, and not grouped as a sentence groups a number: "25,000" is refused, and would read as though it were what is asked for.
    expect(errorSentence(english, { key: 'n', type: 'number' }, 'type')).toBe('Enter a number, such as 1234.5.')
    expect(errorSentence(english, { key: 'n', type: 'number', grouping: true }, 'type')).toBe('Enter a number, such as 1,234.5.')
  })

  // One look: a bound is said as the field shows a number, padded to its places and grouped as it
  // says, with the form's separators — never rounded, since a bound is not computed.
  test('a bound is said as its field shows a number', () => {
    expect(errorSentence(swiss, { key: 'n', type: 'number', min: 1500, grouping: true, decimals: 2 }, 'min')).toBe("Enter 1'500.00 or more.")
    expect(errorSentence(english, { key: 'n', type: 'number', min: 1500, grouping: false }, 'min')).toBe('Enter 1500 or more.')
    expect(errorSentence(english, { key: 'n', type: 'number', max: 0.125, decimals: 2 }, 'max')).toBe('Enter 0.125 or less.')
  })

  test('counted by the language’s rules', () => {
    expect(errorSentence(english, { ...text, minLength: 1 }, 'minLength')).toBe('Enter at least 1 character.')
    expect(errorSentence(english, { key: 't', type: 'selectboxes', minItems: 1 }, 'minItems')).toBe('Choose at least 1.')
  })

  // "Choose at least 2" is wrong under a file field and under a repeater: what there must
  // be more of is files, or rows.
  test('a list says what it is a list of', () => {
    expect(errorSentence(english, { key: 'f', type: 'file', minItems: 2 }, 'minItems')).toBe('Attach at least 2 files.')
    expect(errorSentence(english, { key: 'r', type: 'repeater', maxItems: 3 }, 'maxItems')).toBe('Add at most 3 rows.')
    // One without a maxItems of its own holds as many as one can say, and the sentence has to say how many that is.
    expect(errorSentence(english, { key: 'r', type: 'repeater' }, 'maxItems')).toBe('Add at most 1000 rows.')
  })

  // A required tick box is a consent gate: "needs an answer" is wrong when unticked IS an
  // answer, and only a tick satisfies it.
  test('a required tick box asks for the tick', () => {
    expect(errorSentence(english, { key: 'ok', type: 'checkbox' }, 'required')).toBe('Tick this box to continue.')
  })

  // "Needs an answer" under a list of rows, or under a file picker, asks for something the
  // person cannot type: what is missing is a row, or a file.
  test('a required repeater asks for a row, and a required file field for a file', () => {
    expect(errorSentence(english, { key: 'r', type: 'repeater' }, 'required')).toBe('Add at least one row.')
    expect(errorSentence(german, { key: 'f', type: 'file' }, 'required')).toBe('Hängen Sie eine Datei an.')
  })

  // A date bound is shown as a date in the reader's language, not in the stored form.
  test('a date is written as the reader writes one', () => {
    expect(errorSentence(english, EVERY_CODE.earliest, 'earliest')).toBe('Enter 3 May 2027 or later.')
    expect(errorSentence(german, EVERY_CODE.earliest, 'earliest')).toBe('Frühestens: 3. Mai 2027.')
  })

  // A field without a precision is 0.13.0's in every respect, its sentences among them.
  test('a temporal answer of the wrong shape, on a field without a precision, is asked for in version 5’s form', () => {
    expect(errorSentence(english, { key: 't', type: 'time' }, 'shape')).toBe('Enter it as HH:MM.')
    expect(errorSentence(english, { key: 'd', type: 'datetime' }, 'shape')).toBe('Enter it as YYYY-MM-DDTHH:MM:SSZ.')
  })

  // "Enter it as HH:MM" under a time stored to the millisecond asks for an answer the field refuses.
  test('a temporal answer of the wrong shape, on a field with a precision, is asked for at its width', () => {
    expect(errorSentence(english, { key: 't', type: 'time', precision: 3 }, 'shape')).toBe('Enter it as 09:30:00.000.')
    expect(errorSentence(french, { key: 't', type: 'time', precision: 0 }, 'shape')).toBe('Saisissez la réponse sous la forme 09:30:00.')
  })

  // Such a field refuses 30 February as `shape` too, and a sentence giving only the form would ask
  // for what the answer already has.
  test('an instant of the wrong shape, on a field with a precision, is also asked for on a day that exists', () => {
    const at: FieldDef = { key: 'd', type: 'datetime', precision: 6 }
    expect(errorSentence(english, at, 'shape')).toMatch(/, on a day the calendar has\.$/)
    expect(errorSentence(german, at, 'shape')).toMatch(/ ein, an einem Tag, den es gibt\.$/)
    expect(errorSentence(french, at, 'shape')).toMatch(/, à une date qui existe\.$/)
  })

  // The sentence sits under a control typed on the person's own clock, with a space and no zone.
  // Given the stored form, `2026-10-08T09:30:00.000000Z`, a person copying it types a `T` the mask
  // has no place for, and an instant in UTC that is not the clock they are asked for.
  test('an instant of the wrong shape, on a field with a precision, is asked for as it is typed', () => {
    const at: FieldDef = { key: 'd', type: 'datetime', precision: 6 }
    expect(errorSentence(english, at, 'shape')).toBe('Enter it as 2026-10-08 09:30:00.000000, on a day the calendar has.')
    expect(errorSentence(german, at, 'shape')).toBe('Geben Sie die Antwort als 2026-10-08 09:30:00.000000 ein, an einem Tag, den es gibt.')
    expect(errorSentence(french, { ...at, precision: 0 }, 'shape')).toBe('Saisissez la réponse sous la forme 2026-10-08 09:30:00, à une date qui existe.')
  })

  // A validate rule's own code and its message are the author's words, and the catalogue
  // has nothing better to say than what the author wrote.
  test('a code the catalogue does not know is said as itself', () => {
    expect(errorSentence(english, text, 'tooEarly')).toBe('tooEarly')
    expect(errorSentence(english, text, 'Pick a date after your arrival.')).toBe('Pick a date after your arrival.')
  })

  test('a host words an error as it words a button', () => {
    const host = createFormText({ locale: 'en', words: { en: { 'error.required': 'Please answer this.' } } })
    expect(errorSentence(host, text, 'required')).toBe('Please answer this.')
  })
})
