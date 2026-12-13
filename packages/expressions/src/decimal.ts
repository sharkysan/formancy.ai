/**
 * Exact decimal arithmetic on scaled integers.
 *
 * A form that adds up money must not hold it in a double: 0.1 + 0.2 is
 * 0.30000000000000004 in IEEE 754, and a total that is off by a cent is a
 * support ticket at best. CEL's numeric types are int64, uint64 and double, so
 * `decimal` is registered as our own type rather than reused from the language.
 */

/**
 * The most decimal places a value may carry. Multiplication adds the scales of
 * its operands, so without a ceiling a chain of products grows the underlying
 * integer without bound and turns an innocuous expression into an expensive
 * one. Twenty places is far past anything money or a tax rate needs.
 */
export const MAX_DECIMAL_SCALE = 20

export class Decimal {
  /** The value as an integer, scaled by 10^scale. */
  readonly units: bigint
  /** Digits after the decimal point. Never negative. */
  readonly scale: number

  constructor(units: bigint, scale: number) {
    assertScale(scale)
    this.units = units
    this.scale = scale
    Object.freeze(this)
  }
}

const DECIMAL_TEXT = /^[+-]?\d+(?:\.\d+)?$/

/**
 * Parse the written form of a decimal, keeping its scale.
 *
 * `19.90` and `19.9` are the same number and a different price tag, so the
 * trailing zero survives; only `compareDecimal` ignores it.
 */
export function decimalFromString(text: string): Decimal {
  if (!DECIMAL_TEXT.test(text)) {
    throw new RangeError(`Not a decimal number: ${JSON.stringify(text)}`)
  }

  const negative = text.startsWith('-')
  const unsigned = text.startsWith('+') || negative ? text.slice(1) : text
  const point = unsigned.indexOf('.')
  const digits = point === -1 ? unsigned : unsigned.slice(0, point) + unsigned.slice(point + 1)
  const scale = point === -1 ? 0 : unsigned.length - point - 1

  assertScale(scale)
  const units = BigInt(digits)
  return new Decimal(negative ? -units : units, scale)
}

export function decimalToString(value: Decimal): string {
  const negative = value.units < 0n
  const digits = (negative ? -value.units : value.units).toString().padStart(value.scale + 1, '0')
  const whole = digits.slice(0, digits.length - value.scale)
  const fraction = value.scale === 0 ? '' : `.${digits.slice(digits.length - value.scale)}`
  return `${negative ? '-' : ''}${whole}${fraction}`
}

export function addDecimal(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale)
  return new Decimal(rescale(a, scale) + rescale(b, scale), scale)
}

export function subtractDecimal(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale)
  return new Decimal(rescale(a, scale) - rescale(b, scale), scale)
}

/** Exact: the product of two scaled integers is scaled by the sum of the scales. */
export function multiplyDecimal(a: Decimal, b: Decimal): Decimal {
  const scale = a.scale + b.scale
  assertScale(scale)
  return new Decimal(a.units * b.units, scale)
}

export function negateDecimal(value: Decimal): Decimal {
  return new Decimal(-value.units, value.scale)
}

/** -1, 0 or 1, comparing by value so that 1.50 and 1.5 are equal. */
export function compareDecimal(a: Decimal, b: Decimal): -1 | 0 | 1 {
  const scale = Math.max(a.scale, b.scale)
  const left = rescale(a, scale)
  const right = rescale(b, scale)
  if (left < right) return -1
  return left > right ? 1 : 0
}

/** How a tie is broken: away from zero, commercial rounding, or to the even neighbour. */
export type RoundingMode = 'half-away-from-zero' | 'half-even'

/**
 * The mode a rule names, exactly as written. Anything else is the author's typo and refused,
 * naming both, rather than read as a default: a rule that rounds some other way than the one its
 * author wrote down is the failure the mode exists to prevent (0255).
 */
export function parseRoundingMode(text: string): RoundingMode {
  if (text === 'half-away-from-zero' || text === 'half-even') return text
  throw new RangeError(`Unknown rounding mode ${JSON.stringify(text)}; use "half-away-from-zero" or "half-even"`)
}

/**
 * Round to `places`, half away from zero unless `mode` says otherwise.
 *
 * Half away from zero by default rather than half to even: invoicing and VAT
 * rules in the markets this targets specify commercial rounding, and a total
 * that disagrees with the one a person computes by hand is indefensible even
 * when it is more evenly distributed. A sheet that specifies half-even says so.
 */
export function roundDecimal(value: Decimal, places: number, mode: RoundingMode = 'half-away-from-zero'): Decimal {
  // Checked up front so the caller is told about THEIR places, not about an
  // intermediate scale the implementation happened to build on the way.
  assertScale(places)
  return roundAt(value, places, mode)
}

/**
 * Keep exactly `digits` significant digits: `1.5` to three is `1.50`, and `123456` to two is
 * `120000`, with no fractional part. Zero has no leading digit and is returned as it is.
 */
export function roundSignificant(value: Decimal, digits: number, mode: RoundingMode = 'half-away-from-zero'): Decimal {
  if (!Number.isInteger(digits) || digits < 1) {
    throw new RangeError(`Significant digits must be a positive integer, got ${String(digits)}`)
  }
  if (value.units === 0n) return value
  const places = digits - abs(value.units).toString().length + value.scale
  // Before any work: `digits` is the author's, and a billion of them would otherwise build a power
  // of ten a billion digits long before the ceiling refused it — 19.9 s on Node 24.21, in the browser
  // and in the server's replay of every response (0255).
  assertScale(Math.max(places, 0))
  const rounded = roundAt(value, places, mode)
  // A carry into a new digit (9.99 to two is 10.0) leaves one digit too many. It is a trailing
  // zero, so one place fewer drops it exactly: 10, and 0.0999 to two is 0.10. Left of the point
  // there is no place to drop, and 999 to two stays 1000.
  if (rounded.scale > 0 && abs(rounded.units).toString().length > digits) return roundAt(rounded, rounded.scale - 1, mode)
  return rounded
}

/**
 * `places` may be negative here, to round to tens or hundreds; the result's scale never is. Above
 * the value's scale it goes through `rescale`, which refuses a scale past the ceiling before it
 * builds anything. Below it, the power is never longer than the value's own digits: `roundDecimal`
 * passes no negative places, and `roundSignificant` none below one digit short of the value's.
 */
function roundAt(value: Decimal, places: number, mode: RoundingMode): Decimal {
  if (places >= value.scale) return new Decimal(rescale(value, places), places)

  const divisor = TEN ** BigInt(value.scale - places)
  const quotient = value.units / divisor
  const twice = abs(value.units % divisor) * 2n
  const roundsAway = mode === 'half-even' && twice === divisor ? quotient % 2n !== 0n : twice >= divisor
  const step = value.units < 0n ? -1n : 1n
  const units = roundsAway ? quotient + step : quotient
  return places >= 0 ? new Decimal(units, places) : new Decimal(units * TEN ** BigInt(-places), 0)
}

/**
 * The exact decimal a double prints as: the shortest text that reads back to the same double,
 * `String`'s. `1.2449999999999999` stays that, the double's own value; a spreadsheet's view of it
 * is `decimalFromDoubleDigits`'.
 *
 * Not a finite number — a division by zero in a rule, NaN — or one whose text has a nonzero digit
 * past `MAX_DECIMAL_SCALE` is a `RangeError`, which evaluation reports as the rule's error. It is
 * never read as another number.
 */
export function decimalFromDouble(value: number): Decimal {
  assertFinite(value)
  return decimalFromDoubleText(String(value))
}

/**
 * The double cut to `digits` significant digits first, 1 to 17, by `toPrecision`, then read as
 * `decimalFromDouble` reads, with the fewest places that hold its digits: a spreadsheet keeps fifteen,
 * so `1.2449999999999999` is 1.245 there, a half that rounds up rather than down.
 */
export function decimalFromDoubleDigits(value: number, digits: number): Decimal {
  assertFinite(value)
  if (!Number.isInteger(digits) || digits < 1 || digits > 17) {
    throw new RangeError(`Significant digits must be an integer from 1 to 17, got ${String(digits)}`)
  }
  return decimalFromDoubleText(value.toPrecision(digits))
}

/**
 * A double's text, as either reading writes it, read as a decimal with the fewest places that hold
 * its digits: the exponent written out, then the zeros after the last digit that is not one dropped.
 *
 * `toPrecision` pads to its digits, and kept as places the padding is a scale every product adds:
 * 3 to fifteen digits was `3.00000000000000`, scale 14, and times 19.9 read the same way, scale 27,
 * past the ceiling, so `dec(qty, 15) * dec(price, 15)` was refused for nearly every quantity and
 * price. Below 1e-6 the padding alone reached past the twentieth place. Only zeros are dropped: a
 * nonzero digit past the ceiling stays, for `decimalFromString` to refuse, because cutting it would
 * be another number. `String` writes no trailing zero, so its text passes unchanged; it goes the same
 * way so that the two readings cannot come to differ in what they accept.
 */
function decimalFromDoubleText(text: string): Decimal {
  const written = expandExponent(text)
  return decimalFromString(written.includes('.') ? withoutTrailingZeros(written) : written)
}

/**
 * A fraction without the zeros it ends in, and without its point if nothing is left after it. A
 * walk back from the end rather than `/\.?0+$/`, which backtracks quadratically over a run of zeros
 * that does not end the text (CodeQL `js/polynomial-redos`). A double's text is a few hundred
 * characters at most, so no evaluation was slow; the walk keeps the function linear for any text.
 */
function withoutTrailingZeros(text: string): string {
  let end = text.length
  while (text.charAt(end - 1) === '0') end -= 1
  if (end < text.length && text.charAt(end - 1) === '.') end -= 1
  return text.slice(0, end)
}

/**
 * `1.5e-7` as `0.00000015` and `1e+21` as `1000000000000000000000`: `decimalFromString` reads no
 * exponent. JavaScript writes one only where the point falls outside the digits — below 1e-6, and
 * from 1e21 up, or from 10 to the digits asked of `toPrecision` — so it is never among them, and
 * were it, `repeat` would throw rather than write another number.
 */
function expandExponent(text: string): string {
  const at = text.indexOf('e')
  if (at === -1) return text
  const mantissa = text.slice(0, at)
  const sign = mantissa.startsWith('-') ? '-' : ''
  const [whole = '', fraction = ''] = mantissa.slice(sign.length).split('.')
  const digits = whole + fraction
  const point = whole.length + Number(text.slice(at + 1))
  return point <= 0 ? `${sign}0.${'0'.repeat(-point)}${digits}` : `${sign}${digits}${'0'.repeat(point - digits.length)}`
}

function assertFinite(value: number): void {
  if (!Number.isFinite(value)) throw new RangeError(`Not a finite number: ${String(value)}`)
}

/**
 * Divide to exactly `places`, rounding half away from zero.
 *
 * There is no `/` operator for decimals on purpose. Division does not stay
 * exact, so the number of places is not something this package may pick on the
 * author's behalf.
 */
export function divideDecimal(a: Decimal, b: Decimal, places: number): Decimal {
  assertScale(places)
  if (b.units === 0n) throw new RangeError('Division by zero')

  // Compute one extra place, then round it off, so the last kept digit is
  // rounded rather than truncated. The guard digit lives in plain bigint
  // arithmetic and never becomes a Decimal, so `places` may use the full
  // MAX_DECIMAL_SCALE without the internal extra place breaking the ceiling.
  const shift = places + 1 + b.scale - a.scale
  const numerator = shift >= 0 ? a.units * TEN ** BigInt(shift) : a.units
  const denominator = shift >= 0 ? b.units : b.units * TEN ** BigInt(-shift)
  const extended = numerator / denominator
  const quotient = extended / TEN
  const roundsAway = abs(extended % TEN) >= 5n
  const step = extended < 0n ? -1n : 1n
  return new Decimal(roundsAway ? quotient + step : quotient, places)
}

const TEN = 10n

/** The value's units at `scale`, which is refused past the ceiling before the power of ten is built. */
function rescale(value: Decimal, scale: number): bigint {
  assertScale(scale)
  return value.units * TEN ** BigInt(scale - value.scale)
}

function abs(value: bigint): bigint {
  return value < 0n ? -value : value
}

function assertScale(scale: number): void {
  assertPlaces(scale)
  if (scale > MAX_DECIMAL_SCALE) {
    throw new RangeError(`Decimal scale ${scale} exceeds the maximum of ${MAX_DECIMAL_SCALE}`)
  }
}

function assertPlaces(places: number): void {
  if (!Number.isInteger(places) || places < 0) {
    throw new RangeError(`Decimal places must be a non-negative integer, got ${String(places)}`)
  }
}
