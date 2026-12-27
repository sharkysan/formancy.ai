import { describe, expect, test } from 'vitest'
import { pathsReadThrough, rewriteReadsThrough } from './reads-through.js'

/*
 * A rule reads a list's column through the list: `items.exists(i, i.qty > 0.0)`, `items[0].qty`. `rewritePath` follows a path that is written out, and this one is not: the name `i`
 * stands for a row, and what stands in the brackets may be anything. Such a rule was left behind by a rename and by a move, in every release (0322).
 */

const rewritten = (source: string, from: string, to: string): string => {
  const outcome = rewriteReadsThrough(source, from, to)
  if (!outcome.ok) throw outcome.error
  return outcome.source
}

describe('a column read through its list, renamed', () => {
  test.each([
    ['items.exists(i, i.qty > 0.0)', 'items.exists(i, i.amount > 0.0)'],
    ['items.all(row, row.qty != null && row.qty > 0.0)', 'items.all(row, row.amount != null && row.amount > 0.0)'],
    ['items.exists_one(i, has(i.qty))', 'items.exists_one(i, has(i.amount))'],
    ['items.map(i, i.qty)[0] == 1.0', 'items.map(i, i.amount)[0] == 1.0'],
    ['items.map(i, i.qty > 1.0, i.qty * 2.0)', 'items.map(i, i.amount > 1.0, i.amount * 2.0)'],
    ['items[0].qty == 1.0', 'items[0].amount == 1.0'],
    ['items[size(items) - 1].qty == 1.0', 'items[size(items) - 1].amount == 1.0'],
    ['items[index - 1].qty', 'items[index - 1].amount'],
    // What is left of a list is still made of its rows.
    ['items.filter(i, i.ok).exists(j, j.qty > 0.0)', 'items.filter(i, i.ok).exists(j, j.amount > 0.0)'],
    ['items.filter(i, i.qty > 0.0)[ 0 ] . qty', 'items.filter(i, i.amount > 0.0)[ 0 ] . amount'],
    ['items.map(i, i).exists(j, j.qty > 0.0)', 'items.map(i, i).exists(j, j.amount > 0.0)'],
    ['(items + items).exists(i, i.qty > 0.0)', '(items + items).exists(i, i.amount > 0.0)'],
    ['(b ? items : []).exists(i, i.qty > 0.0)', '(b ? items : []).exists(i, i.amount > 0.0)'],
    ['dyn(items).exists(i, i.qty > 0.0)', 'dyn(items).exists(i, i.amount > 0.0)'],
    ['cel.bind(all, items, all.exists(i, i.qty > 0.0))', 'cel.bind(all, items, all.exists(i, i.amount > 0.0))'],
    ['cel.bind(first, items[0], first.qty > 0.0)', 'cel.bind(first, items[0], first.amount > 0.0)'],
    ['items.exists(i, others.exists(o, o.qty == i.qty))', 'items.exists(i, others.exists(o, o.qty == i.amount))'],
    // As somebody wrote it, brackets and spaces included.
    ['items.exists(i, i["qty"] > 0.0)', 'items.exists(i, i.amount > 0.0)'],
    ['items.exists(i, (i).qty>0.0)', 'items.exists(i, (i).amount>0.0)'],
  ])('%s', (source, expected) => {
    expect(rewritten(source, 'items[].qty', 'items[].amount')).toBe(expected)
  })

  test('leaves alone what only looks like it', () => {
    for (const source of [
      'others.exists(i, i.qty > 0.0)',
      'others[0].qty == 1.0',
      'items.exists(i, i.qty_max > 0.0)',
      'items.exists(i, i.name == "qty")',
      // The name of the row is taken again inside.
      'items.exists(i, others.exists(i, i.qty > 0.0))',
      'qty > 0.0',
      'size(items) > 0',
    ]) {
      expect(rewriteReadsThrough(source, 'items[].qty', 'items[].amount'), source).toEqual({ ok: true, source, changed: false })
    }
  })

  test('is found in a list inside a group', () => {
    expect(rewritten('order.items.exists(i, i.qty > 0.0)', 'order.items[].qty', 'order.items[].amount')).toBe('order.items.exists(i, i.amount > 0.0)')
    expect(rewritten('cel.bind(o, order, o.items[0].qty)', 'order.items[].qty', 'order.items[].amount')).toBe('cel.bind(o, order, o.items[0].amount)')
  })
})

describe('a column that goes into a group in its row, or out of one', () => {
  test('is read where it went', () => {
    expect(rewritten('items.exists(i, i.w > 0.0) && items[0].w > 1.0', 'items[].w', 'items[].dims.w')).toBe(
      'items.exists(i, i.dims.w > 0.0) && items[0].dims.w > 1.0',
    )
    expect(rewritten('items.exists(i, i.dims.w > 0.0) && items[0].dims["w"] > 1.0', 'items[].dims.w', 'items[].w')).toBe(
      'items.exists(i, i.w > 0.0) && items[0].w > 1.0',
    )
  })

  test('is refused where the group it leaves is what is read', () => {
    // `d` is the group, and what has left it cannot be read by it.
    const outcome = rewriteReadsThrough('items.map(i, i.dims).exists(d, d.w > 0.0)', 'items[].dims.w', 'items[].w')
    expect(outcome).toMatchObject({ ok: false, error: { code: 'rewrite_cannot_follow' } })
    // Within the group it can.
    expect(rewritten('items.map(i, i.dims).exists(d, d.w > 0.0)', 'items[].dims.w', 'items[].dims.width')).toBe('items.map(i, i.dims).exists(d, d.width > 0.0)')
  })
})

describe('an answer in a group, read through a name for the group', () => {
  test('is followed as well', () => {
    expect(rewritten('cel.bind(a, address, a.city == "Bern")', 'address.city', 'address.town')).toBe('cel.bind(a, address, a.town == "Bern")')
  })
})

describe('what cannot be told', () => {
  test('is refused, and not left behind without a word', () => {
    // Rows of either list, and rows out of a list of lists: whose `qty` it is cannot be said.
    for (const source of ['(b ? items : others).exists(i, i.qty > 0.0)', '[items, others].exists(l, l.exists(i, i.qty > 0.0))']) {
      expect(rewriteReadsThrough(source, 'items[].qty', 'items[].amount'), source).toMatchObject({ ok: false, error: { code: 'rewrite_cannot_follow' } })
    }
  })

  test('is no reason to refuse where the list is not read, or not by that name', () => {
    for (const source of ['(b ? these : others).exists(i, i.qty > 0.0)', '(b ? items : others).exists(i, i.name == "x")']) {
      expect(rewriteReadsThrough(source, 'items[].qty', 'items[].amount'), source).toEqual({ ok: true, source, changed: false })
    }
  })

  test('is said of an expression that cannot be read', () => {
    expect(rewriteReadsThrough('items.exists(', 'items[].qty', 'items[].amount').ok).toBe(false)
  })
})

describe('pathsReadThrough', () => {
  test('names what is read through a list as the model writes it', () => {
    expect(pathsReadThrough('items.exists(i, i.qty > 0.0 && i.dims.w > 0.0) && items[0].name == "x" && size(others) > 0')).toEqual([
      'items[].dims.w',
      'items[].name',
      'items[].qty',
    ])
    expect(pathsReadThrough('total > 0.0 && address.city == "x"')).toEqual([])
    expect(pathsReadThrough('items.exists(')).toEqual([])
  })
})

describe('a column that is named by a string', () => {
  const refused = (source: string, from = 'items[].qty', to = 'items[].amount'): void => {
    expect(rewriteReadsThrough(source, from, to), source).toMatchObject({ ok: false, error: { code: 'rewrite_cannot_follow' } })
  }

  test('is followed where it asks whether a row has it', () => {
    // `items.all(i, !("qty" in i) || i.qty > 0.0)` with the second half renamed alone is true of every row, so a rule that checks an answer took each.
    expect(rewritten('items.all(i, !("qty" in i) || i.qty > 0.0)', 'items[].qty', 'items[].amount')).toBe('items.all(i, !("amount" in i) || i.amount > 0.0)')
    expect(rewritten("'qty' in items[0]", 'items[].qty', 'items[].amount')).toBe('"amount" in items[0]')
    expect(rewritten('"city" in address', 'address.city', 'address.town')).toBe('"town" in address')
    expect(rewritten('"qty" in item', 'item.qty', 'item.amount')).toBe('"amount" in item')
  })

  test('and refused where it goes somewhere else, or where the name is worked out', () => {
    refused('items.exists(i, "qty" in i)', 'items[].qty', 'items[].dims.qty')
    for (const source of [
      'items.exists(i, i["q" + "ty"] == 1.0)',
      'items[0][b ? "qty" : "name"] == 1.0',
      'items[0].exists(k, k == "qty")',
      'items.exists(i, i.exists(k, k == "qty"))',
    ])
      refused(source)
    refused('address[which] == "x"', 'address.city', 'address.town')
    // And where it is worked out what it is in: `which` may be the group the column is in.
    refused('items.exists(i, i[which].qty > 0.0)', 'items[].dims.qty', 'items[].dims.amount')
    refused('order[which][0].qty == 1.0', 'order.items[].qty', 'order.items[].amount')
    // The number of a row is worked out too, and is of the list and not of a row.
    expect(rewritten('order.items[which].qty == 1.0', 'order.items[].qty', 'order.items[].amount')).toBe('order.items[which].amount == 1.0')
  })

  test('and is a word like any other elsewhere', () => {
    for (const source of ['"qty" in tags', 'items.exists(i, i.tags.exists(t, t == "qty"))', 'items[index - 1].name == "qty"', '"qty" in others[0]']) {
      expect(rewriteReadsThrough(source, 'items[].qty', 'items[].amount'), source).toEqual({ ok: true, source, changed: false })
    }
  })
})

describe('an answer reached by an expression', () => {
  test.each([
    ['dyn(item).qty == 1.0', 'item.qty', 'item.amount', 'dyn(item).amount == 1.0'],
    ['[item][0].qty == 1.0', 'item.qty', 'item.amount', '[item][0].amount == 1.0'],
    ['(b ? item : item).qty == 1.0', 'item.qty', 'item.amount', '(b ? item : item).amount == 1.0'],
    ['dyn(address).city == "x"', 'address.city', 'address.town', 'dyn(address).town == "x"'],
    ['[address].map(a, a)[0].city == "x"', 'address.city', 'address.town', '[address].map(a, a)[0].town == "x"'],
    ['(b ? items[0] : null).qty == 1.0', 'items[].qty', 'items[].amount', '(b ? items[0] : null).amount == 1.0'],
  ])('%s', (source, from, to, expected) => {
    expect(rewritten(source, from, to)).toBe(expected)
  })

  test('is not looked for in what the expression made itself', () => {
    const source = 'items.map(i, {"qty": i.sku}).exists(r, r.qty == "x")'
    expect(rewriteReadsThrough(source, 'items[].qty', 'items[].amount')).toEqual({ ok: true, source, changed: false })
    // But what was put into it is of the list again.
    expect(rewritten('{"r": items[0]}.r.qty == 1.0', 'items[].qty', 'items[].amount')).toBe('{"r": items[0]}.r.amount == 1.0')
    expect(rewriteReadsThrough('(b ? items[0] : {"qty": 1.0}).qty == 1.0', 'items[].qty', 'items[].amount')).toMatchObject({ ok: false })
    // Also where the name it is put there by, or taken from there by, is worked out.
    for (const map of ['{"r": items[0]}[which]', '{which: items[0]}.r', '{which: items[0]}[which]', '{1: items[0]}[1]']) {
      expect(rewritten(`${map}.qty == 1.0`, 'items[].qty', 'items[].amount'), map).toBe(`${map}.amount == 1.0`)
    }
    expect(rewriteReadsThrough('{"r": items[0], "s": others[0]}[which].qty == 1.0', 'items[].qty', 'items[].amount')).toMatchObject({ ok: false })
  })

  test('through a name is never spliced from where the name was given', () => {
    // The part between the two was cut out, and what was left still parsed.
    const outcome = rewriteReadsThrough('cel.bind(d, items[0].dims, d.width > 1.0)', 'items[].dims.width', 'items[].width')
    expect(outcome).toMatchObject({ ok: false, error: { code: 'rewrite_cannot_follow' } })
    expect(rewriteReadsThrough('dyn(items[0].dims).width > 1.0', 'items[].dims.width', 'items[].width')).toMatchObject({ ok: false })
  })
})
