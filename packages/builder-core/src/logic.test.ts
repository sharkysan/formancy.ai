import { describe, expect, test } from 'vitest'
import type { FormSchema, LogicRule } from '@formancy/spec'
import {
  RULE_KIND_CHOICES,
  comparisonLabel,
  composeRule,
  ruleSays,
  ruleTakesMessage,
  draftIsComplete,
  offerableOptionsAt,
  kindCarriesCondition,
  kindWrites,
  operatorLabel,
  referencedMessages,
  ruleKindHint,
  ruleKindLabel,
  ruleKindsFor,
  ruleTargetFor,
} from './logic.js'
import { RULE_KINDS, SPEC_VERSIONS } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import { BUILDER_MESSAGES_DE } from './messages-de.js'
import { createBuilderText } from './messages.js'
import type { ConditionDraft } from './condition-draft.js'

/** A draft of nothing yet, for the kinds that write no condition. */
const NOTHING: ConditionDraft = { join: 'all', items: [] }

/**
 * What a builder offers when somebody writes a rule.
 *
 * This was a table and four helpers inside React's logic panel, which made every
 * one of them testable only by rendering a React tree — and made a second
 * builder a choice between importing React or writing the table again. Two
 * copies drift the first time the format grows a kind: one builder would offer
 * it, the other would not, and nobody using one of them could see the
 * difference.
 */
const paged: FormSchema = {
  specVersion: '3',
  id: 'trip',
  title: 'Trip',
  model: {
    fields: [
      {
        key: 'about',
        type: 'page',
        label: 'About you',
        fields: [{ key: 'needsVisa', type: 'checkbox', label: 'Do you need a visa?' }],
      },
      {
        key: 'visa',
        type: 'page',
        label: 'Visa details',
        fields: [{ key: 'passport', type: 'text', label: 'Passport' }],
      },
    ],
  },
} as unknown as FormSchema

describe('which kinds a builder offers', () => {
  test('covers every kind the format defines, so none is unreachable', () => {
    // Derived from the spec's own list. A kind added to the format and not to
    // this table is a kind no builder can write — which is the wizard's shape
    // all over again, and how `check` and `skip` shipped reachable only by hand.
    expect([...RULE_KIND_CHOICES].map((choice) => choice.id).sort()).toEqual([...RULE_KINDS].sort())
  })

  test('offers a page only what a page can carry', () => {
    // `visible` on a page is refused by the validator — a page has no data path —
    // so offering it would be offering a choice refused every time.
    expect(ruleKindsFor('page').map((choice) => choice.id)).toEqual(['skip'])
  })

  test('and never offers a field the one that is about a page', () => {
    expect(ruleKindsFor('field').map((choice) => choice.id)).not.toContain('skip')
  })

  test('and every kind says what it does, in words rather than in its name', () => {
    for (const choice of RULE_KIND_CHOICES) {
      expect(choice.label.length, choice.id).toBeGreaterThan(6)
      expect(choice.hint.length, choice.id).toBeGreaterThan(20)
    }
  })
})

describe('where a suggestion is offered (0249)', () => {
  // A suggest rule is refused in more places than any other kind. Offered everywhere, the select
  // would hold a choice the validator refuses on a row, a group, a static field, a field with a
  // default or a computed rule, and in any document before version 7 — the builder offering what
  // publishing then refuses.
  const document = {
    specVersion: '7',
    id: 'visit',
    title: 'Visit',
    model: {
      fields: [
        { key: 'visited', type: 'date', label: 'Visited' },
        { key: 'arrived', type: 'date', label: 'Arrived', default: '2026-01-01' },
        { key: 'total', type: 'number', label: 'Total' },
        { key: 'note', type: 'static', label: 'Read this first.' },
        { key: 'contact', type: 'group', label: 'Contact', fields: [{ key: 'town', type: 'text', label: 'Town' }] },
        { key: 'address', type: 'group', label: 'Address', fields: [{ key: 'zip', type: 'text', label: 'Zip' }] },
        { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'on', type: 'date', label: 'On' }] },
      ],
    },
    logic: {
      rules: [
        { target: 'total', kind: 'computed', cel: '1.0' },
        { target: 'address', kind: 'computed', cel: "{'zip': '3000'}" },
      ],
    },
  } as FormSchema
  const offered = (target: string, at: FormSchema = document): boolean =>
    ruleKindsFor('field', { document: at, target }).some((choice) => choice.id === 'suggest')

  test('on a field with an answer of its own, at the top or in a group', () => {
    expect([offered('visited'), offered('contact.town')]).toEqual([true, true])
  })

  test('and nowhere the validator refuses one', () => {
    const refused = ['arrived', 'total', 'note', 'contact', 'address.zip', 'items', 'items[].on']
    expect(refused.filter((target) => offered(target))).toEqual([])
  })

  test('on a field another suggestion reads, so the second of a pair is offered too (0250)', () => {
    // Control: the validator sees no loop, and the engine allows this one. Refused here, an author
    // could write one half of litres and cubic metres and never the other.
    const paired = {
      ...document,
      logic: { rules: [...(document.logic?.rules ?? []), { target: 'contact.town', kind: 'suggest', cel: 'string(visited)' }] },
    } as FormSchema
    expect(offered('visited', paired)).toBe(true)
  })

  test('nor in a document of a version before 7, which cannot hold one', () => {
    expect(offered('visited', { ...document, specVersion: '6' })).toBe(false)
  })

  test('nor where the panel does not say which field the rule is for', () => {
    // Without a target there is no knowing whether the validator would take one.
    expect(ruleKindsFor('field').map((choice) => choice.id)).not.toContain('suggest')
  })
})

describe('an offered rule the editor composes (0262)', () => {
  const noted: ConditionDraft = { join: 'all', items: [{ field: 'note', operator: 'isAnswered', text: '' }] }
  const fields = [{ path: 'note', label: 'Note', kind: 'text' as const, options: [] }]
  const status = [
    { value: 'draft', label: 'Draft' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: { $t: 'status.rejected' } },
  ]
  const document = {
    specVersion: '7',
    id: 'review',
    title: 'Review',
    model: {
      fields: [
        { key: 'status', type: 'select', label: 'Status', options: status },
        { key: 'decision', type: 'radio', label: 'Decision', options: status },
        { key: 'order', type: 'ranking', label: 'Order', options: status },
        { key: 'region', type: 'select', label: 'Region', optionsSource: 'regions' },
        { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'phase', type: 'select', label: 'Phase', options: status }] },
        { key: 'note', type: 'text', label: 'Note' },
      ],
    },
    i18n: { defaultLocale: 'en', messages: { en: { 'status.rejected': 'Rejected' } } },
  } as unknown as FormSchema
  const offeredOn = (target: string, at: FormSchema = document): boolean =>
    ruleKindsFor('field', { document: at, target }).some((choice) => choice.id === 'offered')

  // The rule names the option it keeps on offer; composed without it, the schema refuses the rule
  // and the panel's "Add rule" would add nothing.
  test('carries the option it keeps on offer, beside the condition', () => {
    const rule = composeRule({ kind: 'offered', target: 'status', draft: noted, fields, check: '', option: 'rejected' })

    expect(rule).toMatchObject({ target: 'status', kind: 'offered', option: 'rejected' })
    // Written as the condition editor writes every condition: CEL, with the comparison beside it.
    expect(rule.cel).toContain('note')
    expect(rule.editor).toBeDefined()
    const outcome = validateSchema({ ...document, logic: { rules: [rule] } })
    expect(outcome.valid ? [] : outcome.errors).toEqual([])
  })

  // Every other kind refuses an option: a panel still holding one from the kind chosen before
  // would write a rule the schema refuses.
  test('and no other kind carries one, whatever the panel still holds', () => {
    expect(composeRule({ kind: 'visible', target: 'status', draft: noted, fields, check: '', option: 'rejected' })).not.toHaveProperty('option')
  })

  // A rule withdrawing nothing in particular cannot be added: the schema refuses an offered rule
  // without an option, so the button would fail every time it was pressed.
  test('is incomplete without an option, and complete with one', () => {
    expect(draftIsComplete({ kind: 'offered', draft: noted, check: '' })).toBe(false)
    expect(draftIsComplete({ kind: 'offered', draft: noted, check: '', option: '' })).toBe(false)
    expect(draftIsComplete({ kind: 'offered', draft: noted, check: '', option: 'rejected' })).toBe(true)
  })

  // What the picker lists, decided once for both builders from the spec's own answer: a picker
  // offering a ranking's or a source's values would offer an option refused every time.
  test('may name only the options its field chooses from, labelled in the document’s language', () => {
    expect(offerableOptionsAt(document, 'status')).toEqual([
      { value: 'draft', label: 'Draft' },
      { value: 'approved', label: 'Approved' },
      { value: 'rejected', label: 'Rejected' },
    ])
    expect(['order', 'region', 'items[].phase', 'note'].filter((target) => offerableOptionsAt(document, target).length > 0)).toEqual([])
  })

  // A second rule for the same option is a duplicate the validator refuses; the picker lists only
  // the options no offered rule on the field names yet.
  test('and not one another offered rule on the field already names', () => {
    const one = { ...document, logic: { rules: [{ target: 'status', kind: 'offered', option: 'rejected', cel: 'true' }] } } as FormSchema
    expect(offerableOptionsAt(one, 'status').map((option) => option.value)).toEqual(['draft', 'approved'])
    expect(offerableOptionsAt(one, 'decision').map((option) => option.value)).toEqual(['draft', 'approved', 'rejected'])
  })

  // Offered everywhere, the kind select would hold a choice the validator refuses on a ranking, a
  // field with a source, a row, a text field, and in any document before version 7.
  test('is offered on a field with options of its own to withdraw, and nowhere else', () => {
    expect([offeredOn('status'), offeredOn('decision')]).toEqual([true, true])
    expect(['order', 'region', 'items[].phase', 'note'].filter((target) => offeredOn(target))).toEqual([])
    expect(offeredOn('status', { ...document, specVersion: '6' })).toBe(false)
    expect(ruleKindsFor('field').map((choice) => choice.id)).not.toContain('offered')
  })

  // Once every option has a rule, a further one could only duplicate one of them.
  test('and not on a field whose every option an offered rule already names', () => {
    const all = {
      ...document,
      logic: { rules: ['draft', 'approved', 'rejected'].map((option) => ({ target: 'status', kind: 'offered', option, cel: 'true' })) },
    } as FormSchema
    expect(offeredOn('status', all)).toBe(false)
  })
})

describe('what a rule on this node is addressed by', () => {
  test('a field inside a page is its DATA path, not its key path', () => {
    // The bug this replaces: the panel joined the key path, so a rule on
    // `about.needsVisa` was refused with "No field has the data path" — in the
    // builder, for as long as pages have existed.
    expect(ruleTargetFor(paged, ['about', 'needsVisa'])).toEqual({
      target: 'needsVisa',
      on: 'field',
    })
  })

  test('and a page is addressed by its key, because it carries no answer', () => {
    expect(ruleTargetFor(paged, ['visa'])).toEqual({ target: 'visa', on: 'page' })
  })
})

describe('what the editor composes', () => {
  test('a condition rule carries CEL and the structured form beside it', () => {
    const rule = composeRule({
      kind: 'visible',
      target: 'passport',
      draft: { join: 'all', items: [{ field: 'needsVisa', operator: 'is', text: 'true' }] },
      fields: [{ path: 'needsVisa', label: 'Needs a visa', kind: 'boolean', options: [] }],
      check: '',
    })

    expect(rule.kind).toBe('visible')
    expect(typeof rule.cel).toBe('string')
    // The CEL is the single source of truth and the structured form is metadata.
    // If both were evaluable, client and server could disagree about which one
    // meant what, which is the drift this project exists to prevent.
    expect(rule.editor).toBeDefined()
    expect(rule.check).toBeUndefined()
  })

  test('and a check carries a name and no expression at all', () => {
    const rule = composeRule({
      kind: 'check',
      target: 'email',
      draft: NOTHING,
      fields: [],
      check: 'email-not-taken',
    })

    // A rule carrying both would be two rules in one object with no answer to
    // which verdict wins. The schema refuses it, so this does not compose it.
    expect(rule.check).toBe('email-not-taken')
    expect(rule.cel).toBeUndefined()
    expect(rule.editor).toBeUndefined()
  })
})

describe('a validate rule the editor composes (0198)', () => {
  const adult: ConditionDraft = { join: 'all', items: [{ field: 'age', operator: 'isAtLeast', text: '18' }] }
  const fields = [{ path: 'age', label: 'Age', kind: 'number' as const, options: [] }]

  // The message is said for the code the field carries, so the rule needs one of its own.
  test('says its message, under a code of its own on its field', () => {
    const rule = composeRule({ kind: 'validate', target: 'age', draft: adult, fields, check: '', message: ' Travellers must be 18 or older. ', rules: [] })
    expect(rule).toMatchObject({ code: 'condition', message: 'Travellers must be 18 or older.' })
  })

  // Two rules on one field sharing a code with a message is a document the format refuses.
  // Another field's codes are that field's.
  test('takes the next code when the field already has one, and ignores other fields’', () => {
    const rules = [
      { target: 'age', kind: 'validate' as const, cel: 'age < 120', code: 'condition', message: 'Really?' },
      { target: 'other', kind: 'validate' as const, cel: 'true', code: 'condition-2', message: 'Other.' },
    ]
    expect(composeRule({ kind: 'validate', target: 'age', draft: adult, fields, check: '', message: 'Too young.', rules }).code).toBe('condition-2')
  })

  // The editor used to give every rule the code `condition`, which no catalogue words, so the
  // person read "condition". With nothing to say, the engine's own `invalid` is said instead.
  test('without a message carries no code', () => {
    expect(composeRule({ kind: 'validate', target: 'age', draft: adult, fields, check: '' }).code).toBeUndefined()
  })

  // An error that says only that something is wrong leaves the person to guess what would be
  // right, so the editor asks for the words before it adds the rule.
  test('is not complete without a message', () => {
    expect(draftIsComplete({ kind: 'validate', draft: adult, check: '', message: '  ' })).toBe(false)
    expect(draftIsComplete({ kind: 'validate', draft: adult, check: '', message: 'Too young.' })).toBe(true)
  })
})

describe('where a rule may say its own message (0198)', () => {
  // Read against the validator at every version the format has, so the builder cannot offer
  // a message a document of that version refuses, nor withhold one it would hold.
  test('is exactly where the format holds one', () => {
    for (const specVersion of SPEC_VERSIONS) {
      const document = {
        specVersion,
        id: 'f',
        title: 'F',
        model: { fields: [{ key: 'age', type: 'number', label: 'Age' }] },
        logic: { rules: [{ target: 'age', kind: 'validate', cel: 'age >= 18', code: 'adult', message: 'Too young.' }] },
      } as FormSchema
      expect(ruleTakesMessage(specVersion), specVersion).toBe(validateSchema(document).valid)
    }
  })

  // An older document cannot hold one, so the editor does not ask — or no validate rule could
  // be added to it at all.
  test('is not asked for where the document cannot hold one', () => {
    const adult: ConditionDraft = { join: 'all', items: [{ field: 'age', operator: 'isAtLeast', text: '18' }] }
    expect(draftIsComplete({ kind: 'validate', draft: adult, check: '' })).toBe(true)
  })
})

describe('what a rule says, as the logic panel lists it (0198)', () => {
  // An author who wrote a rule's message has to be able to read it back in the list, in the
  // document's own language — a catalogue reference is resolved, not shown as its id.
  test('is its message in the document’s language, and nothing for a rule with none', () => {
    const document = {
      specVersion: '5',
      id: 'f',
      title: 'F',
      i18n: { defaultLocale: 'en', messages: { en: { 'age.adult': 'Travellers must be 18 or older.' } } },
      model: { fields: [{ key: 'age', type: 'number', label: 'Age' }] },
    } as FormSchema
    const said = { target: 'age', kind: 'validate' as const, cel: 'age >= 18', code: 'adult', message: { $t: 'age.adult' } }
    expect(ruleSays(document, said)).toBe('Travellers must be 18 or older.')
    expect(ruleSays(document, { target: 'age', kind: 'visible', cel: 'true' })).toBeUndefined()
  })
})

describe('when a draft is enough to add', () => {
  test('a condition rule needs every comparison to name a field', () => {
    expect(
      draftIsComplete({
        kind: 'visible',
        draft: { join: 'all', items: [{ field: '', operator: 'is', text: '' }] },
        check: '',
      }),
    ).toBe(false)
  })

  test('and a check needs a name, because a check with none asks nobody', () => {
    expect(draftIsComplete({ kind: 'check', draft: NOTHING, check: '   ' })).toBe(false)
    expect(draftIsComplete({ kind: 'check', draft: NOTHING, check: 'visa-eligible' })).toBe(true)
  })

  test('and a calculation needs an expression, because an empty one calculates nothing', () => {
    expect(draftIsComplete({ kind: 'computed', draft: NOTHING, check: '', expression: ' ' })).toBe(false)
    expect(draftIsComplete({ kind: 'computed', draft: NOTHING, check: '', expression: 'qty * price' })).toBe(true)
  })

  test('a calculation is written as CEL and carries no editor metadata', () => {
    // The comparison editor composes booleans and did not write this, so it
    // cannot regenerate it — metadata claiming otherwise would be a lie the next
    // opening of the panel tells.
    const rule = composeRule({
      kind: 'computed',
      target: 'total',
      draft: NOTHING,
      fields: [],
      check: '',
      expression: 'qty * price',
    })

    expect(rule.cel).toBe('qty * price')
    expect(rule.editor).toBeUndefined()
  })
})

describe('what a kind is written with', () => {
  /*
   * Three answers rather than two, and the UI reads this to decide which surface
   * to show. Getting it wrong does not throw: a `check` would be offered the
   * comparison editor, which composes booleans, and an author would compose one
   * for a rule that takes a NAME. Covered because nothing did — the file scored
   * 46% of its lines and these four exported functions were among the gaps.
   */
  test('a condition for the kinds the comparison editor composes', () => {
    expect(kindWrites('visible')).toBe('condition')
    expect(kindCarriesCondition('visible')).toBe(true)
  })

  test('a name for a check, which is answered by the deployment', () => {
    // Not a condition at all. Showing the comparison editor for one would ask an
    // author to compose a boolean for a rule that names a validator.
    expect(kindWrites('check')).toBe('check')
    expect(kindCarriesCondition('check')).toBe(false)
  })

  test('an expression for a computed value, because the editor makes booleans', () => {
    // The kind is `computed`, not `computedValue` — the first version of this
    // case guessed the latter, got the `condition` fallback, and failed. Worth a
    // line: the fallback is what makes a wrong name look like a working rule.
    expect(kindWrites('computed')).toBe('expression')
    expect(kindCarriesCondition('computed')).toBe(false)
  })

  test('and a condition for a kind it has never heard of, which is the safe default', () => {
    /*
     * The fallback matters more than it looks. A kind added to the format and not
     * to this list would otherwise get `undefined` and render no surface at all —
     * a rule an author can select and cannot write. Defaulting to the comparison
     * editor shows something wrong rather than nothing, and
     * `covers every kind the format defines` above is what stops it being needed.
     */
    expect(kindWrites('invented' as never)).toBe('condition')
    expect(kindCarriesCondition('invented' as never)).toBe(true)
  })
})

describe('which messages a document refers to', () => {
  /*
   * The list a translator works down, and it was **entirely untested** — 22 lines
   * of a 271-line file at 46% coverage, in the core both translation panes read.
   * Its own docblock argues that the ORDER is load-bearing: a translator meets
   * the questions in the order somebody filling the form does, which is the only
   * order that makes the words next to each other mean anything. Nothing checked
   * that order, so nothing would have noticed it changing.
   */
  // Typed, because `referencedMessages` takes a `FormSchema` and an object
  // literal widens `type` to `string`. An `as never` would have hidden a real
  // mistake; this keeps the fixture checked against the format it claims to be.
  /*
   * Typed, and the type corrected three assumptions this fixture started with.
   * A form's `title` is a plain `string` — it is not translatable, which is a
   * fact about the format worth knowing. There is no `hint`; the translatable
   * properties on a field are `label` and, on an option, its own `label`. And a
   * section's text is `label`, not `heading`.
   *
   * An `as never` would have hidden all three and left this asserting an order
   * over properties that do not exist.
   */
  const document_ = (over: Partial<FormSchema> = {}): FormSchema => ({
    specVersion: '4',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        { key: 'name', type: 'text', label: { $t: 'name' } },
        {
          key: 'colour',
          type: 'radio',
          label: { $t: 'colour' },
          options: [{ value: 'red', label: { $t: 'colour.red' } }],
        },
      ],
    },
    ...over,
  })

  test('every reference it carries, in the order a person meets them', () => {
    expect(referencedMessages(document_())).toEqual(['name', 'colour', 'colour.red'])
  })

  // A rule's message is read by the person whose answer it refuses, so a translator has to be
  // handed it; after the model's, since it is met after the question it is about (0198).
  test('and a rule’s message, after the questions', () => {
    const withRule = document_({
      specVersion: '5',
      logic: { rules: [{ target: 'name', kind: 'validate', cel: "name != ''", code: 'given', message: { $t: 'name.given' } }] },
    })
    expect(referencedMessages(withRule)).toEqual(['name', 'colour', 'colour.red', 'name.given'])
  })

  test('and the layouts too, because a heading is text a reader sees', () => {
    /*
     * A section's heading lives in the ARRANGEMENT rather than in the model, so
     * walking the model alone would leave every heading untranslatable — and the
     * pane would show a complete-looking list with the headings missing from it,
     * which is the worst kind of incomplete.
     */
    const messages = referencedMessages(
      document_({
        layouts: [
          {
            // `name`, not `id` — a layout is addressed by the name a document
            // refers to it with. The fourth thing the type checker corrected in
            // this fixture, and the reason none of them was written `as never`.
            name: 'web',
            nodes: [{ kind: 'section', label: { $t: 'section.label' }, children: [] }],
          },
        ],
      }),
    )

    expect(messages).toContain('section.label')
    // After the model's, because the model is what a person fills in first.
    expect(messages.indexOf('section.label')).toBeGreaterThan(messages.indexOf('colour'))
  })

  test('and each one once, however many times it is used', () => {
    // A catalogue listing one message three times is three rows a translator has
    // to notice are the same row.
    const twice = document_({
      model: {
        fields: [
          { key: 'a', type: 'text', label: { $t: 'shared' } },
          { key: 'b', type: 'text', label: { $t: 'shared' } },
        ],
      },
    })

    expect(referencedMessages(twice)).toEqual(['shared'])
  })

  test('and nothing from a document with no references at all', () => {
    // A guard on the guard: a walker that returned every string it met would make
    // every case above pass and fill the pane with labels nobody can translate.
    expect(
      referencedMessages({
        specVersion: '1',
        id: 'plain',
        title: 'Plain',
        model: { fields: [{ key: 'a', type: 'text', label: 'Not a reference' }] },
      }),
    ).toEqual([])
  })

  test('and does not mistake a nested object for one, or stop at the first it finds', () => {
    /*
     * The walker returns as soon as a node has a `$t`, which is right — a message
     * reference has nothing inside it worth walking. What it must NOT do is stop
     * walking its siblings, which is what a `return` one level too high would do:
     * the first translated label would be the only one in the catalogue.
     */
    const nested = referencedMessages({
      specVersion: '1',
      id: 'nested',
      title: 'Nested',
      model: {
        fields: [
          {
            key: 'group',
            type: 'group',
            label: { $t: 'group.label' },
            fields: [
              { key: 'inner', type: 'text', label: { $t: 'inner.label' } },
              { key: 'after', type: 'text', label: { $t: 'after.label' } },
            ],
          },
        ],
      },
    })

    expect(nested).toEqual(['group.label', 'inner.label', 'after.label'])
  })
})

describe('the words a logic panel shows', () => {
  const german = createBuilderText({ locale: 'de', messages: BUILDER_MESSAGES_DE })
  const english = createBuilderText()

  test('number a comparison only when there is more than one', () => {
    // "Field 1" on a form with a single comparison is a number somebody has to
    // wonder about; both panels numbered their rows this way by hand.
    expect(comparisonLabel('field', 0, 1, english)).toBe('Field')
    expect(comparisonLabel('comparison', 1, 2, english)).toBe('Comparison 2')
    expect(comparisonLabel('value', 2, 3, german)).toBe(german('logic.value.numbered', { number: 3 }))
  })

  test('name kinds and comparisons in the session’s language, from the catalogue the tables read', () => {
    expect(ruleKindLabel('visible', german)).toBe(german('rule.visible.label'))
    expect(ruleKindHint('skip', german)).toBe(german('rule.skip.hint'))
    expect(operatorLabel('isAnswered', german)).toBe(german('operator.isAnswered'))
    // The English the tables still carry is the same words, not a second copy.
    expect(ruleKindLabel('visible', english)).toBe(RULE_KIND_CHOICES.find((choice) => choice.id === 'visible')?.label)
  })
})

describe('a rule about a group', () => {
  const document: FormSchema = {
    specVersion: '7',
    id: 'f',
    title: 'F',
    model: { fields: [{ key: 'contact', type: 'group', label: 'Contact', fields: [{ key: 'phone', type: 'text', label: 'Phone' }] }] },
  }
  const kinds = (target: string): string[] => ruleKindsFor('field', { document, target }).map(({ id }) => id)

  test('may check it and may not require it, which asks for nothing', () => {
    // A group is no question. The builder offered the rule all the same, and what it was to require was not asked for (0323).
    expect(kinds('contact')).toContain('validate')
    expect(kinds('contact')).not.toContain('required')
    expect(kinds('contact.phone')).toContain('required')
  })

  test('has a code of its own beside those of its questions, since both are said at the question', () => {
    // Each rule used to be `condition`: the question would have shown its own sentence for what is wrong with the group.
    const written = (target: string, rules: LogicRule[]): string | undefined =>
      composeRule({
        kind: 'validate',
        target,
        draft: { join: 'all', items: [{ field: 'contact.phone', operator: 'isAnswered', text: '' }] },
        fields: [{ path: 'contact.phone', label: 'Phone', kind: 'text', options: [] }],
        check: '',
        message: 'No.',
        rules,
      }).code
    const at = (target: string): LogicRule => ({ target, kind: 'validate', cel: 'false', code: 'condition', message: 'No.' })
    expect(written('contact', [at('contact.phone')])).toBe('condition-2')
    expect(written('contact.phone', [at('contact')])).toBe('condition-2')
    expect(written('contact', [at('contacts'), at('other')])).toBe('condition')
  })
})
