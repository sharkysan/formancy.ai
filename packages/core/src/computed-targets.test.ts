import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'

/**
 * A field a `computed` rule writes holds what the rule wrote, and nothing else.
 *
 * The spec says nobody can type over a computed value. The engine overwrote one only when
 * the expression could be evaluated: while an input it reads was still empty the rule
 * wrote nothing (0054), so a value typed, set or sent into the field stood — on the
 * screen, and on the server, whose replay stored it as the computed value (0181).
 */
const FIXED_CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }

const schema: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'price', type: 'number' },
      { key: 'qty', type: 'number' },
      { key: 'total', type: 'number' },
      {
        key: 'items',
        type: 'repeater',
        fields: [
          { key: 'amount', type: 'number' },
          { key: 'lineTotal', type: 'number' },
        ],
      },
    ],
  },
  logic: {
    rules: [
      { target: 'total', kind: 'computed', cel: 'price * qty' },
      { target: 'items[].lineTotal', kind: 'computed', cel: 'item.amount * 2.0' },
    ],
  },
}

const build = (initialValue?: unknown, mode?: 'client' | 'server') =>
  createFormEngine({
    schema,
    capabilities: FIXED_CLOCK,
    ...(initialValue === undefined ? {} : { initialValue }),
    ...(mode === undefined ? {} : { mode }),
  })

describe('the snapshot says which fields a rule writes', () => {
  // One decision both renderers read. Each deriving it from the rules itself is two
  // implementations of one decision, and the day they disagree a person can type into a
  // total in one of them and not the other (0091).
  test('a computed field is read-only, and the fields it reads are not', () => {
    const engine = build()

    expect(engine.getFieldSnapshot(['total']).readOnly).toBe(true)
    expect(engine.getFieldSnapshot(['price']).readOnly).toBe(false)
  })

  // A row rule names the member once for every row, so a member of the third row is as
  // read-only as one of the first — and a row added later is born that way.
  test('and so is a computed member of every row, a row added later included', () => {
    const engine = build({ items: [{ amount: 1.0 }] })
    engine.addRow(['items'])

    expect(engine.getFieldSnapshot(['items', 0, 'lineTotal']).readOnly).toBe(true)
    expect(engine.getFieldSnapshot(['items', 1, 'lineTotal']).readOnly).toBe(true)
    expect(engine.getFieldSnapshot(['items', 1, 'amount']).readOnly).toBe(false)
  })
})

describe('a value set on a computed field does not take', () => {
  // The case that stood: `price * qty` cannot be evaluated while `qty` is empty, so the
  // rule wrote nothing and the typed 999 was the field's value until `qty` was answered.
  // Since 0251 the pass a write starts removes what its rule cannot work out, so this case and
  // the two after it hold what the field ends up with, and would pass if `setValue` let the 999
  // in; the last two hold the refusal itself.
  test('while the expression cannot be evaluated', () => {
    const engine = build()

    engine.setValue(['total'], 999)

    expect(engine.getFieldSnapshot(['total']).value).toBeUndefined()
  })

  // An input emptied leaves the rule nothing to work out, and the total empties with it rather
  // than standing at what it last was, which the replay never has (0251). A value set on the
  // field in that state must not take either, or the empty total would be the host's 999.
  test('once an input it reads is emptied, and the total has emptied with it', () => {
    const engine = build()
    engine.setValue(['price'], 2.0)
    engine.setValue(['qty'], 3.0)
    expect(engine.getFieldSnapshot(['total']).value).toBe(6)
    engine.setValue(['qty'], null)
    expect(engine.getFieldSnapshot(['total']).value).toBeUndefined()

    engine.setValue(['total'], 999)

    expect(engine.getFieldSnapshot(['total']).value).toBeUndefined()
  })

  test('in a row as well', () => {
    const engine = build({ items: [{}] })

    engine.setValue(['items', 0, 'lineTotal'], 999)

    expect(engine.getFieldSnapshot(['items', 0, 'lineTotal']).value).toBeUndefined()
  })

  // A set the pass then undoes is not a set refused: the field holds the 999 until the pass
  // runs, and every listener is told it first. A host saving on each change saves the 999, and
  // one drawing the field flashes it. Refused, nothing changes and nobody is woken.
  test('and wakes nobody, even where the rule can be worked out', () => {
    const engine = build({ price: 2.0, qty: 3.0 })
    const told: unknown[] = []
    let woken = 0
    engine.subscribeField(['total'], () => told.push(engine.getFieldSnapshot(['total']).value))
    engine.subscribe(() => woken++)

    engine.setValue(['total'], 999)

    expect([told, woken]).toEqual([[], 0])
    expect(engine.value()).toEqual({ price: 2, qty: 3, total: 6 })
  })

  // A host may write from a listener, and the engine tells its listeners what a pass changed
  // while the pass still runs; a write then starts no pass of its own. A 999 let in there is
  // undone by nothing and sent as the total, which the replay would not store.
  test('nor one made while a pass is telling what it changed, which no pass follows to undo', () => {
    const shown: FormSchema = {
      specVersion: '1',
      id: 'told',
      title: 'Told',
      model: {
        fields: [
          { key: 'qty', type: 'number' },
          { key: 'total', type: 'number' },
          { key: 'note', type: 'text' },
        ],
      },
      logic: {
        rules: [
          { target: 'total', kind: 'computed', cel: 'qty * 10.0' },
          { target: 'note', kind: 'visible', cel: 'qty == 3.0' },
        ],
      },
    }
    const engine = createFormEngine({ schema: shown, capabilities: FIXED_CLOCK, initialValue: { qty: 3 } })
    let armed = true
    engine.subscribeField(['note'], () => {
      if (!armed || engine.getFieldSnapshot(['note']).visible) return
      armed = false
      engine.setValue(['total'], 999)
    })

    engine.setValue(['qty'], null)

    expect(armed).toBe(false)
    expect(engine.value()).toEqual({ qty: null })
  })
})

describe('a value handed in for a computed field is not its value', () => {
  // The initial value is a draft being resumed, a host's prefill or — on the server — the
  // request body. A computed field's value in it was either recomputed, or kept as sent
  // when the expression could not be evaluated: a total nobody computed, stored as one.
  // Since 0251 the first pass writes or removes every computed value, so these cases hold what
  // is stored and no longer that a handed value is dropped before the pass: a rule reads it only
  // where the order lets a read come before the write, and *a total sent in the body is not
  // read* in `engine-logic.test.ts` holds the drop there.
  test('it is dropped, and the rule computes from the answers it reads', () => {
    expect(build({ total: 999 }).value()).toEqual({})
    expect(build({ price: 2.0, qty: 3.0, total: 999 }).value()).toEqual({ price: 2, qty: 3, total: 6 })
  })

  test('in every row', () => {
    const engine = build({ items: [{ lineTotal: 999 }, { amount: 1.0, lineTotal: 999 }] })

    expect(engine.getFieldSnapshot(['items', 0, 'lineTotal']).value).toBeUndefined()
    expect(engine.getFieldSnapshot(['items', 1, 'lineTotal']).value).toBe(2)
  })

  // The replay a submission goes through: what arrived for a computed field is not what is
  // stored, whether or not its expression can be evaluated (SAFETY-ANALYSIS A3).
  test('on the server, which stores no computed value it did not compute', async () => {
    const engine = build({ price: 2.0, total: 999 }, 'server')
    await engine.settle()

    expect(engine.submit().ok).toBe(true)
    expect(engine.value()).toEqual({ price: 2 })
  })
})

describe('a repeater a computed rule writes is the rule’s, row by row', () => {
  // A rule may compute a whole repeater's rows. The engine kept its value as it did a computed
  // field's, but asked nothing of what lies inside it: its rows' fields said they were not
  // read-only, a row could be added, removed or moved, and a value could be set in one. While
  // the expression could not be evaluated, the rule wrote nothing back, so a row a person added
  // and typed into stood in the browser — and the server, which drops what arrives for a
  // computed field, stored none of it (SAFETY-ANALYSIS A3).
  const rows: FormSchema = {
    specVersion: '1',
    id: 'lines',
    title: 'Lines',
    model: {
      fields: [
        { key: 'count', type: 'number' },
        { key: 'lines', type: 'repeater', fields: [{ key: 'name', type: 'text' }] },
      ],
    },
    logic: { rules: [{ target: 'lines', kind: 'computed', cel: "count > 1.0 ? [{'name': 'computed'}] : []" }] },
  }
  const written = () => createFormEngine({ schema: rows, capabilities: FIXED_CLOCK })

  test('each field in its rows is read-only', () => {
    const engine = written()
    engine.setValue(['count'], 2.0)

    expect(engine.getFieldSnapshot(['lines', 0, 'name']).readOnly).toBe(true)
  })

  // A renderer keys each row by its id, and the rows a rule wrote had none: drawing one threw,
  // `Row 0 of "lines" has no _id`, in both renderers. The same id each run, so a row is kept.
  test('its rows have ids, the same each time the rule runs', () => {
    const engine = written()
    engine.setValue(['count'], 2.0)
    const id = engine.rowId(['lines'], 0)

    engine.setValue(['count'], 3.0)

    expect(engine.rowId(['lines'], 0)).toBe(id)
    expect(engine.value()).toEqual({ count: 3, lines: [{ _id: id, name: 'computed' }] })
  })

  test('it offers no row to add or remove', () => {
    const engine = written()
    engine.setValue(['count'], 2.0)

    expect(engine.canAddRow(['lines'])).toBe(false)
    expect(engine.canRemoveRow(['lines'])).toBe(false)
  })

  // The case that stood: `count > 1.0` cannot be evaluated while `count` is empty.
  test('a row added and typed into does not take, while the expression cannot be evaluated', () => {
    const engine = written()

    engine.addRow(['lines'])
    engine.setValue(['lines', 0, 'name'], 'typed')

    expect(engine.value()).toEqual({})
  })

  // Kept, the rows the rule wrote while it could stood beside an emptied count, in the browser
  // only: the replay works out no rows from nothing and stores none (0251).
  test('and holds no row once its expression cannot be evaluated, after it could', () => {
    const engine = written()
    engine.setValue(['count'], 2.0)
    expect(engine.rowCount(['lines'])).toBe(1)

    engine.setValue(['count'], null)

    expect(engine.value()).toEqual({ count: null })
  })

  // A repeater's minimum is met by adding empty rows as the form opens (0184). For one a rule
  // writes, those rows were nobody's: the server's replay stored `[{}]` for a submission that
  // sent nothing, while the expression could not be evaluated.
  test('and none is added to meet its minimum, so the server stores no row the rule did not write', async () => {
    const least: FormSchema = {
      ...rows,
      model: {
        fields: rows.model.fields.map((field) => (field.key === 'lines' ? { ...field, minItems: 1 } : field)),
      },
    }
    const engine = createFormEngine({ schema: least, capabilities: FIXED_CLOCK, initialValue: {}, mode: 'server' })
    await engine.settle()

    expect(engine.value()).toEqual({})
  })

  test('nor once it can', () => {
    const engine = written()
    engine.setValue(['count'], 2.0)

    engine.setValue(['lines', 0, 'name'], 'typed')
    engine.addRow(['lines'])
    engine.moveRow(['lines'], 0, 0)
    engine.removeRow(['lines'], 0)

    expect(engine.getFieldSnapshot(['lines', 0, 'name']).value).toBe('computed')
    expect(engine.rowCount(['lines'])).toBe(1)
  })
})

/**
 * A computed rule that cannot be worked out holds nothing, so what a computed field holds is a
 * function of the answers it reads, in the browser as on the server's replay (0251).
 *
 * The replay drops every computed value it is handed and works each out again, so where a rule
 * cannot be worked out it stores nothing. The browser kept what the rule last wrote (0054, 0181),
 * and so, by every road that leaves a rule unable to evaluate after it had written, showed and
 * sent a value the server did not store, and judged the rules reading it by another value than
 * the server did (SAFETY-ANALYSIS A2, A3).
 */
describe('a computed rule that cannot be worked out holds nothing, as the replay does', () => {
  const formOf = (fields: FormSchema['model']['fields'], rules: NonNullable<FormSchema['logic']>['rules']): FormSchema => ({
    specVersion: '5',
    id: 'held',
    title: 'Held',
    model: { fields },
    logic: { rules },
  })
  const browserOf = (form: FormSchema) => createFormEngine({ schema: form, capabilities: FIXED_CLOCK })
  /** The server's replay of what a browser sends: a JSON body, in server mode. */
  const replayOf = (form: FormSchema, browser: ReturnType<typeof browserOf>) =>
    createFormEngine({ schema: form, capabilities: FIXED_CLOCK, mode: 'server', initialValue: JSON.parse(JSON.stringify(browser.value())) as unknown })

  test('a group typed into and then hidden: the fee read from it empties as the hiding clears it', () => {
    // An absent group reads as `{}`, so `g.code` cannot be evaluated once the hiding clears the
    // group. Kept, the fee was 60 in the browser and nothing on the replay.
    const form = formOf(
      [
        { key: 'show', type: 'checkbox' },
        { key: 'g', type: 'group', fields: [{ key: 'code', type: 'text' }] },
        { key: 'fee', type: 'number' },
      ],
      [
        { target: 'g', kind: 'visible', cel: 'show == true' },
        { target: 'fee', kind: 'computed', cel: "g.code == 'X123' ? 60.0 : 0.0" },
      ],
    )
    const browser = browserOf(form)
    browser.setValue(['show'], true)
    browser.setValue(['g', 'code'], 'X123')
    expect(browser.getFieldSnapshot(['fee']).value).toBe(60)

    browser.setValue(['show'], false)

    expect(browser.value()).toEqual({ show: false })
    expect(replayOf(form, browser).value()).toEqual({ show: false })
  })

  test('on the server, a body with an answer in a branch its rules hide stores nothing worked out from it', () => {
    // A body no browser sends: the replay's first pass works the fee out from `g.code`, then hides
    // and strips the group, and the pass run again over the stripped group cannot be evaluated.
    // Kept, the server stored a fee of 60 beside no answer it could have come from.
    const form = formOf(
      [
        { key: 'show', type: 'checkbox' },
        { key: 'g', type: 'group', fields: [{ key: 'code', type: 'text' }] },
        { key: 'fee', type: 'number' },
      ],
      [
        { target: 'g', kind: 'visible', cel: 'show == true' },
        { target: 'fee', kind: 'computed', cel: "g.code == 'X123' ? 60.0 : 0.0" },
      ],
    )
    const replay = createFormEngine({ schema: form, capabilities: FIXED_CLOCK, mode: 'server', initialValue: { show: false, g: { code: 'X123' } } })

    expect(replay.submission()).toEqual({ show: false })
  })

  test('a host writing a whole group carries a computed member in, and the pass removes it when it cannot be worked out', () => {
    // `setValue` on the group is the host's to make, and takes the member with it. Kept until the
    // rule could be evaluated, the host's 999 stood as the computed total, which the replay, starting
    // from a body with computed values dropped, never had.
    const form = formOf(
      [
        {
          key: 'g',
          type: 'group',
          fields: [
            { key: 'qty', type: 'number' },
            { key: 'total', type: 'number' },
          ],
        },
      ],
      [{ target: 'g.total', kind: 'computed', cel: 'g.qty * 2.0' }],
    )
    const browser = browserOf(form)

    browser.setValue(['g'], { qty: null, total: 999 })

    expect(browser.value()).toEqual({ g: { qty: null } })
    expect(replayOf(form, browser).value()).toEqual({ g: { qty: null } })
  })

  test('a result of the wrong shape after a good one removes the good one', () => {
    // A result the field cannot hold is not written (0189). Kept, `small` stood for a quantity it
    // no longer described, and the replay, which works it out from 3, stored nothing.
    const form = formOf(
      [
        { key: 'qty', type: 'number' },
        { key: 'size', type: 'text' },
      ],
      [{ target: 'size', kind: 'computed', cel: "qty > 2.0 ? dyn(qty) : 'small'" }],
    )
    const browser = browserOf(form)
    browser.setValue(['qty'], 1)
    expect(browser.getFieldSnapshot(['size']).value).toBe('small')

    browser.setValue(['qty'], 3)

    expect(browser.value()).toEqual({ qty: 3 })
    expect(replayOf(form, browser).value()).toEqual({ qty: 3 })
  })

  test('a row member emptied empties what is computed from it in that row, and in no other', () => {
    // The row branch of the pass: kept, the line total stood at 6 beside an emptied amount.
    const browser = build({ items: [{ amount: 1.0 }, { amount: 2.0 }] })
    browser.setValue(['items', 0, 'amount'], 3.0)
    expect(browser.getFieldSnapshot(['items', 0, 'lineTotal']).value).toBe(6)

    browser.setValue(['items', 0, 'amount'], null)

    expect(browser.getFieldSnapshot(['items', 0, 'lineTotal']).value).toBeUndefined()
    expect(browser.getFieldSnapshot(['items', 1, 'lineTotal']).value).toBe(4)
    expect(replayOf(schema, browser).value()).toEqual(browser.value())
  })

  test('a receipt required while the fee is above nothing is not required by a fee nobody can work out', () => {
    // The verdict, not only the value: kept at 30, the fee made the browser refuse a response
    // without a receipt that the replay, which works out no fee from an emptied quantity, accepted.
    const form = formOf(
      [
        { key: 'qty', type: 'number' },
        { key: 'fee', type: 'number' },
        { key: 'receipt', type: 'text' },
      ],
      [
        { target: 'fee', kind: 'computed', cel: 'qty * 10.0' },
        { target: 'receipt', kind: 'required', cel: 'fee > 0.0' },
      ],
    )
    const browser = browserOf(form)
    browser.setValue(['qty'], 3)
    expect(browser.submit().ok).toBe(false)

    browser.setValue(['qty'], null)

    expect(browser.getFieldSnapshot(['receipt']).required).toBe(false)
    expect(browser.submit().ok).toBe(true)
    expect(replayOf(form, browser).submit().ok).toBe(true)
  })

  test('a chain empties link by link in the one pass an answer starts', () => {
    // A later rule reads what an earlier one removed, as it reads what one wrote. Without that it
    // read the fee as the pass began, and the total stood at 35 beside an empty fee until some
    // other answer ran the rules again.
    const form = formOf(
      [
        { key: 'qty', type: 'number' },
        { key: 'fee', type: 'number' },
        { key: 'total', type: 'number' },
      ],
      [
        { target: 'fee', kind: 'computed', cel: 'qty * 10.0' },
        { target: 'total', kind: 'computed', cel: 'fee + 5.0' },
      ],
    )
    const browser = browserOf(form)
    browser.setValue(['qty'], 3)
    expect(browser.value()).toEqual({ qty: 3, fee: 30, total: 35 })

    browser.setValue(['qty'], null)

    expect(browser.value()).toEqual({ qty: null })
    expect(replayOf(form, browser).value()).toEqual({ qty: null })
  })
})
