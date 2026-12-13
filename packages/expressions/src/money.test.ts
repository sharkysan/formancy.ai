import { describe, expect, test } from 'vitest'
import { fixedCapabilities } from './capabilities.js'
import { compile } from './compile.js'
import { Decimal, decimalToString } from './decimal.js'
import { evaluate } from './evaluate.js'
import type { CompileOptions } from './compile.js'

const capabilities = fixedCapabilities({ nowMs: 0, today: '2026-09-19', random: 0 })

const money: CompileOptions = {
  kind: 'computed',
  variables: { price: 'decimal', quantity: 'int', rate: 'double' },
}

const values = { price: '19.90', quantity: 3, rate: 0.19 }

function moneyValue(source: string, bag: Record<string, unknown> = values) {
  const compiled = compile(source, money)
  if (!compiled.ok) throw compiled.error
  const result = evaluate(compiled.program, bag, { capabilities })
  if (!result.ok) throw result.error
  return result.value
}

function rejection(source: string, options: CompileOptions = money) {
  const compiled = compile(source, options)
  if (compiled.ok) throw new Error(`expected ${source} to be rejected`)
  return compiled.error
}

describe('money cannot be mixed with doubles', () => {
  test('rejects a decimal times a double literal when the form is saved', () => {
    const error = rejection('price * 0.19')

    expect(error.kind).toBe('type')
    expect(error.message).toMatch(/decimal/)
    expect(error.hint).toMatch(/dec\("0\.19"\)/)
  })

  test('rejects a decimal times a declared double', () => {
    expect(rejection('price * rate').kind).toBe('type')
  })

  test('quotes the literal that actually offends, not the first one anywhere', () => {
    // The first numeric literal in source order is round's `2`, which is fine
    // where it is; following a dec("2") hint would produce a fresh type error.
    const error = rejection('round(price, 2) * 0.19')

    expect(error.hint).toMatch(/dec\("0\.19"\)/)
    expect(error.hint).not.toMatch(/dec\("2"\)/)
  })

  test('gives advice without inventing a literal when none is in the source', () => {
    const error = rejection('price * rate')

    expect(error.hint).toMatch(/dec\(/)
    expect(error.hint).not.toMatch(/0\.19/)
  })

  // `rate` is a double, and dec takes one now (0255): advice that dec takes only a quoted string
  // or an int would send the author to write `dec(string(rate))`, which a small rate's exponent
  // text breaks. But only from spec 7: a version 6 document following unqualified advice would be
  // refused at publish, and the hint is the same whatever the version, so it says which.
  test('says dec reads a double as the decimal it prints as, in spec 7', () => {
    expect(rejection('price * rate').hint).toMatch(/in spec 7, a double, read as the decimal it prints as/)
  })

  test('rejects comparing money against a bare integer', () => {
    const error = rejection('price > 0')

    expect(error.kind).toBe('type')
    expect(error.hint).toMatch(/dec\(/)
  })

  test('accepts the explicit form and evaluates it exactly', () => {
    expect(moneyValue('string(price * dec("0.19"))')).toBe('3.7810')
  })

  test('accepts an integer quantity converted on purpose', () => {
    expect(moneyValue('string(dec(quantity) * price)')).toBe('59.70')
  })
})

describe('decimal arithmetic through CEL keeps what a double loses', () => {
  test('adds a tenth and a fifth and gets exactly three tenths', () => {
    expect(moneyValue('dec("0.1") + dec("0.2") == dec("0.3")')).toBe(true)
    expect(moneyValue('string(dec("0.1") + dec("0.2"))')).toBe('0.3')

    // The same sum in the type CEL would otherwise have used.
    expect(0.1 + 0.2 === 0.3).toBe(false)
  })

  test('rounds a VAT amount to the cent', () => {
    expect(moneyValue('string(round(price * dec("0.19"), 2))')).toBe('3.78')
  })

  test('divides only when told how many places to keep', () => {
    expect(moneyValue('string(divide(price, dec("3"), 2))')).toBe('6.63')
    expect(rejection('price / dec("3")').kind).toBe('type')
  })

  test('divides at the documented maximum number of places', () => {
    // 19.90 / 3 to 20 places; the guard digit is internal and must not make
    // an expression that check() accepted die at evaluation.
    expect(moneyValue('string(divide(price, dec("3"), 20))')).toBe('6.63333333333333333333')
  })

  test('reports the real ceiling when one more place is asked for', () => {
    const compiled = compile('string(divide(price, dec("3"), 21))', money)
    if (!compiled.ok) throw compiled.error
    const result = evaluate(compiled.program, values, { capabilities })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('invalid_value')
    expect(result.error.message).toMatch(/maximum of 20/)
  })

  test('compares by value, so a trailing zero does not change the answer', () => {
    expect(moneyValue('dec("19.90") == price')).toBe(true)
  })

  test('returns money as a Decimal rather than as a lossy number', () => {
    const total = moneyValue('price * dec("0.19")')

    expect(total).toBeInstanceOf(Decimal)
    expect(decimalToString(total as Decimal)).toBe('3.7810')
  })
})

/**
 * Equality is the one operator CEL degrades silently: with no decimal overload
 * matching, a universal fallback answers `false` for two equal amounts. That
 * fallback must never be reachable for money, in either direction, at either
 * gate.
 */
describe('decimal equality never answers a silent false', () => {
  const optional: CompileOptions = {
    kind: 'visible',
    variables: { price: 'decimal', discount: 'dyn' },
  }
  const bag = { price: '19.90', discount: '19.90' }

  test('rejects == between a decimal and a dyn field when the form is saved', () => {
    const error = rejection('price == discount', optional)

    expect(error.kind).toBe('type')
    expect(error.code).toBe('decimal_equality_mismatch')
    expect(error.hint).toMatch(/dec\(discount\)/)
  })

  test('rejects != the same way, because it is derived from ==', () => {
    expect(rejection('price != discount', optional).code).toBe('decimal_equality_mismatch')
  })

  test('rejects == against a statically known non-decimal', () => {
    expect(rejection('price == "19.90"', optional).code).toBe('decimal_equality_mismatch')
    expect(rejection('price == 19.90', optional).hint).toMatch(/dec\("19\.90"\)/)
  })

  test('accepts the dec() workaround and compares by value', () => {
    const compiled = compile('price == dec(discount)', optional)
    if (!compiled.ok) throw compiled.error

    const equal = evaluate(compiled.program, bag, { capabilities })
    expect(equal).toEqual({ ok: true, value: true, steps: expect.any(Number) })

    const different = evaluate(compiled.program, { price: '19.90', discount: '19.91' }, { capabilities })
    expect(different).toEqual({ ok: true, value: false, steps: expect.any(Number) })
  })

  test('accepts the dec() workaround for != too', () => {
    const compiled = compile('price != dec(discount)', optional)
    if (!compiled.ok) throw compiled.error

    expect(evaluate(compiled.program, bag, { capabilities })).toEqual({
      ok: true,
      value: false,
      steps: expect.any(Number),
    })
  })

  test('errors loudly when a decimal meets a non-decimal only at runtime', () => {
    // Both sides are dyn, so the static gate cannot see the mismatch; the
    // runtime operator must error rather than let the false fallback answer.
    const compiled = compile('a == b', { kind: 'visible', variables: { a: 'dyn', b: 'dyn' } })
    if (!compiled.ok) throw compiled.error

    const result = evaluate(compiled.program, { a: new Decimal(1990n, 2), b: '19.90' }, { capabilities })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.kind).toBe('runtime')
    expect(result.error.message).toMatch(/decimal/)
  })

  test('still compares two decimals that only meet at runtime', () => {
    const compiled = compile('a == b', { kind: 'visible', variables: { a: 'dyn', b: 'dyn' } })
    if (!compiled.ok) throw compiled.error

    expect(evaluate(compiled.program, { a: new Decimal(1990n, 2), b: new Decimal(199n, 1) }, { capabilities })).toEqual({
      ok: true,
      value: true,
      steps: expect.any(Number),
    })
  })
})

describe('decimal literals are checked before they are stored', () => {
  test('rejects a dec() literal that is not a decimal number', () => {
    const error = rejection('dec("nineteen ninety")')

    expect(error.kind).toBe('type')
    expect(error.code).toBe('invalid_decimal_literal')
  })

  test('accepts a well-formed literal', () => {
    expect(compile('dec("19.90")', money).ok).toBe(true)
  })
})

describe('money values crossing the boundary', () => {
  test('reads the written decimal string a form field holds', () => {
    expect(moneyValue('string(price)', { ...values, price: '0.05' })).toBe('0.05')
  })

  test('refuses a JavaScript number for a money field', () => {
    const compiled = compile('string(price)', money)
    if (!compiled.ok) throw compiled.error

    const result = evaluate(compiled.program, { ...values, price: 19.9 }, { capabilities })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('invalid_value')
    expect(result.error.message).toMatch(/precision/)
  })
})

/**
 * A number field reaches a rule as a double (0255). Until `dec` took one, `dec(price)` over a number
 * field type-checked, because the field is `dyn`, and failed for every value anybody entered.
 */
describe('a double becomes a decimal only through dec', () => {
  const doubles: CompileOptions = { kind: 'computed', variables: { x: 'double', anything: 'dyn' } }
  const half = { x: 1.2449999999999999, anything: 1.5 }

  function run(source: string, bag: Record<string, unknown> = half) {
    const compiled = compile(source, doubles)
    if (!compiled.ok) throw compiled.error
    return evaluate(compiled.program, bag, { capabilities })
  }

  // The answer a spreadsheet gives, which is why dec(double, int) exists at all.
  test('dec(x, 15) rounds a near-half as a sheet keeping fifteen digits does', () => {
    expect(run('string(round(dec(x, 15), 2))')).toMatchObject({ ok: true, value: '1.25' })
  })

  // The other side of the same fact: the shortest text is exact, and exactly below the half.
  test('dec(x) keeps the double as it prints and rounds it down', () => {
    expect(run('string(round(dec(x), 2))')).toMatchObject({ ok: true, value: '1.24' })
  })

  // A number field is declared dyn; dispatch must reach dec(double), not fail or pick another overload.
  test('dec of a dyn number reaches dec(double)', () => {
    expect(run('string(dec(anything))')).toMatchObject({ ok: true, value: '1.5' })
  })

  // A whole number in a number field is a JavaScript number too: it is a double here, never dec(int)'s bigint.
  test('dec of a dyn whole number gives the integer', () => {
    expect(run('string(dec(anything))', { ...half, anything: 5 })).toMatchObject({ ok: true, value: '5' })
  })

  // A small measured value was a rule error for its padding zeros, and the float noise dec(x) cannot read
  // exactly is an error, never a number cut short.
  test('dec(x, 15) reads a value below 1e-6, and dec(x) refuses noise past the twentieth place', () => {
    expect(run('string(dec(x, 15))', { ...half, x: 9.99e-7 })).toMatchObject({ ok: true, value: '0.000000999' })
    expect(run('string(dec(x))', { ...half, x: 0.1 * 0.0003 })).toMatchObject({ ok: false })
  })

  // The use logic.md recommends: two answers cut to fifteen digits, multiplied, rounded to the cent. With
  // toPrecision's padding kept as places, 3 was 3.00000000000000 and 19.9 19.9000000000000, and their
  // product's 27 places were refused past the ceiling, so the computed field held nothing for any
  // quantity and price below 10,000; and a small factor times a three-place rate was refused the same way.
  test.each([
    ['string(round(dec(qty, 15) * dec(price, 15), 2))', { qty: 3, price: 19.9 }, '59.70'],
    ['string(round(dec(qty, 15) * dec(price, 15), 2))', { qty: 1234, price: 0.1 + 0.2 }, '370.20'],
    ['string(dec(qty, 15) * dec(price, 15))', { qty: 7, price: 59.699999999999996 }, '417.9'],
    ['string(dec(qty, 15) * dec("0.077"))', { qty: 0.000123, price: 0 }, '0.000009471'],
  ])('%s with %o is %s', (source, values, expected) => {
    const compiled = compile(source, { kind: 'computed', variables: { qty: 'double', price: 'double' } })
    if (!compiled.ok) throw compiled.error
    expect(evaluate(compiled.program, values, { capabilities })).toMatchObject({ ok: true, value: expected })
  })

  // A typo such as "up" must not quietly round some other way.
  test('an unknown rounding mode is an evaluation error naming the two modes', () => {
    const result = run('round(dec("2.345"), 2, "up")')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toMatch(/half-away-from-zero.*half-even/)
  })

  // Without the third argument reaching the mode, both spellings would round alike.
  test('round takes a mode', () => {
    expect(run('string(round(dec("2.345"), 2, "half-even"))')).toMatchObject({ ok: true, value: '2.34' })
    expect(run('string(round(dec("2.345"), 2, "half-away-from-zero"))')).toMatchObject({ ok: true, value: '2.35' })
  })

  // Both overloads must reach roundSignificant, the mode included.
  test('roundSignificant keeps trailing zeros, with and without a mode', () => {
    expect(run('string(roundSignificant(dec("1.5"), 3))')).toMatchObject({ ok: true, value: '1.50' })
    expect(run('string(roundSignificant(dec("0.0012345"), 4, "half-even"))')).toMatchObject({ ok: true, value: '0.001234' })
    expect(run('string(roundSignificant(dec("9.99"), 2))')).toMatchObject({ ok: true, value: '10' })
  })

  // A division by zero in a rule gives Infinity; it must stop the rule, not become a number.
  test.each([Infinity, NaN, 1e-21])('dec(%s) is an evaluation error', (value) => {
    expect(run('dec(x)', { ...half, x: value }).ok).toBe(false)
  })

  // 18 digits would claim precision a double does not have; 0 would keep nothing.
  test('digits outside 1 to 17 are an evaluation error', () => {
    expect(run('dec(x, 18)').ok).toBe(false)
    expect(run('dec(x, 0)').ok).toBe(false)
    expect(run('roundSignificant(dec("1.5"), 0)').ok).toBe(false)
  })

  // A count a rule hands a function is checked before any work, as decimal.test.ts says: a published
  // form calling one with a billion held the browser, and the server replaying every response, for 19.9 s.
  test.each([
    'roundSignificant(dec(x), 10000000)',
    'roundSignificant(dec(x), 1000000000)',
    'roundSignificant(dec(x), 1000000000, "half-even")',
    'roundSignificant(dec(x), -1000000000)',
    'round(dec(x), 1000000000)',
    'round(dec(x), -1000000000)',
    'round(dec(x), 1000000000, "half-even")',
    'divide(dec(x), dec("3"), 1000000000)',
    'dec(x, 1000000000)',
  ])('%s is an evaluation error, refused before any work', (source) => {
    const start = Date.now()
    expect(run(source).ok).toBe(false)
    expect(Date.now() - start).toBeLessThan(100)
  })

  // Exponent text reaching dec must give the exact decimal, never another number.
  test('a double in exponent form gives the exact decimal', () => {
    expect(run('string(dec(x))', { ...half, x: 1.5e-7 })).toMatchObject({ ok: true, value: '0.00000015' })
    expect(run('string(dec(x))', { ...half, x: 1e21 })).toMatchObject({ ok: true, value: '1000000000000000000000' })
  })
})
