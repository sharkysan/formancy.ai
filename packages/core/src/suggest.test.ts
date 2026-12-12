import { describe, expect, test } from 'vitest'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import type { FormEngine, FormEngineOptions } from './engine-contract.js'
import { GraphCycleError } from './graph.js'

/**
 * A field a `suggest` rule fills holds what the rule writes until a person answers it (0249).
 *
 * Unlike a `computed` field, it is the person's to type over, and from the first write to it the
 * rule leaves it alone. Only a new form is filled: anything handed in — a draft, a prefill, the
 * server's replay of what the browser sent — is somebody's, filled by no suggestion, which is what
 * keeps the replay judging what the browser judged.
 */
const FIXED_CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }

function formWith(fields: FieldDef[], rules: LogicRule[]): FormSchema {
  return { specVersion: '7', id: 'suggest', title: 'Suggest', model: { fields }, logic: { rules } }
}

function engineFor(schema: FormSchema, options?: Partial<FormEngineOptions>): FormEngine {
  return createFormEngine({ schema, capabilities: FIXED_CLOCK, ...options })
}

/** The server's replay of what a browser engine sends: a JSON body, in server mode. */
function replayOf(schema: FormSchema, browser: FormEngine): FormEngine {
  return engineFor(schema, { initialValue: JSON.parse(JSON.stringify(browser.value())) as unknown, mode: 'server' })
}

const valueAt = (engine: FormEngine, ...path: Array<string | number>): unknown => engine.getFieldSnapshot(path).value

// `today()` is an instant, and a date's answer is a day: the instant written as it is would be
// refused by the date's own shape, so the rule writes its first ten characters (0249's cost).
const dateForm = formWith([{ key: 'visited', type: 'date' }], [{ target: 'visited', kind: 'suggest', cel: 'string(today()).substring(0, 10)' }])

const copyForm = formWith(
  [
    { key: 'source', type: 'text' },
    { key: 'copy', type: 'text' },
  ],
  [{ target: 'copy', kind: 'suggest', cel: 'source' }],
)

describe('a suggestion fills a new form', () => {
  test('with today’s date', () => {
    // A suggest rule compiled and never ran: a new record opened with its date empty, and the
    // person had to type the date the form had promised to fill.
    expect(valueAt(engineFor(dateForm), 'visited')).toBe('2026-09-19')
  })

  test('and follows what it reads while nobody has answered it', () => {
    // A suggestion written once and then frozen would show the first source value for good.
    const engine = engineFor(copyForm)

    engine.setValue(['source'], 'a')
    expect(valueAt(engine, 'copy')).toBe('a')
    engine.setValue(['source'], 'b')
    expect(valueAt(engine, 'copy')).toBe('b')
  })

  test('in a field a person may type over, which is not drawn read-only', () => {
    // A suggestion's field marked read-only, as a computed one is (0181), would be drawn as a box
    // nobody can change: the suggestion would be a computed value by another name.
    const engine = engineFor(dateForm)

    expect(engine.getFieldSnapshot(['visited']).readOnly).toBe(false)
    engine.setValue(['visited'], '2026-01-31')
    expect(valueAt(engine, 'visited')).toBe('2026-01-31')
  })

  test('before a computed rule reading it, and after one it reads, in one pass', () => {
    // Suggestions run in the computed rules' order, by what they read (0240). Run after every
    // computed rule, the fee read the suggestion from the answer before; run before them, the
    // estimate read the total from the answer before.
    const schema = formWith(
      [
        { key: 'source', type: 'text' },
        { key: 'copy', type: 'text' },
        { key: 'fee', type: 'number' },
        { key: 'qty', type: 'number' },
        { key: 'total', type: 'number' },
        { key: 'estimate', type: 'number' },
      ],
      [
        { target: 'fee', kind: 'computed', cel: "copy == 'X' ? 60.0 : 0.0" },
        { target: 'copy', kind: 'suggest', cel: 'source' },
        { target: 'estimate', kind: 'suggest', cel: 'total' },
        { target: 'total', kind: 'computed', cel: 'qty == null ? 0.0 : qty * 2.0' },
      ],
    )
    const engine = engineFor(schema)

    engine.setValue(['source'], 'X')
    expect(valueAt(engine, 'fee')).toBe(60)
    engine.setValue(['qty'], 3)
    expect(valueAt(engine, 'estimate')).toBe(6)
  })
})

describe('a person writing the field releases it for good', () => {
  test('with a value of their own', () => {
    // A suggestion that never stopped would overwrite what the person typed the next time its
    // source changed.
    const engine = engineFor(copyForm)

    engine.setValue(['source'], 'a')
    engine.setValue(['copy'], 'b')
    engine.setValue(['source'], 'c')

    expect(valueAt(engine, 'copy')).toBe('b')
  })

  test('with the value the rule suggested', () => {
    // Released only on a change of value, a field the person confirmed by typing the same text
    // stayed the rule's, and was overwritten by the next change to its source.
    const engine = engineFor(copyForm)

    engine.setValue(['source'], 'a')
    engine.setValue(['copy'], 'a')
    engine.setValue(['source'], 'c')

    expect(valueAt(engine, 'copy')).toBe('a')
  })

  test.each([null, ''])('with nothing, %j', (empty) => {
    // Released only for a value that answers it, a deletion counted as nobody having typed, and the
    // suggestion came back over the person's empty answer.
    const engine = engineFor(copyForm)

    engine.setValue(['source'], 'a')
    engine.setValue(['copy'], empty)
    engine.setValue(['source'], 'z')

    expect(valueAt(engine, 'copy')).toBe(empty)
  })

  test('with the group around it written whole', () => {
    // Released only by a write aimed at the field itself, a value a host set with its group stayed
    // the rule's, and the next change to the source overwrote it.
    const schema = formWith(
      [
        { key: 'source', type: 'text' },
        { key: 'contact', type: 'group', fields: [{ key: 'town', type: 'text' }] },
      ],
      [{ target: 'contact.town', kind: 'suggest', cel: 'source' }],
    )
    const engine = engineFor(schema)

    engine.setValue(['source'], 'Basel')
    expect(valueAt(engine, 'contact', 'town')).toBe('Basel')

    engine.setValue(['contact'], { town: 'Bern' })
    engine.setValue(['source'], 'Chur')
    expect(valueAt(engine, 'contact', 'town')).toBe('Bern')
  })

  test('with the whole form written at once', () => {
    // The root's path is empty, so a release matched by path prefix matched no field: a host
    // setting every answer at once had its own value overwritten by the suggestion in the same
    // call, and again at every change to the source.
    const engine = engineFor(copyForm)

    engine.setValue([], { source: 'a', copy: 'mine' })
    expect(valueAt(engine, 'copy')).toBe('mine')

    engine.setValue(['source'], 'b')
    expect(valueAt(engine, 'copy')).toBe('mine')
  })
})

describe('a value handed over is filled by no suggestion', () => {
  test.each(['client', 'server'] as const)('where it holds an answer, in %s mode', (mode) => {
    // A suggestion written over what was handed in: a resumed draft, or on the server the request
    // body, had its date replaced with today's every time it was opened or replayed.
    expect(valueAt(engineFor(dateForm, { mode, initialValue: { visited: '2020-01-01' } }), 'visited')).toBe('2020-01-01')
  })

  test.each(['client', 'server'] as const)('nor where it holds nothing, in %s mode, and not when what it reads changes', (mode) => {
    // The replay owns nothing, so it agrees with the browser by construction: what the browser
    // suggested and nobody changed arrives as an answer, and what it did not send was not shown. A
    // replay that filled an empty field would store a value the response never held (A3).
    const engine = engineFor(copyForm, { mode, initialValue: { source: 'a' } })
    expect(valueAt(engine, 'copy')).toBeUndefined()

    engine.setValue(['source'], 'b')
    expect(valueAt(engine, 'copy')).toBeUndefined()
  })

  test('and an empty value handed over is not a new form', () => {
    // The server hands `{}` for a missing body so that it starts no new form (0197); read as one, it
    // would fill the suggestion into a response that sent nothing.
    expect(engineFor(dateForm, { mode: 'server', initialValue: {} }).value()).toEqual({})
  })
})

describe('a field shown again after its hiding cleared it', () => {
  const shownForm = (clearOnHide?: false): FormSchema =>
    formWith(
      [
        { key: 'source', type: 'text' },
        { key: 'show', type: 'checkbox' },
        { key: 'copy', type: 'text', ...(clearOnHide === undefined ? {} : { clearOnHide }) },
      ],
      [
        { target: 'copy', kind: 'suggest', cel: 'source' },
        { target: 'copy', kind: 'visible', cel: 'show == true' },
      ],
    )

  test('is filled again, as a default is', () => {
    // Shown again with nothing in it, a field whose hiding cleared the person's answer opens as it
    // opened the first time (0197); left released, it stayed empty under a source that said what to
    // put there.
    const engine = engineFor(shownForm())
    engine.setValue(['show'], true)
    engine.setValue(['source'], 'a')
    engine.setValue(['copy'], 'mine')

    engine.setValue(['show'], false)
    engine.setValue(['show'], true)
    expect(valueAt(engine, 'copy')).toBe('a')

    engine.setValue(['source'], 'b')
    expect(valueAt(engine, 'copy')).toBe('b')
  })

  test('unless its hiding kept the answer', () => {
    // With `clearOnHide: false` the answer is still there when it is shown; taken back, the rule
    // would write over an answer nobody cleared.
    const engine = engineFor(shownForm(false))
    engine.setValue(['show'], true)
    engine.setValue(['source'], 'a')
    engine.setValue(['copy'], 'mine')

    engine.setValue(['show'], false)
    engine.setValue(['show'], true)
    engine.setValue(['source'], 'b')
    expect(valueAt(engine, 'copy')).toBe('mine')
  })

  test('in a draft once it has settled, as in a new form', () => {
    // After it first settles, a draft is a form somebody is filling, and a field shown again opens
    // as in a new one (0247): refusing that would make the same toggle do two things.
    const engine = engineFor(shownForm(), { initialValue: { source: 'a', show: true, copy: 'mine' } })
    expect(valueAt(engine, 'copy')).toBe('mine')

    engine.setValue(['show'], false)
    engine.setValue(['show'], true)
    expect(valueAt(engine, 'copy')).toBe('a')
  })

  test('but not while a value handed over first settles', () => {
    // Both handed over at once, each hides the other, both are cleared and the pass run again shows
    // both (0247). Taken back as it was shown, `phone` was filled with a suggestion nobody sent, and
    // the server stored it (A10).
    const schema = formWith(
      [
        { key: 'phone', type: 'text' },
        { key: 'email', type: 'text' },
      ],
      [
        { target: 'phone', kind: 'suggest', cel: "'000'" },
        { target: 'phone', kind: 'visible', cel: "email == null || email == ''" },
        { target: 'email', kind: 'visible', cel: "phone == null || phone == ''" },
      ],
    )
    const replay = engineFor(schema, { initialValue: { phone: '1', email: 'a@b.ch' }, mode: 'server' })

    expect(replay.value()).toEqual({})
  })
})

describe('in a branch a hiding clears', () => {
  const hiddenForm = formWith(
    [
      { key: 'source', type: 'text' },
      { key: 'show', type: 'checkbox' },
      { key: 'copy', type: 'text' },
      { key: 'fee', type: 'number' },
    ],
    [
      { target: 'copy', kind: 'suggest', cel: 'source' },
      { target: 'copy', kind: 'visible', cel: 'show == true' },
      { target: 'fee', kind: 'computed', cel: "copy == 'X' ? 60.0 : 0.0" },
    ],
  )

  test('a suggestion is neither kept nor read, so the browser computes what the replay stores', () => {
    // Written into the hidden branch as a computed value is, the suggestion was stripped from what
    // the browser sent after the fee had read it: the browser showed 60 and the replay, which owns
    // nothing and so wrote nothing there, computed and stored 0.
    const engine = engineFor(hiddenForm)
    engine.setValue(['source'], 'X')

    expect(engine.value()).toEqual({ source: 'X', fee: 0 })
    expect(valueAt(replayOf(hiddenForm, engine), 'fee')).toBe(0)
  })

  test('and once the branch is shown, the suggestion fills it and the rules read it', () => {
    // The other half: kept out of a hidden branch, a suggestion must still reach the field when it
    // is shown, or a new form would open with the field empty under a source that says what to write.
    const engine = engineFor(hiddenForm)
    engine.setValue(['source'], 'X')
    engine.setValue(['show'], true)

    expect([valueAt(engine, 'copy'), valueAt(engine, 'fee')]).toEqual(['X', 60])
    expect(valueAt(replayOf(hiddenForm, engine), 'fee')).toBe(60)
  })
})

describe('residuals, pinned as they are so that a fix has to change the documents too', () => {
  test('a suggestion in a branch the first pass hides is read by a computed rule before the hiding clears it (SAFETY-ANALYSIS A3)', () => {
    // A3's residual, reached by a suggestion: the first pass writes what a new form starts with
    // before its rules hide the branch, so a computed rule reads it, and once the hiding clears it
    // a rule that cannot evaluate over the emptied branch keeps what it computed. The browser stores
    // a fee from a value it never sends; the replay, handed no such value, stores none. A `default`
    // in the same branch does the same. Fixing it makes this fail, and A3, 0249 and the logic page
    // must then say so.
    const schema = formWith(
      [
        { key: 'show', type: 'checkbox' },
        { key: 'g', type: 'group', fields: [{ key: 'copy', type: 'text' }] },
        { key: 'fee', type: 'number' },
      ],
      [
        { target: 'g.copy', kind: 'suggest', cel: "'X123'" },
        { target: 'g', kind: 'visible', cel: 'show == true' },
        { target: 'fee', kind: 'computed', cel: "g.copy == 'X123' ? 60.0 : 0.0" },
      ],
    )
    const browser = engineFor(schema)

    expect(browser.submission()).toEqual({ fee: 60 })
    expect(replayOf(schema, browser).submission()).toEqual({})
  })

  test('a suggestion that stops evaluating keeps the last value it wrote, which is submitted as the answer (SAFETY-ANALYSIS A10)', () => {
    // The person saw 6 and the server stores 6, so the two agree; but nobody gave 6 once the
    // quantity it was worked out from was hidden and cleared. Writing nothing where a suggestion
    // errors (0189) is what keeps it, as a computed rule keeps what it wrote last (A3).
    const schema = formWith(
      [
        { key: 'show', type: 'checkbox' },
        { key: 'qty', type: 'number' },
        { key: 'est', type: 'number' },
      ],
      [
        { target: 'qty', kind: 'visible', cel: 'show == true' },
        { target: 'est', kind: 'suggest', cel: 'qty * 2.0' },
      ],
    )
    const browser = engineFor(schema)
    browser.setValue(['show'], true)
    browser.setValue(['qty'], 3)
    browser.setValue(['show'], false)

    expect(valueAt(browser, 'est')).toBe(6)
    expect(replayOf(schema, browser).submission()).toEqual({ show: false, est: 6 })
  })
})

describe('what a suggestion reads', () => {
  test('is a list as topped up to its minimum, as the form opens and when it is shown', () => {
    // A suggestion read before the top-up counted no rows; one not run again when a hidden list is
    // shown and given its first rows (0248) kept the count of none.
    const schema = formWith(
      [
        { key: 'hasItems', type: 'checkbox' },
        { key: 'items', type: 'repeater', minItems: 2, maxItems: 3, fields: [{ key: 'name', type: 'text' }] },
        { key: 'shown', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
        { key: 'count', type: 'number' },
        { key: 'shownCount', type: 'number' },
      ],
      [
        { target: 'shown', kind: 'visible', cel: 'hasItems == true' },
        { target: 'count', kind: 'suggest', cel: 'double(size(items))' },
        { target: 'shownCount', kind: 'suggest', cel: 'double(size(shown))' },
      ],
    )
    const engine = engineFor(schema)
    expect([valueAt(engine, 'count'), valueAt(engine, 'shownCount')]).toEqual([2, 0])

    engine.setValue(['hasItems'], true)
    expect(valueAt(engine, 'shownCount')).toBe(1)
  })
})

describe('a suggestion that cannot be written', () => {
  test('because it errors writes nothing, and writes once it can', () => {
    // A rule erring over an empty input must not write, and must not lose the field either: released
    // on an error, the field stayed empty once the input it needed was typed.
    const schema = formWith(
      [
        { key: 'n', type: 'number' },
        { key: 'twice', type: 'number' },
      ],
      [{ target: 'twice', kind: 'suggest', cel: 'n * 2.0' }],
    )
    const engine = engineFor(schema)
    expect(engine.value()).toEqual({})

    engine.setValue(['n'], 2)
    expect(valueAt(engine, 'twice')).toBe(4)
  })

  test('because it is not an answer the field holds is not written', () => {
    // Through the writer computed results use (0189): a number written into a text field, or a text
    // into a number, would be an answer of the wrong shape the person never typed.
    const schema = formWith(
      [
        { key: 'label', type: 'text' },
        { key: 'count', type: 'number' },
      ],
      [
        { target: 'label', kind: 'suggest', cel: '42.0' },
        { target: 'count', kind: 'suggest', cel: "'many'" },
      ],
    )

    expect(engineFor(schema).value()).toEqual({})
  })

  test('because the document aims it at a container or a row, which validation refuses, is never written', () => {
    // Every engine here is handed its document unvalidated. Typing into a field inside a group, or a
    // row, is not a write to the target, so a rule allowed to write the whole would overwrite the
    // answers inside it on every pass; and a row has no record of who answered it.
    const schema = formWith(
      [
        { key: 'source', type: 'text' },
        { key: 'contact', type: 'group', fields: [{ key: 'town', type: 'text' }] },
        { key: 'items', type: 'repeater', minItems: 1, fields: [{ key: 'name', type: 'text' }] },
      ],
      [
        { target: 'contact', kind: 'suggest', cel: "{'town': source}" },
        { target: 'items', kind: 'suggest', cel: "[{'name': 'x'}, {'name': 'y'}]" },
        { target: 'items[].name', kind: 'suggest', cel: 'source' },
      ],
    )
    const engine = engineFor(schema)
    engine.setValue(['source'], 'Basel')

    expect([valueAt(engine, 'contact', 'town'), engine.rowCount(['items']), valueAt(engine, 'items', 0, 'name')]).toEqual([undefined, 1, undefined])
  })
})

describe('a suggestion that reaches what it changes itself', () => {
  test('stops where the bound on passes leaves it, rather than running for ever', () => {
    // Shown only while it does not hold its suggestion: written, hidden and cleared, shown empty and
    // written again. Each turn is a pass run again (0247), and without the bound building this
    // engine never returned.
    const schema = formWith(
      [
        { key: 'code', type: 'text' },
        { key: 'other', type: 'text' },
      ],
      [
        { target: 'code', kind: 'suggest', cel: "'x'" },
        { target: 'code', kind: 'visible', cel: "code != 'x'" },
      ],
    )

    const engine = engineFor(schema)
    expect(() => engine.setValue(['other'], 'y')).not.toThrow()
  })
})

describe('a cycle through a suggestion is refused, as one among computed rules is', () => {
  test('two suggestions reading each other', () => {
    // Accepted, each would be written from the other on every pass while both are untouched, and a
    // rule that can start from nothing would count up with every keystroke anywhere in the form.
    const schema = formWith(
      [
        { key: 'litres', type: 'number' },
        { key: 'cubic', type: 'number' },
      ],
      [
        { target: 'cubic', kind: 'suggest', cel: 'litres / 1000.0' },
        { target: 'litres', kind: 'suggest', cel: 'cubic * 1000.0' },
      ],
    )

    expect(() => engineFor(schema)).toThrow(GraphCycleError)
  })

  test('a suggestion and a computed rule reading it back', () => {
    // The computed field is the engine's whatever is typed, so it never releases the suggestion it
    // reads, and the two would write each other on every pass.
    const schema = formWith(
      [
        { key: 'a', type: 'number' },
        { key: 'b', type: 'number' },
      ],
      [
        { target: 'a', kind: 'suggest', cel: 'b * 1.0' },
        { target: 'b', kind: 'computed', cel: 'a * 1.0' },
      ],
    )

    expect(() => engineFor(schema)).toThrow(GraphCycleError)
  })
})
