import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import type { ServerDeps } from './deps.js'
import { migrateDraft } from './draft-migration.js'
import { publishForm } from './publishing.js'
import { createSubmission } from './submitting.js'
import { createMemoryStorage } from './testing/memory-storage.js'
import { resumeDraft, saveDraft, startDraft } from './use-cases.js'

/**
 * Where a draft's answers are after the form was published again, and what is stored when it is sent.
 *
 * Asked of the whole way, publish to response, because an answer was lost in the last step of it: left
 * under a key the form gives to something else, it was in the draft and not in what was sent.
 */
const field = (type: string, key: string, more: object = {}) => ({ key, type, label: `Q ${key}`, ...more })
const text = (key: string, more: object = {}) => field('text', key, more)
const group = (key: string, fields: unknown[], more: object = {}) => field('group', key, { fields, ...more })
const list = (key: string, fields: unknown[], more: object = {}) => field('repeater', key, { fields, ...more })

/** Publishes each of `versions`, saving `data` as a draft of the first, and resumes and sends it at the end. */
async function carried(versions: unknown[][], data: object, { savedOn = 0 }: { savedOn?: number } = {}) {
  let ids = 0
  const deps: ServerDeps = {
    storage: createMemoryStorage(),
    newId: () => `id-${String(++ids)}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 },
    nowIso: () => '2026-09-19T12:00:00Z',
  }
  let started: Awaited<ReturnType<typeof startDraft>>
  for (const [index, fields] of versions.entries()) {
    const published = await publishForm(deps, { path: 'f', schema: { specVersion: '7', id: 'f', title: 'F', model: { fields: [text('keep'), ...fields] } } })
    if (!published.ok) throw new Error(JSON.stringify(published))
    started ??= await startDraft(deps, { path: 'f' })
    if (started !== undefined && index === savedOn) await saveDraft(deps, { path: 'f', ...started, data: { keep: 'k', ...data } })
  }
  const resumed = await resumeDraft(deps, { path: 'f', ...started! })
  if (resumed?.outcome !== 'resumed') throw new Error(`resumed as ${String(resumed?.outcome)}`)
  const sent = await createSubmission(deps, { path: 'f', declaredSchemaHash: resumed.schemaHash, actor: 'authenticated', data: resumed.data })
  const { keep, ...rest } = resumed.data as Record<string, unknown>
  expect(keep).toBe('k')
  // Nothing the draft held is missing from the response, and nothing in it has the form refused.
  expect(sent).toMatchObject({ ok: true, canonicalData: resumed.data })
  return { data: rest, named: resumed.migration?.setAside.map(({ path }) => path) ?? 'nothing reported' }
}

const rowed: FormSchema = { specVersion: '7', id: 'f', title: 'F', model: { fields: [{ key: 'g', type: 'repeater', fields: [{ key: 'who', type: 'text' }] }] } }
const numbered: FormSchema = { specVersion: '7', id: 'f', title: 'F', model: { fields: [{ key: 'n', type: 'number' }] } }

describe('the answers of a draft, once the form was published again', () => {
  const asksNothing = field('static', 'fax')
  const asksOthers = group('fax', [text('area')])

  // It was dropped when the form was sent, or refused it: in the draft it stood under a key of something else.
  test.each([
    ['text on the form', [text('fax')], [asksNothing], { fax: '12' }, { __orphaned: { fax: '12' } }, ['fax']],
    ['a group', [text('fax')], [asksOthers], { fax: '12' }, { __orphaned: { fax: '12' } }, ['fax']],
    ['text, renamed at once', [text('fax')], [field('static', 'note', { renamedFrom: 'fax' })], { fax: '12' }, { __orphaned: { fax: '12' } }, ['fax']],
    [
      'a group, renamed at once',
      [text('fax')],
      [group('contact', [text('area')], { renamedFrom: 'fax' })],
      { fax: '12' },
      { __orphaned: { fax: '12' } },
      ['fax'],
    ],
    [
      'text, in a group renamed at once',
      [group('home', [text('fax'), text('town')])],
      [group('address', [asksNothing, text('town')], { renamedFrom: 'home' })],
      { home: { fax: '12', town: 'Bern' } },
      { address: { town: 'Bern' }, __orphaned: { 'home.fax': '12' } },
      ['home.fax'],
    ],
    [
      'text, in a list',
      [list('g', [text('who'), text('fax')])],
      [list('g', [text('who'), asksNothing])],
      {
        g: [
          { _id: 'a', who: 'Bo', fax: '12' },
          { _id: 'b', who: 'Cy' },
        ],
      },
      {
        g: [
          { _id: 'a', who: 'Bo', __orphaned: { fax: '12' } },
          { _id: 'b', who: 'Cy' },
        ],
      },
      ['g[].fax'],
    ],
    [
      'a group, in a list',
      [list('g', [text('who'), text('fax')])],
      [list('g', [text('who'), asksOthers])],
      { g: [{ _id: 'a', who: 'Bo', fax: '12' }] },
      { g: [{ _id: 'a', who: 'Bo', __orphaned: { fax: '12' } }] },
      ['g[].fax'],
    ],
    ['a hidden field, which holds text alone', [field('number', 'price')], [field('hidden', 'price')], { price: 3 }, { __orphaned: { price: 3 } }, ['price']],
  ])('one whose question became %s is kept aside, and sent', async (_, before, after, data, kept, named) => {
    expect(await carried([before, after], data)).toEqual({ data: kept, named })
  })

  const matrix = field('matrix', 'g', { rows: [{ value: 'food', label: 'Food' }], options: ['car', 'train'].map((value) => ({ value, label: value })) })
  const stored = { id: 'x', name: 'a.pdf', size: 1, contentType: 'application/pdf', storageKey: 'k' }
  // A list was sent as nothing, or refused the form, and typing in the group that took its key replaced its rows.
  test.each([
    ['a list became text on the form', [list('g', [text('who')])], [field('static', 'g')], { g: [{ _id: 'a', who: 'Bo' }] }, ['g[].who']],
    ['a list became a group', [list('g', [text('who')])], [group('g', [text('who')])], { g: [{ _id: 'a', who: 'Bo' }] }, []],
    ['a list became a question', [list('g', [text('who')])], [text('g')], { g: [{ _id: 'a', who: 'Bo' }] }, ['g[].who']],
    ['a group became a question', [group('g', [text('who')])], [text('g')], { g: { who: 'Bo' } }, ['g.who']],
    ['a group became a list', [group('g', [text('who')])], [list('g', [text('name')])], { g: { who: 'Bo' } }, ['g.who']],
    ['a group went', [group('g', [text('who')])], [], { g: { who: 'Bo' } }, ['g.who']],
    ['a matrix became a group', [matrix], [group('g', [text('who')])], { g: { food: 'car' } }, ['g']],
    ['a matrix became a signature', [matrix], [field('signature', 'g')], { g: { food: 'car' } }, []],
    ['a file became a list', [field('file', 'g')], [list('g', [text('who')])], { g: [stored] }, ['g']],
    ['a file became a question', [field('file', 'g')], [text('g')], { g: [stored] }, []],
  ])('are kept aside whole where %s', async (_, before, after, data, named) => {
    expect(await carried([before, after], data)).toEqual({ data: { __orphaned: data }, named })
  })

  // Both renderers draw an empty box over an answer of another type, and the form was refused for it.
  test('stay with a question of another type where they fit it, and are kept aside where they do not', async () => {
    const becomes = (type: string, fax: unknown, from = 'text') => carried([[field(from, 'fax')], [field(type, 'fax')]], { fax })
    expect(await becomes('textarea', '12')).toEqual({ data: { fax: '12' }, named: [] })
    expect(await becomes('date', '2026-10-08')).toEqual({ data: { fax: '2026-10-08' }, named: [] })
    expect(await becomes('hidden', '12')).toEqual({ data: { fax: '12' }, named: ['fax'] })
    expect(await becomes('number', '12')).toEqual({ data: { __orphaned: { fax: '12' } }, named: [] })
    expect(await becomes('text', 12, 'number')).toEqual({ data: { __orphaned: { fax: 12 } }, named: [] })
    // A date and a choice are text too, and not any text is one.
    expect(await becomes('date', 'next week')).toEqual({ data: { __orphaned: { fax: 'next week' } }, named: [] })
    expect(await becomes('datetime', '2026-10-08', 'date')).toEqual({ data: { __orphaned: { fax: '2026-10-08' } }, named: [] })
    const [pick, ticks] = ['radio', 'selectboxes'].map((type) => field(type, 'fax', { options: ['car', 'train'].map((value) => ({ value, label: value })) }))
    expect(await carried([[text('fax')], [pick]], { fax: 'car' })).toEqual({ data: { fax: 'car' }, named: [] })
    expect(await carried([[text('fax')], [pick]], { fax: 'Zurich' })).toEqual({ data: { __orphaned: { fax: 'Zurich' } }, named: [] })
    expect(await carried([[text('fax')], [ticks]], { fax: 'car' })).toEqual({ data: { __orphaned: { fax: 'car' } }, named: [] })
    // What a list from elsewhere offers is not the server's to say here.
    const sourced = { ...numbered, model: { fields: [{ key: 'fax', type: 'select', optionsSource: 'cities' }] } } as unknown as FormSchema
    const typed = { ...numbered, model: { fields: [{ key: 'fax', type: 'text' }] } } as FormSchema
    expect(migrateDraft(typed, sourced, { fax: 'zrh' }).data).toEqual({ fax: 'zrh' })
    // Of one type before and after, what somebody has half typed is theirs to finish.
    expect(migrateDraft(numbered, numbered, { n: 'tw' }).data).toEqual({ n: 'tw' })
  })

  // A column came back empty with nothing said, and its answers were sent under a key the form no longer had.
  test('go along with a declared rename, in a group and in every row', async () => {
    const versions = [
      [group('home', [text('town')]), list('g', [text('who'), text('seat'), group('at', [text('desk')])])],
      [
        group('address', [text('city', { renamedFrom: 'town' })], { renamedFrom: 'home' }),
        list('guests', [text('name', { renamedFrom: 'who' }), text('seat'), group('at', [text('table', { renamedFrom: 'desk' })])], { renamedFrom: 'g' }),
      ],
    ]
    const data = {
      home: { town: 'Bern' },
      g: [
        { _id: 'a', who: 'Bo', seat: '1', at: { desk: '4' } },
        { _id: 'b', seat: '2' },
      ],
    }
    const kept = {
      address: { city: 'Bern' },
      guests: [
        { _id: 'a', name: 'Bo', seat: '1', at: { table: '4' } },
        { _id: 'b', seat: '2' },
      ],
    }
    expect(await carried(versions, data)).toEqual({ data: kept, named: 'nothing reported' })
    // The declaration stays in the document, so the next version has it too. What stands in the group was taken for new.
    expect(await carried([...versions, [...versions[1]!, text('more')]], kept, { savedOn: 1 })).toEqual({ data: kept, named: 'nothing reported' })
  })

  // A builder writes the first key a field had, not the last. The draft in between has neither, and
  // was told of the question as gone, over the very box that asks it.
  test('go along with a second rename, declared from the first key', async () => {
    const versions = [[text('a')], [text('b', { renamedFrom: 'a' })], [text('c', { renamedFrom: 'a' })]]
    expect(await carried(versions, { b: 'x' }, { savedOn: 1 })).toEqual({ data: { c: 'x' }, named: 'nothing reported' })
    expect(await carried(versions, { a: 'x' })).toEqual({ data: { c: 'x' }, named: 'nothing reported' })
    // Renamed back to the first, where the document says what it was called in between.
    expect(await carried([versions[0]!, versions[1]!, [text('a', { renamedFrom: 'b' })]], { b: 'x' }, { savedOn: 1 })).toEqual({
      data: { a: 'x' },
      named: 'nothing reported',
    })
    // And the key it had in between may be another's by then.
    const shifted = [
      [text('x'), text('d')],
      [text('b', { renamedFrom: 'x' }), text('d')],
      [text('c', { renamedFrom: 'x' }), text('b', { renamedFrom: 'd' })],
    ]
    expect(await carried(shifted, { b: '1', d: '2' }, { savedOn: 1 })).toEqual({ data: { c: '1', b: '2' }, named: 'nothing reported' })
    // While the field in between is still on the form, the answer is its own.
    const beside = [[text('a')], [text('b', { renamedFrom: 'a' })], [text('b'), text('c', { renamedFrom: 'a' })]]
    expect(await carried(beside, { b: 'x' }, { savedOn: 1 })).toEqual({ data: { b: 'x' }, named: 'nothing reported' })
  })

  // Delete one question and give its key to another: the deleted one's answer stood under the other.
  test('are not taken for those of a question that got the key of a deleted one', async () => {
    const took = [text('b', { renamedFrom: 'a' })]
    expect(await carried([[text('a'), text('b')], took], { a: '1', b: '2' })).toEqual({ data: { b: '1', __orphaned: { b: '2' } }, named: ['b'] })
    expect(await carried([[text('a'), text('b')], took], { b: '2' })).toEqual({ data: { __orphaned: { b: '2' } }, named: ['b'] })
    const rows = {
      g: [
        { _id: 'a', a: 'Bo', b: 'Miller' },
        { _id: 'b', a: 'Cy' },
      ],
    }
    expect(await carried([[list('g', [text('a'), text('b')])], [list('g', took)]], rows)).toEqual({
      data: {
        g: [
          { _id: 'a', b: 'Bo', __orphaned: { b: 'Miller' } },
          { _id: 'b', b: 'Cy' },
        ],
      },
      named: ['g[].b'],
    })
  })

  // The save is bound to the version there is, whatever version the page it came from had open.
  test('are found under their old key when an open page saved them after the rename', async () => {
    const versions = [
      [text('a'), list('g', [text('who')])],
      [text('b', { renamedFrom: 'a' }), list('g', [text('name', { renamedFrom: 'who' })])],
    ]
    const typed = { a: '1', g: [{ _id: 'a', who: 'Bo' }] }
    const kept = { b: '1', g: [{ _id: 'a', name: 'Bo' }] }
    expect(await carried(versions, typed, { savedOn: 1 })).toEqual({ data: kept, named: 'nothing reported' })
    expect(await carried([...versions, [...versions[1]!, text('more')]], typed, { savedOn: 1 })).toEqual({ data: kept, named: 'nothing reported' })
    // Also where the version after says no more of the rename.
    expect(await carried([...versions, [text('b'), versions[1]![1]]], { a: '1' }, { savedOn: 1 })).toEqual({ data: { b: '1' }, named: 'nothing reported' })
    for (const now of [asksOthers, asksNothing]) {
      expect(await carried([[text('fax')], [now]], { fax: '12' }, { savedOn: 1 })).toEqual({ data: { __orphaned: { fax: '12' } }, named: 'nothing reported' })
    }
  })

  // Saved by that page after its question had gone, and the next version gave the key to something else.
  test('are kept aside where a new field took the key they were left under', async () => {
    const versions = (now: unknown) => [[text('fax')], [], [now]]
    for (const now of [asksNothing, asksOthers, field('number', 'fax')]) {
      expect((await carried(versions(now), { fax: '12' }, { savedOn: 1 })).data).toEqual({ __orphaned: { fax: '12' } })
    }
    expect((await carried(versions(text('fax', { label: 'Fax again' })), { fax: '12' }, { savedOn: 1 })).data).toEqual({ fax: '12' })
  })

  // "Never deleted", said the safety analysis, and the second of two answers replaced the first.
  test('are kept aside beside what was kept there before', async () => {
    const before = { fax: 'second', __orphaned: { fax: 'first', telex: '7' } }
    expect((await carried([[text('fax')], []], before)).data).toEqual({ __orphaned: { fax: 'first', telex: '7', 'fax#2': 'second' } })
    expect((await carried([[text('fax')], []], { fax: 'first', __orphaned: { fax: 'first' } })).data).toEqual({ __orphaned: { fax: 'first' } })
    // What a client put there itself was spread into its letters.
    expect((await carried([[text('fax')], []], { fax: '12', __orphaned: 'abc' })).data).toEqual({ __orphaned: { fax: '12' } })
  })

  // A `null` is a cleared box. Under a group that took the key it refused the form, and there is nothing in it to keep.
  test('are not kept where there is none', async () => {
    expect(await carried([[text('fax')], [asksOthers]], { fax: null })).toEqual({ data: {}, named: [] })
  })

  // An open page saved the old key and the form has a new question under it: both answers are somebody's.
  test('are both kept where two of them come to one key', async () => {
    const versions = [[text('a')], [text('b', { renamedFrom: 'a' })], [text('c', { renamedFrom: 'b' }), text('b2')]]
    expect((await carried(versions, { b: '1', c: '2' }, { savedOn: 1 })).data).toEqual({ c: '1', __orphaned: { c: '2' } })
  })

  // Anybody may save a draft, and put there what they like: ten thousand entries beside one long answer had
  // it read ten thousand times, in the thread that answers everybody.
  test('are read a fixed number of times, however much is kept aside already', () => {
    const reads = (entries: number): number => {
      let count = 0
      const files = [
        {
          get name() {
            count++
            return 'a.pdf'
          },
        },
      ]
      const kept = Object.fromEntries(Array.from({ length: entries }, (_, nth) => [nth === 0 ? 'g' : `g#${String(nth + 1)}`, nth]))
      const { data } = migrateDraft(rowed, { ...rowed, model: { fields: [{ key: 'other', type: 'text' }] } }, { g: files, __orphaned: kept })
      expect(Object.keys((data as { __orphaned: object }).__orphaned)).toHaveLength(entries + 1)
      return count
    }
    expect(reads(200)).toBe(reads(2))
  })

  // A row's identity is no answer, and a list handed over where a group stands has a `length` nobody can delete.
  test('are read as the answers they are, and nothing else is taken for one', async () => {
    const rows = { g: [{ _id: 'r9', seat: '1' }] }
    const byIdentity = [[list('g', [text('seat')])], [list('g', [text('seat'), text('name', { renamedFrom: '_id' })])]]
    for (const savedOn of [0, 1]) expect((await carried(byIdentity, rows, { savedOn })).data).toEqual(rows)
    const box = [[list('box', [text('length')])], [group('box', [text('size', { renamedFrom: 'length' })])]]
    expect((await carried(box, { box: [{ _id: 'a', length: '3' }] })).data).toEqual({ __orphaned: { box: [{ _id: 'a', length: '3' }] } })
    expect((await carried([[text('a')], [text('constructor', { renamedFrom: 'a' })]], {})).data).toEqual({})
    expect(migrateDraft(rowed, rowed, { g: 'abc' }).data).toEqual({ __orphaned: { g: 'abc' } })
    const strange = { g: ['abc', null, [1]] }
    expect(migrateDraft(rowed, rowed, strange).data).toEqual(strange)
    for (const data of [undefined, null, 'abc', [1]]) expect(migrateDraft(rowed, rowed, data)).toEqual({ data, setAside: [] })
  })
})
