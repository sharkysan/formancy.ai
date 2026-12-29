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

/** The number; `null` where there is none yet; and `undefined` where the text is none, which is not the same as taking the number away. */
export function numberTyped(text: string): number | null | undefined {
  return parseNumberEntry(text, {}, AS_WRITTEN)
}
