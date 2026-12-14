import { ANSWER_KINDS, formatNumberForDisplay, numberDisplayInWords, resolveText } from '@formancy/spec'
import type { FieldDef, FieldOption, FormSchema } from '@formancy/spec'
import { templateWire } from './path.js'
import type { FormText } from './words.js'

/** One answer, under its question, as a person reads it. */
export interface SaidAnswer {
  /** The data path the answer is stored at: `address.city`, `items[1].sku`. */
  readonly path: string
  /**
   * The field the answer is to: `path`, but a matrix's own for each of its rows, which are
   * answered one line each and are not fields. Where a "Change" goes (0204).
   */
  readonly field: string
  /** The question, and the questions it sits inside: "Address › City", "Items 2 › SKU". */
  readonly label: string
  /** The answer in words: an option's label, a date as the reader writes one, a file's name. */
  readonly said: string
}

/**
 * What a submission says, question by question, in document order (0193).
 *
 * A stored submission is what the server keeps — `{"country":"CH"}` — and not what anybody
 * answered: the person chose "Switzerland". Each answer is read back through its own question,
 * by the shape `ANSWER_KINDS` gives it ([0189](../../../docs/decisions/0189-every-answer-has-the-shape-its-type-says.md)):
 * a choice by its option's label, a list by its labels joined as the language joins one, a
 * matrix row by row, a date as the reader writes one, a file by its name.
 *
 * **Read against the version the submission was made on**, which is the caller's to supply:
 * read against another, an answer can belong to a question that no longer exists.
 *
 * **What cannot be named is said as stored**, not dropped — an option removed since, a value no
 * control wrote. A reviewer must see what was submitted, and a blank is not that. An unanswered
 * question has no line, and a field that collects nothing never has one.
 *
 * `text` gives the words around the answers in the form's language, and `locale` the language
 * the document's own questions and options are read in — its default when not given.
 */
export function answersInWords(schema: FormSchema, data: unknown, text: FormText, locale: string = schema.i18n?.defaultLocale ?? ''): SaidAnswer[] {
  return readAnswers(schema, data, text, locale, () => false, computedIn(schema)).map(({ line }) => line)
}

/*
 * Whether a computed rule writes the answer at `path`, a row's included, or the group or list it
 * lies in — what the engine's `computed` says of a live form, worked out from the document for a
 * stored submission, which has no engine (0254).
 *
 * The engine's `withinTarget`, written again: `templateWire` is shared, but moving the rest beside
 * it, into the chunk the engine and the words share, measured 0.027 kB more on the engine's
 * barrel, which then had 0.089 kB left. So two, held together by the review's cases, which
 * compare the engine's `computed` with this for a field, a row's field, a whole list and a whole
 * group.
 */
function computedIn(schema: FormSchema): (path: string) => boolean {
  const targets = (schema.logic?.rules ?? []).flatMap((rule) => (rule.kind === 'computed' ? [rule.target] : []))
  return (path) => {
    const template = templateWire(path)
    return targets.some((target) => template === target || template.startsWith(`${target}.`) || template.startsWith(`${target}[]`))
  }
}

/**
 * A number as its field shows it, with the form's separators (0254): every digit of a person's
 * answer and of a bound, padded to the field's places and never cut, and a value a computed rule
 * writes rounded to them. A field that says how it shows a number is said that way; one that
 * says nothing is grouped, as a sentence always grouped a number, and one that only turns grouping
 * off is not, which would say a number its box never shows.
 */
export function numberInWords(value: number, def: FieldDef | undefined, text: FormText, computed = false): string {
  return formatNumberForDisplay(value, numberDisplayInWords(def), text.separators, computed)
}

/** A line of `readAnswers`: an answer in words, or a question asked and left without one. */
export interface ReadAnswer {
  readonly line: SaidAnswer
  readonly answered: boolean
}

/*
 * The one walk over a form's answers, which a submission read back and a review both take, so
 * the two cannot disagree about what counts as answered (0214). `asked` says of a field with no
 * answer whether the person is being asked it — a review's question, never a stored
 * submission's — and such a field has a line saying so, in its place. `computed` says of an
 * answer whether a rule wrote it, so it is said rounded as its box shows it (0254).
 */
export function readAnswers(
  schema: FormSchema,
  data: unknown,
  text: FormText,
  locale: string,
  asked: (field: string) => boolean,
  computed: (path: string) => boolean,
): ReadAnswer[] {
  const language = text.locale === '' ? 'en-GB' : text.locale
  const out: ReadAnswer[] = []
  const unanswered = (path: string, field: string, label: string): void => {
    if (asked(field)) out.push({ line: { path, field, label, said: text('answer.none') }, answered: false })
  }
  const labelOf = (def: FieldDef): string => resolveText(schema, def.label, locale) ?? def.key
  const optionLabel = optionLabeller(schema, locale)

  const visit = (fields: readonly FieldDef[], value: unknown, pathPrefix: string, labelPrefix: string): void => {
    for (const def of fields) {
      const { shape } = ANSWER_KINDS[def.type]
      if (shape === 'page') {
        visit(def.fields ?? [], value, pathPrefix, labelPrefix)
        continue
      }
      if (shape === 'nothing') continue
      const held = ownValue(value, def.key)
      const path = `${pathPrefix}${def.key}`
      const label = `${labelPrefix}${labelOf(def)}`
      if (shape === 'group') {
        visit(def.fields ?? [], held, `${path}.`, `${label} › `)
        continue
      }
      if (shape === 'rows') {
        if (!Array.isArray(held)) continue
        held.forEach((row, index) => {
          const position = text('answer.row', { label, position: index + 1 })
          visit(def.fields ?? [], row, `${path}[${String(index)}].`, `${position} › `)
        })
        continue
      }
      // A matrix answers row by row; one stored as something else is said as stored, below.
      if (shape === 'matrix' && (held === undefined || held === null || isRecord(held))) {
        for (const row of def.rows ?? []) {
          const column = isRecord(held) ? ownValue(held, row.value) : undefined
          const rowPath = `${path}.${row.value}`
          const rowLabel = `${label} › ${resolveText(schema, row.label, locale) ?? row.value}`
          if (column === undefined || column === null) unanswered(rowPath, path, rowLabel)
          else out.push({ line: { path: rowPath, field: path, label: rowLabel, said: optionLabel(def.options, column) }, answered: true })
        }
        continue
      }
      const said = sayAnswer(def, held, optionLabel, text, language, computed(path))
      if (said === undefined) unanswered(path, path, label)
      else out.push({ line: { path, field: path, label, said }, answered: true })
    }
  }
  visit(schema.model.fields, data, '', '')
  return out
}

/**
 * One field's answer in words, as a submission read back says it — a matrix's rows joined as a
 * list, "Food: High and Room: Low" — or nothing when it has none. What a field a computed rule
 * writes is drawn as, where its own control has no read-only state (0216).
 */
export function answerInWords(schema: FormSchema, def: FieldDef, value: unknown, text: FormText, locale: string = schema.i18n?.defaultLocale ?? ''): string {
  const language = text.locale === '' ? 'en-GB' : text.locale
  const optionLabel = optionLabeller(schema, locale)
  if (ANSWER_KINDS[def.type].shape === 'matrix' && isRecord(value)) {
    const rows = (def.rows ?? []).flatMap((row) => {
      const column = ownValue(value, row.value)
      if (column === undefined || column === null) return []
      return [`${resolveText(schema, row.label, locale) ?? row.value}: ${optionLabel(def.options, column)}`]
    })
    return list(rows, language)
  }
  return sayAnswer(def, value, optionLabel, text, language) ?? ''
}

/** An option's label in the document's language, or what was stored when no option has it. */
function optionLabeller(schema: FormSchema, locale: string) {
  return (options: readonly FieldOption[] | undefined, value: unknown): string => {
    const option = options?.find((candidate) => candidate.value === value)
    return option === undefined ? answerAsStored(value) : (resolveText(schema, option.label, locale) ?? option.value)
  }
}

/** One answer in words, or `undefined` when there is none to say. */
function sayAnswer(
  def: FieldDef,
  value: unknown,
  optionLabel: (options: readonly FieldOption[] | undefined, value: unknown) => string,
  text: FormText,
  language: string,
  computed = false,
): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (Array.isArray(value) && value.length === 0) return undefined
  switch (ANSWER_KINDS[def.type].shape) {
    case 'boolean':
      return typeof value === 'boolean' ? text(value ? 'answer.yes' : 'answer.no') : answerAsStored(value)
    case 'number':
      return typeof value === 'number' ? numberInWords(value, def, text, computed) : answerAsStored(value)
    case 'temporal':
      return typeof value === 'string' ? temporal(def, value, language) : answerAsStored(value)
    case 'choice':
      return optionLabel(def.options, value)
    case 'choices':
      return Array.isArray(value)
        ? list(
            value.map((item) => optionLabel(def.options, item)),
            language,
          )
        : answerAsStored(value)
    case 'files':
      return Array.isArray(value)
        ? list(
            value.map((file) => (isRecord(file) && typeof file['name'] === 'string' ? file['name'] : answerAsStored(file))),
            language,
          )
        : answerAsStored(value)
    case 'signature':
      if (isRecord(value) && typeof value['typed'] === 'string') return value['typed']
      return text('answer.drawnSignature')
    default:
      return answerAsStored(value)
  }
}

/** A date as the reader writes one; a time as it reads everywhere, every digit with it; an instant in UTC, said so. */
function temporal(def: FieldDef, value: string, language: string): string {
  if (def.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
  }
  if (def.type === 'datetime' && !Number.isNaN(Date.parse(wholeSeconds(value)))) return `${instant(value, def.precision, language)} UTC`
  return value
}

/**
 * An instant without its fraction, for `Date`. ECMAScript defines a date string's fraction as
 * three digits, and what an engine makes of more is its own: V8 cuts them, and one that rounds
 * would read …:59.9999999 as the next minute.
 */
function wholeSeconds(value: string): string {
  return value.replace(/\.\d+Z$/, 'Z')
}

/**
 * An instant as the reader writes one, in UTC. Without a precision, to the minute, which is all
 * its control types. With one (0238), to the second, and every digit after the seconds the answer
 * holds copied as stored: `Date` keeps milliseconds, so a fraction read through it would be cut,
 * and a reviewer would read a moment the submission does not hold.
 */
function instant(value: string, precision: number | undefined, language: string): string {
  const at = new Date(wholeSeconds(value))
  if (precision === undefined) return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(at)
  const fraction = /\.(\d+)Z$/.exec(value)?.[1]
  return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeStyle: 'medium', timeZone: 'UTC' })
    .formatToParts(at)
    .map((part) => (part.type === 'second' && fraction !== undefined ? `${part.value}${fractionSeparator(language)}${fraction}` : part.value))
    .join('')
}

/** What the language writes between a time's seconds and their fraction, read from its own time: "." in English, "," in German. */
function fractionSeparator(language: string): string {
  const parts = new Intl.DateTimeFormat(language, { second: 'numeric', fractionalSecondDigits: 1, timeZone: 'UTC' }).formatToParts(0)
  return parts.find((part, at) => part.type === 'literal' && parts[at + 1]?.type === 'fractionalSecond')?.value ?? '.'
}

/**
 * An answer as it was stored, for one the question does not take: a record or a list is its
 * JSON, not "[object Object]", and a bigint in it its digits; anything else is what `String`
 * writes. Not JSON throughout: a host's answers can hold what no stored submission can, and
 * JSON throws on a bigint and writes NaN as "null", which reads as nothing answered.
 */
export function answerAsStored(value: unknown): string {
  if (typeof value !== 'object' || value === null) return String(value)
  return JSON.stringify(value, (_key, item: unknown) => (typeof item === 'bigint' ? String(item) : item))
}

function list(items: readonly string[], language: string): string {
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(items)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** An answer the value holds as its own, never one every object inherits (0185). */
function ownValue(value: unknown, key: string): unknown {
  return isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined
}
