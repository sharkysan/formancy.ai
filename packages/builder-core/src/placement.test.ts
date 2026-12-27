import { describe, expect, test } from 'vitest'
import type { FieldDef, LayoutNode } from '@formancy/spec'
import { createBuilderSession, duplicateField, insertBlock } from './index.js'
import type { BuilderSession } from './index.js'

/**
 * Where a new question goes on a form that has an arrangement (0319).
 *
 * A form with an arrangement draws what is in it and nothing else. A question that was added in the list was collected and never asked: it stood
 * in the list, the form did not change, and what it was missing from was said in another tab.
 */
const text = (key: string): FieldDef => ({ key, type: 'text', label: key })
const place = (path: string): LayoutNode => ({ kind: 'field', path })
const row = (...paths: string[]): LayoutNode => ({ kind: 'row', children: paths.map(place) })
const section = (label: string, ...children: LayoutNode[]): LayoutNode => ({ kind: 'section', label, children })

const session = (fields: FieldDef[], ...layouts: LayoutNode[][]): BuilderSession =>
  createBuilderSession({
    specVersion: '7',
    id: 'form',
    title: 'Form',
    model: { fields },
    layouts: layouts.map((nodes, at) => ({ name: at === 0 ? 'web' : 'print', nodes })),
  })

/** The arrangement as nested names: a field by its path, a container as a list with its kind first. */
const shape = (nodes: readonly LayoutNode[]): unknown[] =>
  nodes.map((node) => (node.kind === 'field' ? node.path : [node.kind, ...shape((node as { children: LayoutNode[] }).children)]))
const web = (of: BuilderSession): unknown[] => shape(of.document().layouts![0]!.nodes)

describe('a question that is added is on the form as well', () => {
  test('after the one it follows in the list, in that one’s section', () => {
    const form = session([text('name'), text('email'), text('note')], [section('You', place('name'), place('email')), section('More', place('note'))])
    expect(form.insertField({ parent: [], index: 2 }, text('phone')).ok).toBe(true)
    expect(web(form)).toEqual([
      ['section', 'name', 'email', 'phone'],
      ['section', 'note'],
    ])
  })

  test('and on a line of its own where that one shares a row: nobody asked for a third beside two', () => {
    const form = session([text('first'), text('last')], [section('You', row('first', 'last'))])
    form.insertField({ parent: [], index: 1 }, text('middle'))
    expect(web(form)).toEqual([['section', ['row', 'first', 'last'], 'middle']])
  })

  test('and under a table, whose cells it would push one along', () => {
    const form = session(
      [text('from'), text('to'), text('name'), text('mail')],
      [{ kind: 'table', columns: 2, children: ['from', 'to', 'name', 'mail'].map(place) }],
    )
    form.insertField({ parent: [], index: 1 }, text('phone'))
    expect(web(form)).toEqual([['table', 'from', 'to', 'name', 'mail'], 'phone'])
  })

  test('before the one that follows it, where none that is on the form comes first', () => {
    const form = session([text('name')], [section('You', place('name'))])
    form.insertField({ parent: [], index: 0 }, text('title'))
    expect(web(form)).toEqual([['section', 'title', 'name']])
  })

  test('past one the arrangement leaves out, and at the end where it has none of them', () => {
    const form = session([text('name'), text('secret')], [place('name')])
    form.insertField({ parent: [], index: 2 }, text('phone'))
    expect(web(form)).toEqual(['name', 'phone'])

    const empty = session([text('name')], [])
    empty.insertField({ parent: [], index: 1 }, text('phone'))
    expect(web(empty)).toEqual(['phone'])
  })

  test('in every arrangement the form has, and in one edit, which undo takes back whole', () => {
    const form = session([text('name')], [place('name')], [section('Print', place('name'))])
    const before = form.document()
    form.insertField({ parent: [], index: 1 }, text('phone'))
    expect(form.document().layouts!.map(({ nodes }) => shape(nodes))).toEqual([['name', 'phone'], [['section', 'name', 'phone']]])
    form.undo()
    expect(form.document()).toEqual(before)
  })

  test('on the page it is on: beside a question of another page it would be asked with those', () => {
    const page = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'page', label: key, fields })
    const form = session([page('one', text('name')), page('two')], [section('You', place('name'))])
    form.insertField({ parent: ['two'], index: 0 }, text('phone'))
    expect(web(form)).toEqual([['section', 'name'], 'phone'])
  })

  test('a page that comes with questions by each of them, since a page has no place of its own', () => {
    // It was no place the arrangement could name, so without this none of a page that is added whole, a copy or a block, was on the form.
    const page = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'page', label: key, fields })
    const form = session([page('one', text('name'))], [section('You', place('name'))])
    expect(form.insertField({ parent: [], index: 1 }, page('two', text('phone'), text('note'))).ok).toBe(true)
    expect(web(form)).toEqual([['section', 'name'], 'phone', 'note'])
  })

  test('a group whole, and a question in a group by the group: on the form with it, or beside the others of it', () => {
    const group = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'group', label: key, fields })
    const whole = session([text('name'), group('address', text('street'))], [place('name'), place('address')])
    whole.insertField({ parent: ['address'], index: 1 }, text('town'))
    expect(web(whole)).toEqual(['name', 'address'])
    whole.insertField({ parent: [], index: 2 }, group('billing', text('iban')))
    expect(web(whole)).toEqual(['name', 'address', 'billing'])

    const apart = session([text('name'), group('address', text('street'))], [place('address.street'), place('name')])
    apart.insertField({ parent: ['address'], index: 1 }, text('town'))
    expect(web(apart)).toEqual(['address.street', 'address.town', 'name'])
  })

  test('not one in a list’s row, which the list arranges, and none where the form has no arrangement', () => {
    const list: FieldDef = { key: 'items', type: 'repeater', label: 'Items', fields: [text('what')] }
    const form = session([list], [place('items')])
    expect(form.insertField({ parent: ['items'], index: 1 }, text('price')).ok).toBe(true)
    expect(web(form)).toEqual(['items'])

    const plain = createBuilderSession({ specVersion: '1', id: 'a', title: 'A', model: { fields: [text('name')] } })
    plain.insertField({ parent: [], index: 1 }, text('phone'))
    expect(plain.document().layouts).toBeUndefined()
  })

  test('and so are a copy and a block, which come the same way', () => {
    const form = session([text('name'), text('note')], [section('You', place('name')), place('note')])
    expect(duplicateField(form, ['name']).ok).toBe(true)
    const copied = form.document().model.fields[1]!.key
    expect(web(form)).toEqual([['section', 'name', copied], 'note'])
    insertBlock(form, { parent: [], index: 3 }, { id: 'b', name: 'Phone', field: text('phone'), root: 'phone', rules: [] })
    expect(web(form)).toEqual([['section', 'name', copied], 'note', 'phone'])
  })
})
