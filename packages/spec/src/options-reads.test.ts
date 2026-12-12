import { describe, expect, test } from 'vitest'
import { optionsAnswers, optionsReadPath, sameOptionsAnswers } from './options-reads.js'

/**
 * What an `optionsReads` entry names for one field, and the answers a source is told (0252).
 *
 * Both renderers and the server read these two functions, so the answers a browser's search
 * carries and the answers the server's `members` is asked with are worked out once. Two copies
 * would agree in every test written against each and disagree on the first row nobody wrote one
 * for, and the server would then check a value against a list the person was never shown.
 */
describe('the path an entry names', () => {
  test('at the top level is the same path wherever the reader is', () => {
    // A field outside every repeater has one answer, and a reader in a row reads that one.
    // Resolving it against the row would name a field that is not there.
    expect(optionsReadPath('country', 'canton')).toBe('country')
    expect(optionsReadPath('country', 'addresses[2].canton')).toBe('country')
  })

  test('in a group is the group member, as a rule target names it', () => {
    // A dotted path is a field in a group, which has one answer, not a row to pick.
    expect(optionsReadPath('address.country', 'canton')).toBe('address.country')
  })

  test('in a row takes the row of the field reading it', () => {
    // The nth `[]` takes the nth index of the reader's own path. Reading row 0, or the
    // first row that has an answer, would narrow the third address's cantons by the first
    // address's country.
    expect(optionsReadPath('addresses[].country', 'addresses[2].canton')).toBe('addresses[2].country')
  })

  test('in a row, read from a group inside that row, still takes the row', () => {
    // The reader's own path is longer than the entry's: the row is the reader's, whatever
    // nests inside it.
    expect(optionsReadPath('sites[].building', 'sites[4].where.room')).toBe('sites[4].building')
  })

  test('in a repeater the reader is not in names no row, rather than the same index of another list', () => {
    // `visits[1]` has nothing to do with `sites[1]`: taking the index across would hand the
    // source an answer from an unrelated row, which a test of a validated document would
    // never see and an unvalidated one would act on.
    expect(optionsReadPath('visits[].building', 'sites[1].room')).toBeUndefined()
    expect(optionsReadPath('addresses[].country', 'canton')).toBeUndefined()
  })

  test('against a reader written as a rule target keeps the target form, so the validator asks the same question', () => {
    // The validator has no row index, only `sites[].room`. Asking this function with it,
    // rather than writing the enclosing-row rule a second time, is what keeps a document
    // the validator accepts one whose answers a renderer can find.
    expect(optionsReadPath('sites[].building', 'sites[].room')).toBe('sites[].building')
    expect(optionsReadPath('visits[].building', 'sites[].room')).toBeUndefined()
  })
})

describe('the answers a source is told', () => {
  const values: Readonly<Record<string, unknown>> = {
    country: 'CH',
    'addresses[2].country': 'DE',
    'address.region': '',
    flags: ['a'],
  }
  const read = (path: string): unknown => values[path]

  test('are keyed by each entry exactly as the document writes it', () => {
    // A source is written against the document, which says `addresses[].country`. Keying
    // by the row's own path would make a source look for a different key in every row.
    expect(optionsAnswers(['country', 'addresses[].country'], 'addresses[2].canton', read)).toEqual({
      country: 'CH',
      'addresses[].country': 'DE',
    })
  })

  test('leave an unanswered field out, and keep one answered with nothing', () => {
    // `undefined` is "nobody answered"; an empty string is an answer. A source told
    // `{ region: undefined }` and one told `{}` could not otherwise be told apart from one
    // told `{ region: '' }` once the request has been through JSON.
    expect(optionsAnswers(['address.region', 'address.town'], 'canton', read)).toEqual({ 'address.region': '' })
    expect(Object.keys(optionsAnswers(['address.town'], 'canton', read))).toEqual([])
  })

  test('are empty for a field that reads nothing', () => {
    // Every request carries `answers`, so a source never has to ask whether it is there.
    expect(optionsAnswers(undefined, 'canton', read)).toEqual({})
    expect(optionsAnswers([], 'canton', read)).toEqual({})
  })

  test('leave out an entry that names no row for this reader, rather than reading a wrong one', () => {
    // Only an unvalidated document gets here. Left out, the source sees the field as not
    // answered, which is true: this reader has no such answer.
    const asked: string[] = []
    const answers = optionsAnswers(['visits[].building'], 'sites[1].room', (path) => {
      asked.push(path)
      return 'B1'
    })
    expect(answers).toEqual({})
    expect(asked).toEqual([])
  })

  test('cannot be changed by the source they are handed to, nor the answers through them', () => {
    // One answers object is handed to every request until an answer changes, and its values
    // were the form's own: on the server the very lists `submission()` stores. A source that
    // sorted a list in place changed what the next request said was answered, and what was
    // stored and sent to a webhook after the replay had judged it. Each value is a copy, frozen
    // all the way down, so every such write throws and what was answered stays as it was.
    const held: Readonly<Record<string, unknown>> = { flags: ['b', 'a'], file: { id: 'f1', tags: ['x'] } }
    const answers = optionsAnswers(['flags', 'file'], 'canton', (path) => held[path])

    expect(Object.isFrozen(answers)).toBe(true)
    expect(() => (answers['flags'] as string[]).sort()).toThrow(TypeError)
    expect(() => (answers['file'] as { tags: string[] }).tags.push('y')).toThrow(TypeError)
    expect(() => {
      ;(answers['file'] as { id: string }).id = 'f2'
    }).toThrow(TypeError)
    expect(answers).toEqual({ flags: ['b', 'a'], file: { id: 'f1', tags: ['x'] } })
    expect(held).toEqual({ flags: ['b', 'a'], file: { id: 'f1', tags: ['x'] } })
  })

  test('hold an entry that is a key every object has as an answer of its own', () => {
    // Built by assignment, `__proto__` would replace the object's prototype instead of
    // becoming a key, and the answer would be lost. The validator refuses such a key; a
    // renderer handed an unvalidated document must still not corrupt the object (0185).
    const answers = optionsAnswers(['__proto__'], 'canton', () => 'x')
    expect(Object.hasOwn(answers, '__proto__')).toBe(true)
    expect(Object.getPrototypeOf(answers)).toBe(Object.prototype)
  })
})

describe('two answers objects', () => {
  test('are the same when they hold the same values under the same keys', () => {
    // A renderer keeps one object while the answers stay the same, so an unrelated change to
    // a read field — touched, validated — does not ask the source again.
    const list = ['a', 'b']
    expect(sameOptionsAnswers({ country: 'CH', flags: list }, { country: 'CH', flags: list })).toBe(true)
    expect(sameOptionsAnswers({}, {})).toBe(true)
  })

  test('differ when a value, a key or the number of keys does', () => {
    // An answer that appears, goes, or changes is a different question, and a search that did
    // not see it would leave the list narrowed by the old one.
    expect(sameOptionsAnswers({ country: 'CH' }, { country: 'DE' })).toBe(false)
    expect(sameOptionsAnswers({ country: 'CH' }, {})).toBe(false)
    expect(sameOptionsAnswers({ country: 'CH' }, { region: 'CH' })).toBe(false)
    expect(sameOptionsAnswers({ country: 'CH' }, { country: 'CH', region: 'x' })).toBe(false)
  })

  test('compare a list or an object by what it holds, since each is a copy', () => {
    // Every answers object holds copies of the values, so two worked out from one unchanged list
    // never share it. Compared by identity, every change to a read field — a touch, a blur —
    // would ask the source again. A list of ticks set again to what it held asks nothing; one
    // ticked in another order is another answer.
    expect(sameOptionsAnswers({ flags: ['a', 'b'] }, { flags: ['a', 'b'] })).toBe(true)
    expect(sameOptionsAnswers({ file: { id: 'f1', tags: ['x'] } }, { file: { tags: ['x'], id: 'f1' } })).toBe(true)
    expect(sameOptionsAnswers({ flags: ['a', 'b'] }, { flags: ['b', 'a'] })).toBe(false)
    expect(sameOptionsAnswers({ flags: [] }, { flags: {} })).toBe(false)
    expect(sameOptionsAnswers({ file: { id: 'f1' } }, { file: { id: 'f2' } })).toBe(false)
    expect(sameOptionsAnswers({ file: { id: 'f1' } }, { file: { id: 'f1', name: 'a' } })).toBe(false)
    expect(sameOptionsAnswers({ count: 1 }, { count: '1' })).toBe(false)
  })
})
