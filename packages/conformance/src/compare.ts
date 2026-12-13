import { ROW_ID } from '@formancy/spec'

/**
 * What counts as the same answer, for every `expect*` step.
 *
 * Split out of `runner.ts` when the budget refused `expectShown`: what a step
 * asserts and how two answers are compared change for different reasons, and the
 * comparison is the half a new step does not touch.
 */

/**
 * The equality every `expect*` step asserts with. TOTAL by design: the
 * expected side is validated JSON, but the actual side is whatever a driver
 * answered, and a driver under test answers undefined, NaN or Infinity
 * precisely when it is broken — the moment the comparison must produce a
 * FAILURE with expected versus actual, never throw and turn the verdict into
 * a crash. (The spec's `canonicalize` throws on all three, which is right for
 * a wire format and wrong here.)
 *
 * So every value is ordinary and comparable: NaN equals NaN — this is an
 * assertion comparator, not IEEE arithmetic — and null never equals undefined,
 * at any depth including the top, because "the value is null" and "there is no
 * value" are different driver answers. Key order never decides a verdict.
 *
 * Exported for its own tests; deliberately not re-exported from index.ts.
 */
export function structuralEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (typeof left === 'number' && typeof right === 'number') {
    return Number.isNaN(left) && Number.isNaN(right)
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
    return left.every((item, index) => structuralEqual(item, right[index]))
  }
  if (typeof left === 'object' && typeof right === 'object' && left !== null && right !== null) {
    const a = left as Record<string, unknown>
    const b = right as Record<string, unknown>
    const keys = Object.keys(a)
    if (keys.length !== Object.keys(b).length) return false
    // hasOwn, not `in` or a value check: `{a: undefined}` and `{}` differ.
    return keys.every((key) => Object.hasOwn(b, key) && structuralEqual(a[key], b[key]))
  }
  return false
}

/**
 * Row identities, removed before comparing a payload.
 *
 * A repeater row carries an `_id` so that stored data can say which row an
 * answer belonged to. It is minted by the ENGINE, identically for every
 * renderer, so making each fixture spell it out would add noise that tests
 * nothing about the renderer under test — and would couple every fixture an
 * outside author writes to the id scheme. The identities themselves are pinned
 * by the engine's own tests.
 */
export function withoutRowIds(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutRowIds)
  if (typeof value !== 'object' || value === null) return value

  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key === ROW_ID) continue
    out[key] = withoutRowIds(entry)
  }
  return out
}
