/**
 * The calls a version of the document format added after the first, each by its signature, with
 * the version it arrived in (0255).
 *
 * An expression compiled for an earlier version does not have them, so a rule of a document already
 * published under it fails as it did on that version's readers, and the publish names the call where
 * the author can be told. One table, read by both, so that the engine leaving a call out and the
 * publish refusing it cannot come to disagree.
 */
export const ADDED_CALLS: Readonly<Record<string, number>> = Object.freeze({
  'dec(double)': 7,
  'dec(double, int)': 7,
  'round(decimal, int, string)': 7,
  'roundSignificant(decimal, int)': 7,
  'roundSignificant(decimal, int, string)': 7,
  'hasRole(string)': 7,
})
