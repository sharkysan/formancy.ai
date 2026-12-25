import { describe, expect, test } from 'vitest'
import { boxSays } from './box-says.js'

describe('whether a box already says an answer', () => {
  test.each([
    // On the way to -0.5 the answer is minus nought, which is written "0": written back, the sign was gone, and 0.5 stored.
    ['-0', '0'],
    ['-0.0', '0'],
    ['1.0', '1'],
    ['1e5', '100000'],
    ['007', '7'],
    // A box of the browser's hands out nothing until what is in it is whole: "1e", and a date whose month was taken out.
    ['', ''],
    ['2027-01-01', '2027-01-01'],
  ])('%j says %j', (box, answer) => {
    expect(boxSays(box, answer)).toBe(true)
  })

  test.each([
    ['5', ''],
    ['', '5'],
    ['', '0'],
    ['0', ''],
    ['1', '10'],
    ['2027-01-01', '2027-01-02'],
    ['10:30', '10:31'],
  ])('%j does not say %j', (box, answer) => {
    expect(boxSays(box, answer)).toBe(false)
  })
})
