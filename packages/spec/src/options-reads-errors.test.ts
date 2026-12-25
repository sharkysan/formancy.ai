import { describe, expect, test } from 'vitest'
import type { FieldDef, FormSchema } from './types.js'
import { validateSchema } from './validate.js'

/**
 * `optionsReads`, the answers a sourced field's list is narrowed by (spec 7, 0252): which entries a
 * document may write, checked here; what the renderers and the server do with them is the
 * business of `packages/renderer-suite/src/behaviours/options-reads.ts` and `options-membership.test.ts`.
 *
 * A repeater cannot sit inside another (`repeater.nested`), so the deepest a reader can be is in
 * one row, or a group inside that row; the cases below reach both.
 */
const CANTON: FieldDef = { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons' }

const formWith = (
  reader: Record<string, unknown>,
  { specVersion = '7', place = 'top' }: { specVersion?: string; place?: 'top' | 'row' | 'group in row' } = {},
): FormSchema => {
  // A property given as `undefined` is taken off, so a case can say "no source" without the
  // validator meeting a key whose value is not a string.
  const sourced = Object.fromEntries(Object.entries({ ...CANTON, ...reader }).filter(([, value]) => value !== undefined)) as unknown as FieldDef
  return {
    specVersion,
    id: 'delivery',
    title: 'Delivery',
    model: {
      fields: [
        {
          key: 'country',
          type: 'select',
          label: 'Country',
          options: [
            { value: 'CH', label: 'Switzerland' },
            { value: 'DE', label: 'Germany' },
          ],
        },
        { key: 'address', type: 'group', label: 'Address', fields: [{ key: 'region', type: 'text', label: 'Region' }] },
        { key: 'note', type: 'static', label: 'Read this first.' },
        { key: 'step', type: 'page', label: 'Step', fields: [{ key: 'town', type: 'text', label: 'Town' }] },
        {
          key: 'sites',
          type: 'repeater',
          label: 'Sites',
          fields: [
            { key: 'building', type: 'select', label: 'Building', optionsSource: 'buildings' },
            ...(place === 'row' ? [sourced] : []),
            ...(place === 'group in row' ? [{ key: 'where', type: 'group', label: 'Where', fields: [sourced] } as FieldDef] : []),
          ],
        },
        { key: 'visits', type: 'repeater', label: 'Visits', fields: [{ key: 'hall', type: 'text', label: 'Hall' }] },
        ...(place === 'top' ? [sourced] : []),
      ],
    },
  } as FormSchema
}

const errorsOf = (schema: FormSchema) => {
  const result = validateSchema(schema)
  return result.valid ? [] : result.errors.map(({ path, code }) => ({ path, code }))
}

/** Where the reader's entries sit, as the validator points at them. */
const AT = {
  top: '/model/fields/6/optionsReads',
  row: '/model/fields/4/fields/1/optionsReads',
} as const

describe('a sourced field that reads other answers', () => {
  test('may read a field at the top level and a field in a group', () => {
    // Both have one answer wherever the reader is, so there is always something to tell the
    // source: a country for a canton, a region inside an address.
    expect(errorsOf(formWith({ optionsReads: ['country', 'address.region'] }))).toEqual([])
  })

  test('may read a field in its own row', () => {
    // A room is narrowed by the building chosen in the same row. Refusing `[]` outright would
    // take away the case the property exists for inside every repeater.
    expect(errorsOf(formWith({ key: 'room', optionsSource: 'rooms', optionsReads: ['sites[].building'] }, { place: 'row' }))).toEqual([])
  })

  test('may read a field of its row from a group inside that row, and a field outside every row', () => {
    // The row a reader is in encloses whatever nests inside it, and a field outside every
    // repeater has one answer that every row can read.
    expect(errorsOf(formWith({ key: 'room', optionsSource: 'rooms', optionsReads: ['sites[].building', 'country'] }, { place: 'group in row' }))).toEqual([])
  })

  test('may be a list of ticks', () => {
    // A list of ticks names a source as a select does (0215), and is narrowed the same way.
    expect(errorsOf(formWith({ type: 'selectboxes', optionsReads: ['country'] }))).toEqual([])
  })

  test('may read a field on a page by its key alone, since a page scopes nothing', () => {
    // `town` sits on the page `step`, and its answer is `town` at the top: refusing it, or
    // asking for `step.town`, would be a rule about pages that the rest of the format does not
    // have (0012).
    expect(errorsOf(formWith({ optionsReads: ['town'] }))).toEqual([])
  })

  test.each([
    ['nowhere', 'a key no field has'],
    ['step', "a page's key, which has no answer of its own"],
  ])('naming %s, %s, is refused', (entry) => {
    // A source told about a field that is not there would be told nothing on every request and
    // narrow by nothing, and the author, who wrote the entry, would not see why.
    expect(errorsOf(formWith({ optionsReads: [entry] }))).toEqual([{ path: `${AT.top}/0`, code: 'optionsReads.unknown' }])
  })

  test.each(['address', 'sites', 'note'])('naming %s, which holds no answer of its own, is refused', (entry) => {
    // A group and a repeater hold other fields' answers, and a static field collects none: the
    // source would be handed a whole object, a list of rows, or nothing at all.
    expect(errorsOf(formWith({ optionsReads: [entry] }))).toEqual([{ path: `${AT.top}/0`, code: 'optionsReads.notAnAnswer' }])
  })

  test('naming itself is refused', () => {
    // Its own answer is what is being chosen: a search narrowed by it would be asked again by
    // every choice, for a list narrowed by the choice just made.
    expect(errorsOf(formWith({ optionsReads: ['country', 'canton'] }))).toEqual([{ path: `${AT.top}/1`, code: 'optionsReads.self' }])
  })

  test('naming itself from inside a row is refused too', () => {
    // In a row its own entry is written with the row's `[]`, and it is still itself.
    expect(errorsOf(formWith({ key: 'room', optionsSource: 'rooms', optionsReads: ['sites[].room'] }, { place: 'row' }))).toEqual([
      { path: `${AT.row}/0`, code: 'optionsReads.self' },
    ])
  })

  test('naming a field in the rows of a repeater it is not in is refused', () => {
    // There is no row to read: a field outside `sites` has every row's building and none of
    // them is its own, and a field in `sites` has none of the halls in the rows of `visits`.
    expect(errorsOf(formWith({ optionsReads: ['sites[].building'] }))).toEqual([{ path: `${AT.top}/0`, code: 'optionsReads.otherRows' }])
    expect(errorsOf(formWith({ key: 'room', optionsSource: 'rooms', optionsReads: ['visits[].hall'] }, { place: 'row' }))).toEqual([
      { path: `${AT.row}/0`, code: 'optionsReads.otherRows' },
    ])
  })

  test('says which entry, in a sentence that names it', () => {
    // The pointer says where; the sentence has to say what, or an author with eight entries
    // reads "no field" and has to count to find which.
    const result = validateSchema(formWith({ optionsReads: ['country', 'nowhere'] }))
    expect(result.valid ? [] : result.errors.map((error) => error.message)).toEqual([expect.stringContaining('"nowhere"')])
  })
})

describe('sourced lists that read one another', () => {
  // A person's change of an answer a list reads clears the choice made from that list (0253). Two
  // lists that read each other clear each other: choosing the arrival clears the departure, choosing
  // the departure again clears the arrival, and through their controls the two can never both be
  // answered. A loop is refused where it is written, as the engine would otherwise make it
  // unanswerable where it is filled in.
  const sourced = (key: string, optionsReads: string[]): FieldDef => ({ key, type: 'select', label: key, optionsSource: 'stations', optionsReads })
  const plain: FieldDef = { key: 'country', type: 'select', label: 'Country', options: [{ value: 'CH', label: 'Switzerland' }] }
  const trip = (fields: FieldDef[]): FormSchema => ({ specVersion: '7', id: 'trip', title: 'Trip', model: { fields } })
  const refusals = (schema: FormSchema) => {
    const result = validateSchema(schema)
    return result.valid ? [] : result.errors.map(({ path, code, values }) => ({ path, code, values }))
  }

  test('two that read each other are refused, each at the entry that closes the loop', () => {
    // Each of the two is half of the loop, and either can be narrowed by something else to undo it,
    // so each is pointed at, and each says the loop from where it stands.
    expect(refusals(trip([sourced('from', ['to']), sourced('to', ['from'])]))).toEqual([
      { path: '/model/fields/0/optionsReads/0', code: 'optionsReads.cycle', values: { entry: 'to', loop: 'from → to → from' } },
      { path: '/model/fields/1/optionsReads/0', code: 'optionsReads.cycle', values: { entry: 'from', loop: 'to → from → to' } },
    ])
  })

  test('three in a ring are refused, at the entry that closes it and at no other', () => {
    // The loop is longer than a pair, and a check that compared each list only with the lists it
    // reads directly would pass it. The region reads the country too, which is no part of the ring
    // and is not pointed at: an author removing it would still have the loop.
    const ring = [plain, sourced('region', ['country', 'route']), sourced('depot', ['region']), sourced('route', ['depot'])]
    expect(refusals(trip(ring))).toEqual([
      { path: '/model/fields/1/optionsReads/1', code: 'optionsReads.cycle', values: { entry: 'route', loop: 'region → route → depot → region' } },
      { path: '/model/fields/2/optionsReads/0', code: 'optionsReads.cycle', values: { entry: 'region', loop: 'depot → region → route → depot' } },
      { path: '/model/fields/3/optionsReads/0', code: 'optionsReads.cycle', values: { entry: 'depot', loop: 'route → depot → region → route' } },
    ])
  })

  test('a chain that does not come back is accepted, however many lists it passes through', () => {
    // Country to canton to town is what cascading lists are. A stop reads the canton both directly
    // and through the town, so the walk from the platform, which reads the stop, reaches the canton
    // twice without coming back to the platform. Refusing a list reached twice would refuse the case
    // the property exists for.
    const chain = [sourced('canton', ['country']), plain, sourced('town', ['canton']), sourced('stop', ['canton', 'town']), sourced('platform', ['stop'])]
    expect(refusals(trip(chain))).toEqual([])
  })

  test('two in one row that read each other are refused, in the row’s own words', () => {
    // A row's lists read their own row (0252), and each row would be the same loop. The entries are
    // compared as the document writes them, with the row's `[]`, as every other check here is.
    const legs: FieldDef = { key: 'legs', type: 'repeater', label: 'Legs', fields: [sourced('from', ['legs[].to']), sourced('to', ['legs[].from'])] }
    expect(refusals(trip([legs]))).toEqual([
      {
        path: '/model/fields/0/fields/0/optionsReads/0',
        code: 'optionsReads.cycle',
        values: { entry: 'legs[].to', loop: 'legs[].from → legs[].to → legs[].from' },
      },
      {
        path: '/model/fields/0/fields/1/optionsReads/0',
        code: 'optionsReads.cycle',
        values: { entry: 'legs[].from', loop: 'legs[].to → legs[].from → legs[].to' },
      },
    ])
  })

  test('says the loop and what to do about it', () => {
    // "This field is in a loop" sends an author looking for which; the sentence names every field
    // in it, and the one way out.
    const result = validateSchema(trip([sourced('from', ['to']), sourced('to', ['from'])]))
    expect(result.valid ? '' : result.errors[0]!.message).toMatch(/from → to → from.*something else/)
  })
})

describe('optionsReads as a property', () => {
  test('in a version 6 document is refused by name', () => {
    // A version 6 reader has never heard of it: a reader that ignored it would ask every source
    // without the answers the author meant it to narrow by, so the version is named instead.
    expect(errorsOf(formWith({ optionsReads: ['country'] }, { specVersion: '6' }))).toEqual([{ path: AT.top, code: 'version.property' }])
  })

  test('without a source is refused, naming the source it needs', () => {
    // On a select with options it would validate and do nothing: no source would ever be told
    // the answers, the documented-but-inert failure.
    const listed = { optionsSource: undefined, options: [{ value: 'ZH', label: 'Zürich' }], optionsReads: ['country'] }
    const result = validateSchema(formWith(listed))
    expect(result.valid ? [] : result.errors.map(({ path, code, values }) => ({ path, code, values }))).toEqual([
      { path: '/model/fields/6/optionsSource', code: 'shape.required', values: { property: 'optionsSource' } },
    ])
  })

  test('on a field that cannot name a source is unknown', () => {
    // A radio group names no source (0077), so it has nobody to tell the answers to.
    expect(errorsOf(formWith({ type: 'radio', optionsSource: undefined, options: [{ value: 'a', label: 'A' }], optionsReads: ['country'] }))).toEqual([
      { path: AT.top, code: 'shape.unknownProperty' },
    ])
  })

  test.each([
    ['empty', []],
    ['longer than eight', ['country', 'address.region', 'a', 'b', 'c', 'd', 'e', 'f', 'g']],
    ['holding one entry twice', ['country', 'country']],
  ])('%s is refused by its shape', (_, entries) => {
    // An empty list reads nothing and says it does; a ninth answer is a source doing the
    // engine's job; a repeated one is told once and written twice. Said in ajv's words, which
    // name the bound, and never as a property nobody has heard of.
    expect(errorsOf(formWith({ optionsReads: entries }))).toEqual([{ path: AT.top, code: 'shape.other' }])
  })

  test.each(['country ', 'sites[0].building', 'sites[]', '.country', 'address..region', ''])('with %j, which is no data path, is refused in words', (entry) => {
    // Written as a rule's target is written — a key, `.` into a group, `[]` for a repeater's
    // rows — and never with a row's index, which would read one row for every row.
    expect(errorsOf(formWith({ optionsReads: [entry] }))).toEqual([{ path: `${AT.top}/0`, code: 'shape.dataPath' }])
  })
})
