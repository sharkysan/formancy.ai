import { describe, expect, test } from 'vitest'
import type { LogicRule } from './rules.js'
import type { FieldDef, FormSchema } from './types.js'
import { validateSchema } from './validate.js'

/**
 * `kind: "suggest"`, the rule kind version 7 opened with (0249): a value written into a field until
 * somebody answers it. What a document may aim one at is checked here; what the engine does with
 * one is `packages/core/src/suggest.test.ts`'s.
 */
const formWith = (rules: LogicRule[], extra: FieldDef[] = [], specVersion = '7'): FormSchema =>
  ({
    specVersion,
    id: 'visit',
    title: 'Visit',
    model: {
      fields: [
        { key: 'visited', type: 'date', label: 'Visited' },
        { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'on', type: 'date', label: 'On' }] },
        { key: 'contact', type: 'group', label: 'Contact', fields: [{ key: 'town', type: 'text', label: 'Town' }] },
        { key: 'note', type: 'static', label: 'Read this first.' },
        ...extra,
      ],
    },
    logic: { rules },
  }) as FormSchema

const errorsOf = (schema: FormSchema) => {
  const result = validateSchema(schema)
  return result.valid ? [] : result.errors.map(({ path, code }) => ({ path, code }))
}

const suggest = (target: string, cel = 'string(today()).substring(0, 10)'): LogicRule => ({ target, kind: 'suggest', cel })

describe('a suggest rule', () => {
  test('on a field at the top or inside a group is valid in a version 7 document', () => {
    // Refusing every dotted target would take away a suggestion on a field in a group, which has
    // an answer of its own and is released by typing as one at the top is.
    expect(errorsOf(formWith([suggest('visited'), suggest('contact.town', 'visited')]))).toEqual([])
  })

  test('reading another suggestion that reads it back is valid: a pair is the engine’s to judge (0250)', () => {
    // Control. Whether two suggestions reading each other are alone in their loop is a question of
    // the whole graph, which the engine's order answers; a refusal here would refuse every pair.
    expect(errorsOf(formWith([suggest('visited', 'contact.town'), suggest('contact.town', 'visited')]))).toEqual([])
  })

  test('in a version 6 document is refused by name', () => {
    // A version 6 reader has never heard of the kind: ignoring it would drop the suggestion
    // without a word, so the version that may carry it is named instead (0051).
    expect(errorsOf(formWith([suggest('visited')], [], '6'))).toEqual([{ path: '/logic/rules/0/kind', code: 'version.ruleKind' }])
  })

  test('on a field in a repeater’s rows is refused', () => {
    // Whether somebody answered the field is kept for one field: a row added, moved or removed
    // has none of its own, so the suggestion would write over a row somebody answered.
    expect(errorsOf(formWith([suggest('items[].on')]))).toEqual([{ path: '/logic/rules/0/target', code: 'rule.suggestInRow' }])
  })

  test.each(['contact', 'items'])('aimed at the whole of %s, a container, is refused', (target) => {
    // Typing into a field inside, or adding a row, is not a write to the container, so nothing
    // would release the suggestion, and it would write over the answers in it on every pass.
    expect(errorsOf(formWith([suggest(target, 'null')]))).toEqual([{ path: '/logic/rules/0/target', code: 'rule.suggestOnContainer' }])
  })

  test('on a static field is refused', () => {
    // A static field collects no answer: the engine drops anything written to it, and a rule
    // aimed at one would validate and do nothing, the documented-but-inert failure.
    expect(errorsOf(formWith([suggest('note', "'x'")]))).toEqual([{ path: '/logic/rules/0/target', code: 'rule.suggestOnStatic' }])
  })

  test('on a field with a default is refused', () => {
    // Both fill a new form: the suggestion would overwrite the default before anybody saw it,
    // and the author would not know which of the two the form starts with.
    const withDefault: FieldDef = { key: 'arrived', type: 'date', label: 'Arrived', default: '2026-01-01' }
    expect(errorsOf(formWith([suggest('arrived')], [withDefault]))).toEqual([{ path: '/logic/rules/0/target', code: 'rule.suggestWithDefault' }])
  })

  test('beside a computed rule on the same field is refused', () => {
    // A computed field is the engine's whatever is typed (0181), so nobody could ever answer the
    // suggestion: two writers, and the person never one of them.
    const rules: LogicRule[] = [{ target: 'visited', kind: 'computed', cel: 'string(today()).substring(0, 10)' }, suggest('visited')]
    expect(errorsOf(formWith(rules))).toEqual([{ path: '/logic/rules/1/target', code: 'rule.suggestOnComputed' }])
  })

  test('on a field inside a group a computed rule writes whole is refused', () => {
    // The computed rule writes the whole group, the suggested field with it, whatever is typed:
    // the suggestion and the person's answer would both be overwritten on every pass.
    const rules: LogicRule[] = [{ target: 'contact', kind: 'computed', cel: "{'town': 'Bern'}" }, suggest('contact.town', "'Basel'")]
    expect(errorsOf(formWith(rules))).toEqual([{ path: '/logic/rules/1/target', code: 'rule.suggestInComputed' }])
  })

  test('on a field whose name only begins like a computed one is valid', () => {
    // Matched by name alone, a computed `contact` would have refused a suggestion on `contacted`,
    // a field of its own that no computed rule writes.
    const contacted: FieldDef = { key: 'contacted', type: 'text', label: 'Contacted' }
    const rules: LogicRule[] = [{ target: 'contact', kind: 'computed', cel: "{'town': 'Bern'}" }, suggest('contacted', "'yes'")]
    expect(errorsOf(formWith(rules, [contacted]))).toEqual([])
  })

  test('twice on one field is refused as every kind is', () => {
    // Two suggestions would have no defined winner, and the rule that says so for every kind
    // must say so for this one too.
    expect(errorsOf(formWith([suggest('visited'), suggest('visited', "'2026-01-01'")]))).toEqual([{ path: '/logic/rules/1', code: 'rule.duplicate' }])
  })
})
