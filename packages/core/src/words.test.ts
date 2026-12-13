import { afterEach, describe, expect, test, vi } from 'vitest'
import { FORM_WORDS, createFormText } from './words.js'
import type { FormWordId, Message } from './words.js'
import { FORM_WORDS_DE } from './words-de.js'
import { FORM_WORDS_FR } from './words-fr.js'

/**
 * The renderers' own words — Next, Back, Submit, a row's buttons, every live region —
 * in the language the reader chose for the form.
 *
 * They were English literals in each binding, so a form in German asked its questions in
 * German around English buttons, and React, Angular and Material each wrote theirs
 * separately. One catalogue, read in the engine's locale, is what both renderers draw now
 * ([0171](../../../docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).
 */
const english = (id: FormWordId): string => FORM_WORDS[id] as string

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a form word', () => {
  test('is English when the engine has no locale', () => {
    // An engine over a document with no `i18n` section reports the empty locale.
    const text = createFormText({ locale: '' })

    expect(text('form.next')).toBe('Next')
    expect(text.locale).toBe('en-GB')
  })

  test('is in the engine’s locale, which chooses the shipped language', () => {
    // The defect: the reader chose German for the form and was handed English buttons.
    expect(createFormText({ locale: 'de' })('form.next')).toBe(FORM_WORDS_DE['form.next'])
    expect(createFormText({ locale: 'fr' })('form.next')).toBe(FORM_WORDS_FR['form.next'])
    expect(FORM_WORDS_DE['form.next']).not.toBe(english('form.next'))
  })

  test('and a regional locale is read in its language', () => {
    // A document whose catalogue is keyed `de-CH` would otherwise get English buttons.
    expect(createFormText({ locale: 'de-CH' })('form.submit')).toBe(FORM_WORDS_DE['form.submit'])
  })

  test('is never the browser’s language, nor the machine’s', () => {
    // The form's language is what the reader chose, not what their browser is set to:
    // a German speaker filling an English form on a French laptop reads English.
    vi.stubGlobal('navigator', { language: 'fr-FR', languages: ['fr-FR'] })

    expect(createFormText({ locale: '' })('form.back')).toBe(english('form.back'))
    expect(createFormText({ locale: 'de' })('form.back')).toBe(FORM_WORDS_DE['form.back'])
  })

  test('a host adds a language a message at a time, and the rest is English', () => {
    // A host translating into a language not shipped here does it incrementally; a gap
    // shows English, never an id and never an empty button.
    const text = createFormText({ locale: 'it', words: { it: { 'form.next': 'Avanti' } } })

    expect(text('form.next')).toBe('Avanti')
    expect(text('form.back')).toBe(english('form.back'))
    expect(text.locale).toBe('it')
  })

  test('a host’s English is read for a form with no locale, and before the shipped English for any', () => {
    // An engine over a document with no `i18n` section has the empty locale, and the host's
    // words were never looked at for it: `{ en: { 'form.submit': 'Send' } }` drew Submit on
    // the commonest kind of form, while `locale` said the words were English.
    const words = { en: { 'form.submit': 'Send' }, 'en-GB': { 'form.back': 'Go back' } }

    expect(createFormText({ locale: '', words })('form.submit')).toBe('Send')
    expect(createFormText({ locale: '', words })('form.back')).toBe('Go back')
    // An Italian reader of a host that translated nothing into Italian reads the host's
    // English, not the shipped English it replaced.
    expect(createFormText({ locale: 'it', words })('form.submit')).toBe('Send')
    // And a language that has the word still says it.
    expect(createFormText({ locale: 'de', words })('form.submit')).toBe(FORM_WORDS_DE['form.submit'])
  })

  test('a host overrides one word of a shipped language and keeps the others', () => {
    const text = createFormText({ locale: 'de', words: { de: { 'form.submit': 'Senden' } } })

    expect(text('form.submit')).toBe('Senden')
    expect(text('form.next')).toBe(FORM_WORDS_DE['form.next'])
  })

  test('a host’s word for the region wins over its word for the language', () => {
    const text = createFormText({
      locale: 'de-CH',
      words: { 'de-CH': { 'form.submit': 'Abschicken' }, de: { 'form.submit': 'Senden', 'form.next': 'Vor' } },
    })

    expect(text('form.submit')).toBe('Abschicken')
    expect(text('form.next')).toBe('Vor')
  })

  test('fills its placeholders, and leaves one it was not given visible', () => {
    const text = createFormText({ locale: 'de' })

    expect(text('repeater.add', { label: 'Kontakt' })).toContain('Kontakt')
    // "Add ." reads as a word and hides that a value never arrived.
    expect(text('repeater.add')).toContain('{label}')
  })

  test('is counted by the rules of the language it is written in', () => {
    const en = createFormText({ locale: '' })
    const de = createFormText({ locale: 'de' })
    const fr = createFormText({ locale: 'fr' })

    expect(en('errors.heading', { count: 1 })).toBe('There is 1 problem to fix')
    expect(en('errors.heading', { count: 3 })).toBe('There are 3 problems to fix')
    expect(de('errors.heading', { count: 1 })).not.toBe(de('errors.heading', { count: 2 }))
    // French counts 0 like 1; English does not.
    expect(fr('resume.setAside', { count: 0 })).toBe(fr('resume.setAside', { count: 1 }).replace('1', '0'))
  })

  test('and a message a language lacks is counted by English’s rules, not that language’s', () => {
    // Portuguese counts 0 as `one`. Its English fallback chosen by Portuguese rules said
    // "One question is no longer on this form" about none.
    const text = createFormText({ locale: 'pt', words: { pt: { 'form.next': 'Seguinte' } } })

    expect(text('resume.setAside', { count: 0 })).toContain('0 questions')
  })

  test('joins a list the way its language does', () => {
    const names = ['a.pdf', 'b.pdf', 'c.pdf']
    expect(createFormText({ locale: 'de' })('file.status.failedSeveral', { count: 3, names })).toContain('a.pdf, b.pdf und c.pdf')
    expect(createFormText({ locale: '' })('file.status.failedSeveral', { count: 3, names })).toBe('3 files were not attached: a.pdf, b.pdf and c.pdf.')
  })

  test('and joins it in the language of the message it is put into, not the reader’s', () => {
    // A host's Italian without the failure sentence falls back to the English one, and the
    // names were joined in Italian inside it: "a.pdf, b.pdf e c.pdf" in an English sentence.
    const text = createFormText({ locale: 'it', words: { it: { 'form.next': 'Avanti' } } })

    expect(text('file.status.failedSeveral', { count: 3, names: ['a.pdf', 'b.pdf', 'c.pdf'] })).toBe('3 files were not attached: a.pdf, b.pdf and c.pdf.')
  })

  test('is read for a locale the runtime cannot parse, rather than failing the form', () => {
    // A document's catalogue may be keyed by anything, `de_CH` included, and `Intl` throws
    // on a tag that is not BCP 47. A respondent's form must still draw: the host's words
    // for that key, then its language's, counted and joined by the language's rules.
    const text = createFormText({ locale: 'de_CH', words: { de_CH: { 'form.submit': 'Abschicken' } } })

    expect(text('form.submit')).toBe('Abschicken')
    expect(text('form.next')).toBe(FORM_WORDS_DE['form.next'])
    expect(text('file.status.failedSeveral', { count: 2, names: ['a', 'b'] })).toContain('a und b')
    expect(text.locale).toBe('de')
  })
})

/**
 * The separators a form writes its numbers with (0254), carried with its words so that a field's
 * box, its errors, the review and a submission read back cannot be given two different ones.
 */
describe('the separators a form writes numbers with', () => {
  // A form whose host gives none writes numbers as its words' language does, as its sentences
  // always did: a German sentence with an English number in it is in neither language.
  test("are the words' language's when the host gives none", () => {
    expect(createFormText({ locale: 'de' }).separators).toEqual({ group: '.', decimal: ',' })
    expect(createFormText({ locale: 'de_CH' }).separators).toEqual({ group: '.', decimal: ',' })
    expect(createFormText({ locale: '' }).separators).toEqual({ group: ',', decimal: '.' })
  })

  // The words are the language's and the numbers the region's: a Swiss reader's form is in German
  // and writes 1'234.5, and German's 1.234,5 would be read as one point two.
  test("are the region's, where the words are its language's", () => {
    const swiss = createFormText({ locale: 'de-CH' })
    expect(swiss.locale).toBe('de')
    expect(swiss.separators.decimal).toBe('.')
    expect(["'", '\u2019']).toContain(swiss.separators.group)
  })

  test('are the host’s when it gives them', () => {
    expect(createFormText({ locale: 'de', separators: { group: "'", decimal: '.' } }).separators).toEqual({ group: "'", decimal: '.' })
  })

  // Two a person's entry could not tell apart would store a number other than the one typed: with
  // "." as both, 1.500 is fifteen hundred. Refused when the form is built, not when somebody types.
  test('are refused when an entry could not tell them apart', () => {
    expect(() => createFormText({ locale: 'en', separators: { group: '.', decimal: '.' } })).toThrow(RangeError)
  })
})

describe('a shipped language', () => {
  const shipped: ReadonlyArray<[string, Readonly<Record<FormWordId, Message>>]> = [
    ['German', FORM_WORDS_DE],
    ['French', FORM_WORDS_FR],
  ]
  const ids = Object.keys(FORM_WORDS).sort()
  const placeholders = (message: Message): string[] => {
    const all = typeof message === 'string' ? [message] : Object.values(message)
    return [...new Set(all.flatMap((form) => [...form.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!)))].sort()
  }

  test.each(shipped)('%s says everything English says, and nothing more', (_, words) => {
    // A shipped language with a gap is a form half in it, which reads worse than one in
    // English; the compiler holds this too, and this holds a cast that would get past it.
    expect(Object.keys(words).sort()).toEqual(ids)
  })

  test.each(shipped)('%s takes the placeholders English takes, in the same kind of message', (_, words) => {
    // A translation that drops `{label}` says "Remove" without saying which.
    for (const id of ids as FormWordId[]) {
      const translated = words[id]
      expect(typeof translated, id).toBe(typeof FORM_WORDS[id])
      expect(placeholders(translated), id).toEqual(placeholders(FORM_WORDS[id]))
    }
  })

  test.each([['English', FORM_WORDS] as const, ...shipped])('%s says every value but the count in every form of a counted message', (_, words) => {
    // The case above compares a message's forms together, so a French `other` that
    // dropped `{total}` passed while its `one` still said it — "Affichage des 50
    // premiers." with the total gone. A form may say the count in words, "One match",
    // "Ein Treffer", and leave out nothing else.
    for (const id of ids as FormWordId[]) {
      const message: Message = words[id]
      if (typeof message === 'string') continue
      const needed = placeholders(FORM_WORDS[id]).filter((name) => name !== 'count')
      for (const [form, said] of Object.entries(message)) {
        expect(placeholders(said), `${id} ${form}`).toEqual(expect.arrayContaining(needed))
      }
    }
  })

  test.each(shipped)('%s has no empty message, and every count has `other`', (_, words) => {
    for (const [id, message] of Object.entries(words)) {
      if (typeof message === 'string') expect(message.trim(), id).not.toBe('')
      else expect(message.other.trim(), id).not.toBe('')
    }
  })
})
