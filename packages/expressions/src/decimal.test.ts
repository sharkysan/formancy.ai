import { describe, expect, test } from 'vitest'
import {
  Decimal,
  addDecimal,
  compareDecimal,
  decimalFromDouble,
  decimalFromDoubleDigits,
  decimalFromString,
  decimalToString,
  divideDecimal,
  multiplyDecimal,
  negateDecimal,
  parseRoundingMode,
  roundDecimal,
  roundSignificant,
  subtractDecimal,
} from './decimal.js'

describe('decimalFromString', () => {
  test('keeps the written scale, because 19.90 and 19.9 display differently', () => {
    expect(decimalFromString('19.90')).toEqual(new Decimal(1990n, 2))
    expect(decimalFromString('19.9')).toEqual(new Decimal(199n, 1))
  })

  test('reads integers, negatives and a leading plus', () => {
    expect(decimalFromString('42')).toEqual(new Decimal(42n, 0))
    expect(decimalFromString('-0.05')).toEqual(new Decimal(-5n, 2))
    expect(decimalFromString('+1.5')).toEqual(new Decimal(15n, 1))
  })

  test('rejects anything that is not a plain decimal number', () => {
    for (const bad of ['', 'abc', '1.2.3', '1e5', ' 1', '1 ', '1,5', '.', '-']) {
      expect(() => decimalFromString(bad)).toThrow(RangeError)
    }
  })

  test('rejects more decimal places than the arithmetic will carry', () => {
    expect(() => decimalFromString(`0.${'1'.repeat(21)}`)).toThrow(RangeError)
  })
})

describe('decimalToString', () => {
  test('round-trips the written form', () => {
    for (const text of ['19.90', '0.001', '-0.05', '42', '-7.25']) {
      expect(decimalToString(decimalFromString(text))).toBe(text.replace('+', ''))
    }
  })

  test('pads to the scale', () => {
    expect(decimalToString(new Decimal(5n, 3))).toBe('0.005')
    expect(decimalToString(new Decimal(-5n, 3))).toBe('-0.005')
  })
})

describe('decimal arithmetic is exact', () => {
  test('adds the way a person adds, unlike a double', () => {
    const sum = addDecimal(decimalFromString('0.1'), decimalFromString('0.2'))

    expect(decimalToString(sum)).toBe('0.3')
    expect(compareDecimal(sum, decimalFromString('0.3'))).toBe(0)
    // The trap this type exists to avoid.
    expect(0.1 + 0.2).not.toBe(0.3)
  })

  test('aligns differing scales before adding', () => {
    expect(decimalToString(addDecimal(decimalFromString('1.5'), decimalFromString('0.25')))).toBe('1.75')
  })

  test('subtracts exactly', () => {
    expect(decimalToString(subtractDecimal(decimalFromString('0.3'), decimalFromString('0.1')))).toBe('0.2')
  })

  test('multiplies into the sum of the scales, losing nothing', () => {
    const net = decimalFromString('19.90')
    const vatRate = decimalFromString('0.19')

    expect(decimalToString(multiplyDecimal(net, vatRate))).toBe('3.7810')
  })

  test('negates', () => {
    expect(decimalToString(negateDecimal(decimalFromString('1.25')))).toBe('-1.25')
  })
})

describe('compareDecimal', () => {
  test('compares by value, not by representation', () => {
    expect(compareDecimal(decimalFromString('1.50'), decimalFromString('1.5'))).toBe(0)
    expect(compareDecimal(decimalFromString('1.5'), decimalFromString('1.05'))).toBe(1)
    expect(compareDecimal(decimalFromString('-2'), decimalFromString('-1.99'))).toBe(-1)
  })
})

describe('roundDecimal', () => {
  test('rounds half away from zero, which is what an invoice does', () => {
    expect(decimalToString(roundDecimal(decimalFromString('3.7810'), 2))).toBe('3.78')
    expect(decimalToString(roundDecimal(decimalFromString('2.345'), 2))).toBe('2.35')
    expect(decimalToString(roundDecimal(decimalFromString('-2.345'), 2))).toBe('-2.35')
    expect(decimalToString(roundDecimal(decimalFromString('2.344'), 2))).toBe('2.34')
  })

  test('pads rather than truncates when asked for more places', () => {
    expect(decimalToString(roundDecimal(decimalFromString('2.5'), 3))).toBe('2.500')
  })

  test('rejects a negative number of places', () => {
    expect(() => roundDecimal(decimalFromString('1'), -1)).toThrow(RangeError)
  })
})

describe('divideDecimal', () => {
  test('needs the number of places, because division does not stay exact', () => {
    expect(decimalToString(divideDecimal(decimalFromString('10'), decimalFromString('3'), 4))).toBe('3.3333')
    expect(decimalToString(divideDecimal(decimalFromString('10'), decimalFromString('4'), 2))).toBe('2.50')
  })

  test('rounds half away from zero at the requested place', () => {
    expect(decimalToString(divideDecimal(decimalFromString('2'), decimalFromString('3'), 2))).toBe('0.67')
    expect(decimalToString(divideDecimal(decimalFromString('-2'), decimalFromString('3'), 2))).toBe('-0.67')
  })

  test('refuses to divide by zero', () => {
    expect(() => divideDecimal(decimalFromString('1'), decimalFromString('0'), 2)).toThrow(RangeError)
  })

  test('works at the documented maximum scale, guard digit and all', () => {
    // The internal guard digit must not count against MAX_DECIMAL_SCALE: the
    // documented ceiling is the ceiling for the CALLER's places.
    expect(decimalToString(divideDecimal(decimalFromString('2'), decimalFromString('3'), 20))).toBe('0.66666666666666666667')
  })

  test('rejects one place beyond the maximum, naming the real ceiling', () => {
    expect(() => divideDecimal(decimalFromString('2'), decimalFromString('3'), 21)).toThrow(/maximum of 20/)
  })
})

describe('roundDecimal at the scale ceiling', () => {
  test('rounds to the documented maximum scale', () => {
    expect(decimalToString(roundDecimal(decimalFromString('1.5'), 20))).toBe('1.50000000000000000000')
  })

  test('rejects one place beyond the maximum', () => {
    expect(() => roundDecimal(decimalFromString('1.5'), 21)).toThrow(/maximum of 20/)
  })
})

describe('the scale ceiling', () => {
  test('rejects a product whose scale would run away', () => {
    const deep = new Decimal(1n, 15)
    expect(() => multiplyDecimal(deep, deep)).toThrow(RangeError)
  })
})

const text = (value: Decimal): string => decimalToString(value)

/**
 * A number field reaches a rule as a double, and a rule that must round as a spreadsheet does
 * needs it as an exact decimal first (0255). Every figure below was measured in Node 24.21.
 */
describe('decimalFromDouble', () => {
  test.each([
    // The double's own shortest text, not fifteen digits: cutting here would hide the difference dec(x, 15) exists for.
    [1.2449999999999999, '1.2449999999999999'],
    // A sum that is not 0.3 stays visibly not 0.3 instead of being tidied into it.
    [0.1 + 0.2, '0.30000000000000004'],
    // String() writes 1.5e-7; handed on as it is, that would be a RangeError or, worse, another number.
    [1.5e-7, '0.00000015'],
    // String() writes 1e+21; the exponent must become zeros, not be dropped.
    [1e21, '1000000000000000000000'],
    [5, '5'],
    // A negative zero must not be written '-0'.
    [-0, '0'],
    // A negative exponent keeps the sign and the digits.
    [-1.5e-7, '-0.00000015'],
    // A positive exponent with a fraction: the digits before the zeros must survive.
    [1.234e25, '12340000000000000000000000'],
    // The longest mantissa in exponent form. (9.999999999999999e22 is the same double as 1e23, so it cannot test this.)
    [9.999999999999997e22, '99999999999999970000000'],
  ])('%s is %s', (input, expected) => {
    expect(text(decimalFromDouble(input))).toBe(expected)
  })

  // A rule that divides by zero reaches dec with Infinity; that must stop the rule, never become a number.
  test.each([NaN, Infinity, -Infinity])('refuses %s', (input) => {
    expect(() => decimalFromDouble(input)).toThrow(RangeError)
  })

  // 1e-21 has its digit at the twenty-first place; reading it as zero would be another number.
  test('refuses a value whose scale passes the ceiling', () => {
    expect(() => decimalFromDouble(1e-21)).toThrow(/maximum of 20/)
  })

  // The smallest a value with one digit may be: its digit at the twentieth place is inside the ceiling.
  test('reads a digit at the twentieth place', () => {
    expect(text(decimalFromDouble(1e-20))).toBe('0.00000000000000000001')
  })

  // 0.1 * 0.0003 is 0.000029999999999999997, whose last digit is at the twenty-first place. Cut there it
  // would be another number, so it stays a rule error; dec(x, 15) reads it.
  test('refuses float noise with a digit past the twentieth place', () => {
    expect(String(0.1 * 0.0003)).toBe('0.000029999999999999997')
    expect(() => decimalFromDouble(0.1 * 0.0003)).toThrow(/maximum of 20/)
  })
})

describe('decimalFromDoubleDigits', () => {
  // Where a spreadsheet's fifteen digits and the shortest text disagree: cut to fifteen, the half is a half.
  test('cuts to the digits first, as a spreadsheet keeps fifteen', () => {
    expect((1.2449999999999999).toPrecision(15)).toBe('1.24500000000000')
    expect(text(decimalFromDoubleDigits(1.2449999999999999, 15))).toBe('1.245')
    expect(text(decimalFromDoubleDigits(0.1 + 0.2, 15))).toBe('0.3')
  })

  // toPrecision pads to its digits, and kept as places the padding is a scale every product adds up:
  // 3 to fifteen digits was 3.00000000000000, scale 14, and times 19.9 cut the same way, scale 27, it
  // was refused past the ceiling — for almost every quantity and price below 10,000. The zeros change
  // nothing, so the decimal has the fewest places that hold its digits.
  test.each([
    [3, '3', 0],
    [59.699999999999996, '59.7', 1],
    [19.9, '19.9', 1],
    [1500, '1500', 0],
    [-0.25, '-0.25', 2],
    [0, '0', 0],
  ])('reads %s to fifteen digits as %s, with %s places', (input, expected, scale) => {
    const read = decimalFromDoubleDigits(input, 15)
    expect(text(read)).toBe(expected)
    expect(read.scale).toBe(scale)
  })

  // toPrecision writes 1.00000000000000e+21 for a large value and 1.50e-7 for a small one; both must expand.
  test('expands the exponent toPrecision writes', () => {
    expect(text(decimalFromDoubleDigits(1e21, 15))).toBe('1000000000000000000000')
    expect(text(decimalFromDoubleDigits(1.5e-7, 3))).toBe('0.00000015')
  })

  // Below 1e-6 the padding reaches past the twentieth place: 9.99e-7 is written 9.99000000000000e-7,
  // twenty-one places written out, and every nonzero value that small was refused for zeros that
  // change nothing.
  test.each([
    [9.99e-7, '9.99000000000000e-7', '0.000000999'],
    [1e-7, '1.00000000000000e-7', '0.0000001'],
    [-1.5e-7, '-1.50000000000000e-7', '-0.00000015'],
    [1e-20, '1.00000000000000e-20', '0.00000000000000000001'],
  ])('reads %s cut to fifteen digits, its padding dropped', (input, written, expected) => {
    expect(input.toPrecision(15)).toBe(written)
    expect(text(decimalFromDoubleDigits(input, 15))).toBe(expected)
  })

  // Only zeros are dropped: a digit that matters past the twentieth place would be cut off, another
  // number. 1.23456789012345e-7 has its fifteenth digit, 5, at the twenty-first place.
  test.each([
    [1.23456789012345e-7, '1.23456789012345e-7'],
    [5e-21, '5.00000000000000e-21'],
  ])('refuses %s, whose cut has a nonzero digit past the twentieth place', (input, written) => {
    expect(input.toPrecision(15)).toBe(written)
    expect(() => decimalFromDoubleDigits(input, 15)).toThrow(/maximum of 20/)
  })

  // The noise plain dec(x) refuses, read as a spreadsheet reads it.
  test('reads float noise cut to fifteen digits', () => {
    expect(text(decimalFromDoubleDigits(0.1 * 0.0003, 15))).toBe('0.00003')
  })

  // 18 would pass toPrecision and claim digits a double does not have; 0 and 1.5 are no count of digits.
  test.each([0, 18, 1.5])('refuses %s digits', (digits) => {
    expect(() => decimalFromDoubleDigits(1.5, digits)).toThrow(RangeError)
  })

  test('refuses a value that is not finite', () => {
    expect(() => decimalFromDoubleDigits(Infinity, 15)).toThrow(RangeError)
  })
})

describe('roundDecimal with a mode', () => {
  // Half-even is what a sheet that asks for it means; half away from zero would give 2.35 and disagree with it.
  test('half-even takes a tie to the even neighbour, both ways', () => {
    expect(text(roundDecimal(decimalFromString('2.345'), 2, 'half-even'))).toBe('2.34')
    expect(text(roundDecimal(decimalFromString('2.355'), 2, 'half-even'))).toBe('2.36')
    expect(text(roundDecimal(decimalFromString('-2.345'), 2, 'half-even'))).toBe('-2.34')
  })

  // A mode that leaked past ties would round 2.346 down.
  test('half-even still rounds what is not a tie to the nearest', () => {
    expect(text(roundDecimal(decimalFromString('2.346'), 2, 'half-even'))).toBe('2.35')
  })

  // Commercial rounding stays the default; changing it would move every invoice already written.
  test('the default is unchanged, and naming it is the same', () => {
    expect(text(roundDecimal(decimalFromString('2.345'), 2))).toBe('2.35')
    expect(text(roundDecimal(decimalFromString('2.345'), 2, 'half-away-from-zero'))).toBe('2.35')
  })
})

describe('roundSignificant', () => {
  test.each([
    // Leading zeros are no significant digits.
    ['0.0012345', 3, undefined, '0.00123'],
    ['0.0012345', 4, undefined, '0.001235'],
    ['0.0012345', 4, 'half-even' as const, '0.001234'],
    // Digits left of the point are rounded to zeros, with no fractional part.
    ['123456', 2, undefined, '120000'],
    // Trailing zeros are kept: 1.5 to three digits is 1.50, as a sheet shows it.
    ['1.5', 3, undefined, '1.50'],
    // Zero has no leading digit and must be neither padded nor refused.
    ['0', 3, undefined, '0'],
    // A carry left of the point makes a longer number, not a wrong one.
    ['999', 2, undefined, '1000'],
    ['-0.0012345', 4, undefined, '-0.001235'],
    // A carry into a new digit must not leave one digit too many: 10, never 10.0; 0.10, never 0.100.
    ['9.99', 2, undefined, '10'],
    ['0.0999', 2, undefined, '0.10'],
    ['-9.99', 2, undefined, '-10'],
  ])('%s to %s significant digits (mode: %s) is %s', (input, digits, mode, expected) => {
    expect(text(roundSignificant(decimalFromString(input), digits, mode))).toBe(expected)
  })

  // A rounded whole number written with a point would be a different price tag (scale is kept on purpose).
  test('a result without a fractional part has scale 0', () => {
    expect(roundSignificant(decimalFromString('123456'), 2).scale).toBe(0)
  })

  // No digits, or part of one, would keep nothing; quietly answering 0 would hide the typo.
  test.each([0, -1, 1.5])('refuses %s digits', (digits) => {
    expect(() => roundSignificant(decimalFromString('1.5'), digits)).toThrow(RangeError)
  })

  // The scale ceiling holds for the result, as it does for roundDecimal.
  test('refuses a result past the scale ceiling', () => {
    expect(() => roundSignificant(decimalFromString('0.5'), 30)).toThrow(/maximum of 20/)
  })
})

describe('parseRoundingMode', () => {
  test('accepts exactly the two names', () => {
    expect(parseRoundingMode('half-even')).toBe('half-even')
    expect(parseRoundingMode('half-away-from-zero')).toBe('half-away-from-zero')
  })

  // "up" or "HALF-EVEN" quietly falling back to a default would round otherwise than the author meant.
  test.each(['up', 'HALF-EVEN', ''])('refuses %j and names both modes', (mode) => {
    expect(() => parseRoundingMode(mode)).toThrow(/half-away-from-zero.*half-even/)
  })
})

/**
 * A count an expression hands a decimal function is checked before any work is done with it. The
 * step budget charges a call one step whatever its arguments, so it cannot bound this; each
 * function does. `roundSignificant(dec(1.5), 1000000000)` built a power of ten a billion digits long
 * before the scale ceiling refused it, which took 19.9 s in Node 24.21: in the browser, and in the
 * server's replay of every response to a published form. Ten million digits took 0.54 s.
 */
describe('a count past the ceiling is refused before any work', () => {
  /** How long `work` took to be refused, in milliseconds. */
  const refusedIn = (work: () => unknown): number => {
    const start = Date.now()
    expect(work).toThrow(RangeError)
    return Date.now() - start
  }
  const half = decimalFromString('1.5')

  test.each([10_000_000, 1_000_000_000])('roundSignificant to %s digits, with either mode', (digits) => {
    expect(refusedIn(() => roundSignificant(half, digits))).toBeLessThan(100)
    expect(refusedIn(() => roundSignificant(half, digits, 'half-even'))).toBeLessThan(100)
  })

  test.each([10_000_000, 1_000_000_000, -1_000_000_000])('roundDecimal and divideDecimal to %s places', (places) => {
    expect(refusedIn(() => roundDecimal(half, places))).toBeLessThan(100)
    expect(refusedIn(() => roundDecimal(half, places, 'half-even'))).toBeLessThan(100)
    expect(refusedIn(() => divideDecimal(half, decimalFromString('3'), places))).toBeLessThan(100)
  })

  test.each([1_000_000_000, -1_000_000_000])('decimalFromDoubleDigits and roundSignificant to %s digits', (digits) => {
    expect(refusedIn(() => decimalFromDoubleDigits(1.5, digits))).toBeLessThan(100)
    expect(refusedIn(() => roundSignificant(half, digits))).toBeLessThan(100)
  })
})
