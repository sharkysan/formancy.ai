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

  test('a field written twice over is named once', () => {
    // Named once per write rather than once per field, a check would be asked twice about one answer.
    expect(relatedWires(nodes, new Set(['stay', 'stay.board']))).toEqual(['stay', 'stay.board'])
  })
})
