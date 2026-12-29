import { formatMasked, formatNumberForDisplay, MOST_ROWS, temporalEntryMask, temporalExample } from '@formancy/spec'
import type { FieldDef } from '@formancy/spec'
import { numberInWords } from './answers-in-words.js'
import type { BuiltInErrorCode } from './error-codes.js'
import type { FormText, FormWordId, FormWordValues } from './words.js'

/**
 * What a field says for one of its error codes, in the reader's language (0191).
 *
 * **The catalogue words it**, because the alternatives each had a gap. The document cannot
 * — a sentence per code per form is a spec change and work for every author — and leaving
 * it to the host left every host that did nothing showing `required, minLength`. The
 * renderers' catalogue is already read in the form's language and already takes a host's
 * changes word by word, so an error is said exactly as a button is.
 *
 * **One function both renderers call**, so React and Angular cannot word the same error two
 * ways, and with the field's own limit in the sentence: "Enter at least 5 characters", not
 * "too short", because the field knows what would be right.
 *
 * A code the field's own rules give a message for is said in those words — the snapshot's
 * `messages`, resolved in the form's language (0198). Any other code the catalogue does not know
 * is said as itself: a `validate` rule's `code` with no message, or the message its expression
 * returned, and either is the author's word.
 */
export function errorSentence(text: FormText, def: FieldDef | undefined, code: string, messages: Readonly<Record<string, string>> = {}): string {
  // The field's own rule saying it, in the form's language: the author's words over the
  // catalogue's, for a code the author chose (0198).
  if (Object.hasOwn(messages, code)) return messages[code]!
  if (!Object.hasOwn(WORDED, code)) return code
  const locale = text.locale === '' ? 'en-GB' : text.locale
  const { id, values } = WORDED[code as BuiltInErrorCode](def, locale, text)
  return text(id, values)
}

type Worded = (def: FieldDef | undefined, locale: string, text: FormText) => { id: FormWordId; values?: FormWordValues }

const said =
  (id: FormWordId): Worded =>
  () => ({ id })

/** What a list field holds more or fewer of: rows, files, or choices. */
const counted =
  (bound: 'minItems' | 'maxItems'): Worded =>
  (def) => {
    const of = def?.type === 'repeater' ? 'rows' : def?.type === 'file' ? 'files' : 'choices'
    return { id: `error.${bound}.${of}`, values: count(def?.[bound] ?? (of === 'rows' && bound === 'maxItems' ? MOST_ROWS : undefined)) }
  }

/** A `Record` over the engine's codes: one added without a sentence does not build. */
const WORDED: Record<BuiltInErrorCode, Worded> = {
  // A required tick box is a consent gate: unticked is an answer, and only a tick will do. A
  // required repeater is answered by a row, and a required file field by a file.
  required: (def) => ({
    id:
      def?.type === 'checkbox'
        ? 'error.required.checkbox'
        : def?.type === 'repeater'
          ? 'error.required.rows'
          : def?.type === 'file'
            ? 'error.required.files'
            : 'error.required',
  }),
  invalid: said('error.invalid'),
  check_unavailable: said('error.check_unavailable'),
  too_much: said('error.too_much'),
  // A number typed as no box can read it is a question of how to write one, so the sentence shows one as this box does.
  type: (def, _, text) =>
    def?.type === 'number'
      ? { id: 'error.type.number', values: { number: formatNumberForDisplay(1234.5, def, text.separators) } }
      : { id: 'error.type', values: {} },
  option: said('error.option'),
  exclusive: said('error.exclusive'),
  duplicate: said('error.duplicate'),
  row: said('error.row'),
  min: (def, _, text) => ({ id: 'error.min', values: number('min', def, text) }),
  max: (def, _, text) => ({ id: 'error.max', values: number('max', def, text) }),
  step: (def, _, text) => ({ id: 'error.step', values: number('step', def, text) }),
  minLength: (def) => ({ id: 'error.minLength', values: count(def?.minLength) }),
  maxLength: (def) => ({ id: 'error.maxLength', values: count(def?.maxLength) }),
  pattern: said('error.pattern'),
  mask: said('error.mask'),
  email: said('error.email'),
  url: said('error.url'),
  uuid: said('error.uuid'),
  shape: shapeSentence,
  earliest: (def, locale) => ({ id: 'error.earliest', values: moment('earliest', def, locale) }),
  latest: (def, locale) => ({ id: 'error.latest', values: moment('latest', def, locale) }),
  minItems: counted('minItems'),
  maxItems: counted('maxItems'),
  maxFileSize: (def, locale) => ({
    id: 'error.maxFileSize',
    values: def?.maxFileSize === undefined ? {} : { maxFileSize: bytes(def.maxFileSize, locale) },
  }),
  // A list, so the message's language joins it: ".pdf and image/*", ".pdf und image/*".
  accept: (def) => ({ id: 'error.accept', values: def?.accept === undefined ? {} : { accept: def.accept } }),
  box: said('error.box'),
  maxPoints: said('error.maxPoints'),
}

/** The form a temporal answer is stored in on a field without a precision, which is the form `shape` refuses another of. */
const STORED_FORM: Partial<Record<FieldDef['type'], string>> = {
  date: 'YYYY-MM-DD',
  time: 'HH:MM',
  datetime: 'YYYY-MM-DDTHH:MM:SSZ',
}

/**
 * What `shape` asks for. A field without a precision is 0.13.0's, and its sentence with it. One
 * with a precision (0238) is asked for at its width, by an answer of that width, since letters
 * cannot say how many digits follow the seconds, and in the form its control is typed in: a time
 * as it is stored, an instant on the person's own clock, `2026-10-08 09:30:00.000`, since the
 * stored form's `T` and `Z` have no place in the mask. An instant there is refused as `shape` on a
 * day the calendar does not have as well, which the sentence cannot tell apart without the
 * answer, so it asks for both.
 */
function shapeSentence(def: FieldDef | undefined): ReturnType<Worded> {
  if (def === undefined) return { id: 'error.shape', values: {} }
  if ((def.type !== 'time' && def.type !== 'datetime') || def.precision === undefined)
    return { id: 'error.shape', values: { format: STORED_FORM[def.type] ?? '' } }
  if (def.type === 'time') return { id: 'error.shape', values: { format: temporalExample('time', def.precision) } }
  // The example's digits in the control's own mask: one answer, written as the person types it.
  const typed = formatMasked(temporalEntryMask('datetime', def.precision), temporalExample('datetime', def.precision).replace(/\D/g, ''))
  return { id: 'error.shape.day', values: { format: typed } }
}

/** A bound left out of the document leaves its placeholder visible, as every word does. */
function count(value: number | undefined): FormWordValues {
  return value === undefined ? {} : { count: value }
}

/**
 * A bound as its field shows a number, every digit of it: said through `Intl`'s defaults, which
 * keep three places, a `min` of 0.0005 read "Enter 0.001 or more" (0254). Never rounded, since a
 * bound is no rule's value.
 */
function number(name: 'min' | 'max' | 'step', def: FieldDef | undefined, text: FormText): FormWordValues {
  const value = def?.[name]
  return value === undefined ? {} : { [name]: numberInWords(value, def, text) }
}

/**
 * A date bound as the reader writes a date — "3 May 2027", "3. Mai 2027" — and a time or an
 * instant as stored, since a wall clock reads the same everywhere and an instant would need a
 * zone the reader may not be in.
 */
function moment(name: 'earliest' | 'latest', def: FieldDef | undefined, locale: string): FormWordValues {
  const value = def?.[name]
  if (value === undefined) return {}
  if (def?.type !== 'date') return { [name]: value }
  const date = new Date(`${value}T00:00:00Z`)
  return { [name]: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date) }
}

/** A size in the largest unit that keeps it at one or more, counted in thousands as a disk is. */
function bytes(value: number, locale: string): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const
  let amount = value
  let unit = 0
  while (amount >= 1000 && unit < units.length - 1) {
    amount /= 1000
    unit += 1
  }
  return new Intl.NumberFormat(locale, { style: 'unit', unit: units[unit], maximumFractionDigits: 1 }).format(amount)
}
