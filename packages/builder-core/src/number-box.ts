import { parseNumberEntry } from '@formancy/spec'

/**
 * A number typed in one of the builder's own boxes — a bound, the width of a column, a value to compare with — decided once for both
 * builders ([0326](../../../docs/decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md)).
 *
 * The browser's number box dropped a decimal comma where the browser itself speaks English, and a bound of a half was written as 5.
 */

/**
 * With a point, in every language the builder speaks: it is how the document and the rules beside the box write one, and an author who
 * reads `0.5` in a rule would not know a `0,5` over it for the same. A comma is taken where only one number can be meant.
 */
const AS_WRITTEN = { group: '', decimal: '.' } as const

/** The number; `null` where there is none yet, an empty box or a sign alone; and `undefined` where the text is no number and no beginning of one. */
export function numberTyped(text: string): number | null | undefined {
  return parseNumberEntry(text, {}, AS_WRITTEN)
}

/**
 * What a box puts into the document for the text in it, given what the document held as somebody began to type.
 *
 * Every number on the way is offered, so that the form beside the builder follows. So text that turns out to be none has to put back what
 * was there: `1,234` passes through 1.23. Only an emptied box takes the number away.
 */
export function numberOffered(text: string, held: number | undefined): number | undefined {
  if (text.trim() === '') return undefined
  return numberTyped(text) ?? held
}

/** Which sentence a box says of the text in it, if any: that it is no number, or, where the document refused what it was offered, which of the two it wants. */
export function numberProblem(text: string, isRefused: boolean): 'property.notANumber' | 'property.refusedNumber' | 'property.needsNumber' | undefined {
  if (numberTyped(text) === undefined) return 'property.notANumber'
  if (!isRefused) return undefined
  return text.trim() === '' ? 'property.needsNumber' : 'property.refusedNumber'
}
