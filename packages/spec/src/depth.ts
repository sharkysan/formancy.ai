/**
 * How deep a form document may be nested, counted in lists and objects, itself among them: 48 groups inside one another, since each is an
 * object in a list. What checks a document follows it by calls inside calls, and where that ends is the machine's. Measured on Node 26.15.1, it ended
 * at some 360 levels, and at half of that with half the stack.
 */
export const DEEPEST_DOCUMENT = 100

/**
 * Whether a document is nested deeper than that, counted a level at a time, so that no depth is too much to count. What is met twice on a
 * level is looked into once, which is what ends for a document that leads back to itself.
 */
export function isTooDeep(document: unknown): boolean {
  let level = new Set([document])
  for (let depth = 0; depth < DEEPEST_DOCUMENT; depth += 1) {
    const next = new Set<unknown>()
    for (const holder of level) {
      if (typeof holder !== 'object' || holder === null) continue
      for (const held of Object.values(holder)) if (typeof held === 'object' && held !== null) next.add(held)
    }
    if (next.size === 0) return false
    level = next
  }
  return true
}
