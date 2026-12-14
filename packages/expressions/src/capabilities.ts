/**
 * Everything impure an expression can observe, as plain frozen values.
 *
 * This package never reads a clock or a random source. It cannot: it is handed
 * the answers. That is what lets the server replay a submission and get exactly
 * what the browser got — the same expression over the same values with the same
 * capabilities is the same result, byte for byte, which is the difference
 * between a computed total you can audit and one you can only hope about.
 */
export interface Capabilities {
  /** Epoch milliseconds, what `now()` returns. */
  readonly nowMs: number
  /**
   * The civil date, `YYYY-MM-DD`, what `today()` returns. The caller decides
   * which time zone that is; the package has no opinion and no way to find out.
   */
  readonly today: string
  /** One draw in [0, 1), what `random()` returns, for the whole pass. */
  readonly random: number
  /**
   * Who is filling the form in, as the roles the host trusts: what `hasRole()` reads (0261).
   * Undefined when the host did not say, which is not the same as none: `hasRole` is then an
   * error rather than a guess, and an engine over a document calling it is refused instead.
   */
  readonly roles?: readonly string[] | undefined
}

/** Functions to draw one pass worth of capabilities from. */
export interface CapabilitySource {
  now(): number
  today(): string
  random(): number
  /** The viewer's roles, asked once a pass. A host that cannot say leaves it out, and a document calling `hasRole` refuses it. */
  roles?(): readonly string[]
}

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Draw each capability once and freeze the result.
 *
 * Called once per evaluation pass, not once per expression: a form with fifty
 * computed fields must agree with itself about what time it is.
 */
export function captureCapabilities(source: CapabilitySource): Capabilities {
  // The engine's check asks only that `roles` is there; a list handed in its place would fail every pass on the call.
  if (source.roles !== undefined && typeof source.roles !== 'function') throw new RangeError('roles must be a function answering a list of strings')
  const roles = source.roles?.()
  // A source with `roles` said it can name the viewer, and passed the engine's check for it. An answer of nothing
  // would be captured as "nobody said": the call would err, and a `disabled` rule over it fail open. Refused instead.
  if (source.roles !== undefined && roles === undefined) throw new RangeError('roles() must answer a list of strings, got undefined')
  return fixedCapabilities({
    nowMs: source.now(),
    today: source.today(),
    random: source.random(),
    roles,
  })
}

/** Validate and freeze a capability set, typically one read back from storage. */
export function fixedCapabilities(values: Capabilities): Capabilities {
  if (!Number.isSafeInteger(values.nowMs)) {
    throw new RangeError(`now must be whole epoch milliseconds, got ${String(values.nowMs)}`)
  }
  if (!CIVIL_DATE.test(values.today)) {
    throw new RangeError(`today must be a YYYY-MM-DD date, got ${JSON.stringify(values.today)}`)
  }
  if (!(values.random >= 0 && values.random < 1)) {
    throw new RangeError(`random must be in [0, 1), got ${String(values.random)}`)
  }
  // A list, asked before its entries: `every` on null throws a TypeError naming nothing, and a string's characters are no roles.
  if (values.roles !== undefined && !(Array.isArray(values.roles) && values.roles.every((role) => typeof role === 'string'))) {
    throw new RangeError(`roles must be a list of strings, got ${JSON.stringify(values.roles)}`)
  }
  // A copy, so the host's own array cannot change the viewer part-way through a pass; no key at all when nobody said.
  const roles = values.roles && { roles: Object.freeze([...values.roles]) }
  return Object.freeze({ nowMs: values.nowMs, today: values.today, random: values.random, ...roles })
}
