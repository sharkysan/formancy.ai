import { describe, expect, test } from 'vitest'
import type { FieldDef, LayoutNode, LogicRule } from '@formancy/spec'
import { createBuilderSession } from './index.js'
import type { BuilderSession } from './index.js'

/**
 * What a question takes along when it is moved to where its answer has another address: into a group or a list, or out of one (0319).
 *
 * It took nothing. A rule that read it went on reading the address it had left. Out of a group it could not be evaluated from then
 * on, so what it was to show only sometimes was always shown and what it was to require never required; from the top of the form it read an unknown name,
 * with which no form opens. The builder said nothing of either. On the form the
 * question was gone, or it could not be moved at all.
 */
const text = (key: string): FieldDef => ({ key, type: 'text', label: key })
const group = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'group', label: key, fields })
const list = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'repeater', label: key, fields })
const place = (path: string): LayoutNode => ({ kind: 'field', path })
const row = (...paths: string[]): LayoutNode => ({ kind: 'row', children: paths.map(place) })

const session = (fields: FieldDef[], nodes?: LayoutNode[], rules?: LogicRule[]): BuilderSession =>
  createBuilderSession({
    specVersion: '7',
    id: 'form',
    title: 'Form',
    model: { fields },
    ...(nodes === undefined ? {} : { layouts: [{ name: 'web', nodes }] }),
    ...(rules === undefined ? {} : { logic: { rules } }),
  })
const shape = (nodes: readonly LayoutNode[]): unknown[] =>
  nodes.map((node) => (node.kind === 'field' ? node.path : [node.kind, ...shape((node as { children: LayoutNode[] }).children)]))
const web = (of: BuilderSession): unknown[] => shape(of.document().layouts![0]!.nodes)
const shows = (target: string, cel: string): LogicRule => ({ kind: 'visible', target, cel })

describe('on the form', () => {
  test('a question that was just added goes into a group that is there whole', () => {
    // It is placed the moment it is added, and its placement named an address that was no longer one: the move was refused.
    const form = session([text('name'), group('address', text('street'))], [place('name'), place('address')])
    form.insertField({ parent: [], index: 2 }, text('phone'))
    expect(form.validTargets(['phone']), 'and the list of places offers it').toContainEqual({ parent: ['address'], index: 1 })
    expect(form.moveField(['phone'], { parent: ['address'], index: 1 })).toMatchObject({ ok: true })
    expect(web(form)).toEqual(['name', 'address'])
  })

  test('one out of such a group stays on the form, beside its neighbour', () => {
    // It was drawn with its group and by nothing else, so it was collected and never asked, and nobody was told.
    const form = session([group('address', text('street'), text('town')), text('name')], [place('address'), place('name')])
    expect(form.moveField(['address', 'town'], { parent: [], index: 1 })).toMatchObject({ ok: true })
    expect(web(form)).toEqual(['address', 'town', 'name'])
  })

  test('one out of a list as well, and into a list it goes with the list', () => {
    const form = session([list('items', text('what'), text('note')), text('name')], [place('items'), place('name')])
    form.moveField(['items', 'note'], { parent: [], index: 1 })
    expect(web(form)).toEqual(['items', 'note', 'name'])
    form.moveField(['name'], { parent: ['items'], index: 1 })
    expect(web(form)).toEqual(['items', 'note'])
  })

  test('where the questions of a group stand one by one, it stays exactly where it stood', () => {
    const form = session([text('phone'), group('address', text('street'), text('town'))], [row('address.street', 'phone'), place('address.town')])
    form.moveField(['phone'], { parent: ['address'], index: 0 })
    expect(web(form)).toEqual([['row', 'address.street', 'address.phone'], 'address.town'])
  })

  test('one the arrangement leaves out is left out after the move too', () => {
    const form = session([text('name'), text('secret'), group('address', text('street'))], [place('name'), place('address.street')])
    form.moveField(['secret'], { parent: ['address'], index: 0 })
    expect(web(form)).toEqual(['name', 'address.street'])
  })

  test('a group that is taken apart leaves its questions where it stood', () => {
    // "Kept the 2 questions that were inside it" was said, and both were gone from the form.
    const form = session([text('name'), group('address', text('street'), text('town')), text('note')], [place('note'), place('address'), place('name')])
    expect(form.unwrapField(['address'])).toMatchObject({ ok: true })
    expect(web(form)).toEqual(['note', 'street', 'town', 'name'])

    const beside = session([text('name'), group('address', text('street'), text('town'))], [row('name', 'address')])
    beside.unwrapField(['address'])
    expect(web(beside), 'and not into the row it shared').toEqual([['row', 'name'], 'street', 'town'])
  })

  test('and one of its questions that the arrangement leaves out is not put on the form by that', () => {
    const form = session([group('address', text('street'), text('town'))], [place('address.street')])
    form.unwrapField(['address'])
    expect(web(form)).toEqual(['street'])
  })
})

describe('in the rules', () => {
  test('a rule that reads it goes on reading it, and one about it stays about it', () => {
    // The condition read a name nothing had, and the form did not open any more.
    const form = session([text('phone'), text('why'), group('contact', text('name'))], undefined, [shows('why', 'phone == "1"')])
    expect(form.moveField(['phone'], { parent: ['contact'], index: 0 })).toMatchObject({ ok: true })
    expect(form.document().logic!.rules).toEqual([shows('why', 'contact.phone == "1"')])
    // It could not be moved at all while a rule was about it.
    expect(form.moveField(['why'], { parent: ['contact'], index: 0 })).toMatchObject({ ok: true })
    expect(form.document().logic!.rules).toEqual([shows('contact.why', 'contact.phone == "1"')])
    // And out of the group: this one opened, and "why" was shown whatever was answered.
    form.moveField(['contact', 'phone'], { parent: [], index: 0 })
    expect(form.document().logic!.rules).toEqual([shows('contact.why', 'phone == "1"')])
  })

  test('into a list or out of one it cannot, since a list has an answer for each row: the move is refused, with the rule', () => {
    const reads = session([text('phone'), text('why'), list('items', text('what'))], undefined, [shows('why', 'phone == "1"')])
    const before = reads.document()
    expect(reads.moveField(['phone'], { parent: ['items'], index: 0 })).toMatchObject({
      ok: false,
      message: expect.stringMatching(/rule 1 .* each row/) as unknown,
    })
    expect(reads.document()).toBe(before)
    expect(reads.validTargets(['phone']).filter(({ parent }) => parent[0] === 'items')).toEqual([])

    const inRow = session([list('items', text('what'), text('note'))], undefined, [shows('items[].note', 'item.what == "1"')])
    expect(inRow.moveField(['items', 'what'], { parent: [], index: 0 })).toMatchObject({ ok: false })
    // One that no rule names goes.
    const free = session([text('phone'), text('why'), list('items', text('what'))], undefined, [shows('why', 'why == "1"')])
    expect(free.moveField(['phone'], { parent: ['items'], index: 0 })).toMatchObject({ ok: true })
  })

  test('within the row of a list the rules of the row follow', () => {
    const form = session([list('items', text('what'), text('note'), group('more', text('size')))], undefined, [shows('items[].note', 'item.what == "1"')])
    expect(form.moveField(['items', 'what'], { parent: ['items', 'more'], index: 0 })).toMatchObject({ ok: true })
    expect(form.document().logic!.rules).toEqual([shows('items[].note', 'item.more.what == "1"')])
  })
})
