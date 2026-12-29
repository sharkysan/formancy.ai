import { describe, expect, test, vi } from 'vitest'
import {
  checkNumberSeparators,
  decimalKeypad,
  formatNumberForDisplay,
  numberSeparators,
  parseNumberEntry,
  plainSelection,
  showsNumberDisplay,
} from './number-display.js'
import type { NumberSeparators } from './number-display.js'
import type { FieldDef, FormSchema } from './types.js'
import { validateSchema } from './validate.js'

/**
 * How a number field is shown and typed when it says `grouping` or `decimals` (spec 7, 0254).
 * Both are display only: nothing here ever changes the number a field holds.
 */
const S: NumberSeparators = { group: "'", decimal: '.' }
const DE: NumberSeparators = { group: '.', decimal: ',' }
const EN: NumberSeparators = { group: ',', decimal: '.' }
const GROUPED = { grouping: true, decimals: 2 } as const

describe('formatNumberForDisplay', () => {
  // The cases a person reads off the screen. A grouping that dropped the fraction, or places that
  // dropped the sign, would show a different number from the one stored.
  test.each([
    [1234567.5, { grouping: true }, "1'234'567.5"],
    [1.5, { decimals: 2 }, '1.50'],
    [-1234.5, { grouping: true, decimals: 2 }, "-1'234.50"],
    [12, { decimals: 0 }, '12'],
    [999, { grouping: true }, '999'],
    [1000, { grouping: true }, "1'000"],
    // `grouping: false` asks for nothing: the digits as they are.
    [1234.5, { grouping: false }, '1234.5'],
    [1234.5, {}, '1234.5'],
  ] as const)('%s with %j shows %s', (value, display, shown) => {
    expect(formatNumberForDisplay(value, display, S)).toBe(shown)
  })

  // Rule 2: a person's answer is never shown with a digit dropped. Places pad, and never cut: a
  // box that showed 12.35 for a stored 12.345 would show a number the form does not hold, and the
  // review before sending would be read as the answer.
  test.each([
    [12.5, 2, '12.50'],
    [12.345, 2, '12.345'],
    [0.0001, 2, '0.0001'],
    [-0.0004, 2, '-0.0004'],
    [12.3456, 0, '12.3456'],
  ] as const)("a person's %s at %i places shows %s", (value, decimals, shown) => {
    expect(formatNumberForDisplay(value, { decimals }, S)).toBe(shown)
  })

  // Rule 3: only a value a computed rule writes is rounded to its places, half away from zero on
  // the double's shortest text. Measured in Node 24.21: `(1.005).toFixed(2)` rounds the double's
  // exact value, just below the half, and gives "1.00"; the text is 1.005, and the author who wrote
  // two places reads 1.01. `(1.255).toFixed(2)` is "1.25" for the same reason.
  test.each([
    [1.005, 2, '1.01'],
    [1.255, 2, '1.26'],
    [-1.005, 2, '-1.01'],
    [0.5, 0, '1'],
    [-0.5, 0, '-1'],
    [2.5, 0, '3'],
    [12.344, 2, '12.34'],
    [9.995, 2, '10.00'],
    [999.96, 1, '1000.0'],
    [0.1 + 0.2, 3, '0.300'],
    [12.5, 2, '12.50'],
    [10 / 3, 2, '3.33'],
  ] as const)('a computed %s at %i places shows %s', (value, decimals, shown) => {
    expect(formatNumberForDisplay(value, { decimals }, S, true)).toBe(shown)
  })

  // A carry that reaches a new group is grouped: 999'999.995 to two places is a million.
  test('a carry into a new digit is grouped', () => {
    expect(formatNumberForDisplay(999999.995, { grouping: true, decimals: 2 }, S, true)).toBe("1'000'000.00")
  })

  // A value rounded to nothing must not print "-0.00", which reads as a number other than zero.
  test('a computed value rounded to zero has no minus sign', () => {
    expect(formatNumberForDisplay(-0.0004, { decimals: 2 }, S, true)).toBe('0.00')
    expect(formatNumberForDisplay(-0.4, { decimals: 0 }, S, true)).toBe('0')
    expect(formatNumberForDisplay(-0, { decimals: 1 }, S)).toBe('0.0')
  })

  // Rule 1: the digits are the double's shortest text, its exponent written out. `String(1e21)` is
  // "1e+21" and `String(1.5e-7)` is "1.5e-7"; neither is a number anybody reads in a form box.
  test.each([
    [1e21, { grouping: true }, "1'000'000'000'000'000'000'000"],
    [1e21, {}, '1000000000000000000000'],
    [1.5e-7, {}, '0.00000015'],
    [-1.5e-7, { decimals: 2 }, '-0.00000015'],
    [1.2345e-5, { decimals: 2 }, '0.000012345'],
    [1e-21, {}, '0.000000000000000000001'],
    [1.7976931348623157e308, {}, '17976931348623157' + '0'.repeat(292)],
  ] as const)('%s with %j shows every digit as %s', (value, display, shown) => {
    expect(formatNumberForDisplay(value, display, S)).toBe(shown)
  })

  // Below 5e-21 a computed value at twenty places is zero: the places asked for hold none of it.
  test('a computed value smaller than its last place rounds to zero', () => {
    expect(formatNumberForDisplay(4e-21, { decimals: 20 }, S, true)).toBe('0.' + '0'.repeat(20))
    expect(formatNumberForDisplay(5e-21, { decimals: 20 }, S, true)).toBe('0.' + '0'.repeat(19) + '1')
  })

  // The separators the host chose are the ones used, never the runtime's.
  test('uses the separators it is given', () => {
    expect(formatNumberForDisplay(1234.5, { grouping: true, decimals: 2 }, { group: '.', decimal: ',' })).toBe('1.234,50')
    expect(formatNumberForDisplay(1234.5, { grouping: true }, { group: '', decimal: '.' })).toBe('1234.5')
  })

  // A value no JSON answer can be is shown as it is rather than as digits it does not have.
  test.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])('%s is shown as it is', (value) => {
    expect(formatNumberForDisplay(value, { grouping: true, decimals: 2 }, S, true)).toBe(String(value))
  })
})

describe('showsNumberDisplay', () => {
  // What an entry means and how a sentence says the number both hang on it: a field with neither
  // property, or with grouping turned off and nothing else, says nothing of its look.
  test.each([
    [{}, false],
    [{ grouping: false }, false],
    [{ grouping: true }, true],
    [{ decimals: 0 }, true],
    [{ grouping: false, decimals: 2 }, true],
  ] as const)('%j: %s', (display, shown) => {
    expect(showsNumberDisplay(display)).toBe(shown)
  })
})

describe('parseNumberEntry', () => {
  test.each([
    // The group separator is removed and the decimal one becomes a point.
    ["1'234.5", S, 1234.5],
    ["1'234'567", S, 1234567],
    ['1234.5', S, 1234.5],
    ['-3.5', S, -3.5],
    ['+3.5', S, 3.5],
    ['.5', S, 0.5],
    ['1.', S, 1],
    ['  12.5  ', S, 12.5],
    ['1.234,5', { group: '.', decimal: ',' }, 1234.5],
    ['1234,5', { group: '.', decimal: ',' }, 1234.5],
    // An emptied box is no answer, not zero: `required` has to bite.
    ['', S, null],
    ['   ', S, null],
  ] as const)('%j with %j is %s', (text, separators, parsed) => {
    expect(parseNumberEntry(text, GROUPED, separators)).toBe(parsed)
  })

  // The other kind of point is no decimal separator. With "." as the decimal, "12,5" is never 125
  // (the comma dropped as a group) and never 12.5 (a guess): it is nothing, and the control hands
  // it over as typed, which the engine reports as a type error.
  test.each([
    ['12,5', S],
    ['12.5', { group: '.', decimal: ',' }],
    ['1,234.5', S],
  ] as const)('%j with %j is no number', (text, separators) => {
    expect(parseNumberEntry(text, GROUPED, separators)).toBeUndefined()
  })

  // A group separator is accepted only between groups of three: "1'2" is not twelve, and "12'34"
  // is not 1234, because a person who typed either meant something the box cannot know.
  test.each(["1'2", "12'34", "1''234", "'123", "123'", "1'234'56", '1.2.3', 'abc', '1e5', '0x10', '1 2'])('%j is no number', (text) => {
    expect(parseNumberEntry(text, GROUPED, S)).toBeUndefined()
  })

  // A field that does not group takes no group separator either: in a German form showing two
  // places, "2.500" is two and a half typed with the other kind of point, or 2500 typed with a
  // group the field never shows, and the box cannot know which — so it is neither.
  test.each([
    ['2.500', DE, undefined],
    ['2.500,5', DE, undefined],
    ["1'234.5", S, undefined],
    ['2500,5', DE, 2500.5],
    ['1234.5', S, 1234.5],
  ] as const)('%j with %j where the field does not group is %s', (text, separators, parsed) => {
    expect(parseNumberEntry(text, { decimals: 2 }, separators)).toBe(parsed)
    expect(parseNumberEntry(text, { grouping: false, decimals: 2 }, separators)).toBe(parsed)
  })

  // A whole part that begins with a zero has no groups: "0.125" in German is an eighth typed with
  // the other kind of point, not 125, and "0,005" in English is not 5. Read as groups, each stored
  // a number a thousand times the one meant, with no error and the box showing it on blur.
  test.each([
    ['0.125', DE],
    ['-0.250', DE],
    ['00.125', DE],
    ['0.125.000', DE],
    ['0,125', EN],
    ['0,005', EN],
    ["0'123", S],
  ] as const)('%j with %j is no number', (text, separators) => {
    expect(parseNumberEntry(text, GROUPED, separators)).toBeUndefined()
  })

  // The first keystroke of a number, a sign or the decimal separator, is no answer yet rather
  // than text: stored as text, a rule reading the field errors on it and fails open (0022), so
  // the field it hides flashes into view at the first key of a negative number. The browser's
  // number input wrote no answer for "-" too. Never zero, which would be an answer nobody gave.
  test.each(['-', '+', ' - ', '.', '-.', '+.'])('%j is no answer yet', (text) => {
    expect(parseNumberEntry(text, GROUPED, S)).toBeNull()
  })

  // A group separator a keyboard has no key for is typed as the one it has. French groups with a
  // narrow no-break space and de-CH, in other locale data, with a typographic apostrophe: a person
  // types a space and a straight apostrophe, and each is the same group separator. Never a decimal.
  test.each([
    ['1 234,5', { group: ' ', decimal: ',' }, 1234.5],
    ['1 234,5', { group: ' ', decimal: ',' }, 1234.5],
    ['1 234,5', { group: ' ', decimal: ',' }, 1234.5],
    ["1'234.5", { group: '’', decimal: '.' }, 1234.5],
    ['1’234.5', { group: "'", decimal: '.' }, 1234.5],
  ] as const)('%j with %j is %s', (text, separators, parsed) => {
    expect(parseNumberEntry(text, GROUPED, separators)).toBe(parsed)
  })

  // A field that says nothing of how its number is shown, which has been every number field until spec 7. The browser's own box read it,
  // and an English Chrome dropped the comma of "500,50" and stored 50050 without a word. A number written either way counts, as long as
  // only one can be meant.
  describe('in a field that says nothing of its look', () => {
    test.each([
      ['500,50', EN, 500.5],
      ['500.50', EN, 500.5],
      ['500,50', DE, 500.5],
      ['500.50', DE, 500.5],
      ['-12,5', EN, -12.5],
      ['0,125', EN, 0.125],
      ['0.125', DE, 0.125],
      ['1234,567', EN, 1234.567],
      // Groups, where a second mark or a second group says which of the two marks they are.
      ['1,234.50', EN, 1234.5],
      ['1.234,50', EN, 1234.5],
      ['1,234.50', DE, 1234.5],
      ['1,234,567', EN, 1234567],
      ["1'500", EN, 1500],
      ['1’500.25', DE, 1500.25],
      ['1 500', DE, 1500],
      ['1\u202f500,5', EN, 1500.5],
      // One mark for the groups and the other for the places, whichever is which here.
      ["1'234.567", DE, 1234.567],
      ['1 234.567', DE, 1234.567],
      ['1 234,567', EN, 1234.567],
      ['1,234.567', DE, 1234.567],
      // As the browser's box took them.
      ['1e5', EN, 100000],
      ['1.5E-3', DE, 0.0015],
      ['1,5e3', EN, 1500],
      ['007', EN, 7],
      ['.5', DE, 0.5],
      [',5', EN, 0.5],
      ['5,', EN, 5],
      [' 12 ', EN, 12],
    ] as const)('%j with %j is %s', (text, separators, parsed) => {
      expect(parseNumberEntry(text, {}, separators)).toBe(parsed)
      expect(parseNumberEntry(text, { grouping: false }, separators)).toBe(parsed)
    })

    // The browser's box took these, and what a keyboard of another script types is the same number: Japanese ones write wide digits, Arabic
    // and Persian ones their own, and a word processor a true minus.
    test.each([
      ['１２３', 123],
      ['１．５', 1.5],
      ['１，５', 1.5],
      ['١٢٣', 123],
      ['۱۲۳', 123],
      ['−5', -5],
      ['－５', -5],
    ])('%s is %s', (text, parsed) => {
      expect(parseNumberEntry(text, {}, EN)).toBe(parsed)
      expect(parseNumberEntry(text, {}, DE)).toBe(parsed)
    })

    // A small digit is a power or a note and part of no number: "5²" is not 52.
    test.each(['5²', '½', '①', 'Ⅳ'])('%s is no number', (text) => {
      expect(parseNumberEntry(text, {}, EN)).toBeUndefined()
    })

    // A thousand and more, or one and a bit: the mark of the form's own language is its decimal separator, as it always was, and the other
    // one is neither, since either guess is a number a thousand times the other.
    test.each([
      ['1.234', EN, 1.234],
      ['1,234', DE, 1.234],
      ['1,234', EN, undefined],
      ['2.500', DE, undefined],
      ['-2.500', DE, undefined],
    ] as const)('%j with %j, which can be two numbers, is %s', (text, separators, parsed) => {
      expect(parseNumberEntry(text, {}, separators)).toBe(parsed)
    })

    // Places in groups, as a scientist writes them: with two marks taken for groups in one number, 1.234 567 was a million and more.
    test.each(['1.234 567', '3.141 592', '3,141 592', '12.345 678', "1'234 567", '1.234,567.8'])('%j is no number, and never one of seven digits', (text) => {
      for (const separators of [EN, DE, S, { group: ' ', decimal: ',' }]) expect(parseNumberEntry(text, {}, separators)).toBeUndefined()
    })

    // A mark of the host's own, which its sentences group with.
    test('takes the group mark the host gave', () => {
      expect(parseNumberEntry('1_234.5', {}, { group: '_', decimal: '.' })).toBe(1234.5)
      expect(parseNumberEntry('1_234.5', {}, EN)).toBeUndefined()
    })

    // Read as the digits in it, each would be a number nobody wrote: Chrome's box made 12 of "12abc" and 1500 of "15'00".
    test.each(['12abc', "15'00", '1,2,3', '1.2.3', '1e', '1e5,5', 'e5', '0x10', 'NaN', 'Infinity', '--1', '1 2', '9'.repeat(400), '1e999'])(
      '%j is no number',
      (text) => {
        expect(parseNumberEntry(text, {}, EN)).toBeUndefined()
        expect(parseNumberEntry(text, {}, DE)).toBeUndefined()
      },
    )

    test.each(['', '  ', '-', '+', '.', ',', '-,'])('%j is no answer yet', (text) => {
      expect(parseNumberEntry(text, {}, EN)).toBeNull()
      expect(parseNumberEntry(text, {}, DE)).toBeNull()
    })

    // Read at every key. Where a pattern can share the digits out in many ways, a long line of them pasted in stands still for seconds.
    test('a long line of digits is judged at once', () => {
      const from = Date.now()
      for (const end of ['x', 'e', ',5x', '.5x']) expect(parseNumberEntry('0'.repeat(100_000) + end, {}, EN)).toBeUndefined()
      expect(Date.now() - from).toBeLessThan(1000)
    })

    // Somebody who goes into the box and out again must not store another number, whatever the separators are.
    test.each([1.234, 1234, 1234.567, -0.001, 1e21, 1.5e-7, 12.345])('%s shown and read back is itself', (value) => {
      for (const separators of [EN, DE, S, { group: ' ', decimal: ',' }, { group: ',', decimal: '·' }]) {
        expect(parseNumberEntry(formatNumberForDisplay(value, {}, separators), {}, separators)).toBe(value)
      }
    })
  })

  // A number of digits past what a double holds is still a number; past what it can reach at all
  // is none, rather than Infinity, which no answer may be.
  test('a number too large for a double is no number', () => {
    expect(parseNumberEntry('9'.repeat(400), GROUPED, S)).toBeUndefined()
    // The double nearest it, as the browser's number input would store it.
    expect(parseNumberEntry('12345678901234567890', GROUPED, S)).toBe(Number('12345678901234567890'))
  })

  // What the box shows blurred is read back as the number it shows: a person who focuses, changes
  // nothing and leaves must not store another number.
  test.each([1234567.25, -0.0001, 1e21, 1.5e-7, 12.345])('%s shown and read back is itself', (value) => {
    for (const separators of [S, { group: '.', decimal: ',' }, { group: ' ', decimal: ',' }]) {
      expect(parseNumberEntry(formatNumberForDisplay(value, { grouping: true, decimals: 2 }, separators), GROUPED, separators)).toBe(value)
    }
  })
})

describe('plainSelection', () => {
  // A box rewrites "1'234.50" to "1234.5" as it takes focus, and the rewrite takes the browser's
  // selection with it: a keyboard's select-all collapsed to the end, so the 9 a person typed to
  // replace the price was appended to it, 1234.59. The selection is carried over by the digits,
  // the sign and the decimal separator on either side of each end, which both texts share.
  test.each([
    // Everything selected stays everything, so typing replaces the value.
    [
      [0, 8],
      [0, 6],
    ],
    // A caret stays between the same digits, whichever side of a group separator it was on.
    [
      [0, 0],
      [0, 0],
    ],
    [
      [1, 1],
      [1, 1],
    ],
    [
      [2, 2],
      [1, 1],
    ],
    [
      [3, 3],
      [2, 2],
    ],
    [
      [6, 6],
      [5, 5],
    ],
    // A caret in the places the field pads with falls at the end of what is stored.
    [
      [8, 8],
      [6, 6],
    ],
    [
      [7, 8],
      [6, 6],
    ],
    // A selection keeps the digits it held.
    [
      [2, 5],
      [1, 4],
    ],
  ] as const)("%j in 1'234.50 is %j in 1234.5", (selection, expected) => {
    expect(plainSelection("1'234.50", '1234.5', selection, S)).toEqual(expected)
  })

  // The sign is counted with the digits, so a caret after it stays after it.
  test('a caret after the minus stays after it', () => {
    expect(plainSelection("-1'234.50", '-1234.5', [1, 1], S)).toEqual([1, 1])
    expect(plainSelection("-1'234.50", '-1234.5', [0, 9], S)).toEqual([0, 7])
  })

  // In the form's own separators: German groups with the point a person might take for a decimal.
  test('counts the decimal separator the form writes, not the point', () => {
    expect(plainSelection('1.234,50', '1234,5', [6, 6], DE)).toEqual([5, 5])
    expect(plainSelection('1 234,50', '1234,5', [2, 2], { group: ' ', decimal: ',' })).toEqual([1, 1])
  })

  // Text that is no number is shown as typed, focused or not, so nothing moves.
  test('leaves a selection in text shown as typed where it is', () => {
    expect(plainSelection("1'2", "1'2", [2, 3], S)).toEqual([2, 3])
  })
})

describe('decimalKeypad', () => {
  // The decimal keypad is reported (MDN) to have no minus key on iOS, so it is asked for only
  // where the field's bounds rule a negative out; elsewhere a person who must type -3.5 gets the
  // full keyboard.
  test.each<[Pick<FieldDef, 'min' | 'max'>, boolean]>([
    [{ min: 0 }, true],
    [{ min: 0.5 }, true],
    [{ min: -1 }, false],
    [{}, false],
    [{ max: 10 }, false],
  ])('%j asks for it: %s', (def, asked) => {
    expect(decimalKeypad(def)).toBe(asked)
  })
})

describe('numberSeparators', () => {
  // The default when a host says nothing: the locale's own, read from Intl.
  test('reads the separators out of Intl', () => {
    expect(numberSeparators('en')).toEqual({ group: ',', decimal: '.' })
    expect(numberSeparators('de-DE')).toEqual({ group: '.', decimal: ',' })
    expect(numberSeparators('fr')).toEqual({ group: ' ', decimal: ',' })
  })

  // The reason a host may supply its own: de-CH groups with an apostrophe, and which one depends on
  // the runtime's locale data — a straight one on Node 24.21 (ICU 78.3, CLDR 48.0), and other data
  // may write the typographic U+2019.
  test('de-CH groups with some apostrophe, which one the runtime decides', () => {
    expect(["'", '’']).toContain(numberSeparators('de-CH').group)
  })

  // The box types and shows Latin digits, so a locale that writes its own digits gives the
  // separators it writes beside Latin ones: ar-EG's own are U+066C and U+066B, which no keyboard
  // a person types Latin digits on has, and which no Latin entry would ever match.
  test('a locale with digits of its own gives the separators it writes Latin digits with', () => {
    expect(numberSeparators('ar-EG')).toEqual({ group: ',', decimal: '.' })
  })

  // A tag Intl rejects, or one it has no data for, would otherwise be the machine's own locale,
  // which differs between the browser and the server, or throw in the middle of a form.
  test.each(['', 'not a tag', 'xx'])('%j is English', (locale) => {
    expect(numberSeparators(locale)).toEqual({ group: ',', decimal: '.' })
  })
})

describe('checkNumberSeparators', () => {
  // A host's separators that cannot be told apart would store a different number: with "." as
  // both, "1.500" reads as fifteen hundred where one and a half was meant.
  // An apostrophe that Unicode counts as a letter, U+02BC, which a host may group with.
  test('takes a mark that is a letter to Unicode alone', () => {
    expect(checkNumberSeparators({ group: 'ʼ', decimal: '.' })).toEqual({ group: 'ʼ', decimal: '.' })
  })

  test.each([
    { group: '.', decimal: '.' },
    { group: ',', decimal: '' },
    { group: "'", decimal: '’' },
    { group: ' ', decimal: ' ' },
    { group: '1', decimal: '.' },
    { group: ',', decimal: '-' },
    // 1.5 would be shown as 1e5, which is a hundred thousand.
    { group: ',', decimal: 'e' },
    { group: '..', decimal: ',' },
    { group: ',', decimal: '.,' },
  ])('refuses %j', (separators) => {
    expect(() => checkNumberSeparators(separators)).toThrow(RangeError)
  })

  test.each([
    { group: "'", decimal: '.' },
    { group: '', decimal: ',' },
    { group: ' ', decimal: ',' },
  ])('accepts %j', (separators) => {
    expect(checkNumberSeparators(separators)).toBe(separators)
  })
})

const formWith = (field: Partial<FieldDef>, specVersion = '7'): FormSchema =>
  ({ specVersion, id: 'n', title: 'N', model: { fields: [{ key: 'amount', type: 'number', label: 'Amount', ...field }] } }) as FormSchema

const errorsOf = (schema: FormSchema) => {
  const result = validateSchema(schema)
  return result.valid ? [] : result.errors
}

describe('grouping and decimals in a document', () => {
  test('are accepted on a number field in a version 7 document', () => {
    expect(errorsOf(formWith({ grouping: true, decimals: 2 }))).toEqual([])
  })

  // The ends of the range are the ones an off-by-one gets wrong.
  test.each([0, 20])('accepts decimals %i', (decimals) => {
    expect(errorsOf(formWith({ decimals }))).toEqual([])
  })

  // More than twenty places is a document nobody can mean, and one that is not whole is no count.
  test.each([21, -1, 1.5])('refuses decimals %s', (decimals) => {
    expect(errorsOf(formWith({ decimals })).map((error) => error.path)).toContain('/model/fields/0/decimals')
  })

  // A reader of version 6 has never heard of either and would show the digits as though that were
  // meant; so a version 6 document carrying one is refused by name.
  test.each([{ grouping: true }, { decimals: 2 }])('%j in a version 6 document is a version error', (field) => {
    expect(errorsOf(formWith(field, '6'))).toMatchObject([{ code: 'version.property' }])
  })

  // The schema refuses an unknown property on any other type, so it is not silently ignored.
  test.each(['text', 'date'] as const)('is refused on %s', (type) => {
    expect(errorsOf(formWith({ type, grouping: true })).length).toBeGreaterThan(0)
  })

  // A rating's stars and a slider's thumb are a scale, not the number written out: a property that
  // validated beside one would change nothing, the documented-but-inert failure.
  test.each([
    ['rating', 'grouping', true],
    ['rating', 'decimals', 2],
    ['slider', 'grouping', true],
    ['slider', 'decimals', 0],
  ] as const)('beside a %s, %s is refused at the property', (widget, property, value) => {
    const errors = errorsOf(formWith({ widget, min: 0, max: 10, [property]: value }))
    expect(errors).toMatchObject([{ path: `/model/fields/0/${property}`, code: 'number.displayOnWidget', values: { widget, property } }])
  })

  // `grouping: false` asks for nothing, so beside a widget it is no promise left unkept.
  test('grouping false beside a slider is accepted', () => {
    expect(errorsOf(formWith({ widget: 'slider', min: 0, max: 10, grouping: false }))).toEqual([])
  })
})

describe('loading the module', () => {
  // The spec package is imported by environments that never show a number, the server among them:
  // a formatter built at import would be paid by every one of them.
  test('constructs no Intl formatter until separators are asked for', async () => {
    const real = Intl.NumberFormat
    let built = 0
    Intl.NumberFormat = new Proxy(real, {
      construct(target, args, newTarget) {
        built += 1
        return Reflect.construct(target, args, newTarget) as Intl.NumberFormat
      },
    })
    try {
      vi.resetModules()
      const fresh = await import('./number-display.js')
      expect(fresh.formatNumberForDisplay(1234.5, { grouping: true, decimals: 2 }, S)).toBe("1'234.50")
      expect(fresh.parseNumberEntry("1'234.5", GROUPED, S)).toBe(1234.5)
      expect(built).toBe(0)
      fresh.numberSeparators('en')
      expect(built).toBeGreaterThan(0)
    } finally {
      Intl.NumberFormat = real
    }
  })
})
