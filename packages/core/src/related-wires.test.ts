import { describe, expect, test } from 'vitest'
import { relatedWires } from './related-wires.js'

describe('relatedWires', () => {
  const nodes = [{ wire: 'stay' }, { wire: 'stay.board' }, { wire: 'items' }, { wire: 'items[0].qty' }, { wire: 'stayed' }, { wire: 'itemsTotal' }]

  test('a write is related to the field written, everything under it and everything above it', () => {
    // A write to a group changes what each member holds, and a write to a member changes what the
    // group holds: a field that heard of neither would keep a value, an error or a check that no
    // longer applies.
    expect(relatedWires(nodes, new Set(['stay']))).toEqual(['stay', 'stay.board'])
    expect(relatedWires(nodes, new Set(['stay.board']))).toEqual(['stay', 'stay.board'])
    expect(relatedWires(nodes, new Set(['items[0].qty']))).toEqual(['items', 'items[0].qty'])
  })

  test('a field whose name only begins like the one written is not related', () => {
    // Compared as text without the separator, a write to `stay` would reach `stayed`, and one to
    // `items` would reach `itemsTotal`, invalidating answers nobody touched.
    expect(relatedWires(nodes, new Set(['stay', 'items']))).toEqual(['stay', 'stay.board', 'items', 'items[0].qty'])
  })

  test('a write to the whole form, whose wire is empty, is related to every field', () => {
    // `setValue([], …)` writes the root, whose wire is `''`: matched like any other wire, it was
    // related to nothing, so no field heard of a value loaded whole and each kept its old snapshot.
    expect(relatedWires(nodes, new Set(['']))).toEqual(nodes.map(({ wire }) => wire))
  })

  test('a write in one row reaches the list and that row, and not the row whose number begins alike', () => {
    // Looked up by cutting the wire at each separator: cut anywhere else, `rows[1]` would reach `rows[10]`, and a list of ten rows
    // would draw two of them again for every key pressed in one.
    const rows = ['rows', 'rows[0].a', 'rows[1].a', 'rows[1].b', 'rows[10].a'].map((wire) => ({ wire }))
    expect(relatedWires(rows, new Set(['rows[1]']))).toEqual(['rows', 'rows[1].a', 'rows[1].b'])
    expect(relatedWires(rows, new Set(['rows[1].a']))).toEqual(['rows', 'rows[1].a'])
    expect(relatedWires(rows, new Set(['nowhere']))).toEqual([])
  })

  test('a field written twice over is named once', () => {
    // Named once per write rather than once per field, a check would be asked twice about one answer.
    expect(relatedWires(nodes, new Set(['stay', 'stay.board']))).toEqual(['stay', 'stay.board'])
  })
})
