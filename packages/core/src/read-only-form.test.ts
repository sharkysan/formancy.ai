import { describe, expect, test } from 'vitest'
import { ROW_ID } from '@formancy/spec'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import type { FormEngine, FormEngineOptions } from './engine-contract.js'
import { parsePath } from './path.js'

/**
 * A form opened read-only, `FormEngineOptions.readOnly` (0258): a stored record shown to somebody
 * who may look at it and not change it.
 *
 * Every field is read-only and no write a person or a host makes lands, and viewing writes nothing
 * either: what was stored is shown, a computed value among it, and nothing a form opening or a pass
 * would write — a computed value worked out again, a suggestion, a default, a list's first or
 * minimum rows, an answer a hiding clears — is written. The rules that decide what is drawn still
 * run over the stored answers. Each case below that says the editable engine does otherwise builds
 * that engine too, so the difference is the option's and not a form that never did it.
 */
const CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }

function formWith(fields: FieldDef[], rules: LogicRule[] = []): FormSchema {
  return { specVersion: '7', id: 'viewing', title: 'Viewing', model: { fields }, ...(rules.length === 0 ? {} : { logic: { rules } }) }
}

const order = formWith(
  [
    { key: 'name', type: 'text', required: true },
    { key: 'price', type: 'number' },
    { key: 'qty', type: 'number' },
    { key: 'total', type: 'number' },
    { key: 'visited', type: 'date' },
    { key: 'country', type: 'text', default: 'CH' },
    { key: 'lines', type: 'repeater', minItems: 2, fields: [{ key: 'note', type: 'text' }] },
  ],
  [
    { target: 'total', kind: 'computed', cel: 'price * qty' },
    { target: 'visited', kind: 'suggest', cel: 'string(today()).substring(0, 10)' },
  ],
)

/** A stored record: its row carries its id, as one the engine wrote does, so what is handed is what is stored. */
const record = { name: 'Ada', price: 4, qty: 3, lines: [{ [ROW_ID]: 'r1', note: 'first' }] }

function open(schema: FormSchema, options?: Partial<FormEngineOptions>): FormEngine {
  return createFormEngine({ schema, capabilities: CLOCK, ...options })
}

const viewer = (initialValue: unknown = record): FormEngine => open(order, { readOnly: true, initialValue })
/** Opened read-only with nothing handed in at all: `emptyViewer()` would take the default argument. */
const emptyViewer = (): FormEngine => open(order, { readOnly: true })
const valueAt = (engine: FormEngine, ...path: Array<string | number>): unknown => engine.getFieldSnapshot(path).value

describe('a form opened read-only', () => {
  // A field snapshotted as editable draws a live control over a record nobody may change: a host
  // that set `disabled` on every field by hand missed the ones inside a row or a layout.
  test('is read-only in every snapshot and every control it is drawn with', () => {
    const engine = viewer()

    expect(engine.readOnly).toBe(true)
    for (const wire of [...engine.fieldPaths(), ...engine.repeaterPaths()]) {
      const snapshot = engine.getFieldSnapshot(parsePath(wire))
      expect(snapshot.readOnly, wire).toBe(true)
    }
    // The editable engine draws `name` editable, so the case above is the option's.
    expect(open(order, { initialValue: record }).getFieldSnapshot(['name']).readOnly).toBe(false)
  })

  test('is not read-only unless it was asked to be', () => {
    // An engine read-only by default would take every form's submit away.
    expect(open(order).readOnly).toBe(false)
    expect(open(order, { readOnly: false }).readOnly).toBe(false)
  })

  // The flag fails closed. A host passing it from somewhere untyped — a query string's "1", a
  // stored setting — meant the record to be looked at; opened editable over `=== true`, the form
  // took answers and offered a submit over it.
  test('is read-only for any value that says so, not only `true`', () => {
    for (const flag of [1, 'yes', {}]) {
      expect(open(order, { readOnly: flag as unknown as boolean }).readOnly, JSON.stringify(flag)).toBe(true)
    }
  })

  // A server replays a submission to decide what is stored, and clears what a hiding clears (0013);
  // read-only, it would keep every hidden answer it was sent, and store them. Refused when built,
  // because a replay that quietly kept them would look like one that worked.
  test('refuses to be built for the server', () => {
    expect(() => open(order, { readOnly: true, mode: 'server' })).toThrow(
      'A form opened read-only cannot run on the server: a replay must clear what a hiding clears',
    )
  })

  // Read-only no longer means computed. A renderer rounding a number to its places for `readOnly`
  // rounded a person's stored 12.345 to 12.35 in a form opened read-only, where 0254 promises a
  // person's answer is never shown with a digit dropped. `computed` says which values a rule
  // writes, opened either way.
  test('says apart which fields a rule computes, of all the read-only ones', () => {
    for (const engine of [viewer(), open(order, { initialValue: record })]) {
      expect(engine.getFieldSnapshot(['price']).computed, String(engine.readOnly)).toBe(false)
      expect(engine.getFieldSnapshot(['total']).computed, String(engine.readOnly)).toBe(true)
    }
  })

  // `readOnly` is fixed when the engine is built. Assignable, `engine.readOnly = false` would make a
  // renderer draw a submit over an engine that still ignores every write. Held by the type checker:
  // the line below fails `pnpm typecheck` once the member is writable.
  test('says so through a member a host cannot assign', () => {
    const engine = viewer()

    // @ts-expect-error -- readOnly is fixed when the engine is built: assigning it is the mistake this case exists for
    const assign = (): void => void (engine.readOnly = false)

    expect(typeof assign).toBe('function')
    expect(engine.readOnly).toBe(true)
  })

  // A write that landed would change a record the person was only meant to look at, and a host
  // saving `value()` afterwards would store it.
  test('takes no write', () => {
    const engine = viewer()

    engine.setValue(['name'], 'Other')
    engine.setValue([], { name: 'Other' })

    expect(valueAt(engine, 'name')).toBe('Ada')
    // The editable engine takes it, so the case is the option's.
    const editable = open(order, { initialValue: record })
    editable.setValue(['name'], 'Other')
    expect(valueAt(editable, 'name')).toBe('Other')
  })

  // A row added or removed changes a record as surely as a typed value, and the renderers offer the
  // buttons by asking canAddRow and canRemoveRow.
  test('adds and removes no row, and says so', () => {
    const engine = viewer({ ...record, lines: [record.lines[0], { [ROW_ID]: 'r2', note: 'second' }, { [ROW_ID]: 'r3', note: 'third' }] })

    engine.addRow(['lines'])
    engine.removeRow(['lines'], 0)

    expect(engine.rowCount(['lines'])).toBe(3)
    expect(engine.canAddRow(['lines'])).toBe(false)
    expect(engine.canRemoveRow(['lines'])).toBe(false)
    // Three rows above a minimum of two: the editable engine offers both.
    const editable = open(order, { initialValue: { lines: [{ note: 'a' }, { note: 'b' }, { note: 'c' }] } })
    expect(editable.canAddRow(['lines'])).toBe(true)
    expect(editable.canRemoveRow(['lines'])).toBe(true)
  })

  // Moving a row to where it already is changes nothing in any engine, so the case moves one: a
  // reordered record is a changed record.
  test('moves no row', () => {
    const rows = { lines: [{ note: 'a' }, { note: 'b' }] }
    const engine = viewer(rows)

    engine.moveRow(['lines'], 0, 1)

    expect([0, 1].map((index) => valueAt(engine, 'lines', index, 'note'))).toEqual(['a', 'b'])
    const editable = open(order, { initialValue: rows })
    editable.moveRow(['lines'], 0, 1)
    expect([0, 1].map((index) => valueAt(editable, 'lines', index, 'note'))).toEqual(['b', 'a'])
  })

  // A computed value is part of the record: worked out again, it is what the rules make of the
  // answers today, not what was stored, and a record whose rule has changed since shows a value it
  // never held. One stored without it shows the field empty, the cost of showing the record (0258).
  test('shows a computed value as stored, not as the rules work it out now', () => {
    expect(valueAt(viewer({ ...record, total: 99 }), 'total')).toBe(99)
    expect(valueAt(viewer(), 'total')).toBeUndefined()
    // Editable, the rule works it out, so the stored value shown is the option's doing.
    expect(valueAt(open(order, { initialValue: { ...record, total: 99 } }), 'total')).toBe(12)
  })

  // Running no computed rule is not running no rule: a view that ran none drew every field, the
  // questions the stored answers ruled out among them, as though they had been asked and left empty.
  test('still decides what is drawn by the stored answers', () => {
    const hiding = formWith(
      [
        { key: 'kind', type: 'text' },
        { key: 'detail', type: 'text' },
      ],
      [{ target: 'detail', kind: 'visible', cel: "kind != 'none'" }],
    )

    expect(open(hiding, { readOnly: true, initialValue: { kind: 'none' } }).getFieldSnapshot(['detail']).visible).toBe(false)
    expect(open(hiding, { readOnly: true, initialValue: { kind: 'some' } }).getFieldSnapshot(['detail']).visible).toBe(true)
  })

  // A submit that could succeed would send a record nobody could have changed, and a host calling
  // it by habit would not learn it was wrong.
  test('offers no submit', () => {
    expect(() => viewer().submit()).toThrow('A read-only form offers no submit')
  })
})

describe('viewing a record writes nothing into it', () => {
  // The whole claim at once: what the engine holds is what it was handed and nothing else. A total
  // worked out, a suggestion filled, a list padded to its minimum or an answer cleared would each show
  // here, and a host saving `value()` after showing it would store them. `replay.test.ts` holds it
  // for every form its walks reach.
  test('holds what it was handed', () => {
    expect(viewer().value()).toEqual(record)
  })

  // Worked out again with the viewer's clock, a record stored on one day showed the day it was
  // opened as the day recorded, and an age as of that day: a saved view stored both.
  test('shows the day it was recorded and the age worked out then, not on the day it is viewed', () => {
    const visit = formWith(
      [
        { key: 'born', type: 'date' },
        { key: 'recordedOn', type: 'date' },
        { key: 'age', type: 'number' },
      ],
      [
        { target: 'recordedOn', kind: 'computed', cel: 'string(today()).substring(0, 10)' },
        { target: 'age', kind: 'computed', cel: 'int(string(today()).substring(0, 4)) - int(born.substring(0, 4))' },
      ],
    )
    const stored = { born: '1990-05-01', recordedOn: '2024-03-01', age: 34 }

    const engine = open(visit, { readOnly: true, initialValue: stored })
    expect([valueAt(engine, 'recordedOn'), valueAt(engine, 'age')]).toEqual(['2024-03-01', 34])
    expect(engine.value()).toEqual(stored)
    // Editable, on CLOCK's later day, the rules work both out again.
    const editable = open(visit, { initialValue: stored })
    expect([valueAt(editable, 'recordedOn'), valueAt(editable, 'age')]).toEqual(['2026-09-19', 36])
  })

  // The residual this accepts: a rule deciding what is drawn reads the viewer's clock, not the day
  // the record was stored, so a field a date shows is shown or not by the day it is viewed. It writes
  // nothing by it — the stored answer is held either way. Pinned so the documents saying so (B15,
  // §11.2) are held to what the engine does, and fail if it stops.
  test("decides what is drawn by the viewer's clock, and writes nothing by it", () => {
    const dated = formWith([{ key: 'note', type: 'text' }], [{ target: 'note', kind: 'visible', cel: "string(today()).substring(0, 10) < '2026-01-01'" }])
    const stored = { note: 'kept' }
    const on = (today: string): FormEngine => open(dated, { capabilities: { ...CLOCK, today: () => today }, readOnly: true, initialValue: stored })

    expect(on('2025-06-01').getFieldSnapshot(['note']).visible).toBe(true)
    expect(on('2026-09-19').getFieldSnapshot(['note']).visible).toBe(false)
    expect(on('2026-09-19').value()).toEqual(stored)
  })

  // A branch a rule hides keeps its stored answers in a view, and a computed rule run over them
  // wrote its value there: into the record, under a field nobody was shown.
  test('writes no computed value into a branch a rule hides', () => {
    const branch = formWith(
      [
        { key: 'kind', type: 'text' },
        {
          key: 'extra',
          type: 'group',
          fields: [
            { key: 'qty', type: 'number' },
            { key: 'fee', type: 'number' },
          ],
        },
      ],
      [
        { target: 'extra', kind: 'visible', cel: "kind == 'paid'" },
        { target: 'extra.fee', kind: 'computed', cel: 'extra.qty * 2.0' },
      ],
    )
    const stored = { kind: 'free', extra: { qty: 3 } }

    const engine = open(branch, { readOnly: true, initialValue: stored })
    expect(engine.getFieldSnapshot(['extra', 'fee']).visible).toBe(false)
    expect(engine.value()).toEqual(stored)
  })

  // A form handed a record suggests nothing into it (0249), so what this holds is the form opened
  // with nothing — no record stored yet, or a host passing `undefined` for one it could not find —
  // which would be a new form, and show today's date as though somebody had given it.
  test('fills no suggestion, even with nothing handed', () => {
    expect(valueAt(viewer(), 'visited')).toBeUndefined()
    expect(valueAt(emptyViewer(), 'visited')).toBeUndefined()
    // A new form, editable, is filled, so the empty field is the option's doing.
    expect(valueAt(open(order), 'visited')).toBe('2026-09-19')
  })

  // A default is where a new form starts (0197), and a read-only form is never new: opened with
  // nothing, it is an empty record, not one somebody started.
  test('fills no default, even with nothing handed', () => {
    expect(valueAt(emptyViewer(), 'country')).toBeUndefined()
    expect(valueAt(viewer(null), 'country')).toBeUndefined()
    expect(valueAt(open(order), 'country')).toBe('CH')
  })

  // A record with fewer rows than the list's minimum, padded to it, shows rows nobody stored.
  test('pads no list to its minimum', () => {
    expect(viewer().rowCount(['lines'])).toBe(1)
    expect(emptyViewer().rowCount(['lines'])).toBe(0)
    expect(open(order, { initialValue: record }).rowCount(['lines'])).toBe(2)
  })

  // A list a rule shows is given its first rows in an editable form (0248); in a viewed record they
  // would be rows nobody stored, under a heading saying they were.
  test('gives no first rows to a list a rule shows', () => {
    const shown = formWith(
      [
        { key: 'kind', type: 'text' },
        { key: 'parts', type: 'repeater', minItems: 1, fields: [{ key: 'part', type: 'text' }] },
      ],
      [{ target: 'parts', kind: 'visible', cel: "kind == 'many'" }],
    )

    expect(open(shown, { readOnly: true, initialValue: { kind: 'many' } }).rowCount(['parts'])).toBe(0)
    expect(open(shown, { initialValue: { kind: 'many' } }).rowCount(['parts'])).toBe(1)
  })

  // A rule hiding a field clears its answer in an editable form (A4); in a viewed record that would
  // show the stored answer missing, and a save would lose it.
  test('keeps the answer of a field a rule hides', () => {
    const hiding = formWith(
      [
        { key: 'kind', type: 'text' },
        { key: 'detail', type: 'text' },
      ],
      [{ target: 'detail', kind: 'visible', cel: "kind != 'none'" }],
    )
    const held = { kind: 'none', detail: 'kept' }

    const engine = open(hiding, { readOnly: true, initialValue: held })
    expect(engine.getFieldSnapshot(['detail']).visible).toBe(false)
    expect(valueAt(engine, 'detail')).toBe('kept')
    expect(valueAt(open(hiding, { initialValue: held }), 'detail')).toBeUndefined()
  })

  // Row ids are a row's identity, not an answer (0041): a row handed without one is given one, as
  // in every engine, so a renderer can key it. This is the one thing a read-only engine adds to a
  // well-formed record, pinned so that it stays the only one; a malformed row is a case below.
  // Minted past the ids the list holds, not numbered by position as a computed list's rows are
  // (0218): by position, the second row here would take the first's `r2`, and two rows drawn under
  // one key are drawn as one.
  test('gives a row handed without an id one past those it holds, and nothing else', () => {
    const engine = viewer({ lines: [{ [ROW_ID]: 'r2', note: 'first' }, { note: 'second' }] })

    expect(engine.value()).toEqual({
      lines: [
        { [ROW_ID]: 'r2', note: 'first' },
        { [ROW_ID]: 'r3', note: 'second' },
      ],
    })
  })

  // The edge of the claim above. A row a formancy engine writes is an object with a string id; one
  // that is not — `null`, a string, a number — or whose `_id` is not a string is no row a renderer can
  // key, and is replaced as the editable form replaces it: an object with a minted id, its other
  // members kept. Pinned so the documents saying so are held to it, and to the editable form.
  test('replaces a row it cannot read as a row, as the editable form does', () => {
    const handed = { lines: [null, 'x', 5, { [ROW_ID]: 7, note: 'kept' }] }

    expect(viewer(handed).value()).toEqual({
      lines: [{ [ROW_ID]: 'r1' }, { [ROW_ID]: 'r2' }, { [ROW_ID]: 'r3' }, { [ROW_ID]: 'r4', note: 'kept' }],
    })
    expect(viewer(handed).value()).toEqual(
      open(formWith([{ key: 'lines', type: 'repeater', fields: [{ key: 'note', type: 'text' }] }]), { initialValue: handed }).value(),
    )
  })

  // A list a computed rule writes numbers its rows by position, the same ids each time the rule runs
  // (0218). Read-only, no rule runs and the rows are the record's: numbered by position, the second
  // row here took the first's `r2`, two rows were drawn under one key, and the record held it twice.
  test('gives a row of a list a rule computes, handed without an id, one past those it holds', () => {
    const worked = formWith(
      [{ key: 'lines', type: 'repeater', fields: [{ key: 'note', type: 'text' }] }],
      [{ target: 'lines', kind: 'computed', cel: "[{'note': 'worked out'}]" }],
    )
    const engine = open(worked, { readOnly: true, initialValue: { lines: [{ [ROW_ID]: 'r2', note: 'first' }, { note: 'second' }] } })

    expect(engine.value()).toEqual({
      lines: [
        { [ROW_ID]: 'r2', note: 'first' },
        { [ROW_ID]: 'r3', note: 'second' },
      ],
    })
  })
})

describe('a form opened read-only shows no error and holds no page', () => {
  const paged = formWith([
    { key: 'one', type: 'page', fields: [{ key: 'name', type: 'text', required: true }] },
    { key: 'two', type: 'page', fields: [{ key: 'note', type: 'text' }] },
  ])

  // An error shown on a record the viewer cannot change is an instruction they cannot follow, and
  // reads as their mistake. Nothing is touched, and every renderer shows an error only on a touched
  // field, so none is drawn.
  test('touches nothing, so no error is drawn', () => {
    const engine = viewer({})

    engine.touch(['name'])
    engine.validate()

    const snapshot = engine.getFieldSnapshot(['name'])
    expect(snapshot.touched).toBe(false)
    expect(snapshot.props.control['aria-invalid']).toBeUndefined()
    expect(engine.visibleErrors()).toEqual([])
    // The editable engine draws it.
    const editable = open(order, { initialValue: {} })
    editable.touch(['name'])
    editable.validate()
    expect(editable.getFieldSnapshot(['name']).props.control['aria-invalid']).toBe(true)
  })

  // A host may still ask whether a stored record would pass: `validate()` answers as it does in
  // any engine, and marks nothing.
  test('still answers validate() for a host that asks', () => {
    expect(viewer({}).validate()).toEqual({ valid: false, errors: { name: ['required'], lines: ['minItems'] } })
  })

  // A wizard that judged the page it leaves would keep a viewer on the first page of a record
  // stored with a required answer missing, and the rest of it could not be read.
  test('leaves a page without judging it', async () => {
    const engine = open(paged, { readOnly: true, initialValue: {} })

    expect(await engine.wizard()!.next()).toBe(true)
    expect(engine.wizard()!.page()).toBe(1)
    expect(engine.getFieldSnapshot(['name']).touched).toBe(false)
    // The editable engine stops there, so the move is the option's.
    const editable = open(paged, { initialValue: {} })
    expect(await editable.wizard()!.next()).toBe(false)
  })
})
