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

describe('in a branch the first pass hides', () => {
  test('a computed rule that read the suggestion holds nothing once the hiding clears it, so the browser stores what the replay stores (0251)', () => {
    // The first pass writes what a new form starts with before its rules hide the branch, so a
    // computed rule reads it; the hiding clears it, the pass runs again, and the rule cannot be
    // evaluated over the emptied branch. Kept at what it computed, the fee was worked out from a
    // value the browser never sends: the browser stored `{ fee: 60 }` and the replay, handed no
    // such value, `{}` — A3's residual until 0251, pinned here as it was.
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

    expect(browser.submission()).toEqual({})
    expect(replayOf(schema, browser).submission()).toEqual({})
  })

  test('a suggestion outside it that read into it keeps what it wrote, and the fee worked out from it is stored alike by both', () => {
    // Pinned as it is (A10): the copy was read from a default nobody was shown, and nobody gave it.
    // It is sent as an answer, so the replay stores it, and the fee worked out from it, as the
    // browser does; a page that said nothing worked out from such a default is stored was wrong.
    const schema = formWith(
      [
        { key: 'show', type: 'checkbox' },
        { key: 'g', type: 'group', fields: [{ key: 'code', type: 'text', default: 'X123' }] },
        { key: 'copy', type: 'text' },
        { key: 'fee', type: 'number' },
      ],
      [
        { target: 'g', kind: 'visible', cel: 'show == true' },
        { target: 'copy', kind: 'suggest', cel: 'g.code' },
        { target: 'fee', kind: 'computed', cel: "copy == 'X123' ? 60.0 : 0.0" },
      ],
    )
    const browser = engineFor(schema)

    expect(browser.submission()).toEqual({ copy: 'X123', fee: 60 })
    expect(replayOf(schema, browser).submission()).toEqual({ copy: 'X123', fee: 60 })
  })
})

describe('residuals, pinned as they are so that a fix has to change the documents too', () => {
  test('a suggestion that stops evaluating keeps the last value it wrote, which is submitted as the answer (SAFETY-ANALYSIS A10)', () => {
    // The person saw 6 and the server stores 6, so the two agree; but nobody gave 6 once the
    // quantity it was worked out from was hidden and cleared. Writing nothing where a suggestion
    // errors (0189) is what keeps it. A computed rule in its place holds nothing (0251); a
    // suggestion keeps its last, which is sent as the answer, so an engine that emptied it on an
    // error would fail here and take away what the person saw.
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

describe('a pair in a repeater’s rows, which validation refuses (0249)', () => {
  test('opens, and writes neither, as one suggestion there writes nothing', () => {
    // Decided, not refused as a loop: alone in their loop, the two are a pair to the order, and no
    // suggestion in a row is ever written, so the pair is inert. Refused, an engine handed the
    // document unvalidated would treat as a loop two rules that never write.
    const schema = formWith(
      [
        {
          key: 'items',
          type: 'repeater',
          minItems: 1,
          fields: [
            { key: 'litres', type: 'number' },
            { key: 'cubic', type: 'number' },
          ],
        },
      ],
      [
        { target: 'items[].cubic', kind: 'suggest', cel: 'item.litres / 1000.0' },
        { target: 'items[].litres', kind: 'suggest', cel: 'item.cubic * 1000.0' },
      ],
    )
    const engine = engineFor(schema)
    engine.setValue(['items', 0, 'litres'], 3000)

    expect(valueAt(engine, 'items', 0, 'cubic')).toBeUndefined()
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

/** Litres and cubic metres, each suggested from the other (0250), and a note to type elsewhere. */
const numbers = (...keys: string[]): FieldDef[] => keys.map((key) => ({ key, type: 'number' }))

const pairForm = formWith(
  [
    { key: 'litres', type: 'number' },
    { key: 'cubic', type: 'number' },
    { key: 'note', type: 'text' },
  ],
  [
    { target: 'cubic', kind: 'suggest', cel: 'litres / 1000.0' },
    { target: 'litres', kind: 'suggest', cel: 'cubic * 1000.0' },
  ],
)

/** A pair that can start from nothing, each one more than the other: both the rule's, it counts up on every pass. */
const counting: LogicRule[] = [
  { target: 'a', kind: 'suggest', cel: '(b == null ? 0.0 : b) + 1.0' },
  { target: 'b', kind: 'suggest', cel: '(a == null ? 0.0 : a) + 1.0' },
]

describe('two suggestions reading each other fill each other, whichever is typed (0250)', () => {
  test('every time', () => {
    // Refused as a loop, litres and cubic metres were left to host code, which the server's replay
    // does not run. With the field typed released and nothing taken back, the second field typed
    // filled the first once, and never again.
    const engine = engineFor(pairForm)
    expect(engine.value()).toEqual({})

    engine.setValue(['litres'], 5000)
    expect(valueAt(engine, 'cubic')).toBe(5)
    engine.setValue(['cubic'], 7)
    expect(valueAt(engine, 'litres')).toBe(7000)
    engine.setValue(['litres'], 1000)
    expect(valueAt(engine, 'cubic')).toBe(1)
  })

  test('in a new form only the later is the rule’s, written from the earlier, so a pair that starts from nothing settles', () => {
    // Both the rule's at once, each was written from the other on every pass, and a pair that can
    // start from nothing counted up with every keystroke anywhere in the form.
    const engine = engineFor(
      formWith(
        [
          { key: 'a', type: 'number' },
          { key: 'b', type: 'number' },
          { key: 'note', type: 'text' },
        ],
        counting,
      ),
    )
    const pair = (): unknown[] => [valueAt(engine, 'a'), valueAt(engine, 'b')]
    expect(pair()).toEqual([undefined, 1])
    for (const keystroke of ['1', '2', '3']) engine.setValue(['note'], keystroke)
    expect(pair()).toEqual([undefined, 1])

    engine.setValue(['b'], 5)
    expect(pair()).toEqual([6, 5])
    engine.setValue(['a'], 2)
    expect(pair()).toEqual([2, 3])
    for (const keystroke of ['4', '5']) engine.setValue(['note'], keystroke)
    expect(pair()).toEqual([2, 3])
  })

  test.each(['client', 'server'] as const)('in a value handed over, in %s mode, neither is the rule’s, and both are kept as handed', (mode) => {
    // Two answers handed over that disagree are still somebody's: a suggestion written over either
    // would store a value nobody gave, and on the server one the response never held. That they
    // agree is a `validate` rule for the author to write.
    expect(engineFor(pairForm, { mode, initialValue: { litres: 5000, cubic: 9 } }).value()).toEqual({ litres: 5000, cubic: 9 })
  })

  test('and typing one there fills the other, as in a new form', () => {
    // A resumed draft owns nothing until somebody types; then the field typed takes its partner
    // back, or the pair would convert in a new form and never in a draft.
    const engine = engineFor(pairForm, { initialValue: { litres: 5000, cubic: 9 } })
    engine.setValue(['note'], 'x')
    expect([valueAt(engine, 'litres'), valueAt(engine, 'cubic')]).toEqual([5000, 9])

    engine.setValue(['litres'], 1000)
    expect(valueAt(engine, 'cubic')).toBe(1)
    engine.setValue(['cubic'], 2)
    expect(valueAt(engine, 'litres')).toBe(2000)
  })

  test('in groups, as at the top level, and a group written whole around one takes the other back', () => {
    // A node is the field (0240), so a group stands between nothing: refused, a pair in groups was
    // left to host code. A write to the group around a field releases it (0249), and is the
    // person's answer there as typing is.
    const schema = formWith(
      [
        { key: 'litre', type: 'group', fields: [{ key: 'amount', type: 'number' }] },
        { key: 'cubic', type: 'group', fields: [{ key: 'amount', type: 'number' }] },
      ],
      [
        { target: 'litre.amount', kind: 'suggest', cel: 'cubic.amount * 1000.0' },
        { target: 'cubic.amount', kind: 'suggest', cel: 'litre.amount / 1000.0' },
      ],
    )
    const engine = engineFor(schema)

    engine.setValue(['litre', 'amount'], 3000)
    expect(valueAt(engine, 'cubic', 'amount')).toBe(3)
    engine.setValue(['cubic'], { amount: 2 })
    expect(valueAt(engine, 'litre', 'amount')).toBe(2000)
    engine.setValue(['litre', 'amount'], 5000)
    expect(valueAt(engine, 'cubic', 'amount')).toBe(5)
  })

  test('a write holding both answers both, and takes neither back', () => {
    // The whole form, or a group holding both, written at once gives both answers. Taken back as
    // each other's partner, one of the two was the rule's again and written over at the next pass.
    const inGroup = formWith(
      [
        {
          key: 'conv',
          type: 'group',
          fields: [
            { key: 'litres', type: 'number' },
            { key: 'cubic', type: 'number' },
          ],
        },
        { key: 'note', type: 'text' },
      ],
      [
        { target: 'conv.cubic', kind: 'suggest', cel: 'conv.litres / 1000.0' },
        { target: 'conv.litres', kind: 'suggest', cel: 'conv.cubic * 1000.0' },
      ],
    )
    const whole = engineFor(pairForm)
    whole.setValue([], { litres: 1, cubic: 9 })
    whole.setValue(['note'], 'x')
    expect([valueAt(whole, 'litres'), valueAt(whole, 'cubic')]).toEqual([1, 9])

    const group = engineFor(inGroup)
    group.setValue(['conv'], { litres: 1, cubic: 9 })
    group.setValue(['note'], 'x')
    expect(group.value()).toEqual({ conv: { litres: 1, cubic: 9 }, note: 'x' })
  })

  test('typing a field with the value it already holds takes the other back, filled on the next pass', () => {
    // Pinned as it is: the store hears no change for the same value, so no pass runs until the next
    // write anywhere. A fix fills the partner at once, and the documents must then say so (0250).
    const engine = engineFor(pairForm, { initialValue: { litres: 5000, cubic: 9 } })

    engine.setValue(['cubic'], 9)
    expect(valueAt(engine, 'litres')).toBe(5000)
    engine.setValue(['note'], 'x')
    expect(valueAt(engine, 'litres')).toBe(9000)
  })

  test('a computed rule reading one of the two reads what the pair wrote, in the same pass', () => {
    // The pair is two fields among the others in the order (0240): run before the pair, a fee read
    // the later field as the pass before had left it, whichever of the two was typed.
    const schema = formWith(
      [{ key: 'fee', type: 'number' }, ...pairForm.model.fields],
      [{ target: 'fee', kind: 'computed', cel: 'cubic > 2.0 ? 60.0 : 0.0' }, ...(pairForm.logic?.rules ?? [])],
    )
    const engine = engineFor(schema)

    engine.setValue(['litres'], 3000)
    expect(valueAt(engine, 'fee')).toBe(60)
    engine.setValue(['cubic'], 1)
    expect([valueAt(engine, 'litres'), valueAt(engine, 'fee')]).toEqual([1000, 0])
  })
})

describe('one of a pair emptied', () => {
  test('leaves the other at its last conversion, which is sent as an answer, pinned as it is', () => {
    // A rule over an empty field cannot be evaluated and writes nothing (0189), so the other keeps
    // what it was worked out to: litres emptied, the cubic metres converted from them stay and are
    // submitted beside no litres. Pinned so that changing it is a decision: an engine that emptied
    // the other on a rule it could not evaluate would fail here, and the page saying so would be wrong.
    const engine = engineFor(pairForm)
    engine.setValue(['litres'], 2000)
    engine.setValue(['litres'], null)

    expect(engine.submission()).toEqual({ litres: null, cubic: 2 })
  })

  test('but a pair whose rules suggest nothing for nothing, `dyn(null)`, empties the other', () => {
    // The way an author keeps no stale conversion, which `logic.md` and the playground show: a
    // result of `null` is written as an emptied number is. An engine that wrote no `null` a rule
    // returned would keep the 2 here, and the page would be offering an author a guard that guards
    // nothing. A plain `null` branch is refused by the type check, so `dyn` it is.
    const schema = formWith(numbers('litres', 'cubic'), [
      { target: 'cubic', kind: 'suggest', cel: 'litres == null ? dyn(null) : litres / 1000.0' },
      { target: 'litres', kind: 'suggest', cel: 'cubic == null ? dyn(null) : cubic * 1000.0' },
    ])
    const engine = engineFor(schema)
    engine.setValue(['litres'], 2000)
    engine.setValue(['litres'], null)
    expect(engine.submission()).toEqual({ litres: null, cubic: null })
    engine.setValue(['cubic'], 3)
    engine.setValue(['cubic'], null)
    expect(engine.submission()).toEqual({ litres: null, cubic: null })
  })
})

describe('a field of a pair shown again after its hiding cleared it', () => {
  test('is filled from the other, which is let go', () => {
    // Taken back beside a partner that was the rule's, both were: each written from the other on
    // every pass, the pair counted up with each keystroke anywhere in the form.
    const engine = engineFor(
      formWith(
        [{ key: 'show', type: 'checkbox' }, ...numbers('a', 'b'), { key: 'note', type: 'text' }],
        [...counting, { target: 'b', kind: 'visible', cel: 'show == true' }],
      ),
    )
    const pair = (): unknown[] => [valueAt(engine, 'a'), valueAt(engine, 'b')]
    engine.setValue(['show'], true)
    engine.setValue(['b'], 10)
    expect(pair()).toEqual([11, 10])

    // Hidden, `b` is cleared, and `a`, the rule's, follows it to nothing.
    engine.setValue(['show'], false)
    expect(pair()).toEqual([1, undefined])
    engine.setValue(['show'], true)
    expect(pair()).toEqual([1, 2])
    for (const keystroke of ['1', '2', '3']) engine.setValue(['note'], keystroke)
    expect(pair()).toEqual([1, 2])
  })

  test('and when both are shown again at once, in a group, only the later is the rule’s, as in a new form', () => {
    // Both taken back, each was written from the other and counted up; the earlier kept instead, a
    // group shown again opened otherwise than the new form it opened as.
    const engine = engineFor(
      formWith(
        [
          { key: 'show', type: 'checkbox' },
          { key: 'g', type: 'group', fields: numbers('a', 'b') },
          { key: 'note', type: 'text' },
        ],
        [
          { target: 'g.a', kind: 'suggest', cel: '(has(g.b) ? g.b : 0.0) + 1.0' },
          { target: 'g.b', kind: 'suggest', cel: '(has(g.a) ? g.a : 0.0) + 1.0' },
          { target: 'g', kind: 'visible', cel: 'show == true' },
        ],
      ),
    )
    const pair = (): unknown[] => [valueAt(engine, 'g', 'a'), valueAt(engine, 'g', 'b')]
    engine.setValue(['show'], true)
    expect(pair()).toEqual([undefined, 1])

    engine.setValue(['g', 'a'], 5)
    expect(pair()).toEqual([5, 6])
    engine.setValue(['show'], false)
    engine.setValue(['show'], true)
    expect(pair()).toEqual([undefined, 1])
    for (const keystroke of ['1', '2', '3']) engine.setValue(['note'], keystroke)
    expect(pair()).toEqual([undefined, 1])
  })

  test('but shown by two rules in one pass, the one shown last is, pinned as it is', () => {
    // A residual (0250): each field shown is taken back and lets its partner go, so of two shown
    // one after the other the second is the rule's, here the earlier. Both were cleared, so the one
    // the rule writes is written from nothing: no figure a conversion computes, only one a pair that
    // starts from nothing does. Still one at a time, which is what keeps it from counting up.
    const engine = engineFor(
      formWith(
        [{ key: 'show', type: 'checkbox' }, ...numbers('a', 'b'), { key: 'note', type: 'text' }],
        [...counting, { target: 'b', kind: 'visible', cel: 'show == true' }, { target: 'a', kind: 'visible', cel: 'show == true' }],
      ),
    )
    const pair = (): unknown[] => [valueAt(engine, 'a'), valueAt(engine, 'b')]
    engine.setValue(['show'], true)
    expect(pair()).toEqual([1, undefined])
    for (const keystroke of ['1', '2', '3']) engine.setValue(['note'], keystroke)
    expect(pair()).toEqual([1, undefined])
  })
})

describe('every other loop through a suggestion is refused, as one among computed rules is', () => {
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

  test('a pair with a longer loop through it', () => {
    // The shapes are `computed-order.test.ts`'s; this one holds that the engine asks the whole graph
    // before it drops the pair's edge, or a computed field in a loop of suggestions opened.
    const schema = formWith(
      [
        { key: 'a', type: 'number' },
        { key: 'b', type: 'number' },
        { key: 'c', type: 'number' },
      ],
      [
        { target: 'a', kind: 'suggest', cel: 'b * 1.0' },
        { target: 'b', kind: 'suggest', cel: 'a + c' },
        { target: 'c', kind: 'computed', cel: 'a * 2.0' },
      ],
    )

    expect(() => engineFor(schema)).toThrow(GraphCycleError)
  })
})
