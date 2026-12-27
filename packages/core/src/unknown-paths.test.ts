import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import { unknownReferences } from './unknown-paths.js'

/**
 * Rules that read a path no field provides.
 *
 * The builder keeps rules and fields in step: renaming a field or unwrapping a
 * group rewrites every rule that names it
 * ([0093](../../../docs/decisions/0093-a-rule-follows-the-path-it-reads.md)). A
 * document written by hand, generated, or edited by a script has no such help.
 *
 * Measured, the gap is narrower than it reads: an unknown **root** is already
 * refused at publish, because the engine compiles each rule against the fields
 * that exist. What gets through is `address.nope` and `item.nope`, since a
 * member of a `map` is `dyn` — and those publish, then evaluate as nothing for
 * the life of an immutable version. This function answers the whole question
 * anyway, root included, because a caller that is not the publish path wants
 * the whole answer.
 *
 * **This reports; it does not refuse.** Tightening what `validateSchema`
 * accepts would make documents that are valid today invalid tomorrow, and what
 * a reader accepts is the version contract — frozen. So the finding travels as
 * a warning on a *successful* publish.
 *
 * It is a model question rather than a type question, which is why it is not
 * folded into `expressionProblems`. CEL's checker catches an unknown **root**
 * and nothing deeper: measured, `address.nope` and `item.nope` both type-check,
 * because a member of a `map` is `dyn`. Comparing what a rule reads against
 * what the model defines catches all three.
 */
const schema = (rules: unknown[]): FormSchema =>
  ({
    specVersion: '2',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        { key: 'note', type: 'text', label: 'Note' },
        {
          key: 'address',
          type: 'group',
          label: 'Address',
          fields: [{ key: 'city', type: 'text', label: 'City' }],
        },
        {
          key: 'items',
          type: 'repeater',
          label: 'Items',
          fields: [
            { key: 'qty', type: 'number', label: 'Quantity' },
            { key: 'total', type: 'number', label: 'Total' },
          ],
        },
      ],
    },
    logic: { rules },
  }) as unknown as FormSchema

const pathsOf = (rules: unknown[]): string[][] => unknownReferences(schema(rules)).map((found) => [...found.paths])

describe('a rule that reads a path no field provides', () => {
  test('is reported when the root does not exist', () => {
    // The case the builder used to create: `postcode` was renamed and the rule
    // kept reading the old name.
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'postcode == "8000"' }])).toEqual([['postcode']])
  })

  test('and when a member of a group does not exist, which CEL cannot see', () => {
    /*
     * Measured: `address.nope` type-checks, because `address` is declared `map`
     * and a member of a map is `dyn`. So the checker is not the oracle here —
     * the model is. This is the case `unwrapField` and `renameField` touch most
     * often, since a grouped path is where the data path and the tree path
     * differ.
     */
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'address.nope == "Zug"' }])).toEqual([['address.nope']])
  })

  test('and when a member of a repeater row does not exist', () => {
    // `item` is the row variable, so `item.nope` means `items[].nope`. Also
    // `dyn` to the checker, also absent from the model.
    expect(pathsOf([{ target: 'items[].total', kind: 'computed', cel: 'item.nope * 2.0' }])).toEqual([['items[].nope']])
  })

  test('says nothing about a rule that reads only what exists', () => {
    /*
     * The half that decides whether this is usable. A warning channel that
     * cries wolf is a warning channel people turn off, so every shape the
     * demos and the documentation actually use has to come back clean:
     * a group member, a row variable, the row index, a capability function,
     * `has()`, and a comprehension's own binding.
     */
    expect(
      pathsOf([
        { target: 'note', kind: 'visible', cel: 'address.city == "Zug"' },
        { target: 'items[].total', kind: 'computed', cel: 'item.qty * 2.0' },
        { target: 'address.city', kind: 'required', cel: 'note != ""' },
        { target: 'items[].qty', kind: 'validate', cel: 'index >= 0', code: 'bad' },
        { target: 'note', kind: 'disabled', cel: 'has(address.city)' },
      ]),
    ).toEqual([])
  })

  test('and nothing about a comprehension variable, which is not a field', () => {
    // `x` is bound by the macro. Reporting it would invent a field nobody wrote
    // — and `referencedPaths` already knows this, which is why this reuses it
    // rather than walking the source.
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'items.all(x, x.qty > 0.0)' }])).toEqual([])
  })

  test('and nothing about a check, which carries no expression at all', () => {
    expect(pathsOf([{ target: 'note', kind: 'check', check: 'known-note' }])).toEqual([])
  })

  test('and nothing about an expression that does not parse', () => {
    // That is the engine's business and already fatal at publish. Reporting it
    // here too, in different words, helps nobody.
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'postcode ==' }])).toEqual([])
  })

  test('reports a row path as the model writes it, not as the rule does', () => {
    // So the message names something the author can find in their document.
    // `item.nope` is not a path anybody could search for; `items[].nope` is.
    const found = unknownReferences(schema([{ target: 'items[].total', kind: 'computed', cel: 'item.nope * 2.0' }]))

    expect(found[0]?.message).toContain('items[].nope')
    expect(found[0]?.target).toBe('items[].total')
  })

  test('names every missing path in one rule, not the first', () => {
    // A rule repaired halfway is a rule still broken, and a report that stops
    // at the first path invites exactly that.
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'postcode == "8000" && nope != true' }])).toEqual([['nope', 'postcode']])
  })

  test('treats a literal row index as the row, since the model has no row numbers', () => {
    // `items[0].qty` is a real thing to write and reads the same field as
    // `items[].qty`. Reporting it would be a false alarm on valid logic.
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'items[0].qty > 0.0' }])).toEqual([])
  })

  test('reads `item` outside a row as the engine binds it: the field of that name, where there is one', () => {
    // This check resolved `item` by a copy of its own and reported it outside a row whatever the
    // model said, though a form with no row rule may key a field `item` and the engine reads it.
    // It resolves a read with `inModel` now, as the computed order and the temporal checks do.
    const keyed = {
      specVersion: '2',
      id: 'stock',
      title: 'Stock',
      model: {
        fields: [
          { key: 'item', type: 'text', label: 'Item' },
          { key: 'note', type: 'text', label: 'Note' },
        ],
      },
      logic: { rules: [{ target: 'note', kind: 'visible', cel: 'item == "bolt"' }] },
    } as unknown as FormSchema

    expect(unknownReferences(keyed)).toEqual([])
    expect(pathsOf([{ target: 'note', kind: 'visible', cel: 'item == "bolt"' }])).toEqual([['item']])
  })
})

describe('a column that is read through its list', () => {
  const pathsOf = (cel: string, target = 'note'): (readonly string[])[] =>
    unknownReferences(schema([{ target, kind: 'visible', cel }])).map(({ paths }) => paths)

  test('is reported where the list has none of that name, whichever way it is read', () => {
    // It was reported for a row by its number and for no other: a rule left behind, or written with a typing error, was published without a word (0322).
    expect(pathsOf('items.exists(i, i.nope > 0.0)')).toEqual([['items[].nope']])
    expect(pathsOf('items[size(items) - 1].nope > 0.0')).toEqual([['items[].nope']])
    expect(pathsOf('items.filter(i, i.qty > 0.0).all(j, j.nope == j.gone)')).toEqual([['items[].gone', 'items[].nope']])
    expect(pathsOf('items.exists(o, o.nope > item.qty)', 'items[].total')).toEqual([['items[].nope']])
  })

  test('and once, where it is read both ways', () => {
    expect(pathsOf('items[0].nope > 0.0 || items.exists(i, i.nope > 0.0)')).toEqual([['items[].nope']])
  })

  test('is reported by a group the row does not have, which is what an unwrapped one leaves', () => {
    expect(pathsOf('items.exists(i, i.size.width > 1.0)')).toEqual([['items[].size.width']])
    expect(pathsOf('items.exists(i, "nope" in i)')).toEqual([['items[].nope']])
  })

  test('is not reported of a whole row, its id or a part of an answer, by whichever way it is read', () => {
    // A rule against two rows that are the same was told that it does nothing, which is untrue.
    const rows = schema([{ target: 'items[].total', kind: 'validate', cel: 'items.exists(o, o._id != item._id && o.qty == item.qty)' }])
    expect(unknownReferences(rows)).toEqual([])
    for (const cel of [
      'items[0] != null',
      'items[0]._id == "r1"',
      'files[0].size > 100.0',
      'files.exists(f, f.size > 100.0)',
      'grid.line == "a"',
      '"red" in colours',
      '"x" in files',
    ]) {
      const document = schema([{ target: 'note', kind: 'visible', cel }])
      document.model.fields.push(
        { key: 'files', type: 'file', label: 'Files' },
        { key: 'colours', type: 'selectboxes', label: 'Colours', options: [{ value: 'red', label: 'Red' }] },
        { key: 'grid', type: 'matrix', label: 'Grid', rows: [{ value: 'line', label: 'Line' }], options: [{ value: 'a', label: 'A' }] },
      )
      expect(unknownReferences(document), cel).toEqual([])
    }
    expect(pathsOf('note.gone == "x"'), 'a text has no parts').toEqual([['note.gone']])
    // Nor are they in a number, and neither are there elements.
    expect(pathsOf('items[0].qty[0] != null')).toEqual([['items[].qty[]']])
    for (const type of ['richtext', 'hidden'] as const) {
      const document = schema([{ target: 'note', kind: 'visible', cel: 'body.nope == "x"' }])
      document.model.fields.push({ key: 'body', type, label: 'Body' })
      expect(
        unknownReferences(document).map(({ paths }) => paths),
        type,
      ).toEqual([['body.nope']])
    }
  })

  test('and not where it is there, where it is the id of a row, or where what is gone through is no list of rows', () => {
    // What is in a list of files or of ticks is no field of the form, and what it has is not the model's to say.
    for (const cel of [
      'items.exists(i, i.qty > 0.0)',
      'items.exists(i, i._id == "r1")',
      'note.split(",").exists(n, n == "x")',
      '[{"a": 1}].exists(e, e.a == 1)',
    ]) {
      expect(pathsOf(cel), cel).toEqual([])
    }
  })
})

describe('what such a rule does once it is published', () => {
  // The guide, the safety analysis and record 0093 said that a field it was to show is never shown again. It is the other way round, and somebody who
  // builds a risk assessment on that sentence looks for the wrong failure (0319).
  const seen = (kind: 'visible' | 'required', cel: string, target = 'why') => {
    const engine = createFormEngine({
      schema: {
        specVersion: '7',
        id: 'form',
        title: 'Form',
        model: {
          fields: [
            { key: 'why', type: 'text', label: 'Why' },
            { key: 'address', type: 'group', label: 'Address', fields: [{ key: 'town', type: 'text', label: 'Town' }] },
            {
              key: 'items',
              type: 'repeater',
              label: 'Items',
              fields: [
                { key: 'what', type: 'text', label: 'What' },
                { key: 'note', type: 'text', label: 'Note' },
              ],
            },
          ],
        },
        logic: { rules: [{ kind, target, cel }] },
      },
      initialValue: { address: { town: 'Bern' }, items: [{ what: 'Tea' }] },
      capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 },
    })
    engine.validate()
    const { visible, required } = engine.getFieldSnapshot(target === 'why' ? ['why'] : ['items', 0, 'note'])
    return { visible, required }
  }

  test.each([
    ['a group', 'address.gone == "Bern"', 'address.town == "Chur"', 'address.town == "Bern"', 'why'],
    ['a row', 'item.gone == "Tea"', 'item.what == "Rum"', 'item.what == "Tea"', 'items[].note'],
  ])('one that reads what %s does not have does nothing: it hides nothing and requires nothing', (_, gone, no, yes, target) => {
    expect(seen('visible', gone, target).visible).toBe(true)
    expect(seen('required', gone, target).required).toBe(false)
    // Beside one that reads what is there, so that "always shown" is not how this test asks.
    expect(seen('visible', no, target).visible).toBe(false)
    expect(seen('required', yes, target).required).toBe(true)
  })

  test('but one that only asks whether it is there is told that it is not', () => {
    expect(seen('visible', 'has(address.gone)').visible).toBe(false)
    expect(seen('required', '!has(address.gone)').required).toBe(true)
  })
})
