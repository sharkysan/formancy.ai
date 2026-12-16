import { describe, expect, test } from 'vitest'
import type { LogicRule } from './rules.js'
import type { FormSchema } from './types.js'
import { validateSchema } from './validate.js'
import { offerableOptions } from './offered-errors.js'

/**
 * `kind: "offered"` — a rule that keeps one of a field's own options on offer while its expression
 * holds, and withdraws it from what can be newly chosen while it does not (spec 7, 0262).
 *
 * What a document may name with one is checked here; what the engine withdraws is
 * `packages/core/src/offered.test.ts`'s.
 */
const STATUS = [
  { value: 'draft', label: 'Draft' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const formWith = (rules: unknown[], specVersion = '7'): FormSchema =>
  ({
    specVersion,
    id: 'review',
    title: 'Review',
    model: {
      fields: [
        { key: 'status', type: 'select', label: 'Status', options: STATUS },
        { key: 'decision', type: 'radio', label: 'Decision', options: STATUS },
        { key: 'labels', type: 'selectboxes', label: 'Labels', options: STATUS },
        { key: 'region', type: 'select', label: 'Region', optionsSource: 'regions' },
        // A list of ticks may name a source beside options of its own — the schema forbids the pair
        // only on a select — and then draws the source's rows, never the options it lists.
        { key: 'tags', type: 'selectboxes', label: 'Tags', optionsSource: 'tags', options: STATUS },
        { key: 'note', type: 'text', label: 'Note' },
        { key: 'order', type: 'ranking', label: 'Order', options: STATUS },
        { key: 'scores', type: 'matrix', label: 'Scores', rows: [{ value: 'speed', label: 'Speed' }], options: STATUS },
        { key: 'meta', type: 'group', label: 'Meta', fields: [{ key: 'state', type: 'select', label: 'State', options: STATUS }] },
        { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'phase', type: 'select', label: 'Phase', options: STATUS }] },
      ],
    },
    logic: { rules },
  }) as unknown as FormSchema

const errorsOf = (schema: FormSchema) => {
  const result = validateSchema(schema)
  return result.valid ? [] : result.errors
}

const offered = (target: string, option: string): LogicRule => ({ target, kind: 'offered', option, cel: 'hasRole("admin")' })

describe('an offered rule', () => {
  // The rule the kind exists for: «rejected» is on offer to an administrator, and to nobody else.
  test('naming one of a select’s own options is valid in a version 7 document', () => {
    expect(errorsOf(formWith([offered('status', 'rejected')]))).toEqual([])
  })

  // A radio group and a list of ticks choose from their own options as a select does, so the rule
  // means the same on each; refusing them would push an author to a dropdown for no reason. A field
  // in a group has a place on the form of its own, as one at the top has.
  test('on a radio group, a list of ticks or a select in a group is valid too', () => {
    expect(errorsOf(formWith([offered('decision', 'rejected'), offered('labels', 'draft'), offered('meta.state', 'approved')]))).toEqual([])
  })

  // A version 6 reader has never heard of the kind: ignoring it would offer the option to everybody
  // without a word, so the version that may carry it is named instead (0051).
  test('in a version 6 document is refused by name, once', () => {
    expect(errorsOf(formWith([offered('status', 'rejected')], '6'))).toMatchObject([{ path: '/logic/rules/0/kind', code: 'version.ruleKind' }])
  })

  // Without an option the rule names nothing to withdraw, and a reader would have to guess which.
  test('without an option is refused at the option', () => {
    expect(errorsOf(formWith([{ target: 'status', kind: 'offered', cel: 'true' }]))).toMatchObject([{ path: '/logic/rules/0/option', code: 'shape.required' }])
  })

  // An empty option names no value any field can offer, and the schema says so before the field is read.
  test('with an empty option is refused at the option', () => {
    expect(errorsOf(formWith([offered('status', '')]))).toMatchObject([{ path: '/logic/rules/0/option', code: 'shape.empty' }])
  })

  // An option on any other kind would be read by nobody, so an author who believed a visible rule
  // could hide one option is told so rather than shown a form that ignores it.
  test('is the only kind that may carry an option', () => {
    expect(errorsOf(formWith([{ target: 'status', kind: 'visible', option: 'draft', cel: 'true' }]))).toMatchObject([
      { path: '/logic/rules/0/option', code: 'shape.notAllowed' },
    ])
  })

  // A misspelt value withdraws nothing, silently: everybody would be offered «rejected» while the
  // document looked as though it prevented that.
  test('naming a value its field does not list is refused, saying which', () => {
    expect(errorsOf(formWith([offered('status', 'Rejected')]))).toMatchObject([
      { path: '/logic/rules/0/option', code: 'rule.unknownOption', values: { target: 'status', option: 'Rejected' } },
    ])
  })

  // A source's rows are the deployment's, not the document's to name: a value valid today could be
  // gone from the source tomorrow, and the rule would withdraw nothing again.
  test('on a select whose options come from a source is refused', () => {
    expect(errorsOf(formWith([offered('region', 'north')]))).toMatchObject([{ path: '/logic/rules/0/option', code: 'rule.unknownOption' }])
  })

  // The same for a list of ticks with a source, even one that lists the value among options of its
  // own: it draws the source's rows, so the rule would validate and withdraw nothing, unnoticed.
  test('on a list of ticks whose options come from a source is refused, though it lists the value', () => {
    expect(errorsOf(formWith([offered('tags', 'rejected')]))).toMatchObject([{ path: '/logic/rules/0/option', code: 'rule.unknownOption' }])
  })

  // A text field has no options at all, so the rule could never do anything.
  test('on a field with no options is refused', () => {
    expect(errorsOf(formWith([offered('note', 'draft')]))).toMatchObject([{ path: '/logic/rules/0/option', code: 'rule.unknownOption' }])
  })

  // A ranking orders every option it lists and a matrix's options are its scale: neither chooses
  // one, so there is no choice to withdraw one from, and no control would draw the rule.
  test.each(['order', 'scores'])('on %s, which uses every option it lists, is refused', (target) => {
    expect(errorsOf(formWith([offered(target, 'draft')]))).toMatchObject([{ path: '/logic/rules/0/option', code: 'rule.unknownOption' }])
  })

  // A row's options would be withdrawn row by row with nothing to say which row's answers decide
  // it; the field outside the repeater is where an option is offered or not.
  test('inside a repeater row is refused at its target', () => {
    expect(errorsOf(formWith([offered('items[].phase', 'rejected')]))).toMatchObject([{ path: '/logic/rules/0/target', code: 'rule.offeredInRow' }])
  })

  // One mistake, one error: a target no field has is refused for that already, and a second error
  // about its options would send the author looking for options on a field that does not exist.
  test('aimed at no field is refused once, for the target', () => {
    expect(errorsOf(formWith([offered('nothing', 'draft')]))).toMatchObject([{ path: '/logic/rules/0/target', code: 'rule.unknownTarget' }])
  })
})

describe('two offered rules on one field', () => {
  // Each keeps a different option on offer, so they are two rules and not two answers to one
  // question: keyed by kind and target alone, the second was refused as a duplicate.
  test('naming different options are both valid', () => {
    expect(errorsOf(formWith([offered('status', 'rejected'), offered('status', 'approved')]))).toEqual([])
  })

  // Two rules about the same option would have no defined winner, as two visibility rules have none.
  test('naming the same option are refused as a duplicate', () => {
    expect(errorsOf(formWith([offered('status', 'rejected'), offered('status', 'rejected')]))).toMatchObject([
      { path: '/logic/rules/1', code: 'rule.duplicate' },
    ])
  })

  // The sentence said a field carries one rule per kind, which is not true of this one: an author
  // told so would delete the rule for the other option too.
  test('says a field carries one per option, in the duplicate’s sentence', () => {
    const [duplicate] = errorsOf(formWith([offered('status', 'rejected'), offered('status', 'rejected')]))

    expect(duplicate?.message).toMatch(/one per option/)
  })
})

describe('the options an offered rule may name', () => {
  // The one answer the validator and the builders' option picker both read: if they disagreed, the
  // picker would offer a value the validator refuses every time.
  test('are a choice field’s own, and none on anything else', () => {
    const def = (over: Record<string, unknown>) => ({ key: 'f', label: 'F', ...over }) as never

    expect(offerableOptions(def({ type: 'select', options: STATUS })).map((option) => option.value)).toEqual(['draft', 'approved', 'rejected'])
    expect(offerableOptions(def({ type: 'radio', options: STATUS }))).toHaveLength(3)
    expect(offerableOptions(def({ type: 'selectboxes', options: STATUS }))).toHaveLength(3)
    expect(offerableOptions(def({ type: 'ranking', options: STATUS }))).toEqual([])
    expect(offerableOptions(def({ type: 'matrix', options: STATUS }))).toEqual([])
    expect(offerableOptions(def({ type: 'select', optionsSource: 'regions' }))).toEqual([])
    expect(offerableOptions(def({ type: 'selectboxes', optionsSource: 'tags', options: STATUS }))).toEqual([])
    expect(offerableOptions(undefined)).toEqual([])
  })
})
