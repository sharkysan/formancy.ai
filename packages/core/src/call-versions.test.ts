import { describe, expect, test } from 'vitest'
import { KIND_POLICIES } from '@formancy/expressions'
import { SCHEMA_ERRORS, renderSchemaError } from '@formancy/spec'
import type { FieldDef, FormSchema, LogicRule, SpecVersion } from '@formancy/spec'
import { callVersionErrors } from './call-versions.js'
import { createFormEngine } from './engine.js'

/**
 * A rule calling what its document's version does not have (0255).
 *
 * Packages 0.14.0 are spec 6's last reader, and every call this checks is one they do not know:
 * `roundSignificant`, `round` with a mode and `dec` with digits they refuse when the engine is
 * built, and `dec` of a number they accept and then fail at every evaluation; so, now, does this
 * engine for a version 6 document, which is compiled without them (`added-calls.test.ts`). A version 6 document making one is refused at publish,
 * naming the version, as a version 7 property is. Half of these are about what must NOT be
 * refused: a version 6 document that 0.14.0 reads must stay publishable.
 */
const FIELDS: FieldDef[] = [
  { key: 'price', type: 'number', label: 'Price' },
  { key: 'code', type: 'text', label: 'Code' },
  { key: 'total', type: 'number', label: 'Total' },
  {
    key: 'items',
    type: 'repeater',
    fields: [
      { key: 'amount', type: 'number', label: 'Amount' },
      { key: 'line', type: 'number', label: 'Line' },
    ],
  },
]

const document = (rules: LogicRule[], specVersion: SpecVersion = '6'): FormSchema => ({
  specVersion,
  id: 'order',
  title: 'Order',
  model: { fields: FIELDS },
  logic: { rules },
})

const computed = (cel: string, target = 'total'): LogicRule => ({ target, kind: 'computed', cel })

/** Each refusal as the call it names and where. */
const refused = (schema: FormSchema) => callVersionErrors(schema).map((error) => [error.path, error.values['call']])

describe('a call version 7 added, in a document declaring 6', () => {
  test.each([
    ['roundSignificant(dec(code), 3)', 'roundSignificant(decimal, int)'],
    ['roundSignificant(dec(code), 3, "half-even")', 'roundSignificant(decimal, int, string)'],
    ['round(dec(code), 2, "half-even")', 'round(decimal, int, string)'],
    ['dec(price, 15)', 'dec(double, int)'],
    // The one a 0.14.0 engine opens: `price` is `dyn` to it, `dec(dyn)` type-checks, and every
    // evaluation fails. Read strictly, `price` is a double.
    ['dec(price)', 'dec(double)'],
    ['dec(1.5)', 'dec(double)'],
    // Handed a value the checker reads as `dyn`, which no version 6 overload takes at that count: the
    // engine refuses the rule for version 6, so the publish does, naming the call the author meant.
    ['dec(dyn(price), 15)', 'dec(double, int)'],
    ['round(dyn(price), 2, "half-even")', 'round(decimal, int, string)'],
    ['roundSignificant(dyn(price), 2)', 'roundSignificant(decimal, int)'],
  ])('%s is refused, naming %s', (cel, call) => {
    expect(refused(document([computed(cel)]))).toEqual([['/logic/rules/0/cel', call]])
  })

  // The sentence an author reads, in the validator's own words for a version, with the values a
  // builder translates by: without them a German builder would show it in English.
  test('as a version error, with the code, the values and the sentence the validator words one with', () => {
    const [error, ...rest] = callVersionErrors(document([computed('round(dec(code), 2, "half-even")')]))
    const values = { call: 'round(decimal, int, string)', version: '7', declared: '6' }

    expect(rest).toEqual([])
    expect(error).toEqual({
      path: '/logic/rules/0/cel',
      code: 'version.call',
      values,
      message: renderSchemaError(SCHEMA_ERRORS['version.call'], values),
    })
  })

  // Read strictly, `price == null` compares a double with null, which no overload does, so the strict
  // check refuses the rule; read as the engine declares the fields, the call is still there to name.
  test('in a rule the strict reading refuses, by its name and what it is handed', () => {
    const rule = computed('price == null ? dec("0") : roundSignificant(dec(code), 2, "half-even")')

    expect(refused(document([rule]))).toEqual([['/logic/rules/0/cel', 'roundSignificant(decimal, int, string)']])
  })

  // A refusal that stopped at the first would send the author back once per call.
  test('every call, in every rule, a row’s and a condition’s too', () => {
    const rules: LogicRule[] = [
      { target: 'code', kind: 'visible', cel: 'roundSignificant(dec(price, 15), 2) > dec("1")' },
      computed('round(item.amount == null ? dec("0") : dec(string(item.amount)), 2, "half-even")', 'items[].line'),
    ]

    expect(refused(document(rules))).toEqual([
      ['/logic/rules/0/cel', 'roundSignificant(decimal, int)'],
      ['/logic/rules/0/cel', 'dec(double, int)'],
      ['/logic/rules/1/cel', 'round(decimal, int, string)'],
    ])
  })
})

describe('the viewer’s roles, in a document declaring 6', () => {
  // `hasRole` arrived in version 7 (0261), and 0.14.0 has no such name: its engine refuses the rule.
  // Published as version 6, the document would be one version 6's last reader cannot open. Every
  // overload is version 7's, so whatever the call is handed, a role written out, a field's answer
  // or a value the checker cannot type, it is named.
  test.each(['hasRole("reviewer")', '!hasRole(code)', 'hasRole(dyn(price))'])('%s is refused, naming hasRole(string)', (cel) => {
    expect(refused(document([{ target: 'code', kind: 'disabled', cel }]))).toEqual([['/logic/rules/0/cel', 'hasRole(string)']])
  })

  // And the engine, compiling for the version declared, refuses it as 0.14.0 does, rather than
  // read the roles of a viewer that version could never be told about.
  test('is a rule the engine refuses for version 6, and opens for version 7', () => {
    const asked = (specVersion: SpecVersion) => () =>
      createFormEngine({
        schema: document([{ target: 'code', kind: 'disabled', cel: '!hasRole("reviewer")' }], specVersion),
        capabilities: { now: () => 0, today: () => '2026-12-14', random: () => 0, roles: () => ['reviewer'] },
      })

    expect(asked('6')).toThrow(/hasRole/)
    expect(asked('7')().getFieldSnapshot(['code']).disabled).toBe(false)
  })
})

describe('what a document declaring 6 may still call', () => {
  // Each of these a 0.14.0 reader evaluates, so refusing one would make a document it reads
  // unpublishable here.
  test.each(['round(dec(code), 2)', 'dec(code) * dec("1.077")', 'dec(2) + dec(string(price))', 'divide(dec(code), dec("3"), 2)'])('%s', (cel) => {
    expect(callVersionErrors(document([computed(cel)]))).toEqual([])
  })
})

describe('a document declaring 7', () => {
  // Spec 7 has them: refusing one there would refuse the feature.
  test('may make every call', () => {
    const rules = ['roundSignificant(dec(price, 15), 3, "half-even")', 'round(dec(price), 2, "half-away-from-zero")'].map((cel) => computed(cel))

    expect(callVersionErrors(document([...rules, { target: 'code', kind: 'disabled', cel: '!hasRole("reviewer")' }], '7'))).toEqual([])
  })
})

describe('what this cannot see', () => {
  // `dec` of a value read strictly as `dyn` — a row's member, a group's, `dyn()` — or in a rule the
  // strict reading refuses, as any rule comparing a field with null, is read by its declared type,
  // which says nothing, so the publish does not refuse it. The engine compiles a version 6 rule
  // without the calls version 7 added, so it fails when it runs, as on 0.14.0: the two readers of
  // version 6 agree, and the author is told only by the field that stays empty (0255).
  test('a dec of a number it cannot type is not refused, and fails when it runs as on 0.14.0', () => {
    const rules = [computed('dec(item.amount)', 'items[].line'), computed('note == null ? dec("0") : dec(price)')]
    const withNote = (specVersion: SpecVersion): FormSchema => ({
      ...document(rules, specVersion),
      model: { fields: [...FIELDS, { key: 'note', type: 'text', label: 'Note' }] },
    })
    const opened = (specVersion: SpecVersion) =>
      createFormEngine({
        schema: withNote(specVersion),
        capabilities: { now: () => 0, today: () => '2026-12-13', random: () => 0 },
        initialValue: { items: [{ amount: 1.5 }], price: 2.5, note: 'x' },
      })

    expect(callVersionErrors(withNote('6'))).toEqual([])
    expect(opened('6').getFieldSnapshot(['items', 0, 'line']).value).toBeUndefined()
    expect(opened('6').getFieldSnapshot(['total']).value).toBeUndefined()
    expect(opened('7').getFieldSnapshot(['items', 0, 'line']).value).toBe(1.5)
    expect(opened('7').getFieldSnapshot(['total']).value).toBe(2.5)
  })

  // A rule the engine refuses is the engine's to name, in its own words; reading it here would
  // say something about a document nobody can open.
  test('a rule that does not compile', () => {
    expect(callVersionErrors(document([computed('roundSignificant(nope, 3)')]))).toEqual([])
  })
})

/**
 * The names a version 6 reader knows: every kind's allow-list in packages 0.14.0. A name the
 * allow-list gains is a call no version 6 reader can make, so this fails until the gate knows the
 * version it arrived in. A new overload of a name already here is seen where it is registered from
 * its version with `ADDED_CALLS`, which `added-calls.test.ts` in the expressions package holds to the
 * registrations; one registered for every version is a call no version 6 reader has, and nothing
 * here would see it (0255).
 */
const SPEC_6_FUNCTIONS = [
  ...['size', 'has', 'all', 'exists', 'exists_one', 'filter', 'map'],
  ...['startsWith', 'endsWith', 'contains', 'matches', 'lowerAscii', 'upperAscii', 'trim', 'indexOf', 'lastIndexOf', 'substring', 'split', 'join'],
  ...['bool', 'int', 'double', 'string', 'dyn', 'type', 'timestamp', 'duration'],
  ...['getFullYear', 'getMonth', 'getDayOfMonth', 'getDayOfYear', 'getDayOfWeek', 'getDate', 'getHours', 'getMinutes', 'getSeconds', 'getMilliseconds'],
  ...['dec', 'round', 'divide', 'now', 'today', 'random'],
]

/** A call to each name the allow-list gained since version 6, as a rule makes one. */
const GAINED: Readonly<Record<string, string>> = {
  hasRole: 'hasRole("reviewer")',
  roundSignificant: 'roundSignificant(dec("1.5"), 2)',
}

describe('a function the allow-list gains', () => {
  // A name a kind's allow-list gains after version 6 is a call 0.14.0 refuses when it builds the
  // engine. Unless the gate knows its version, a version 6 document making it publishes here and is
  // refused by every version 6 reader of it. A new name fails here first, by name, asking for a call
  // in `GAINED`; then on the gate, until `ADDED_CALLS` gives its version.
  test('is one this gate knows the version of', () => {
    const allowed = new Set(Object.values(KIND_POLICIES).flatMap((policy) => [...policy.allowedFunctions]))
    const newer = [...allowed].filter((name) => !SPEC_6_FUNCTIONS.includes(name)).sort()

    expect(newer, 'each name the allow-list gained since version 6 needs a call in GAINED').toEqual(Object.keys(GAINED).sort())
    for (const name of newer) {
      expect(refused(document([computed(GAINED[name]!)])), name).not.toEqual([])
    }
  })
})
