import { Decimal, decimalFromString } from './decimal.js'
import { ExpressionError } from './errors.js'
import type { ValueLimits } from './limits.js'
import type { DeclaredType, MemberDeclarations, VariableDeclarations } from './types.js'

/**
 * What an expression can be handed and what it gives back.
 *
 * Timestamps leave as RFC 3339 strings and money leaves as a `Decimal`, so a
 * result is JSON-shaped apart from the one type JSON cannot carry exactly.
 */
export type ExpressionValue = null | boolean | number | string | Decimal | readonly ExpressionValue[] | { readonly [key: string]: ExpressionValue }

/**
 * Convert a form value bag into the shapes CEL expects.
 *
 * Form state is JSON: integers are `number`, dates and money are strings. CEL
 * wants a bigint for `int` and refuses to guess at the rest, so the conversion
 * happens here, once, driven by what the field was declared to be.
 *
 * The declared variables are converted, and the members of one declared by
 * member, each as its own declaration says. Values nested inside a list or a
 * map stay as they are, because the declaration says nothing about their
 * shape; an expression reaching into a repeater row writes `dec(row.price)`
 * for money.
 *
 * `declarations` are those of what the expression reads, and no others: a form hands every rule every answer, and what a rule costs
 * is to be decided by what it says.
 */
export function bindValues(
  declarations: VariableDeclarations,
  values: Record<string, unknown>,
  source: string,
  limits: ValueLimits,
  within: WithinLimits = createWithinLimits(),
): Record<string, unknown> {
  const bound: Record<string, unknown> = {}
  for (const [name, declared] of Object.entries(declarations)) {
    const raw = ownValue(values, name, name, declared, source)
    const refusal = overLimit(raw, limits, 0, within)
    if (refusal !== undefined) throw valueOverLimit(`${name}${refusal.at}`, source, refusal.detail)
    bound[name] = bindDeclared(name, declared, raw, source)
  }
  return bound
}

/**
 * What was looked at against the limits already, a list or a map, and what came of it: how deep it stood when it was found within them,
 * where at that depth and any lesser one it is, or what is over one. For one pass over values nobody changes meanwhile, and for one set of
 * limits.
 */
export type WithinLimits = WeakMap<object, number | Refusal>

/** What is over a limit in a value, and where in it: `[1].name`, or nothing for the value itself. */
interface Refusal {
  readonly at: string
  readonly detail: string
  /** How deep the value has to stand for it: anywhere, unless what is over the limit is the depth. */
  readonly fromDepth: number
}

export const createWithinLimits = (): WithinLimits => new WeakMap()

/** What `holder` holds under `key` as its own, so a declared `constructor` it lacks is missing, not `function Object` (0185). */
function ownValue(holder: object, key: string, path: string, declared: DeclaredType | MemberDeclarations, source: string): unknown {
  const raw = Object.hasOwn(holder, key) ? (holder as Record<string, unknown>)[key] : undefined
  if (raw === undefined) {
    throw new ExpressionError({
      kind: 'runtime',
      code: 'missing_variable',
      message: `No value was supplied for ${path}.`,
      source,
      hint: `Pass null for an empty field and declare it as dyn, or supply ${typeof declared === 'string' ? `a ${declared}` : 'a map of its members'}.`,
    })
  }
  return raw
}

function bindDeclared(path: string, declared: DeclaredType | MemberDeclarations, raw: unknown, source: string): unknown {
  return typeof declared === 'string' ? bindValue(path, declared, raw, source) : bindMembers(path, declared, raw, source)
}

/**
 * A value declared by member is a map of them, each bound as its own declaration says (0231).
 * It is built as a plain object, which the meter wraps and charges as it does any other
 * (`budget.ts`), each member defined rather than assigned, so that one named `__proto__` is a
 * member and not the object's prototype.
 */
function bindMembers(path: string, members: MemberDeclarations, raw: unknown, source: string): Record<string, unknown> {
  if (!isPlainObject(raw)) throw invalidValue(path, source, 'it is declared by member, so its value is a map of its members')
  const bound: Record<string, unknown> = {}
  for (const [member, declared] of Object.entries(members)) {
    const memberPath = `${path}.${member}`
    const value = bindDeclared(memberPath, declared, ownValue(raw, member, memberPath, declared, source), source)
    Object.defineProperty(bound, member, { value, enumerable: true, writable: true, configurable: true })
  }
  return bound
}

function isPlainObject(value: unknown): value is object {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value) as object | null
  return prototype === Object.prototype || prototype === null
}

/**
 * Enforce `ValueLimits` on one bound value, before any expression code sees it.
 *
 * The step meter prices READS of the bag, but the cost of a collection an
 * expression produces internally — split(), concatenation — is set by the size
 * of what it was produced from. Bounding the inputs here is what makes the
 * budget's worst case a number rather than a hope, and it must be
 * deterministic: the same bag is rejected the same way on every machine.
 */
function overLimit(value: unknown, limits: ValueLimits, depth: number, within: WithinLimits): Refusal | undefined {
  if (typeof value === 'string') {
    return value.length > limits.maxStringLength
      ? { at: '', detail: `a string of ${value.length} characters, over the limit of ${limits.maxStringLength}`, fromDepth: 0 }
      : undefined
  }
  if (typeof value !== 'object' || value === null) return undefined
  // A Decimal or Date holds a bounded amount of data; only containers recurse.
  if (value instanceof Decimal || value instanceof Date) return undefined

  const known = within.get(value)
  if (typeof known === 'number' ? known >= depth : known !== undefined && known.fromDepth <= depth) return typeof known === 'number' ? undefined : known
  const refusal = containerOverLimit(value, limits, depth, within)
  within.set(value, refusal ?? depth)
  return refusal
}

function containerOverLimit(value: object, limits: ValueLimits, depth: number, within: WithinLimits): Refusal | undefined {
  if (depth >= limits.maxNestingDepth) return { at: '', detail: `nested more than ${limits.maxNestingDepth} containers deep`, fromDepth: depth }

  if (Array.isArray(value)) {
    if (value.length > limits.maxListElements)
      return { at: '', detail: `a list of ${value.length} elements, over the limit of ${limits.maxListElements}`, fromDepth: 0 }
    for (let i = 0; i < value.length; i++) {
      const refusal = overLimit(value[i], limits, depth + 1, within)
      if (refusal !== undefined) return { ...refusal, at: `[${i}]${refusal.at}`, fromDepth: refusal.fromDepth - 1 }
    }
    return undefined
  }

  const entries = value instanceof Map ? [...value.entries()] : Object.entries(value)
  if (entries.length > limits.maxMapEntries)
    return { at: '', detail: `a map of ${entries.length} entries, over the limit of ${limits.maxMapEntries}`, fromDepth: 0 }
  for (const [key, entry] of entries) {
    const refusal = overLimit(entry, limits, depth + 1, within)
    if (refusal !== undefined) return { ...refusal, at: `.${String(key)}${refusal.at}`, fromDepth: refusal.fromDepth - 1 }
  }
  return undefined
}

function valueOverLimit(path: string, source: string, detail: string): ExpressionError {
  return new ExpressionError({
    kind: 'runtime',
    code: 'value_limit_exceeded',
    message: `The value of ${path} is ${detail}.`,
    source,
    hint: 'Shrink the value, or raise the evaluation valueLimits on purpose.',
  })
}

function bindValue(name: string, type: DeclaredType, raw: unknown, source: string): unknown {
  switch (type) {
    case 'int':
      return bindInt(name, raw, source)
    case 'decimal':
      return bindDecimal(name, raw, source)
    case 'timestamp':
      return bindTimestamp(name, raw, source)
    default:
      return raw
  }
}

function bindInt(name: string, raw: unknown, source: string): unknown {
  if (typeof raw === 'bigint') return raw
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw)) {
      throw invalidValue(name, source, `${String(raw)} is not a whole number an int can hold`)
    }
    return BigInt(raw)
  }
  return raw
}

function bindDecimal(name: string, raw: unknown, source: string): unknown {
  if (raw instanceof Decimal) return raw
  if (typeof raw === 'string') {
    try {
      return decimalFromString(raw)
    } catch (error) {
      throw invalidValue(name, source, `${JSON.stringify(raw)} is not a decimal number`, error)
    }
  }
  if (typeof raw === 'number') {
    // Accepting a double here would quietly undo the reason `decimal` exists.
    throw invalidValue(name, source, 'a number cannot be used as money, because it may already have lost precision')
  }
  return raw
}

/**
 * ISO 8601 date-time WITH an explicit zone: `Z` or a numeric offset. Anything
 * zone-less (what a datetime-local input emits, or a free-form date) would be
 * parsed in the HOST'S zone, and a submission that evaluated in the browser
 * must replay byte-identically on a server whose zone the browser never knew.
 */
const ZONED_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/

function bindTimestamp(name: string, raw: unknown, source: string): unknown {
  if (raw instanceof Date) return raw
  if (typeof raw === 'string') {
    if (!ZONED_TIMESTAMP.test(raw)) {
      throw invalidValue(
        name,
        source,
        `${JSON.stringify(raw)} is not an ISO 8601 date-time with an explicit zone; ` + 'supply the zone, e.g. "2026-09-19T00:00:00Z" or "…+02:00"',
      )
    }
    const date = new Date(raw)
    if (Number.isNaN(date.getTime())) {
      throw invalidValue(name, source, `${JSON.stringify(raw)} is not a real instant`)
    }
    return date
  }
  if (typeof raw === 'number') {
    // One canonical form at the boundary: an epoch number is unambiguous but
    // invites a seconds-versus-milliseconds mistake nothing would catch.
    throw invalidValue(name, source, 'a number cannot be used as a timestamp; supply an ISO 8601 date-time with an explicit zone')
  }
  return raw
}

function invalidValue(name: string, source: string, detail: string, cause?: unknown): ExpressionError {
  return new ExpressionError({
    kind: 'runtime',
    code: 'invalid_value',
    message: `The value of ${name} cannot be used: ${detail}.`,
    source,
    cause,
  })
}

/**
 * Convert what CEL produced back into a plain value.
 *
 * This also materialises the metered view of the value bag: a result that came
 * straight out of the input is a Proxy, and handing one to a caller would keep
 * a spent meter alive behind their backs.
 */
export function toExpressionValue(value: unknown, source: string): ExpressionValue {
  if (value === null || value === undefined) return null

  switch (typeof value) {
    case 'boolean':
    case 'string':
      return value
    case 'number':
      return value
    case 'bigint':
      return fromBigInt(value, source)
    case 'object':
      break
    default:
      throw unsupported(value, source)
  }

  if (value instanceof Decimal) return value
  if (value instanceof Date) return timestampToString(value)
  if (Array.isArray(value)) return value.map((item) => toExpressionValue(item, source))

  const unsigned = (value as { value?: unknown }).value
  if (typeof unsigned === 'bigint') return fromBigInt(unsigned, source)

  if (value instanceof Map) {
    const entries: Record<string, ExpressionValue> = {}
    for (const [key, item] of value) entries[String(key)] = toExpressionValue(item, source)
    return entries
  }

  const prototype = Object.getPrototypeOf(value) as object | null
  if (prototype === Object.prototype || prototype === null) {
    const entries: Record<string, ExpressionValue> = {}
    for (const [key, item] of Object.entries(value)) {
      entries[key] = toExpressionValue(item, source)
    }
    return entries
  }

  throw unsupported(value, source)
}

function fromBigInt(value: bigint, source: string): number {
  const asNumber = Number(value)
  if (!Number.isSafeInteger(asNumber)) {
    throw new ExpressionError({
      kind: 'runtime',
      code: 'int_out_of_range',
      message: `The result ${value.toString()} is too large to be represented exactly.`,
      source,
      hint: 'Use dec() and keep the value as a decimal if it has to stay exact.',
    })
  }
  return asNumber
}

/**
 * RFC 3339, the form CEL specifies for a timestamp, without the fractional
 * part when there is nothing in it. Two evaluations of the same instant must
 * produce the same string or replay comparison is worthless.
 */
export function timestampToString(date: Date): string {
  const iso = date.toISOString()
  return iso.endsWith('.000Z') ? `${iso.slice(0, -5)}Z` : iso
}

function unsupported(value: unknown, source: string): ExpressionError {
  return new ExpressionError({
    kind: 'runtime',
    code: 'unsupported_value',
    message: `An expression produced a ${typeof value} that has no form value equivalent.`,
    source,
  })
}
