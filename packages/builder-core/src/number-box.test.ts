import { describe, expect, test } from 'vitest'
import { conditionOf } from './condition-draft.js'
import type { ConditionField } from './condition-draft.js'
import { draftIsComplete } from './logic.js'
import { numberOffered, numberProblem, numberTyped } from './number-box.js'

const FIELDS: ConditionField[] = [
  { path: 'amount', label: 'Amount', kind: 'number', options: [] },
  { path: 'name', label: 'Name', kind: 'text', options: [] },
] as unknown as ConditionField[]

describe('a number typed in a box of the builder', () => {
  // The browser's number box left the comma out in an English Chrome: a bound of a half was written as 5.
  test.each([
    ['0,5', 0.5],
    ['0.5', 0.5],
    ['-12,75', -12.75],
    ['1.234', 1.234],
    ["1'500", 1500],
    ['3', 3],
  ])('%s is %s', (text, number) => expect(numberTyped(text)).toBe(number))

  test('nothing is no number yet', () => {
    expect(numberTyped('')).toBeNull()
    expect(numberTyped('-')).toBeNull()
  })

  // A thousand and more, or one and a bit; and what is none. Left as cleared, either would take away a bound the form has.
  test.each(['1,234', '12abc', '1e'])('%s is none', (text) => expect(numberTyped(text)).toBeUndefined())
})

describe('what a box puts into the document', () => {
  // `1,234` passes through 1.23, which stood in the form under a sentence that it had kept what it had.
  test('is the number, or what was there where the text is none or only begins one', () => {
    expect(numberOffered('1,23', 500)).toBe(1.23)
    expect(numberOffered('1,234', 500)).toBe(500)
    expect(numberOffered('-', 500)).toBe(500)
    expect(numberOffered('x', undefined)).toBeUndefined()
  })

  test('and nothing once it is emptied', () => expect(numberOffered(' ', 500)).toBeUndefined())
})

describe('what a box says of the text in it', () => {
  test('is that it is no number, or which one the document wants', () => {
    expect(numberProblem('1,234', false)).toBe('property.notANumber')
    expect(numberProblem('21', true)).toBe('property.refusedNumber')
    expect(numberProblem('', true)).toBe('property.needsNumber')
    expect(numberProblem('2', false)).toBeUndefined()
    expect(numberProblem('-', false)).toBeUndefined()
  })
})

describe('a number a condition compares with', () => {
  const condition = (text: string) => conditionOf({ field: 'amount', operator: 'isMoreThan', text }, FIELDS)
  const complete = (text: string, field = 'amount', operator = 'isMoreThan') =>
    draftIsComplete({ kind: 'visible', draft: { join: 'all', items: [{ field, operator, text }] } as never, check: '', fields: FIELDS })

  test('is the number typed, with either mark', () => {
    expect(condition('0,5').value).toBe(0.5)
    expect(condition('0.5').value).toBe(0.5)
  })

  // Added all the same, the rule compared the amount with a text, could never be evaluated, and the form was refused only at its publish.
  test('has to be there before the rule can be added', () => {
    expect(complete('0,5')).toBe(true)
    expect(complete('')).toBe(false)
    expect(complete('1,234')).toBe(false)
    expect(complete('', 'amount', 'isAnswered')).toBe(true)
    expect(complete('', 'name', 'is')).toBe(true)
  })
})
