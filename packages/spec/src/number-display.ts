import { schemaError } from './schema-errors.js'
import type { SchemaError } from './schema-errors.js'
import type { FieldDef } from './types.js'

/**
 * How a number is shown and typed when its field says `grouping` or `decimals`, never how it is
 * stored (spec 7, [0254](../../../docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
 *
 * Pure, and here rather than in a renderer or the engine, because every place a number answer is
 * written out has to agree: React's box, Angular's, the review before sending, a submission read
 * back, the error words and the admin's summary all call these, so a number one of them showed as `1'234.50` and another as `1,234.5` would be two
 * implementations of one decision — the drift [0091](../../../docs/decisions/0091-a-second-builder-is-a-binding.md)
 * exists to prevent. And here rather than in `@formancy/core`, whose budget had 0.089 kB left.
 */

/** The two characters a number is written with: between groups of three, and before the places. */
export interface NumberSeparators {
  readonly group: string
  readonly decimal: string
}

/** What a field says about how its number is shown. */
export type NumberDisplay = Pick<FieldDef, 'grouping' | 'decimals'>

/**
 * Whether a number field says how its number is shown: grouping turned on, or a count of places.
 * `grouping: false` alone says nothing. What an entry means depends on it, and what a sentence says.
 */
export function showsNumberDisplay(display: NumberDisplay): boolean {
  return display.grouping === true || display.decimals !== undefined
}

/**
 * How a sentence shows a number of a field's — the review, a submission read back, an error, a
 * summary of responses: as the field shows it where it says how, and otherwise grouped, as a
 * sentence always grouped a number, unless it only turns grouping off, which would say a number
 * its box never shows.
 */
export function numberDisplayInWords(display: NumberDisplay | undefined): NumberDisplay {
  return display !== undefined && showsNumberDisplay(display) ? display : { grouping: display?.grouping ?? true }
}

/**
 * The separators a locale writes Latin digits with, read from Intl for 12345.6.
 *
 * Only the default, because it is the runtime's: de-CH groups with a straight apostrophe on
 * Node 24.21 (ICU 78.3, CLDR 48.0), other locale data may write a typographic one, and a host
 * whose printed records use one of them supplies it. Latin digits, because the box types and
 * shows them: ar-EG's own separators sit beside Arabic-Indic digits, which no Latin entry matches.
 * A tag Intl rejects, or has no data for, is English, rather than the machine's own locale, which
 * would differ between a browser and a server.
 *
 * A formatter per call and none at load: most forms show no number this way.
 */
export function numberSeparators(locale: string): NumberSeparators {
  const parts = new Intl.NumberFormat(known(locale) ? locale : 'en', { numberingSystem: 'latn' }).formatToParts(12345.6)
  return {
    group: parts.find((part) => part.type === 'group')?.value ?? '',
    decimal: parts.find((part) => part.type === 'decimal')?.value ?? '.',
  }
}

function known(locale: string): boolean {
  try {
    return Intl.NumberFormat.supportedLocalesOf([locale]).length > 0
  } catch {
    return false
  }
}

/**
 * Group separators a person types with another key: a space for the no-break ones a locale writes,
 * a straight apostrophe for a typographic one. Each is the same separator in an entry, and none of
 * them is ever a decimal one.
 */
const LOOKALIKES: readonly (readonly string[])[] = [
  [' ', ' ', ' '],
  ["'", '’'],
]

const lookalikes = (separator: string): readonly string[] => LOOKALIKES.find((family) => family.includes(separator)) ?? [separator]

/**
 * A host's separators, refused when an entry could not tell them apart.
 *
 * With `.` as both, `1.500` reads as fifteen hundred where one and a half was meant: a different
 * number stored, the one thing this must never do. So the decimal separator is one character and
 * the group one none or one, neither a digit, a letter or a sign, and not the same mark, or two a person types
 * with one key.
 */
export function checkNumberSeparators(separators: NumberSeparators): NumberSeparators {
  const { group, decimal } = separators
  const usable = (mark: string): boolean => [...mark].length === 1 && !/[\da-z+-]/i.test(mark)
  if (!usable(decimal) || (group !== '' && !usable(group)) || lookalikes(group).includes(decimal)) {
    throw new RangeError(
      `Number separators ${JSON.stringify(separators)} cannot be told apart: give one character for the decimal separator, none or one other for the group separator, and no digit, letter or sign.`,
    )
  }
  return separators
}

/**
 * The double's shortest round-trip text, its exponent written out: `1e21` is
 * `1000000000000000000000`, `-1.5e-7` is `-0.00000015`. The digits every number is shown with —
 * never `toFixed`'s, which reads the double's exact binary value, and never Intl's, which cuts.
 */
function plainText(value: number): string {
  const text = String(value)
  const match = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(text)
  if (match === null) return text
  const [, sign = '', lead = '', rest = '', exponent = ''] = match
  const digits = lead + rest
  const point = 1 + Number(exponent)
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`
  return `${sign}${digits}${'0'.repeat(point - digits.length)}`
}

/**
 * The digits rounded to `places`, half away from zero, on the text: `1.005` to two is `1.01`,
 * where `(1.005).toFixed(2)` is `1.00` (Node 24.21), because the double just below the half is
 * what `toFixed` reads. A carry may make the whole part a digit longer.
 */
function rounded(whole: string, fraction: string, places: number): [string, string] {
  const kept = whole + fraction.slice(0, places)
  const next = fraction.charCodeAt(places) >= 0x35 ? (BigInt(kept) + 1n).toString().padStart(kept.length, '0') : kept
  return [next.slice(0, next.length - places), next.slice(next.length - places)]
}

/**
 * A number as its field shows it, wherever it is shown.
 *
 * `decimals` pads a person's answer to that many places and never cuts it: `12.345` at two is
 * `12.345`, because the box, the review and the read-back must show what is stored. Only where
 * `computed` — a value a computed rule writes, which nobody typed — is it rounded to exactly that
 * many, half away from zero on the double's shortest text, and a value rounded to nothing loses its
 * minus sign. `grouping` writes the whole part in threes. A value no answer can be, `NaN` or an
 * infinity, is shown as `String` writes it.
 */
export function formatNumberForDisplay(value: number, display: NumberDisplay, separators: NumberSeparators, computed = false): string {
  if (!Number.isFinite(value)) return String(value)
  const text = plainText(value)
  const negative = text.startsWith('-')
  let [whole = '', fraction = ''] = (negative ? text.slice(1) : text).split('.')
  const places = display.decimals
  if (places !== undefined) {
    if (computed && fraction.length > places) [whole, fraction] = rounded(whole, fraction, places)
    fraction = fraction.padEnd(places, '0')
  }
  const grouped = display.grouping === true ? whole.replace(/\B(?=(?:\d{3})+$)/g, separators.group) : whole
  const sign = negative && /[1-9]/.test(whole + fraction) ? '-' : ''
  return sign + grouped + (fraction === '' ? '' : separators.decimal + fraction)
}

const escaped = (mark: string): string => mark.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')

/**
 * An entry read with one decimal separator, and these marks between groups of three; none, and
 * no group is one. A group stands only after a first that is not zero, so `0.125` is not 125.
 */
function read(entry: string, decimal: string, groups: readonly string[]): number | null | undefined {
  // A whole part in groups begins with a digit other than zero: "0.125" is no fifteen hundredth.
  const whole = groups.length === 0 ? String.raw`\d+` : String.raw`[1-9]\d{0,2}(?:(?:${groups.map(escaped).join('|')})\d{3})+|\d+`
  const match = new RegExp(String.raw`^([+-]?)(${whole})?(?:${escaped(decimal)}(\d*))?$`).exec(entry)
  if (match === null) return undefined
  const [, sign = '', integer = '', fraction = ''] = match
  if (integer === '' && fraction === '') return null
  const parsed = Number(`${sign}${integer.replace(/\D/g, '') || '0'}.${fraction}0`)
  return Number.isFinite(parsed) ? parsed : undefined
}

/**
 * An entry with the digits, the minus and the marks of another keyboard as Latin ones: the wide ones a Japanese keyboard types, Arabic and
 * Persian digits, and a true minus. The browser's number box took them. No other sign that looks like a digit: `5²` is not 52.
 */
function inLatin(entry: string): string {
  return (
    entry
      // Each of the three rows of ten begins at a multiple of sixteen.
      .replace(/[０-９٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16))
      .replace(/[−－]/g, '-')
      .replace(/．/g, '.')
      .replace(/，/g, ',')
  )
}

/**
 * An entry in a field that says nothing of its look, whose box shows no groups to go by: the number
 * it is, in whichever way of writing one makes it a number, as long as that is one number. `500,50`
 * is 500.5 in every form and `1,234.50` is 1234.5. `1,234` is 1234 to one reader and 1.234 to the
 * next, so it is the second in a form whose decimal separator is the comma, and no number in
 * another. With an exponent, as the browser's box took it.
 */
function readEitherWay(entry: string, separators: NumberSeparators): number | null | undefined {
  if (/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)e[+-]?\d+$/i.test(entry)) {
    const parsed = Number(entry.replace(',', '.'))
    return Number.isFinite(parsed) ? parsed : undefined
  }
  // One mark for the groups of a number, and not the one for its places: with two of them, 1.234 567 would be a million and more.
  const marks = [['.'], [','], ...LOOKALIKES, lookalikes(separators.group)].filter((family) => !family.includes(''))
  const readAt = (decimal: string): number | null | undefined =>
    marks
      .filter((family) => !family.includes(decimal))
      .map((family) => read(entry, decimal, family))
      .find((reading) => reading !== undefined)
  const readings = new Set(['.', ',', separators.decimal].map(readAt).filter((reading) => reading !== undefined))
  if (readings.has(null)) return null
  if (readings.size === 1) return [...readings][0]
  return entry.includes(separators.decimal) ? readAt(separators.decimal) : undefined
}

/**
 * The number a person typed into a field that shows `display`: `null` for an emptied box, and for
 * the first keystroke of a number — a sign, the decimal separator — which are no answer rather
 * than zero; and `undefined` for text that is no number, which the control hands the engine as
 * typed, for it to refuse as `type`.
 *
 * Strict, so a number other than the one meant is never stored. In a field that says how its number
 * is shown, a group separator stands only where it groups, and only between groups of three digits
 * after a first that is not zero, so `1'2` is not twelve and `0.125` in German is not 125; and the
 * other kind of point is no decimal, so with `.` as the decimal separator `12,5` is neither 125 nor
 * 12.5. A field that says nothing takes either, where only one number can be meant (0325).
 * `decimals` limits nothing typed. A group separator may be typed with the key a keyboard has for it.
 */
export function parseNumberEntry(text: string, display: NumberDisplay, separators: NumberSeparators): number | null | undefined {
  const entry = text.trim()
  if (entry === '') return null
  if (!showsNumberDisplay(display)) return readEitherWay(inLatin(entry), separators)
  return read(entry, separators.decimal, display.grouping !== true || separators.group === '' ? [] : lookalikes(separators.group))
}

/**
 * Where a selection in a number as its box shows it blurred, `1'234.50`, falls in the plain text
 * the box shows focused, `1234.5`: between the same digits, sign and decimal separator, counted
 * from the start, and at the end where it lay in places the field pads with. Everything selected
 * stays everything. Each box rewrites its text as it takes focus, which moves the browser's
 * selection to the end, and puts back what this says.
 */
export function plainSelection(shown: string, plain: string, [start, end]: readonly [number, number], separators: NumberSeparators): [number, number] {
  if (shown === plain) return [start, end]
  const counts = (mark: string): boolean => /[\d-]/.test(mark) || mark === separators.decimal
  const at = (position: number): number => {
    let wanted = [...shown.slice(0, position)].filter(counts).length
    let index = 0
    while (index < plain.length && wanted > 0) if (counts(plain.charAt(index++))) wanted -= 1
    return index
  }
  return start <= 0 && end >= shown.length ? [0, plain.length] : [at(start), at(end)]
}

/**
 * Whether a number field's text box asks for the decimal keypad. That keypad is reported (MDN) to
 * have no minus key on iOS, so it is asked for only where the field's `min` rules a negative out;
 * elsewhere the box asks for no keypad, and the full keyboard has a minus.
 */
export function decimalKeypad(def: Pick<FieldDef, 'min'>): boolean {
  return def.min !== undefined && def.min >= 0
}

/**
 * What the validator refuses of a number field's display: grouping or places beside a widget,
 * which draws the answer on a scale and does not write it out, so the property would be inert —
 * the documented-but-inert failure (0199). `grouping: false` asks for nothing and passes.
 */
export function numberDisplayErrors(field: Pick<FieldDef, 'widget' | 'grouping' | 'decimals'>, path: string): SchemaError[] {
  const { widget } = field
  if (widget === undefined) return []
  const asked = [...(field.grouping === true ? ['grouping'] : []), ...(field.decimals === undefined ? [] : ['decimals'])]
  return asked.map((property) => schemaError(`${path}/${property}`, 'number.displayOnWidget', { widget, property }))
}
