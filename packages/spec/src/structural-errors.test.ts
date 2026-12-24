import { describe, expect, test } from 'vitest'
import type { SchemaErrorCode } from './schema-errors.js'
import { validateSchema } from './validate.js'

/**
 * How the time to refuse a form grows with what is wrong in it.
 *
 * Each error looked through all the others for what it might be a part of, and ajv's own code
 * copied the list of what it had found for each part that was wrong. So the time went up with the
 * square of the form: one word misspelled in each of a thousand fields took two and a half
 * seconds, and a server checks a form in the one thread it answers everybody in.
 *
 * A form is held against eight of an eighth of its size, in the same run. In proportion the two
 * take as long as each other, and by the square the one takes eight times as long. A limit in
 * seconds stood here first, and was a limit on the machine: CI, counting coverage, was fourteen
 * times slower than the desk it was set at.
 */
const PARTS = 8
const TIMES_AS_LONG = 3
/** Below this the clock and the garbage collector are measured, and not the form. */
const NOISE_MS = 100

const took = (work: () => void): number => {
  const started = Date.now()
  work()
  return Date.now() - started
}

/** Whether the form grows in proportion, on the best of three tries: a pause elsewhere is no loop. */
function growsInProportion(form: (size: number) => unknown, size: number): { inProportion: boolean; measured: string } {
  const whole = form(size)
  const part = form(size / PARTS)
  let measured = ''
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = took(() => {
      for (let at = 0; at < PARTS; at += 1) validateSchema(part)
    })
    const one = took(() => validateSchema(whole))
    measured = `one of ${String(size)} took ${String(one)} ms, ${String(PARTS)} of ${String(size / PARTS)} took ${String(parts)} ms`
    if (one <= parts * TIMES_AS_LONG + NOISE_MS) return { inProportion: true, measured }
  }
  return { inProportion: false, measured }
}

/** How many times a document is refused for this reason. */
const errorsIn = (document: unknown, code: SchemaErrorCode): number => {
  const result = validateSchema(document)
  return result.valid ? 0 : result.errors.filter((error) => error.code === code).length
}

const sound = { specVersion: '7', id: 'long', title: 'Long', model: { fields: [] } }
const times = <Item>(size: number, item: (at: number) => Item): Item[] => Array.from({ length: size }, (_, at) => item(at))

const everyField =
  (field: (at: number) => Record<string, unknown>, rest: (size: number) => Record<string, unknown> = () => ({})) =>
  (size: number): unknown => ({
    ...sound,
    model: { fields: times(size, (at) => ({ key: `k${String(at)}`, type: 'text', label: 'Label', ...field(at) })) },
    ...rest(size),
  })

const BROKEN: ReadonlyArray<[what: string, code: SchemaErrorCode, size: number, form: (size: number) => unknown]> = [
  ['a type nobody knows', 'shape.notOneOf', 2000, everyField(() => ({ type: 'textfield' }))],
  ['a property nobody knows', 'shape.unknownProperty', 2000, everyField(() => ({ hiden: true }))],
  ['a value of the wrong kind', 'shape.boolean', 2000, everyField(() => ({ required: 'yes' }))],
  ['a property that is missing', 'shape.required', 2000, everyField(() => ({ key: undefined }))],
  ['a key that is no key', 'shape.fieldKey', 2000, everyField((at) => ({ key: `${String(at)} no` }))],
  ['a list of choices that is wrong inside', 'shape.required', 4000, everyField(() => ({ type: 'select', options: [{ value: 1 }], hiden: true }))],
  ['a key another field has', 'key.taken', 2000, everyField(() => ({ key: 'same' }))],
  ['a page inside a group', 'page.nested', 2000, everyField(() => ({ type: 'group', fields: [{ key: 'p', type: 'page', label: 'P', fields: [] }] }))],
  [
    'a rule about a field that is not there',
    'rule.unknownTarget',
    2000,
    everyField(
      () => ({}),
      (size) => ({ logic: { rules: times(size, (at) => ({ kind: 'visible', target: `none${String(at)}`, cel: 'true' })) } }),
    ),
  ],
  [
    'a layout that places a field twice',
    'layout.placedTwice',
    2000,
    everyField(
      () => ({}),
      (size) => ({ layouts: [{ name: 'web', nodes: times(size, (at) => ({ kind: 'field', path: `k${String(at % 2)}` })) }] }),
    ),
  ],
  // A quarter of what a request to the server may hold, and a little more.
  ['fields that say nothing', 'shape.required', 24_000, (size) => ({ ...sound, model: { fields: times(size, () => ({})) } })],
  ['rules that say nothing', 'shape.required', 24_000, (size) => ({ ...sound, logic: { rules: times(size, () => ({})) } })],
]

describe('the time to check a form grows with it, and not with its square', () => {
  // The time of a loop that is back is for the assertion to tell, and not for the runner to cut off.
  const PATIENCE_MS = 300_000

  test.each(BROKEN)(
    'when it holds %s',
    (_what, code, size, form) => {
      // A guard on the guard: a form refused for one reason at the top, or for another reason than the
      // case is named after, would be quick at any size.
      expect(errorsIn(form(size / PARTS), code)).toBeGreaterThanOrEqual(size / PARTS - 2)

      const { inProportion, measured } = growsInProportion(form, size)
      expect(inProportion, measured).toBe(true)
    },
    PATIENCE_MS,
  )

  const containers = [
    (inner: unknown) => ({ kind: 'section', label: 'Part', children: [inner] }),
    (inner: unknown) => ({ kind: 'table', columns: 2, children: [inner] }),
    (inner: unknown) => ({ kind: 'row', children: [inner] }),
  ]
  /** `depth` containers in one another, of the kinds that hold others by turns, around one field. */
  const nested = (depth: number): unknown => ({
    ...sound,
    model: { fields: [{ key: 'k', type: 'text', label: 'Label' }] },
    layouts: [
      {
        name: 'web',
        nodes: [times(depth, (at) => at).reduce<unknown>((inner, at) => containers[at % containers.length]!(inner), { kind: 'field', path: 'k' })],
      },
    ],
  })

  // Every kind of container was tried on what each one held, so a level more took three times as
  // long: sixteen took 74 seconds, for a form nothing is wrong with. A dozen are enough to tell.
  test(
    'when its arrangement is nested deep',
    () => {
      expect(validateSchema(nested(12))).toMatchObject({ valid: true })
      const { inProportion, measured } = growsInProportion((size) => nested(size * 1.5), 8)
      expect(inProportion, measured).toBe(true)
    },
    PATIENCE_MS,
  )

  const everyReading = (size: number): unknown => ({
    ...sound,
    model: { fields: [{ key: 'k', type: 'select', label: 'Label', optionsSource: 'list', optionsReads: times(size, (at) => `a${String(at)}`) }] },
  })

  // A list of values that may not repeat was compared pair by pair, for want of a word that they are text.
  test(
    'when one choice reads the answers of very many',
    () => {
      const reading = everyReading(24_000)
      expect(errorsIn(reading, 'shape.other')).toBeGreaterThan(0)
      const { inProportion, measured } = growsInProportion(everyReading, 24_000)
      expect(inProportion, measured).toBe(true)
    },
    PATIENCE_MS,
  )

  test('when nothing is wrong with it', () => {
    const { inProportion, measured } = growsInProportion(
      everyField(() => ({})),
      4000,
    )
    expect(inProportion, measured).toBe(true)
  })
})

/**
 * Each of these was said of the outermost container, and of each one inside it, as "is not one of the
 * allowed values: ." with nothing after the colon: every kind had been tried on the node, and none fitted.
 */
describe('a mistake in an arrangement is said where it is', () => {
  const said = (...nodes: unknown[]): string[] => {
    const result = validateSchema({ ...sound, model: { fields: [{ key: 'k', type: 'text', label: 'Label' }] }, layouts: [{ name: 'web', nodes }] })
    return result.valid ? [] : result.errors.map(({ path, message }) => `${path.replace('/layouts/0/nodes/0', '')} ${message}`)
  }
  const inside = (node: unknown): unknown => ({ kind: 'section', children: [{ kind: 'row', children: [node] }] })

  test.each([
    ['a property nobody knows', { kind: 'field', path: 'k', spam: 1 }, '/spam Unknown property "spam". Check the spelling, or remove it.'],
    ['a property that is missing', { kind: 'table', children: [] }, '/columns Missing required property "columns".'],
    ['a kind nobody knows', { kind: 'rwo', children: [] }, '/kind "rwo" is not one of the allowed values: field, section, row, column, tabs, table, qrcode.'],
    ['no kind', { children: [] }, '/kind Missing required property "kind".'],
    ['a value of the wrong kind', { kind: 'table', columns: '2', children: [] }, '/columns Must be a whole number.'],
    ['no node at all', 3, ' Must be an object.'],
  ])('%s', (_what, node, expected) => {
    expect(said(node)).toEqual([expected])
    expect(said(inside(node))).toEqual([`/children/0/children/0${expected}`])
  })
})

// ajv remembers the texts it has seen in an object, and an object has a `__proto__` already.
test.each(['country', '__proto__', 'constructor'])('an answer named twice in optionsReads is said to be, “%s” too', (path) => {
  const twice = { ...sound, model: { fields: [{ key: 'k', type: 'select', label: 'Label', optionsSource: 'list', optionsReads: [path, path] }] } }
  const result = validateSchema(twice)
  expect(result.valid ? [] : result.errors.map(({ message }) => message)).toEqual([expect.stringMatching(/duplicate items/)])
})
