import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { checkMembership, sourceNamesIn, sourcedAnswers } from './options-membership.js'

/**
 * Checking a sourced answer against the deployment's own list.
 *
 * The engine refuses a value no DOCUMENT option offers, on both sides. A field
 * that names a source has no document options to compare against — deliberately,
 * because a list living outside the document cannot be checked against it — so
 * the server asks the deployment instead.
 *
 * Client validation is UX; server validation is truth, and this is the half of
 * the truth the document cannot carry.
 */
const schema = {
  specVersion: '2',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons' },
      { key: 'note', type: 'text', label: 'Note' },
      {
        key: 'billing',
        type: 'group',
        label: 'Billing',
        fields: [{ key: 'country', type: 'select', label: 'Country', optionsSource: 'countries' }],
      },
      {
        key: 'people',
        type: 'repeater',
        label: 'People',
        fields: [{ key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons' }],
      },
    ],
  },
} as unknown as FormSchema

describe('sourcedAnswers', () => {
  test('finds every sourced answer, including inside groups and rows', () => {
    expect(
      sourcedAnswers(schema, {
        canton: 'ZH',
        note: 'not sourced',
        billing: { country: 'CH' },
        people: [{ canton: 'BE' }, { canton: 'VD' }],
      }),
    ).toEqual([
      { path: 'canton', source: 'cantons', value: 'ZH', answers: {} },
      { path: 'billing.country', source: 'countries', value: 'CH', answers: {} },
      { path: 'people[0].canton', source: 'cantons', value: 'BE', answers: {} },
      { path: 'people[1].canton', source: 'cantons', value: 'VD', answers: {} },
    ])
  })

  test('walks the SCHEMA over the value, not the value on its own', () => {
    // A walk driven by what arrived would let a client dodge the check by sending a
    // shape nobody expects. Anything the schema does not describe is not an answer.
    expect(sourcedAnswers(schema, { canton: 'ZH', invented: 'XX', people: 'not a list' })).toEqual([
      { path: 'canton', source: 'cantons', value: 'ZH', answers: {} },
    ])
  })

  test('says nothing about an empty answer, which is required’s business', () => {
    expect(sourcedAnswers(schema, { canton: '', billing: {} })).toEqual([])
  })
})

describe('checkMembership', () => {
  const value = { canton: 'ZH', people: [{ canton: 'XX' }] }

  test('passes when the source offers everything submitted', async () => {
    const asked: Array<readonly string[]> = []
    const outcome = await checkMembership(
      schema,
      { canton: 'ZH' },
      {
        cantons: {
          members: (values) => {
            asked.push(values)
            return Promise.resolve([])
          },
        },
      },
    )

    expect(outcome).toEqual({ ok: true })
    expect(asked).toEqual([['ZH']])
  })

  test('asks once per SOURCE, so a deployment sees one query and not one per row', async () => {
    // A source with two million rows is exactly the case `optionsSource` exists for,
    // and a query per answer would make a ten-row repeater ten round trips.
    const asked: Array<readonly string[]> = []
    await checkMembership(
      schema,
      { canton: 'ZH', people: [{ canton: 'BE' }, { canton: 'VD' }] },
      {
        cantons: {
          members: (values) => {
            asked.push(values)
            return Promise.resolve([])
          },
        },
      },
    )

    expect(asked).toEqual([['ZH', 'BE', 'VD']])
  })

  test('refuses a value the source does not offer, naming the field that carried it', async () => {
    // The same code word a document option produces, so a message catalogue learns
    // one word rather than two for one idea.
    const outcome = await checkMembership(schema, value, {
      cantons: { members: (values) => Promise.resolve(values.filter((v) => v === 'XX')) },
    })

    expect(outcome).toEqual({
      ok: false,
      kind: 'invalid',
      errors: { 'people[0].canton': ['option'] },
    })
  })

  test('a source that cannot check says so, and is not treated as approval', async () => {
    // `members` absent means: this source exists, I cannot check membership. A
    // legitimate configuration, and the reason the guarantee is written down rather
    // than implied.
    expect(await checkMembership(schema, value, { cantons: {} })).toEqual({ ok: true })
  })

  test('a source that throws fails the submission CLOSED', async () => {
    // An accepted bogus value is undetectable afterwards; a refusal is retryable and
    // the draft still holds the answers. The same rule the engine applies to a
    // validation rule it cannot evaluate.
    expect(
      await checkMembership(
        schema,
        { canton: 'ZH' },
        {
          cantons: { members: () => Promise.reject(new Error('down')) },
        },
      ),
    ).toEqual({ ok: false, kind: 'source_unavailable', source: 'cantons' })
  })

  test('a source the deployment does not have is unavailable, not absent', async () => {
    // The document says these answers come from somewhere. Accepting them unchecked
    // would be the silent version of the same failure.
    expect(await checkMembership(schema, { canton: 'ZH' }, { countries: {} })).toEqual({
      ok: false,
      kind: 'source_unavailable',
      source: 'cantons',
    })
  })

  test('a deployment with no sources configured at all cannot judge, and says nothing', async () => {
    // No vocabulary means no verdict. That is a weaker guarantee and it is the
    // deployment's own choice, recorded rather than silently assumed.
    expect(await checkMembership(schema, { canton: 'ZH' }, undefined)).toEqual({ ok: true })
  })

  test('a form with no sourced field never asks anything', async () => {
    const plain = { ...schema, model: { fields: [{ key: 'note', type: 'text' }] } } as FormSchema
    let asked = false
    expect(
      await checkMembership(
        plain,
        { note: 'x' },
        {
          cantons: {
            members: () => {
              asked = true
              return Promise.resolve([])
            },
          },
        },
      ),
    ).toEqual({ ok: true })
    expect(asked).toBe(false)
  })
})

describe('sourceNamesIn', () => {
  test('lists every name a document uses, once each', () => {
    expect([...sourceNamesIn(schema)].sort()).toEqual(['cantons', 'countries'])
  })

  test('a document naming none lists none', () => {
    expect(sourceNamesIn({ ...schema, model: { fields: [{ key: 'note', type: 'text' }] } })).toEqual([])
  })
})

describe('a list answer from a source', () => {
  /*
   * `selectboxes` with an `optionsSource` is the tag picker's reason to exist: a
   * long list, or one that lives in the deployment. It also walked straight past
   * the server's membership check, because `sourcedAnswers` asked
   * `typeof held !== 'string'` and an array is not a string — so every value in
   * a sourced list was stored unexamined.
   *
   * That is hazard A7 with a different shape of answer, and it is the reason the
   * widening and this walk had to land together rather than one release apart.
   */
  const schema = {
    specVersion: '3',
    id: 'tags',
    title: 'Tags',
    model: {
      fields: [{ key: 'topics', type: 'selectboxes', label: 'Topics', optionsSource: 'topics' }],
    },
  } as unknown as FormSchema

  test('every value in the list is asked about, not just the first', () => {
    const found = sourcedAnswers(schema, { topics: ['a11y', 'forms', 'i18n'] })

    expect(found.map((answer) => answer.value)).toEqual(['a11y', 'forms', 'i18n'])
    // One path for the field rather than one per index: the FIELD is wrong when
    // any of its answers is, and naming an index would describe a payload rather
    // than the question.
    expect(new Set(found.map((answer) => answer.path))).toEqual(new Set(['topics']))
  })

  test('an empty list asks nothing, because emptiness is `required`\u2019s business', () => {
    expect(sourcedAnswers(schema, { topics: [] })).toEqual([])
  })

  test('a non-string inside the list is not passed to the deployment', () => {
    // `modelViolations` refuses the shape, and this is the belt: a source asked
    // about `{"$gt": ""}` is a source handed a query it did not expect.
    const found = sourcedAnswers(schema, { topics: ['a11y', { $gt: '' }, 7] })

    expect(found.map((answer) => answer.value)).toEqual(['a11y'])
  })
})

describe('a sourced answer on a page', () => {
  test('is checked like any other, because a page is no segment of its path', () => {
    // A7 on every paged form: the walk took a page for a group, looked for `about` in the
    // answers, found nothing, and asked the source about none of the fields on it — so a value
    // the list does not offer was stored, measured on 2026-11-27 against `main`.
    const paged = {
      specVersion: '3',
      id: 'paged',
      title: 'Paged',
      model: {
        fields: [
          { key: 'about', type: 'page', label: 'About you', fields: [{ key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons' }] },
          {
            key: 'more',
            type: 'page',
            label: 'More',
            fields: [
              { key: 'billing', type: 'group', label: 'Billing', fields: [{ key: 'country', type: 'select', label: 'Country', optionsSource: 'countries' }] },
            ],
          },
        ],
      },
    } as unknown as FormSchema

    expect(sourcedAnswers(paged, { canton: 'ZH', billing: { country: 'CH' } })).toEqual([
      { path: 'canton', source: 'cantons', value: 'ZH', answers: {} },
      { path: 'billing.country', source: 'countries', value: 'CH', answers: {} },
    ])
  })
})

describe('a source told the answers its field reads', () => {
  /*
   * `optionsReads` (0252): a room's list narrowed by the building in its row. The browser told
   * the source that building when it searched; the server asks `members` with the same answers,
   * worked out by the same function from the value the replay judged, or it would check the
   * room against a list the person was never shown.
   */
  const rooms = {
    specVersion: '7',
    id: 'visit',
    title: 'Visit',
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
        { key: 'region', type: 'text', label: 'Region' },
        { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons', optionsReads: ['country', 'region'] },
        { key: 'district', type: 'select', label: 'District', optionsSource: 'cantons', optionsReads: ['region', 'country'] },
        {
          key: 'sites',
          type: 'repeater',
          label: 'Sites',
          fields: [
            { key: 'building', type: 'text', label: 'Building' },
            { key: 'room', type: 'select', label: 'Room', optionsSource: 'rooms', optionsReads: ['sites[].building'] },
          ],
        },
      ],
    },
  } as unknown as FormSchema

  /** The rooms each building has: what a deployment's table would answer. */
  const ROOMS: Readonly<Record<string, readonly string[]>> = { B1: ['R1', 'R2'], B2: ['R3'] }

  /** A rooms source that narrows by the building it is told, recording what it was asked. */
  const narrowing = (asked: Array<{ values: readonly string[]; answers: Readonly<Record<string, unknown>> }>) => ({
    members: (values: readonly string[], answers: Readonly<Record<string, unknown>>) => {
      asked.push({ values, answers })
      const offered = ROOMS[String(answers['sites[].building'])] ?? []
      return Promise.resolve(values.filter((value) => !offered.includes(value)))
    },
  })

  test('finds, beside each answer, what its field reads in its own row', () => {
    // Row 1's room is told row 1's building. The unanswered region is left out, as the browser
    // leaves it out, so a source sees the same question on both sides.
    expect(
      sourcedAnswers(rooms, {
        country: 'CH',
        canton: 'ZH',
        sites: [
          { building: 'B1', room: 'R1' },
          { building: 'B2', room: 'R3' },
        ],
      }),
    ).toEqual([
      { path: 'canton', source: 'cantons', value: 'ZH', answers: { country: 'CH' } },
      { path: 'sites[0].room', source: 'rooms', value: 'R1', answers: { 'sites[].building': 'B1' } },
      { path: 'sites[1].room', source: 'rooms', value: 'R3', answers: { 'sites[].building': 'B2' } },
    ])
  })

  test('asks members with the answers, once for each source and the same answers', async () => {
    // Two rows in one building are one question, `IN (…)` once; a row in another building is
    // another question, since the list it is checked against is another list.
    const asked: Array<{ values: readonly string[]; answers: Readonly<Record<string, unknown>> }> = []
    await checkMembership(
      rooms,
      {
        sites: [
          { building: 'B1', room: 'R1' },
          { building: 'B2', room: 'R3' },
          { building: 'B1', room: 'R2' },
        ],
      },
      { rooms: narrowing(asked) },
    )

    expect(asked).toEqual([
      { values: ['R1', 'R2'], answers: { 'sites[].building': 'B1' } },
      { values: ['R3'], answers: { 'sites[].building': 'B2' } },
    ])
  })

  test('asks once for two fields told the same answers in another order', async () => {
    // The answers are grouped by what they say, not by how one field happened to list them:
    // `canton` reads country then region, `district` region then country.
    const asked: Array<Readonly<Record<string, unknown>>> = []
    await checkMembership(
      rooms,
      { country: 'CH', region: 'Alps', canton: 'GR', district: 'Surselva' },
      {
        cantons: {
          members: (_values, answers) => {
            asked.push(answers)
            return Promise.resolve([])
          },
        },
      },
    )

    expect(asked).toEqual([{ country: 'CH', region: 'Alps' }])
  })

  test('refuses a value outside the list its answers narrow to, naming the field that carried it', async () => {
    // R1 is a room of B1. Chosen while the row said B1 and sent after it said B2, it is a
    // member of the whole list and of no list this row's building has.
    const outcome = await checkMembership(
      rooms,
      {
        sites: [
          { building: 'B1', room: 'R1' },
          { building: 'B2', room: 'R1' },
        ],
      },
      { rooms: narrowing([]) },
    )

    expect(outcome).toEqual({ ok: false, kind: 'invalid', errors: { 'sites[1].room': ['option'] } })
  })

  test('cannot change what was judged, and is stored, through the answers it is handed', async () => {
    // The check reads `engine.value()`, whose lists `engine.submission()` shares, and that is
    // what is stored and sent to a webhook. Handed the list itself, an adapter that sorted it in
    // place — to build a cache key, say — pushed to it or replaced it rewrote a response after the
    // replay had judged it. Each write now throws, in the adapter, and the value is as sent.
    const tagged = {
      specVersion: '7',
      id: 'visit',
      title: 'Visit',
      model: {
        fields: [
          {
            key: 'tags',
            type: 'selectboxes',
            label: 'Tags',
            options: [
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
            ],
          },
          { key: 'room', type: 'select', label: 'Room', optionsSource: 'rooms', optionsReads: ['tags'] },
        ],
      },
    } as unknown as FormSchema
    const engine = createFormEngine({ schema: tagged, initialValue: { tags: ['b', 'a'], room: 'R1' }, mode: 'server' })
    await engine.settle()
    const stored = engine.submission()

    const refused: string[] = []
    const writes: ReadonlyArray<readonly [string, (answers: Readonly<Record<string, unknown>>) => unknown]> = [
      ['sort', (answers) => (answers['tags'] as string[]).sort()],
      ['push', (answers) => (answers['tags'] as string[]).push('c')],
      ['assign', (answers) => ((answers as Record<string, unknown>)['tags'] = [])],
    ]
    const outcome = await checkMembership(tagged, engine.value(), {
      rooms: {
        members: (_values, answers) => {
          for (const [name, write] of writes) {
            try {
              write(answers)
            } catch {
              refused.push(name)
            }
          }
          return Promise.resolve([])
        },
      },
    })

    expect(outcome).toEqual({ ok: true })
    expect(refused).toEqual(['sort', 'push', 'assign'])
    expect(stored).toEqual({ tags: ['b', 'a'], room: 'R1' })
    expect(engine.submission()).toEqual({ tags: ['b', 'a'], room: 'R1' })
  })

  test('an adapter that ignores the answers checks against its whole list, as before', async () => {
    // The port's second argument is optional to read. Such an adapter accepts a room of
    // another building: the weaker guarantee 0252 writes down, rather than a refusal it
    // never made.
    const outcome = await checkMembership(
      rooms,
      { sites: [{ building: 'B2', room: 'R1' }] },
      { rooms: { members: (values) => Promise.resolve(values.filter((value) => !Object.values(ROOMS).flat().includes(value))) } },
    )

    expect(outcome).toEqual({ ok: true })
  })
})
