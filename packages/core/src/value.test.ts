import { describe, expect, test } from 'vitest'
import { getAt, setAt } from './value.js'

const submission = {
  email: 'a@b.ch',
  address: { city: 'Zurich', zip: '8000' },
  items: [
    { name: 'first', qty: 1 },
    { name: 'second', qty: 2 },
  ],
}

describe('getAt', () => {
  test('returns the root for the empty path', () => {
    expect(getAt(submission, [])).toBe(submission)
  })

  test('reads a nested object path', () => {
    expect(getAt(submission, ['address', 'city'])).toBe('Zurich')
  })

  test('reads through an array index', () => {
    expect(getAt(submission, ['items', 1, 'name'])).toBe('second')
  })

  test('returns undefined for a missing path instead of throwing', () => {
    expect(getAt(submission, ['address', 'country'])).toBeUndefined()
    expect(getAt(submission, ['items', 9, 'name'])).toBeUndefined()
    expect(getAt(submission, ['email', 'nested'])).toBeUndefined()
  })
})

describe('setAt', () => {
  test('returns a new root with the value applied, leaving the original untouched', () => {
    const next = setAt(submission, ['address', 'city'], 'Bern')

    expect(getAt(next, ['address', 'city'])).toBe('Bern')
    expect(getAt(submission, ['address', 'city'])).toBe('Zurich')
  })

  test('shares untouched subtrees by identity', () => {
    const next = setAt(submission, ['address', 'city'], 'Bern') as typeof submission

    // items was not on the written path, so it must be the SAME object — this
    // is what makes change detection O(changed), not O(form).
    expect(next.items).toBe(submission.items)
    expect(next.address).not.toBe(submission.address)
  })

  test('writes through an array index without disturbing sibling rows', () => {
    const next = setAt(submission, ['items', 0, 'qty'], 5) as typeof submission

    expect(next.items[0]!.qty).toBe(5)
    expect(next.items[1]).toBe(submission.items[1])
  })

  test('creates missing intermediate containers, arrays for indices and objects for keys', () => {
    const next = setAt({}, ['rows', 0, 'name'], 'x')

    expect(next).toEqual({ rows: [{ name: 'x' }] })
    expect(Array.isArray(getAt(next, ['rows']))).toBe(true)
  })

  test('replaces the root when given the empty path', () => {
    expect(setAt(submission, [], 42)).toBe(42)
  })

  test('setting an identical value returns the same root, so no-ops cause no notifications', () => {
    expect(setAt(submission, ['address', 'city'], 'Zurich')).toBe(submission)
  })
})
