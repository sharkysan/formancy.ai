import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'

const schema: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'customer', type: 'text', required: true },
      {
        key: 'items',
        type: 'repeater',
        fields: [
          { key: 'name', type: 'text', required: true },
          { key: 'qty', type: 'number' },
        ],
      },
    ],
  },
}

describe('repeater rows', () => {
  test('instantiates template fields once per existing row', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { items: [{ name: 'a' }, { name: 'b' }] },
    })

    expect(engine.fieldPaths()).toContain('items[0].name')
    expect(engine.fieldPaths()).toContain('items[1].qty')
    expect(engine.fieldPaths()).not.toContain('items[2].name')
  })

  test('a repeater with no rows contributes no field paths', () => {
    const engine = createFormEngine({ schema })
    expect(engine.fieldPaths().filter((p) => p.startsWith('items['))).toEqual([])
  })

  test('rowCount reports the current number of rows', () => {
    const engine = createFormEngine({ schema, initialValue: { items: [{}, {}, {}] } })
    expect(engine.rowCount(['items'])).toBe(3)
  })

  test('addRow appends an empty row whose fields immediately exist', () => {
    const engine = createFormEngine({ schema })

    engine.addRow(['items'])

    expect(engine.rowCount(['items'])).toBe(1)
    expect(engine.fieldPaths()).toContain('items[0].name')
    expect(engine.getFieldSnapshot(['items', 0, 'name']).value).toBeUndefined()
  })

  test('removeRow deletes exactly that row and reindexes the rest', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { items: [{ name: 'a' }, { name: 'b' }] },
    })

    engine.removeRow(['items'], 0)

    expect(engine.rowCount(['items'])).toBe(1)
    expect(engine.getFieldSnapshot(['items', 0, 'name']).value).toBe('b')
  })

  test('validates template rules per row, at the row path', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { customer: 'ACME', items: [{ name: 'filled' }, { qty: 2 }] },
    })

    const report = engine.validate()

    expect(report.errors['items[1].name']).toEqual(['required'])
    expect(report.errors['items[0].name']).toBeUndefined()
  })

  test('row field snapshots carry per-row ids', () => {
    const engine = createFormEngine({ schema, initialValue: { items: [{}] } })

    const ids = engine.getFieldSnapshot(['items', 0, 'name']).ids
    expect(ids.control).toContain('items[0].name')
  })

  test('row fields inherit the repeater page for wizard scoping', () => {
    const paged: FormSchema = {
      ...schema,
      model: {
        fields: [
          { key: 'first', type: 'page', fields: [{ key: 'customer', type: 'text' }] },
          { key: 'second', type: 'page', fields: [schema.model.fields[1]!] },
        ],
      },
    }
    const engine = createFormEngine({ schema: paged, initialValue: { items: [{}] } })

    expect(engine.pageOf(['items', 0, 'name'])).toBe(1)
    expect(engine.pageOf(['items'])).toBe(1)
  })

  test('addRow on a non-repeater path throws', () => {
    const engine = createFormEngine({ schema })
    expect(() => engine.addRow(['customer'])).toThrow()
  })
})

describe('repeater subscriptions', () => {
  test('a subscriber on the repeater path itself is woken by row changes', () => {
    const engine = createFormEngine({ schema, initialValue: { items: [{ name: 'a' }] } })
    let woken = 0
    engine.subscribeField(['items'], () => woken++)

    engine.addRow(['items'])
    expect(woken).toBe(1)

    engine.removeRow(['items'], 0)
    expect(woken).toBe(2)
  })

  test('a subscriber on the repeater path is woken by a write inside a row', () => {
    const engine = createFormEngine({ schema, initialValue: { items: [{ name: 'a' }] } })
    let woken = 0
    engine.subscribeField(['items'], () => woken++)

    engine.setValue(['items', 0, 'name'], 'b')

    expect(woken).toBe(1)
  })

  test('a subscriber on the repeater path stays quiet for unrelated writes', () => {
    const engine = createFormEngine({ schema, initialValue: { items: [{ name: 'a' }] } })
    let woken = 0
    engine.subscribeField(['items'], () => woken++)

    engine.setValue(['customer'], 'ACME')

    expect(woken).toBe(0)
  })
})

describe('repeaterPaths', () => {
  test('names every repeater wire, so renderers can give rows their own chrome', () => {
    const engine = createFormEngine({ schema })
    expect(engine.repeaterPaths()).toEqual(['items'])
  })
})

describe('repeaters accessor', () => {
  test('exposes each repeater with its definition, for renderer chrome', () => {
    const engine = createFormEngine({ schema })
    const repeaters = engine.repeaters()

    expect(repeaters).toHaveLength(1)
    expect(repeaters[0]!.wire).toBe('items')
    expect(repeaters[0]!.def.type).toBe('repeater')
  })
})

describe('minItems', () => {
  const seeded: FormSchema = {
    specVersion: '1',
    id: 'crm',
    title: 'CRM',
    model: {
      fields: [
        {
          key: 'contacts',
          type: 'repeater',
          minItems: 2,
          fields: [{ key: 'name', type: 'text' }],
        },
      ],
    },
  }

  test('the engine opens with the minimum number of rows', () => {
    const engine = createFormEngine({ schema: seeded })

    expect(engine.rowCount(['contacts'])).toBe(2)
    expect(engine.fieldPaths()).toContain('contacts[1].name')
  })

  test('seeding tops up a short initial value rather than replacing it', () => {
    const engine = createFormEngine({
      schema: seeded,
      initialValue: { contacts: [{ name: 'Ada' }] },
    })

    expect(engine.rowCount(['contacts'])).toBe(2)
    expect(engine.getFieldSnapshot(['contacts', 0, 'name']).value).toBe('Ada')
  })

  test('an initial value above the minimum is left alone', () => {
    const engine = createFormEngine({
      schema: seeded,
      initialValue: { contacts: [{}, {}, {}] },
    })

    expect(engine.rowCount(['contacts'])).toBe(3)
  })

  test('seeding is idempotent — building twice yields the same shape', () => {
    const once = createFormEngine({ schema: seeded }).value()
    const twice = createFormEngine({ schema: seeded, initialValue: once }).value()

    expect(twice).toEqual(once)
  })

  test('a repeater without minItems still opens empty', () => {
    const engine = createFormEngine({ schema })
    expect(engine.rowCount(['items'])).toBe(0)
  })
})

/**
 * A list is topped up to its minimum once the first pass has said which lists a `visible` rule
 * hides, and a hidden one when it is shown (0248). Topped up before any rule had run, a hidden
 * list's rows were read by the rules of that first pass, which decided by rows the person never had.
 */
describe('a list a rule hides as the form opens is given its first rows when it is shown', () => {
  /** Rules read the clock only through what is handed in; these read none of it. */
  const capabilities = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }
  const kids = {
    specVersion: '5',
    id: 'kids',
    title: 'Kids',
    model: {
      fields: [
        { key: 'hasKids', type: 'checkbox' },
        { key: 'kids', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
        { key: 'reason', type: 'text', required: true },
      ],
    },
    logic: {
      rules: [
        { target: 'kids', kind: 'visible', cel: 'hasKids == true' },
        { target: 'reason', kind: 'visible', cel: 'size(kids) == 0' },
      ],
    },
  } as FormSchema

  test('the replay of what the browser sends accepts it, and stores the answer the rows it added hid', () => {
    // The replay topped the hidden list up, so its first pass hid the reason by a row nobody added
    // and cleared it, and the next one showed it again, empty: every response saying there are no
    // children was refused for want of the reason it gave.
    const engine = createFormEngine({ schema: kids, capabilities })
    engine.setValue(['hasKids'], false)
    engine.setValue(['reason'], 'none')
    expect(engine.submit().ok).toBe(true)

    const replay = createFormEngine({ schema: kids, initialValue: JSON.parse(JSON.stringify(engine.value())) as unknown, mode: 'server', capabilities })

    expect(replay.submit().ok).toBe(true)
    expect(replay.submission()).toEqual({ hasKids: false, reason: 'none' })
  })

  test('a draft of it opens with the answer it was saved with', () => {
    // The same first pass in the browser: the draft opened with the reason cleared.
    const engine = createFormEngine({ schema: kids, initialValue: { hasKids: false, reason: 'none' }, capabilities })

    expect(engine.value()).toEqual({ hasKids: false, reason: 'none' })
    expect(engine.getFieldSnapshot(['reason']).visible).toBe(true)
  })

  test('control: the list is given its first rows when it is shown', () => {
    // Topped up nowhere, a list a rule shows would open below its minimum.
    const engine = createFormEngine({ schema: kids, initialValue: { hasKids: false, reason: 'none' }, capabilities })
    expect(engine.rowCount(['kids'])).toBe(0)

    engine.setValue(['hasKids'], true)

    expect(engine.rowCount(['kids'])).toBe(1)
  })

  test('control: one on a page the answers walk past is given its rows, there when the page is walked into', () => {
    // Only a `visible` rule holds a list back (0246 keeps a skipped page's first rows). Held back by
    // a skip as well, once a computed field written at opening walks past the page, the list would be
    // topped up neither then nor when the page is walked into, and meet the person below its minimum.
    const paged = {
      specVersion: '5',
      id: 'paged',
      title: 'Paged',
      model: {
        fields: [
          {
            key: 'first',
            type: 'page',
            fields: [
              { key: 'charged', type: 'checkbox' },
              { key: 'stamp', type: 'number' },
            ],
          },
          { key: 'second', type: 'page', fields: [{ key: 'fees', type: 'repeater', minItems: 1, fields: [{ key: 'amount', type: 'number' }] }] },
        ],
      },
      logic: {
        rules: [
          { target: 'stamp', kind: 'computed', cel: '1.0' },
          { target: 'second', kind: 'skip', cel: 'charged != true' },
        ],
      },
    } as FormSchema
    const engine = createFormEngine({ schema: paged, capabilities })
    expect(engine.rowCount(['fees'])).toBe(1)

    engine.setValue(['charged'], true)

    expect(engine.rowCount(['fees'])).toBe(1)
  })

  test('a list shown but handed over short is read with its rows, and what its rows show keeps its answer', () => {
    // Topped up only after a pass that clears what it hides, a short list would hide the school by
    // the rows it did not have yet, clear the answer, and show it again empty: the replay would refuse
    // what it accepts, and a prefill open without the school it names.
    const school = {
      specVersion: '5',
      id: 'school',
      title: 'School',
      model: {
        fields: [
          { key: 'kids', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
          { key: 'school', type: 'text', required: true },
        ],
      },
      logic: { rules: [{ target: 'school', kind: 'visible', cel: 'size(kids) > 0' }] },
    } as FormSchema
    const replay = createFormEngine({ schema: school, initialValue: { school: 'Bern' }, mode: 'server', capabilities })
    const prefilled = createFormEngine({ schema: school, initialValue: { school: 'Bern' }, capabilities })

    expect(replay.submit().ok).toBe(true)
    expect(replay.getFieldSnapshot(['school']).value).toBe('Bern')
    expect(prefilled.getFieldSnapshot(['school'])).toMatchObject({ visible: true, value: 'Bern' })
  })

  test('a field its rows show is not cleared and filled again as the form opens, so nothing is checked', async () => {
    // Read short before a top-up, the list would hide the address and clear its default, and the
    // top-up show it again and write the default back: a write that asks the deployment's check at
    // open, about an answer nobody gave.
    const asked: unknown[] = []
    const checked = {
      specVersion: '5',
      id: 'checked',
      title: 'Checked',
      model: {
        fields: [
          { key: 'kids', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
          { key: 'email', type: 'text', default: 'a@b.ch' },
        ],
      },
      logic: {
        rules: [
          { target: 'email', kind: 'visible', cel: 'size(kids) > 0' },
          { target: 'email', kind: 'check', check: 'not-taken', code: 'taken', runsOn: 'both' },
        ],
      },
    } as FormSchema
    const engine = createFormEngine({
      schema: checked,
      capabilities,
      checks: {
        'not-taken': async ({ value }) => {
          asked.push(value)
          return undefined
        },
      },
    })
    await engine.settle()

    expect(engine.getFieldSnapshot(['email'])).toMatchObject({ visible: true, value: 'a@b.ch' })
    expect(asked).toEqual([])
  })

  test('an answer the form hides as it opens decides no list, and what it hid keeps its answer', () => {
    // The children's list, topped up before the rules ran, hid the reason and cleared it, though the
    // answer that shows the list is to a question hidden as the form opens: the replay refused the
    // response for want of the reason. Were clears held back while the form settles, that answer
    // would decide the list instead. With a list whose hiding keeps its rows, a new form kept a row
    // nobody was shown.
    const chained = (clearOnHide: boolean) =>
      ({
        specVersion: '5',
        id: 'chained',
        title: 'Chained',
        model: {
          fields: [
            { key: 'adult', type: 'checkbox' },
            { key: 'hasKids', type: 'checkbox', default: true },
            { key: 'kids', type: 'repeater', minItems: 1, clearOnHide, fields: [{ key: 'name', type: 'text', default: 'Kim' }] },
            { key: 'reason', type: 'text', required: true },
          ],
        },
        logic: {
          rules: [
            { target: 'hasKids', kind: 'visible', cel: 'adult == true' },
            { target: 'kids', kind: 'visible', cel: 'hasKids == true' },
            { target: 'reason', kind: 'visible', cel: 'size(kids) == 0' },
          ],
        },
      }) as FormSchema
    const replay = createFormEngine({ schema: chained(true), initialValue: { hasKids: true, reason: 'none' }, mode: 'server', capabilities })

    expect(replay.submit().ok).toBe(true)
    expect(replay.submission()).toEqual({ reason: 'none' })
    expect(createFormEngine({ schema: chained(false), capabilities }).value()).toEqual({})
  })

  test('a computed field in a group the form hides as it opens is not checked', async () => {
    // Were clears held back while the form settles, the value computed into the hidden group would
    // ask the deployment's check about an answer nobody gave.
    const asked: unknown[] = []
    const grouped = {
      specVersion: '5',
      id: 'grouped',
      title: 'Grouped',
      model: {
        fields: [
          { key: 'show', type: 'checkbox' },
          { key: 'g', type: 'group', fields: [{ key: 'code', type: 'text' }] },
        ],
      },
      logic: {
        rules: [
          { target: 'g', kind: 'visible', cel: 'show == true' },
          { target: 'g.code', kind: 'computed', cel: "'X1'" },
          { target: 'g.code', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' },
        ],
      },
    } as FormSchema
    const engine = createFormEngine({
      schema: grouped,
      capabilities,
      checks: {
        known: async ({ value }) => {
          asked.push(value)
          return undefined
        },
      },
    })
    await engine.settle()

    expect(asked).toEqual([])
  })

  test('one shown while its page is walked past has its rows when the page is walked into', () => {
    // Nothing tops a list up as its page is walked into, and the list shown while its page was
    // skipped was not topped up either: it met the person below its minimum and refused the form,
    // whether its hiding cleared it or kept it.
    for (const clearOnHide of [true, false]) {
      const paged = {
        specVersion: '5',
        id: 'paged',
        title: 'Paged',
        model: {
          fields: [
            {
              key: 'first',
              type: 'page',
              fields: [
                { key: 'charged', type: 'checkbox' },
                { key: 'hasFees', type: 'checkbox' },
              ],
            },
            { key: 'second', type: 'page', fields: [{ key: 'fees', type: 'repeater', minItems: 1, clearOnHide, fields: [{ key: 'amount', type: 'number' }] }] },
          ],
        },
        logic: {
          rules: [
            { target: 'fees', kind: 'visible', cel: 'hasFees == true' },
            { target: 'second', kind: 'skip', cel: 'charged != true' },
          ],
        },
      } as FormSchema
      const engine = createFormEngine({ schema: paged, capabilities })
      engine.setValue(['hasFees'], true)

      engine.setValue(['charged'], true)

      expect([clearOnHide, engine.rowCount(['fees']), engine.submit().ok]).toEqual([clearOnHide, 1, true])
    }
  })

  test('a rule reads every shown list with its first rows as the form opens', () => {
    // Read before its top-up, the list would be empty, so every fee would count as paid and the
    // receipt be asked for; over the row the top-up writes, the same rule errs. Topped up one at a
    // time, the lists are read by a pass between, the fees before theirs. A computed rule that errs
    // kept what it had, and the browser asked for a receipt the server's replay never shows; since
    // 0251 it holds nothing, which hides the receipt again either way, so the receipt alone no
    // longer tells a late top-up apart. A suggestion that errs still keeps what it wrote (0249):
    // read over no rows, it kept "all paid" over a fee nobody has paid.
    const fees = {
      specVersion: '7',
      id: 'fees',
      title: 'Fees',
      model: {
        fields: [
          { key: 'members', type: 'repeater', minItems: 1, fields: [{ key: 'n', type: 'text' }] },
          { key: 'fees', type: 'repeater', minItems: 1, fields: [{ key: 'amount', type: 'number' }] },
          { key: 'allPaid', type: 'checkbox' },
          { key: 'receipt', type: 'text', required: true },
          { key: 'note', type: 'text' },
        ],
      },
      logic: {
        rules: [
          { target: 'allPaid', kind: 'computed', cel: 'fees.all(f, f.amount > 0.0)' },
          { target: 'receipt', kind: 'visible', cel: 'allPaid == true' },
          { target: 'note', kind: 'suggest', cel: "fees.all(f, f.amount > 0.0) ? 'all paid' : 'unpaid'" },
        ],
      },
    } as FormSchema
    const engine = createFormEngine({ schema: fees, capabilities })

    expect(engine.getFieldSnapshot(['receipt']).visible).toBe(false)
    expect(engine.submit().ok).toBe(true)
    expect(engine.value()).not.toHaveProperty('note')
  })

  test('an answer shown by a list that another list shows keeps what it was handed', () => {
    // Topped up one at a time, the children's list was topped up while the members, still empty, hid
    // it, and shown once they were it was read empty, which hid the school and cleared it, after the
    // answers were given back: the replay refused the school it was sent, and a prefill lost it.
    const chain = {
      specVersion: '5',
      id: 'chain',
      title: 'Chain',
      model: {
        fields: [
          { key: 'kids', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
          { key: 'members', type: 'repeater', minItems: 1, fields: [{ key: 'n', type: 'text' }] },
          { key: 'school', type: 'text', required: true },
        ],
      },
      logic: {
        rules: [
          { target: 'kids', kind: 'visible', cel: 'size(members) > 0' },
          { target: 'school', kind: 'visible', cel: 'size(kids) > 0' },
        ],
      },
    } as FormSchema
    const replay = createFormEngine({ schema: chain, initialValue: { school: 'Bern' }, mode: 'server', capabilities })
    const prefilled = createFormEngine({ schema: chain, initialValue: { school: 'Bern' }, capabilities })

    expect(replay.submit().ok).toBe(true)
    expect(prefilled.getFieldSnapshot(['school'])).toMatchObject({ visible: true, value: 'Bern' })
  })

  test('a value computed as the form opens and cleared by a hiding is not given back', () => {
    // Given back what the store held when it was cleared, a computed field took a value its own rule
    // wrote over the rows a hidden list was topped up with, and kept it when the rule, over the list
    // as it was handed, could not compute: the receipt it decides was asked for, and the server
    // stored a value its rules never compute. Only a rule writes a computed value (0181).
    const stale = {
      specVersion: '5',
      id: 'stale',
      title: 'Stale',
      model: {
        fields: [
          { key: 'hasB', type: 'checkbox' },
          { key: 'b', type: 'repeater', minItems: 1, clearOnHide: false, fields: [{ key: 'x', type: 'text' }] },
          { key: 'y', type: 'number' },
          { key: 'c', type: 'number' },
          { key: 'receipt', type: 'text', required: true },
        ],
      },
      logic: {
        rules: [
          { target: 'b', kind: 'visible', cel: 'hasB == true' },
          { target: 'c', kind: 'computed', cel: 'size(b) > 0 ? 1.0 : y * 2.0' },
          { target: 'c', kind: 'visible', cel: 'size(b) == 0' },
          { target: 'receipt', kind: 'visible', cel: 'c == 1.0' },
        ],
      },
    } as FormSchema
    const replay = createFormEngine({ schema: stale, initialValue: {}, mode: 'server', capabilities })

    expect(replay.getFieldSnapshot(['c']).value).toBeUndefined()
    expect(replay.getFieldSnapshot(['receipt']).visible).toBe(false)
  })

  test('a list another list shows as the form opens keeps the rows it was handed', () => {
    // Read before its top-up, the first list would hide the second, which loses its rows to the
    // hiding; shown again, it would be topped up with an empty row, and the replay store that, not Kim.
    const listed = {
      specVersion: '5',
      id: 'listed',
      title: 'Listed',
      model: {
        fields: [
          { key: 'members', type: 'repeater', minItems: 1, fields: [{ key: 'n', type: 'text' }] },
          { key: 'kids', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
        ],
      },
      logic: { rules: [{ target: 'kids', kind: 'visible', cel: 'size(members) > 0' }] },
    } as FormSchema
    const replay = createFormEngine({ schema: listed, initialValue: { kids: [{ name: 'Kim' }] }, mode: 'server', capabilities })

    expect(replay.getFieldSnapshot(['kids', 0, 'name']).value).toBe('Kim')
    expect(replay.rowCount(['kids'])).toBe(1)
  })

  test('a list shown once a hidden list gives its rows up keeps the rows it was handed', () => {
    // The hidden list, read with the row it was topped up with, hides the second, whose hiding clears
    // its rows. Topped up as it is shown again while the value settles, or shown again only after its
    // rows are given back, it would hold an empty row instead, and the replay refuse the name sent.
    const pair = {
      specVersion: '5',
      id: 'pair',
      title: 'Pair',
      model: {
        fields: [
          { key: 'hasB', type: 'checkbox' },
          { key: 'b', type: 'repeater', minItems: 1, clearOnHide: false, fields: [{ key: 'x', type: 'text' }] },
          { key: 'a', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text', required: true }] },
        ],
      },
      logic: {
        rules: [
          { target: 'b', kind: 'visible', cel: 'hasB == true' },
          { target: 'a', kind: 'visible', cel: 'size(b) == 0' },
        ],
      },
    } as FormSchema
    const engine = createFormEngine({ schema: pair, capabilities })
    engine.setValue(['a', 0, 'name'], 'Ann')
    expect(engine.submit().ok).toBe(true)

    const replay = createFormEngine({ schema: pair, initialValue: JSON.parse(JSON.stringify(engine.value())) as unknown, mode: 'server', capabilities })

    expect(replay.submit().ok).toBe(true)
    expect(replay.submission()).toEqual(engine.submission())
  })

  test('a list the opening hides and then shows, as a hidden list gives its rows up, opens with its first rows', () => {
    // Topped up nowhere while a value handed over first settles, so that a list it clears can be
    // given back what it held, a list that settling shows was left below its minimum.
    const shown = {
      specVersion: '5',
      id: 'shown',
      title: 'Shown',
      model: {
        fields: [
          { key: 'hasC', type: 'checkbox' },
          { key: 'c', type: 'repeater', minItems: 1, clearOnHide: false, fields: [{ key: 'x', type: 'text' }] },
          { key: 'b', type: 'repeater', minItems: 1, clearOnHide: false, fields: [{ key: 'y', type: 'text' }] },
        ],
      },
      logic: {
        rules: [
          { target: 'c', kind: 'visible', cel: 'hasC == true' },
          { target: 'b', kind: 'visible', cel: 'size(c) == 0' },
        ],
      },
    } as FormSchema
    const draft = createFormEngine({ schema: shown, initialValue: {}, capabilities })

    expect(draft.getFieldSnapshot(['b']).visible).toBe(true)
    expect(draft.rowCount(['b'])).toBe(1)
  })

  test('one whose hiding keeps its answers holds no rows nobody saw while it is hidden', () => {
    // Its hiding keeps what it holds, so the rows given to it before the rules ran were kept with
    // it, and stored, though nobody was shown them.
    const kept = {
      ...kids,
      model: {
        fields: [
          { key: 'hasKids', type: 'checkbox' },
          { key: 'kids', type: 'repeater', minItems: 1, clearOnHide: false, fields: [{ key: 'name', type: 'text', default: 'Kim' }] },
        ],
      },
      logic: { rules: [{ target: 'kids', kind: 'visible', cel: 'hasKids == true' }] },
    } as FormSchema
    const engine = createFormEngine({ schema: kept, capabilities })

    expect(engine.value()).toEqual({})

    engine.setValue(['hasKids'], true)

    expect(engine.getFieldSnapshot(['kids', 0, 'name']).value).toBe('Kim')
  })
})

/**
 * A row needs an identity that is not its position, because its position is not
 * stable: removing row 0 renumbers every row after it. Renderers keyed by index
 * therefore move focus to the wrong control and animate the wrong element, and
 * — the reason this belongs in the DATA rather than in a renderer — a stored
 * submission has no way to say which row an answer belonged to.
 *
 * See docs/decisions/0041-repeater-row-identity.md.
 */
describe('row identity', () => {
  const ids = (engine: ReturnType<typeof createFormEngine>): unknown[] =>
    (engine.value() as { items?: Array<{ _id?: unknown }> }).items?.map((row) => row._id) ?? []

  test('a new row is born with an id', () => {
    const engine = createFormEngine({ schema })
    engine.addRow(['items'])

    expect(engine.rowId(['items'], 0)).toMatch(/^r\d+$/)
    expect(ids(engine)).toEqual([engine.rowId(['items'], 0)])
  })

  test('ids are distinct within a repeater', () => {
    const engine = createFormEngine({ schema })
    engine.addRow(['items'])
    engine.addRow(['items'])
    engine.addRow(['items'])

    expect(new Set(ids(engine)).size).toBe(3)
  })

  test('removing a row does not renumber the rows after it', () => {
    const engine = createFormEngine({ schema })
    engine.addRow(['items'])
    engine.addRow(['items'])
    engine.addRow(['items'])
    const [, second, third] = ids(engine)

    engine.removeRow(['items'], 0)

    // The whole point: the surviving rows keep the identity they had, even
    // though both have moved down one position.
    expect(ids(engine)).toEqual([second, third])
    expect(engine.rowId(['items'], 0)).toBe(second)
  })

  test('a removed row never has its id reissued', () => {
    const engine = createFormEngine({ schema })
    engine.addRow(['items'])
    const first = engine.rowId(['items'], 0)
    engine.removeRow(['items'], 0)
    engine.addRow(['items'])

    // Reusing it would make a new row indistinguishable from a deleted one in
    // any log, export or audit trail that recorded the first.
    expect(engine.rowId(['items'], 0)).not.toBe(first)
  })

  test('rows seeded to satisfy minItems get ids too', () => {
    const seeded = createFormEngine({
      schema: {
        ...schema,
        model: {
          fields: [
            { key: 'customer', type: 'text' },
            {
              key: 'items',
              type: 'repeater',
              minItems: 2,
              fields: [{ key: 'name', type: 'text' }],
            },
          ],
        },
      },
    })

    expect(ids(seeded)).toHaveLength(2)
    expect(new Set(ids(seeded)).size).toBe(2)
  })

  test('rows that arrive without an id are given one, so old data is not stranded', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { items: [{ name: 'a' }, { name: 'b' }] },
    })

    expect(new Set(ids(engine)).size).toBe(2)
  })

  test('an id that arrives with the data is kept, because something may reference it', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { items: [{ _id: 'r7', name: 'a' }] },
    })
    engine.addRow(['items'])

    expect(engine.rowId(['items'], 0)).toBe('r7')
    // And the next id must clear the one already in the data rather than
    // starting from scratch and colliding with it.
    expect(engine.rowId(['items'], 1)).not.toBe('r7')
  })

  test('_id is not a field, so it is neither validated nor rendered', () => {
    const engine = createFormEngine({ schema })
    engine.addRow(['items'])

    expect(engine.fieldPaths()).not.toContain('items[0]._id')
    expect(engine.validate().errors).not.toHaveProperty('items[0]._id')
    // The row's own field still validates, so the row is not being skipped.
    expect(Object.keys(engine.validate().errors)).toContain('items[0].name')
  })
})
