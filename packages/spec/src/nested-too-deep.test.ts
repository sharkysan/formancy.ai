import { describe, expect, test } from 'vitest'
import { DEEPEST_DOCUMENT } from './index.js'
import { validateSchema } from './validate.js'

/**
 * A document nested deeper than the checks can follow is refused, as anything else that is wrong with one is.
 *
 * Each level is a call inside a call, and where the stack ends is the machine's: a `RangeError` where a caller asks for a list of reasons,
 * and in another place on a server than in a browser. So there is a depth, it is counted without a call, and it is asked first.
 */
const nested = (levels: number, of: (inner: unknown, at: number) => unknown, innermost: unknown): unknown => {
  let document = innermost
  for (let at = 0; at < levels; at += 1) document = of(document, at)
  return document
}
const form = (field: unknown, presentation?: unknown) => ({
  specVersion: '7',
  id: 'deep',
  title: 'Deep',
  model: { fields: [field] },
  ...(presentation === undefined ? {} : { presentation }),
})
const groups = (levels: number) =>
  nested(levels, (inner, at) => ({ key: `g${String(at)}`, type: 'group', label: 'G', fields: [inner] }), { key: 'a', type: 'text', label: 'A' })

describe('a document nested too deep', () => {
  test('is refused with the reason, for fields, for an arrangement and for what is no form at all', () => {
    const deepest = { valid: false, errors: [{ path: '', code: 'document.tooDeep', values: { most: String(DEEPEST_DOCUMENT) } }] }
    expect(validateSchema(form(groups(5_000)))).toMatchObject(deepest)
    const rows = nested(5_000, (inner) => ({ kind: 'stack', items: [inner] }), { kind: 'field', field: 'a' })
    expect(validateSchema(form({ key: 'a', type: 'text', label: 'A' }, { layouts: { default: rows } }))).toMatchObject(deepest)
    expect(validateSchema(nested(200_000, (inner) => [inner], 1))).toMatchObject(deepest)
  })

  test('and one that is as deep as may be is not, counting the document itself', () => {
    // The document, its model, the list of its fields and the innermost field are four, and a group is two.
    expect(validateSchema(form(groups(48)))).toMatchObject({ valid: true })
    expect(validateSchema(form(groups(49)))).toMatchObject({ valid: false, errors: [{ code: 'document.tooDeep' }] })
    const lists = (levels: number) => nested(levels, (inner) => [inner], 1)
    const codes = (document: unknown): string[] => {
      const outcome = validateSchema(document)
      return outcome.valid ? [] : outcome.errors.map(({ code }) => code)
    }
    expect(codes(lists(DEEPEST_DOCUMENT))).not.toContain('document.tooDeep')
    expect(codes(lists(DEEPEST_DOCUMENT + 1))).toEqual(['document.tooDeep'])
  })

  test('nor one that leads back to itself: it has no end, and is refused all the same', () => {
    const round: Record<string, unknown> = { specVersion: '7', id: 'round', title: 'Round' }
    round['model'] = round
    expect(validateSchema(round)).toMatchObject({ valid: false })
  })
})
