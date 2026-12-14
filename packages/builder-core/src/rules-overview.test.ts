import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import { fixedCapabilities } from '@formancy/expressions'
import type { FormSchema, LogicRule } from '@formancy/spec'
import { compileGroup } from './conditions.js'
import type { ConditionGroup } from './conditions.js'
import { BUILDER_MESSAGES_DE } from './messages-de.js'
import { createBuilderText } from './messages.js'
import { explainRows, explainRule, rulesOverview } from './rules-overview.js'

/**
 * Every rule in a form, in words, and why a field is hidden or required now (0128).
 *
 * The explanation is only worth having if it is what the engine did: an overview that
 * said "Shown now" beside a field the preview had hidden would be worse than none. So
 * the cases that matter most run the same rule through the engine and the explanation
 * and require them to agree.
 */
const english = createBuilderText()
const german = createBuilderText({ locale: 'de', messages: BUILDER_MESSAGES_DE })
const CLOCK = { now: () => 0, today: () => '2026-10-09', random: () => 0.5 }
const capabilities = fixedCapabilities({ nowMs: 0, today: '2026-10-09', random: 0.5 })

const condition: ConditionGroup = {
  join: 'any',
  conditions: [
    { field: 'country', operator: 'is', value: 'CH', answer: 'choice' },
    {
      join: 'all',
      conditions: [
        { field: 'age', operator: 'isAtLeast', value: 18, answer: 'number' },
        { field: 'terms', operator: 'is', value: true, answer: 'boolean' },
      ],
    },
  ],
}

const form = (rules: LogicRule[]): FormSchema => ({
  specVersion: '4',
  id: 'trip',
  title: 'Trip',
  model: {
    fields: [
      {
        key: 'country',
        type: 'radio',
        label: 'Country',
        options: [
          { value: 'CH', label: 'Switzerland' },
          { value: 'DE', label: 'Germany' },
        ],
      },
      { key: 'age', type: 'number', label: 'Age' },
      { key: 'terms', type: 'checkbox', label: 'Terms' },
      { key: 'address', type: 'group', fields: [{ key: 'city', type: 'text', label: 'City' }] },
      { key: 'canton', type: 'text', label: 'Canton' },
      { key: 'reason', type: 'text', label: 'Reason' },
      {
        key: 'items',
        type: 'repeater',
        label: 'Items',
        fields: [
          { key: 'qty', type: 'number', label: 'Quantity' },
          { key: 'note', type: 'text', label: 'Note' },
        ],
      },
    ],
  },
  logic: { rules },
})

const visibleRule: LogicRule = {
  target: 'canton',
  kind: 'visible',
  cel: compileGroup(condition),
  editor: condition,
}

describe('every rule in the form', () => {
  test('grouped by what each is about, in the order the form asks, under its name', () => {
    const document = form([{ target: 'reason', kind: 'required', cel: 'age != null && age < 18.0' }, visibleRule])

    expect(rulesOverview(document, english).map((group) => group.targetLabel)).toEqual(['Canton', 'Reason'])
  })

  test('in words where the condition editor wrote it, and as CEL where somebody did', () => {
    const document = form([visibleRule, { target: 'reason', kind: 'required', cel: 'age != null && age < 18.0' }])
    const [canton, reason] = rulesOverview(document, english)

    expect(canton?.rules[0]).toMatchObject({
      kindLabel: 'Show this field when',
      sentence: 'Country is Switzerland or (Age is at least 18 and Terms is Yes)',
    })
    // No words invented for an expression the editor did not write.
    expect(reason?.rules[0]?.sentence).toBeUndefined()
    expect(reason?.rules[0]?.written).toBe('age != null && age < 18.0')
  })

  test('a rule on a field in a repeater row is listed under that field', () => {
    // A row's rule names its target `items[].note`; a dotted guess at the path would
    // put it at the end under its raw target, as though no field had that name.
    const rule: LogicRule = { target: 'items[].note', kind: 'visible', cel: 'item.qty > 3.0' }

    expect(rulesOverview(form([rule]), english)).toEqual([expect.objectContaining({ target: 'items[].note', targetLabel: 'Note' })])
  })

  test('and in the author’s language, "and" and "or" included', () => {
    expect(rulesOverview(form([visibleRule]), german)[0]?.rules[0]?.sentence).toBe('Country ist Switzerland oder (Age ist mindestens 18 und Terms ist Ja)')
  })
})

describe('why a field is shown or hidden now', () => {
  const engineSays = (document: FormSchema, value: Record<string, unknown>, path: string) =>
    createFormEngine({
      schema: document,
      initialValue: value,
      capabilities: CLOCK,
    }).getFieldSnapshot([path])

  test('says what each comparison found, so a hidden field says why', () => {
    const verdict = explainRule(visibleRule, form([visibleRule]), { country: 'DE', age: 12 }, english, capabilities)

    expect(verdict).toEqual({
      outcome: 'fails',
      effect: 'Hidden now.',
      because: ['Country is Switzerland: no — it is Germany', 'Age is at least 18: no — it is 12', 'Terms is Yes: no — it is not answered'],
    })
  })

  test('says an answer that is not a plain value as data, not as "[object Object]"', () => {
    // A submission is untrusted: a country answered with a record was written out as
    // "it is [object Object]", which says nothing of what was found.
    const verdict = explainRule(visibleRule, form([visibleRule]), { country: { code: 'DE' }, age: 12 }, english, capabilities)

    expect(verdict?.because[0]).toBe('Country is Switzerland: no — it is {"code":"DE"}')
  })

  test('says an answer JSON cannot write as String writes it', () => {
    // A preview's answers are the engine's, which a host may hand a bigint or NaN that no
    // stored submission holds: said as JSON, the bigint threw and took the whole
    // explanation with it, and NaN read "null", as though nothing were answered.
    const verdict = explainRule(visibleRule, form([visibleRule]), { country: 41n, age: Number.NaN }, english, capabilities)

    expect(verdict?.because.slice(0, 2)).toEqual(['Country is Switzerland: no — it is 41', 'Age is at least 18: no — it is NaN'])
  })

  test('and agrees with the engine about the same answers', () => {
    // The point of the explanation. Shown, hidden, shown: each verdict is checked
    // against what the engine did with the same rule and the same answers.
    const document = form([visibleRule])
    for (const answers of [{ country: 'CH' }, { country: 'DE', age: 12 }, { age: 30, terms: true }, {}]) {
      const verdict = explainRule(visibleRule, document, answers, english, capabilities)
      expect(verdict?.outcome === 'fails', JSON.stringify(answers)).toBe(!engineSays(document, answers, 'canton').visible)
    }
  })

  test('and when a rule cannot be decided, says that the field is shown because of it', () => {
    // A hand-written rule reading into a group nobody filled throws, and a `visible`
    // rule that throws shows its field — the case an author most needs explained,
    // because the field is there and the condition says it should not be.
    const throwing: LogicRule = { target: 'canton', kind: 'visible', cel: 'address.city == "Bern"' }
    const document = form([throwing])

    const verdict = explainRule(throwing, document, {}, english, capabilities)

    expect(verdict?.outcome).toBe('undecided')
    expect(verdict?.effect).toMatch(/^Shown now, because the rule cannot be decided/)
    expect(engineSays(document, {}, 'canton').visible).toBe(true)
  })

  // A call the document's version does not have is not there for it, and the engine refuses the
  // document or fails the rule as it runs (0255). Compiled without the version, the overview
  // explained such a rule as decided: a verdict the form never gives, shown to the author as though
  // it did. `dec` of a number is one of them, read here from an answer the checker cannot type.
  test.each(['hasRole("reviewer")', 'roundSignificant(dec("1.5"), 2) == dec("1.5")', 'dec(age) > dec("10")'])(
    'and %s, a call the document’s version does not have, cannot be decided',
    (cel) => {
      const rule: LogicRule = { target: 'canton', kind: 'visible', cel }
      const viewer = fixedCapabilities({ nowMs: 0, today: '2026-10-09', random: 0.5, roles: ['reviewer'] })
      const answers = { age: 20 }

      expect(explainRule(rule, form([rule]), answers, english, viewer)?.outcome).toBe('undecided')
      expect(explainRule(rule, { ...form([rule]), specVersion: '7' }, answers, english, viewer)?.outcome).toBe('holds')
    },
  )

  test('and for a required rule, what that does to the field', () => {
    const rule: LogicRule = { target: 'reason', kind: 'required', cel: 'age != null && age < 18.0' }
    const document = form([rule])

    expect(explainRule(rule, document, { age: 12 }, english, capabilities)?.effect).toBe('Required now.')
    expect(engineSays(document, { age: 12 }, 'reason').required).toBe(true)
  })

  // An offered rule is decided by a condition, as a visible one is. Without an effect of its own the
  // overview listed it with nothing to say, and an author could not see why somebody lacks an
  // option — nor, with two such rules on one field, which option each is about.
  test('and for an offered rule, whether its option is offered now, as the engine withdraws it', () => {
    const rule: LogicRule = { target: 'country', kind: 'offered', option: 'DE', cel: 'age != null && age >= 18.0' }
    const document = { ...form([rule]), specVersion: '7' as const }

    expect(explainRule(rule, document, { age: 30 }, english, capabilities)?.effect).toBe('“Germany” is offered now.')
    expect(explainRule(rule, document, { age: 12 }, english, capabilities)?.effect).toBe('“Germany” is not offered now; a value already chosen stays.')
    expect(explainRule(rule, document, { age: 12 }, german, capabilities)?.effect).toBe(
      '„Germany“ wird jetzt nicht angeboten; ein schon gewählter Wert bleibt.',
    )
    expect(engineSays(document, { age: 12 }, 'country').withdrawn).toEqual(['DE'])
  })

  // The case an author most needs explained, as for visible: a rule that cannot be evaluated
  // withdraws nothing, so the option is there while the condition says it should not be.
  test('and when an offered rule cannot be decided, says that the option is offered because of it', () => {
    const throwing: LogicRule = { target: 'country', kind: 'offered', option: 'DE', cel: 'address.city == "Bern"' }
    const document = { ...form([throwing]), specVersion: '7' as const }

    expect(explainRule(throwing, document, {}, english, capabilities)?.effect).toMatch(/^“Germany” is offered now, because the rule cannot be decided/)
    expect(engineSays(document, {}, 'country').withdrawn).toEqual([])
  })

  test('and no verdict for a rule in a repeater row, which has one per row', () => {
    // Evaluated against the form as a whole, `item` is not a variable and the rule
    // throws — so the overview would say "Shown now, because the rule cannot be
    // decided" about a note the engine hides in every row with three or fewer.
    const rule: LogicRule = { target: 'items[].note', kind: 'visible', cel: 'item.qty > 3.0' }
    const answers = { items: [{ qty: 1 }] }

    expect(explainRule(rule, form([rule]), answers, english, capabilities)).toBeUndefined()
  })

  test('and nothing for a calculation or a check, which a condition does not decide', () => {
    const rule: LogicRule = { target: 'reason', kind: 'computed', cel: '"x"' }

    expect(explainRule(rule, form([rule]), {}, english, capabilities)).toBeUndefined()
  })
})

describe('why a field in a repeater row is shown or hidden now, row by row', () => {
  /**
   * A row's rule has one verdict per row, so the overview gave it none rather than a
   * wrong one: evaluated against the form as a whole, `item` is not a variable and the
   * rule throws. Each row is evaluated the way the engine evaluates it — the form's
   * answers, `item` bound to the row with every field of the row present, and `index`.
   */
  const engineSays = (document: FormSchema, value: Record<string, unknown>, path: (string | number)[]) =>
    createFormEngine({ schema: document, initialValue: value, capabilities: CLOCK }).getFieldSnapshot(path)

  const inRow: ConditionGroup = {
    join: 'all',
    conditions: [
      { field: 'items[].qty', operator: 'isAtLeast', value: 4, answer: 'number' },
      { field: 'country', operator: 'is', value: 'CH', answer: 'choice' },
    ],
  }
  const rowRule: LogicRule = {
    target: 'items[].note',
    kind: 'visible',
    cel: compileGroup(inRow),
    editor: inRow,
  }

  test('says, for each row, what the rule does there and why', () => {
    const rows = explainRows(rowRule, form([rowRule]), { country: 'CH', items: [{ qty: 1 }, { qty: 5 }] }, english, capabilities)

    expect(rows).toEqual([
      {
        row: 1,
        label: 'Row 1',
        outcome: 'fails',
        effect: 'Hidden now.',
        because: ['Quantity in this row is at least 4: no — it is 1', 'Country is Switzerland: yes'],
      },
      {
        row: 2,
        label: 'Row 2',
        outcome: 'holds',
        effect: 'Shown now.',
        because: ['Quantity in this row is at least 4: yes', 'Country is Switzerland: yes'],
      },
    ])
  })

  test('and agrees with the engine about every row', () => {
    // The third row has no quantity: the engine fills the row's fields with null before
    // evaluating, so the comparison is decided rather than thrown on a missing key.
    const document = form([rowRule])
    for (const answers of [
      { country: 'CH', items: [{ qty: 1 }, { qty: 5 }, {}] },
      { country: 'DE', items: [{ qty: 9 }] },
      { items: [{ qty: 4 }, { note: 'x' }] },
    ]) {
      const rows = explainRows(rowRule, document, answers, english, capabilities) ?? []
      expect(rows).toHaveLength(answers.items.length)
      rows.forEach((verdict, at) => {
        expect(verdict.outcome === 'fails', `${JSON.stringify(answers)} row ${String(at)}`).toBe(!engineSays(document, answers, ['items', at, 'note']).visible)
      })
    }
  })

  test('and binds `index` and a field nobody typed into, as the engine does', () => {
    // Written by hand: the second row onward, and a row whose note was never touched.
    // Without `index` the first throws; without the row's fields present the second
    // does, and both would be explained as "cannot be decided".
    const byIndex: LogicRule = { target: 'items[].note', kind: 'visible', cel: 'index > 0' }
    const untouched: LogicRule = { target: 'items[].note', kind: 'visible', cel: 'item.note == null' }
    const answers = { items: [{ qty: 1 }, { qty: 2 }] }

    expect(explainRows(byIndex, form([byIndex]), answers, english, capabilities)?.map((row) => row.outcome)).toEqual(['fails', 'holds'])
    expect(explainRows(untouched, form([untouched]), answers, english, capabilities)?.map((row) => row.outcome)).toEqual(['holds', 'holds'])
    for (const at of [0, 1]) {
      expect(engineSays(form([byIndex]), answers, ['items', at, 'note']).visible).toBe(at > 0)
      expect(engineSays(form([untouched]), answers, ['items', at, 'note']).visible).toBe(true)
    }
  })

  test('and with no rows, has nothing to say about any', () => {
    expect(explainRows(rowRule, form([rowRule]), {}, english, capabilities)).toEqual([])
    expect(explainRows(rowRule, form([rowRule]), { items: [] }, english, capabilities)).toEqual([])
  })

  test('in the author’s language', () => {
    const [first] = explainRows(rowRule, form([rowRule]), { items: [{ qty: 1 }] }, german, capabilities) ?? []

    expect(first?.label).toBe('Zeile 1')
    expect(first?.effect).toBe('Jetzt verborgen.')
  })

  test('and nothing for a rule about the whole form, which `explainRule` explains', () => {
    expect(explainRows(visibleRule, form([visibleRule]), { country: 'CH' }, english, capabilities)).toBeUndefined()
  })
})

describe('a field keyed after a name every object has', () => {
  // The answers were read with `answers[key]`, so an unanswered field keyed `constructor`
  // was bound as `function Object`: the rule could not be decided, and the overview said the
  // field was shown because of it beside a preview whose engine had decided it (0185).
  const contractor = (rules: LogicRule[]): FormSchema => ({
    specVersion: '4',
    id: 'works',
    title: 'Works',
    model: {
      fields: [
        { key: 'constructor', type: 'text', label: 'Contractor' },
        { key: 'canton', type: 'text', label: 'Canton' },
        {
          key: 'items',
          type: 'repeater',
          label: 'Items',
          fields: [
            { key: 'toString', type: 'text', label: 'Label' },
            { key: 'note', type: 'text', label: 'Note' },
          ],
        },
      ],
    },
    logic: { rules },
  })
  const engineFor = (document: FormSchema, value: Record<string, unknown>) => createFormEngine({ schema: document, initialValue: value, capabilities: CLOCK })

  test('decides a rule on the form that reads it unanswered, as the engine does', () => {
    const rule: LogicRule = { target: 'canton', kind: 'visible', cel: 'constructor == "ACME"' }
    const document = contractor([rule])

    expect(explainRule(rule, document, {}, english, capabilities)?.outcome).toBe('fails')
    expect(engineFor(document, {}).getFieldSnapshot(['canton']).visible).toBe(false)
  })

  test('and a rule in a row that reads it unanswered, as the engine does', () => {
    // The row was spread from what arrived and filled where `item[key] === undefined`, which
    // an inherited name never is, so the field nobody typed into was not bound as null.
    const rule: LogicRule = { target: 'items[].note', kind: 'visible', cel: 'item.toString == "x"' }
    const document = contractor([rule])
    const answers = { items: [{ note: 'a' }] }

    expect(explainRows(rule, document, answers, english, capabilities)?.map((row) => row.outcome)).toEqual(['fails'])
    expect(engineFor(document, answers).getFieldSnapshot(['items', 0, 'note']).visible).toBe(false)
  })

  test('and a rule in a row with a member keyed constructor, read by the rule or not', () => {
    // The row is bound with every member it declares, `constructor` among them as null, and
    // the expression library told a map by its `constructor`: a row holding one of its own
    // was no map to it, so every rule on the row was undecided, whatever it read (0185).
    const rule: LogicRule = { target: 'items[].note', kind: 'visible', cel: 'item.qty > 10.0' }
    const document = {
      specVersion: '4',
      id: 'works',
      title: 'Works',
      model: {
        fields: [
          {
            key: 'items',
            type: 'repeater',
            label: 'Items',
            fields: [
              { key: 'qty', type: 'number', label: 'Qty' },
              { key: 'note', type: 'text', label: 'Note' },
              { key: 'constructor', type: 'text', label: 'Contractor' },
            ],
          },
        ],
      },
      logic: { rules: [rule] },
    } as FormSchema
    const answers = { items: [{ qty: 2.5 }] }

    expect(explainRows(rule, document, answers, english, capabilities)?.map((row) => row.outcome)).toEqual(['fails'])
    expect(engineFor(document, answers).getFieldSnapshot(['items', 0, 'note']).visible).toBe(false)
  })
})
