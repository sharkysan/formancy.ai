import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createBuilderSession } from '@formancy/builder-core'
import { crossWidthComparisons } from '@formancy/core/authoring'
import type { FormSchema, LogicRule } from '@formancy/spec'
import { LogicPanel } from './logic-panel.js'

afterEach(cleanup)

const schema: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'country', type: 'text', label: 'Country' },
      { key: 'canton', type: 'text', label: 'Canton' },
      { key: 'qty', type: 'number', label: 'Quantity' },
    ],
  },
}

const mount = (initial: FormSchema = schema): ReturnType<typeof createBuilderSession> => {
  const session = createBuilderSession(initial)
  render(<LogicPanel session={session} keyPath={['canton']} />)
  return session
}

const rulesOf = (session: ReturnType<typeof createBuilderSession>): LogicRule[] => session.document().logic?.rules ?? []

describe('authoring a rule', () => {
  test('a field with none says so plainly', () => {
    mount()

    expect(screen.getByText('This field always behaves the same way.')).toBeTruthy()
  })

  test('the expression is previewed before the rule is added', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')

    // Somebody who can read CEL should be able to check the condition means
    // what they chose, before committing to it.
    expect(screen.getByText('country == "CH"')).toBeTruthy()
  })

  test('adding it writes CEL, and keeps the condition as editor metadata', async () => {
    const user = userEvent.setup()
    const session = mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    expect(rulesOf(session)).toEqual([
      {
        target: 'canton',
        kind: 'visible',
        // Byte-identical to what a single comparison produced before groups
        // existed: no join, no parentheses. Otherwise every form would read as
        // changed the moment somebody opened it.
        cel: 'country == "CH"',
        // Never evaluated — it exists so the panel can reopen the condition
        // rather than parse CEL back. CEL stays the single source of truth.
        //
        // The GROUP now, rather than a bare condition. One shape for one and for
        // many, which is worth more than keeping this object unchanged: the field
        // is documented as regenerated metadata, nothing reads it yet, and two
        // shapes for one field is the kind of thing that rots.
        // And what the field's answer is, which decides how the value was written (0127).
        editor: {
          join: 'all',
          conditions: [{ field: 'country', operator: 'is', value: 'CH', answer: 'text' }],
        },
      },
    ])
  })

  test('a second comparison can be added, and both are previewed', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')

    await user.click(screen.getByRole('button', { name: 'Add a comparison' }))

    // The second row's controls are named so they are distinguishable: "Field"
    // three times over tells a screen-reader user nothing about which row they
    // are in.
    await user.selectOptions(screen.getByLabelText('Field 2'), 'qty')
    await user.selectOptions(screen.getByLabelText('Comparison 2'), 'isMoreThan')
    await user.type(screen.getByLabelText('Value 2'), '5')

    // The bound asks for a number before ordering it: unguarded it threw on an empty
    // field and the rule failed open (0127).
    expect(screen.getByText('country == "CH" && qty != null && qty > 5.0')).toBeTruthy()
  })

  test('the join can be any instead of all', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')
    await user.click(screen.getByRole('button', { name: 'Add a comparison' }))
    await user.selectOptions(screen.getByLabelText('Field 2'), 'canton')
    await user.type(screen.getByLabelText('Value 2'), 'ZH')

    await user.selectOptions(screen.getByLabelText('Match'), 'any')

    expect(screen.getByText('country == "CH" || canton == "ZH"')).toBeTruthy()
  })

  test('the join is only offered once there is something to join', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    // One comparison has nothing to match "all" or "any" against, and a control
    // that does nothing is a control somebody has to work out is irrelevant.
    expect(screen.queryByLabelText('Match')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Add a comparison' }))
    expect(screen.getByLabelText('Match')).toBeTruthy()
  })

  test('a comparison can be taken back out, naming which one', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')
    await user.click(screen.getByRole('button', { name: 'Add a comparison' }))
    await user.selectOptions(screen.getByLabelText('Field 2'), 'qty')

    await user.click(screen.getByRole('button', { name: 'Remove comparison 2' }))

    // Back to one, and the join goes with it.
    expect(screen.getByText('country == "CH"')).toBeTruthy()
    expect(screen.queryByLabelText('Match')).toBeNull()
    expect(screen.queryByLabelText('Field 2')).toBeNull()
  })

  test('the first comparison cannot be removed, because a rule needs one', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    // compileGroup throws on an empty group rather than compiling to an
    // expression that always passes. The UI should not be able to ask for that.
    expect(screen.queryByRole('button', { name: /Remove comparison 1/ })).toBeNull()
  })

  test('a two-comparison rule is written as one expression the engine accepts', async () => {
    const user = userEvent.setup()
    const session = mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')
    await user.click(screen.getByRole('button', { name: 'Add a comparison' }))
    await user.selectOptions(screen.getByLabelText('Field 2'), 'qty')
    await user.selectOptions(screen.getByLabelText('Comparison 2'), 'isMoreThan')
    await user.type(screen.getByLabelText('Value 2'), '5')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    const rules = rulesOf(session)
    expect(rules[0]?.cel).toBe('country == "CH" && qty != null && qty > 5.0')
    // The session accepted it, which means the engine type-checked the whole
    // expression -- the point of compiling rather than concatenating.
    expect(session.canPublish().valid).toBe(true)
  })

  test('a number typed into the box compares as a number', async () => {
    const user = userEvent.setup()
    const session = mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    await user.selectOptions(screen.getByLabelText('Field'), 'qty')
    await user.selectOptions(screen.getByLabelText('Comparison'), 'isMoreThan')
    await user.type(screen.getByLabelText('Value'), '5')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    // `qty > "5"` would be a type error CEL catches at save time. The double
    // is what makes it compile against a number field.
    expect(rulesOf(session)[0]?.cel).toBe('qty != null && qty > 5.0')
  })

  test('a comparison that needs no value hides the box', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    await user.selectOptions(screen.getByLabelText('Comparison'), 'isAnswered')

    expect(screen.queryByLabelText('Value')).toBeNull()
    expect(screen.getByText('country != null')).toBeTruthy()
  })

  test('the rule the builder writes is one the engine accepts', async () => {
    const user = userEvent.setup()
    const session = mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')

    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    // builder-core commits only what validateSchema accepts, so a refused rule
    // would leave the document unchanged — and canPublish is the same verdict
    // the server will reach.
    expect(rulesOf(session)).toHaveLength(1)
    expect(session.canPublish().valid).toBe(true)
  })

  // A rule that rejects an answer says why, in the author's words, under a code of its own on
  // the field (0198). Every rule this editor wrote used to say `condition` to the person.
  test('a rule that rejects an answer asks what it says, and carries it', async () => {
    const user = userEvent.setup()
    const session = mount({ ...schema, specVersion: '5' })
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('What the rule does'), 'validate')
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')

    // Not added until it says something: an error that says only that something is wrong
    // leaves the person to guess what would be right.
    expect(screen.getByRole('button', { name: 'Add rule' }).hasAttribute('disabled')).toBe(true)
    await user.type(screen.getByLabelText('What it says when an answer is rejected'), 'We ship to Switzerland only.')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    expect(rulesOf(session)).toMatchObject([{ kind: 'validate', code: 'condition', message: 'We ship to Switzerland only.' }])
  })

  // A document older than spec 5 cannot hold one, so it is not asked for — or no rule that
  // rejects an answer could be added to it at all.
  test('and does not ask where the document cannot hold one', async () => {
    const user = userEvent.setup()
    const session = mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('What the rule does'), 'validate')
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')

    expect(screen.queryByLabelText('What it says when an answer is rejected')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Add rule' }))
    expect(rulesOf(session)).toMatchObject([{ kind: 'validate' }])
    expect(rulesOf(session)[0]).not.toHaveProperty('message')
  })

  // Read back where it was written: the list shows what a rule that rejects an answer says.
  test('lists a rule with what it says', () => {
    mount({
      ...schema,
      specVersion: '5',
      logic: { rules: [{ target: 'canton', kind: 'validate', cel: "canton != ''", code: 'given', message: 'Name the canton.' }] },
    })
    expect(screen.getByRole('listitem').textContent).toContain('Name the canton.')
  })

  test('cancelling adds nothing', async () => {
    const user = userEvent.setup()
    const session = mount()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(rulesOf(session)).toEqual([])
  })
})

describe('existing rules', () => {
  const withRule: FormSchema = {
    ...schema,
    logic: { rules: [{ target: 'canton', kind: 'visible', cel: 'country == "CH"' }] },
  }

  test('are listed with the expression they compiled to', () => {
    mount(withRule)

    expect(screen.getByText('Show this field when')).toBeTruthy()
    expect(screen.getByText('country == "CH"')).toBeTruthy()
  })

  test('each remove button says which rule it removes', () => {
    mount(withRule)

    // By what the rule does, in words: "the visible rule" named it by an id from the
    // format, which is not a word in any language a builder speaks.
    expect(screen.getByRole('button', { name: 'Remove the rule “Show this field when” on canton' })).toBeTruthy()
  })

  test('removing one takes it out of the document', async () => {
    const user = userEvent.setup()
    const session = mount(withRule)

    await user.click(screen.getByRole('button', { name: 'Remove the rule “Show this field when” on canton' }))

    expect(rulesOf(session)).toEqual([])
  })

  test('only this field’s rules are shown', () => {
    mount({
      ...schema,
      logic: {
        rules: [
          { target: 'canton', kind: 'visible', cel: 'country == "CH"' },
          { target: 'qty', kind: 'required', cel: 'country == "DE"' },
        ],
      },
    })

    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })
})

describe('the two rule kinds spec 3 added', () => {
  /*
   * Both shipped in 0.3.0 as things a developer writes by hand, and the release
   * said so plainly rather than implying otherwise. This is the other half: the
   * builder's whole reason to exist is that an author should not have to write
   * JSON, and a rule kind nobody can reach from it is the wizard's shape all over
   * again.
   *
   * They need different treatment, and that is the point of this block. A `check`
   * has NO expression — it names a validator the deployment answers — so the
   * condition editor is the wrong surface for it. A `skip` targets a PAGE, so it
   * cannot appear on a field at all.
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
          fields: [{ key: 'passport', type: 'text', label: 'Passport number' }],
        },
      ],
    },
  }

  const openOn = (keyPath: readonly string[]): ReturnType<typeof createBuilderSession> => {
    const session = createBuilderSession(paged)
    render(<LogicPanel session={session} keyPath={keyPath} />)
    return session
  }

  test('a check is offered on a field, and asks for a name rather than a condition', async () => {
    const user = userEvent.setup()
    const session = openOn(['about', 'needsVisa'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'check')

    // A name, because a check has no expression: the condition editor would be
    // asking for something the rule cannot carry.
    await user.type(screen.getByRole('textbox', { name: /which check/i }), 'visa-eligible')
    await user.click(screen.getByRole('button', { name: /^add rule$/i }))

    const rule = rulesOf(session)[0]
    expect(rule?.kind).toBe('check')
    expect(rule?.check).toBe('visa-eligible')
    expect(rule?.cel).toBeUndefined()
  })

  test('and the condition editor is not shown while a check is being written', async () => {
    const user = userEvent.setup()
    openOn(['about', 'needsVisa'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'check')

    // Offering "Country is CH" beside a check would be offering a condition the
    // rule throws away.
    expect(screen.queryByRole('combobox', { name: /field/i })).toBeNull()
  })

  test('a skip is offered on a page, and writes a condition', async () => {
    const user = userEvent.setup()
    const session = openOn(['visa'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'skip')
    await user.click(screen.getByRole('button', { name: /^add rule$/i }))

    const rule = rulesOf(session)[0]
    expect(rule?.kind).toBe('skip')
    expect(rule?.target).toBe('visa')
    expect(typeof rule?.cel).toBe('string')
  })

  test('a skip is not offered on a field, because a field is not a page', async () => {
    const user = userEvent.setup()
    openOn(['about', 'needsVisa'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))

    const kinds = [...screen.getByRole('combobox', { name: /what the rule does/i }).querySelectorAll('option')]
    expect(kinds.map((option) => option.getAttribute('value'))).not.toContain('skip')
  })

  test('and a page is offered nothing else, because nothing else applies to one', async () => {
    // `visible` on a page is refused by the validator -- a page has no data path
    // -- so offering it would be offering a choice refused every time.
    const user = userEvent.setup()
    openOn(['visa'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))

    const kinds = [...screen.getByRole('combobox', { name: /what the rule does/i }).querySelectorAll('option')]
    expect(kinds.map((option) => option.getAttribute('value'))).toEqual(['skip'])
  })

  test('a rule the panel wrote is one the session accepted', async () => {
    // The guard that matters: the panel composes a document the validator has
    // already refused or accepted, so a rule it writes is one that publishes.
    const user = userEvent.setup()
    const session = openOn(['visa'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'skip')
    await user.click(screen.getByRole('button', { name: /^add rule$/i }))

    expect(session.canPublish().valid).toBe(true)
  })
})

describe('the rule kind no builder could write', () => {
  /*
   * `computed` is in the format, both renderers honour it, and the panel's kind
   * table simply did not list it — so a calculated field was a thing a developer
   * could hand-write and an author could not make. The same shape `check` and
   * `skip` shipped in, and found the same way: by deriving the list of kinds
   * from the spec rather than reading the table.
   *
   * It is written as CEL rather than through the comparison editor, and that is
   * not a shortcut. A calculation produces a VALUE; the comparison editor
   * composes booleans. Offering it there would be offering a surface that cannot
   * express what the rule is for.
   */
  test('a calculation is offered, and asks for an expression', async () => {
    const user = userEvent.setup()
    const session = mount()

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'computed')
    await user.type(screen.getByRole('textbox', { name: /the calculation/i }), 'qty * unitPrice')
    await user.click(screen.getByRole('button', { name: /^add rule$/i }))

    const rule = rulesOf(session)[0]
    expect(rule?.kind).toBe('computed')
    expect(rule?.cel).toBe('qty * unitPrice')
    // No editor metadata: the comparison editor did not write this and cannot
    // regenerate it, and claiming otherwise would be a lie the next opening of
    // the panel tells.
    expect(rule?.editor).toBeUndefined()
  })

  test('and the comparison editor is not shown for it', async () => {
    const user = userEvent.setup()
    mount()

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'computed')

    expect(screen.queryByRole('button', { name: /add a comparison/i })).toBeNull()
  })

  test('and an empty calculation cannot be added, because it calculates nothing', async () => {
    const user = userEvent.setup()
    mount()

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'computed')

    expect(screen.getByRole<HTMLButtonElement>('button', { name: /^add rule$/i }).disabled).toBe(true)
  })
})

describe('a suggested value (0249)', () => {
  /*
   * A suggestion is written as CEL, as a calculation is, and offered only where the validator
   * takes one: on a field with a default it would be refused at publish, and offered anyway it
   * would be a choice the builder makes and the format then refuses. Which fields that is, is the
   * core's (`ruleKindsFor`), so this panel and the Angular one cannot offer it in different places.
   */
  const visit: FormSchema = {
    specVersion: '7',
    id: 'visit',
    title: 'Visit',
    model: {
      fields: [
        { key: 'country', type: 'text', label: 'Country' },
        { key: 'canton', type: 'text', label: 'Canton' },
      ],
    },
  }
  const kinds = (): string[] => Array.from(screen.getByRole<HTMLSelectElement>('combobox', { name: /what the rule does/i }).options, (option) => option.value)

  test('is offered on a field that can take one, and asks for an expression', async () => {
    const user = userEvent.setup()
    const session = mount(visit)

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(screen.getByRole('combobox', { name: /what the rule does/i }), 'suggest')
    expect(screen.queryByRole('button', { name: /add a comparison/i })).toBeNull()
    await user.type(screen.getByRole('textbox', { name: /the calculation/i }), 'country')
    await user.click(screen.getByRole('button', { name: /^add rule$/i }))

    expect(rulesOf(session)).toEqual([{ target: 'canton', kind: 'suggest', cel: 'country' }])
  })

  test('and is not offered where the document would refuse it', async () => {
    const user = userEvent.setup()
    mount({ ...visit, model: { fields: [{ key: 'canton', type: 'text', label: 'Canton', default: 'BE' }] } })

    await user.click(screen.getByRole('button', { name: /add a rule/i }))

    expect(kinds()).toContain('computed')
    expect(kinds()).not.toContain('suggest')
  })
})

describe('an option offered (0262)', () => {
  /*
   * Written with the condition editor, as `visible` is, and naming one of the field's own options,
   * picked from a list rather than typed: a value typed wrong would be refused at publish. Which
   * options the list holds, and on which fields the kind is offered, is the core's
   * (`offerableOptionsAt`, `ruleKindsFor`), so this panel and the Angular one cannot differ.
   */
  const review: FormSchema = {
    specVersion: '7',
    id: 'review',
    title: 'Review',
    model: {
      fields: [
        {
          key: 'status',
          type: 'select',
          label: 'Status',
          options: [
            { value: 'draft', label: 'Draft' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
          ],
        },
        { key: 'note', type: 'text', label: 'Note' },
      ],
    },
  }
  const mountOn = (keyPath: string[]): ReturnType<typeof createBuilderSession> => {
    const session = createBuilderSession(review)
    render(<LogicPanel session={session} keyPath={keyPath} />)
    return session
  }
  const kindChooser = (): HTMLSelectElement => screen.getByRole<HTMLSelectElement>('combobox', { name: /what the rule does/i })
  const kinds = (): string[] => Array.from(kindChooser().options, (option) => option.value)
  const optionChooser = (): HTMLSelectElement => screen.getByRole<HTMLSelectElement>('combobox', { name: /which option/i })
  const addButton = (): HTMLButtonElement => screen.getByRole<HTMLButtonElement>('button', { name: /^add rule$/i })

  // The whole path an author takes. Nothing is picked until they pick, so a rule cannot be added
  // naming an option nobody chose, and the list holds the field's own options by their labels.
  test('is offered on a field with options of its own, asks which, and writes it beside the condition', async () => {
    const user = userEvent.setup()
    const session = mountOn(['status'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(kindChooser(), 'offered')
    expect(optionChooser().value).toBe('')
    expect(Array.from(optionChooser().options, (option) => option.textContent)).toEqual(['', 'Draft', 'Approved', 'Rejected'])
    await user.selectOptions(screen.getByLabelText('Field'), 'note')
    await user.type(screen.getByLabelText('Value'), 'checked')
    expect(addButton().disabled).toBe(true)
    await user.selectOptions(optionChooser(), 'rejected')
    await user.click(addButton())

    expect(rulesOf(session)).toMatchObject([{ target: 'status', kind: 'offered', option: 'rejected', cel: 'note == "checked"' }])
  })

  // A pick kept across a change of kind would be written for an option the author last saw chosen
  // under another kind, if at all.
  test('and forgets the option picked once the kind is changed', async () => {
    const user = userEvent.setup()
    mountOn(['status'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))
    await user.selectOptions(kindChooser(), 'offered')
    await user.selectOptions(optionChooser(), 'rejected')
    await user.selectOptions(kindChooser(), 'visible')
    expect(screen.queryByRole('combobox', { name: /which option/i })).toBeNull()
    await user.selectOptions(kindChooser(), 'offered')

    expect(optionChooser().value).toBe('')
  })

  // Offered on a text field, the kind would let an author write a rule the validator refuses at
  // publish, with no option to name and nothing to pick from.
  test('and is not offered on a field with no options of its own to withdraw', async () => {
    const user = userEvent.setup()
    mountOn(['note'])

    await user.click(screen.getByRole('button', { name: /add a rule/i }))

    expect(kinds()).toContain('visible')
    expect(kinds()).not.toContain('offered')
  })

  // Two offered rules on one field with the same condition were two identical rows, with two remove
  // buttons of one name: an author could not tell which option a rule withdraws, nor which a press
  // would take away, and a screen reader heard the same button twice.
  test('lists each rule with its option, and removes the one its button names', async () => {
    const user = userEvent.setup()
    const session = createBuilderSession({
      ...review,
      logic: {
        rules: [
          { target: 'status', kind: 'offered', option: 'rejected', cel: 'hasRole("admin")' },
          { target: 'status', kind: 'offered', option: 'approved', cel: 'hasRole("admin")' },
        ],
      },
    })
    render(<LogicPanel session={session} keyPath={['status']} />)

    const rows = screen.getAllByRole('listitem')
    expect(rows.map((row) => row.querySelector('[data-formancy-part="logic-option"]')?.textContent)).toEqual(['Rejected', 'Approved'])
    await user.click(screen.getByRole('button', { name: 'Remove the rule “Offer an option when” (Approved) on status' }))

    expect(rulesOf(session)).toMatchObject([{ kind: 'offered', option: 'rejected' }])
    expect(screen.getByRole('button', { name: 'Remove the rule “Offer an option when” (Rejected) on status' })).toBeDefined()
  })
})

describe('the condition editor, rebuilt on one model (0127)', () => {
  const trip: FormSchema = {
    specVersion: '4',
    id: 'trip',
    title: 'Trip',
    model: {
      fields: [
        {
          key: 'about',
          type: 'page',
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
          ],
        },
        { key: 'terms', type: 'checkbox', label: 'Terms' },
        { key: 'leave', type: 'date', label: 'Leaving' },
        { key: 'canton', type: 'text', label: 'Canton' },
      ],
    },
  }

  const open = async () => {
    const user = userEvent.setup()
    const session = createBuilderSession(trip)
    render(<LogicPanel session={session} keyPath={['canton']} />)
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    return { user, session }
  }

  test('a field inside a page is compared at the path the engine reads', async () => {
    // Joined from the tree, it was "about.country" — a path no field has.
    const { user } = await open()

    await user.selectOptions(screen.getByLabelText('Value'), 'CH')

    expect(screen.getByText('country == "CH"')).toBeTruthy()
  })

  test('a choice is compared with one of its own options, offered by label', async () => {
    const { user } = await open()

    const value = screen.getByLabelText('Value')
    expect(value.tagName).toBe('SELECT')
    expect([...(value as HTMLSelectElement).options].map((option) => option.text)).toEqual(['Choose a value', 'Switzerland', 'Germany'])
    await user.selectOptions(value, 'DE')
    expect(screen.getByText('country == "DE"')).toBeTruthy()
  })

  test('a checkbox is compared with yes or no, and a date with a date', async () => {
    const { user } = await open()

    await user.selectOptions(screen.getByLabelText('Field'), 'terms')
    expect([...screen.getByLabelText<HTMLSelectElement>('Value').options].map((o) => o.text)).toEqual(['Yes', 'No'])

    await user.selectOptions(screen.getByLabelText('Field'), 'leave')
    expect(screen.getByLabelText<HTMLInputElement>('Value').type).toBe('date')
  })

  test('and the comparisons offered are the ones the field can take', async () => {
    const { user } = await open()
    const offered = () => [...screen.getByLabelText<HTMLSelectElement>('Comparison').options].map((o) => o.value)

    await user.selectOptions(screen.getByLabelText('Field'), 'leave')
    expect(offered()).toContain('isBefore')
    expect(offered()).not.toContain('contains')

    await user.selectOptions(screen.getByLabelText('Field'), 'canton')
    expect(offered()).toContain('contains')
    expect(offered()).not.toContain('isBefore')
  })

  test('"(A and B) or C" can be built, and is written as one expression the engine accepts', async () => {
    const { user, session } = await open()
    await user.selectOptions(screen.getByLabelText('Value'), 'CH')

    await user.click(screen.getByRole('button', { name: 'Add a group' }))
    await user.selectOptions(screen.getByLabelText('Field 2'), 'age')
    await user.selectOptions(screen.getByLabelText('Comparison 2'), 'isAtLeast')
    await user.type(screen.getByLabelText('Value 2'), '18')
    await user.click(screen.getByRole('button', { name: 'Add a comparison to group 1' }))
    await user.selectOptions(screen.getByLabelText('Field 3'), 'terms')
    await user.selectOptions(screen.getByLabelText('Match'), 'any')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    expect(session.document().logic?.rules[0]?.cel).toBe('country == "CH" || (age != null && age >= 18.0 && terms == true)')
    expect(session.canPublish().valid).toBe(true)
  })

  test('and a group can be taken back out, naming which', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Add a group' }))

    await user.click(screen.getByRole('button', { name: 'Remove group 1' }))

    expect(screen.queryByRole('group', { name: 'Group 1' })).toBeNull()
  })
})

describe('a rule on a field in a repeater row', () => {
  // Addressed by its dotted data path, `items.note`, every rule the panel wrote on
  // a field in a row was refused: no field has that path (0129).
  const order = {
    specVersion: '4',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        { key: 'country', type: 'text', label: 'Country' },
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
  } as unknown as FormSchema

  test('compares a field of its own row, named as being in this row, and is added', async () => {
    const user = userEvent.setup()
    const session = createBuilderSession(order)
    render(<LogicPanel session={session} keyPath={['items', 'note']} />)
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))

    const field = screen.getByLabelText<HTMLSelectElement>('Field')
    expect([...field.options].map((option) => option.text)).toContain('Quantity in this row')
    await user.selectOptions(field, 'items[].qty')
    await user.selectOptions(screen.getByLabelText('Comparison'), 'isAtLeast')
    await user.type(screen.getByLabelText('Value'), '3')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    expect(rulesOf(session)).toMatchObject([{ target: 'items[].note', kind: 'visible', cel: 'item.qty != null && item.qty >= 3.0' }])
    expect(session.canPublish().valid).toBe(true)
  })
})

describe('a time or a date and time with a precision (0238)', () => {
  const log: FormSchema = {
    specVersion: '6',
    id: 'log',
    title: 'Log',
    model: {
      fields: [
        { key: 'at', type: 'datetime', label: 'At', precision: 3 },
        { key: 'clock', type: 'time', label: 'Clock', precision: 0 },
        { key: 'plain', type: 'datetime', label: 'Plain' },
        { key: 'note', type: 'text', label: 'Note' },
      ],
    },
  }

  const started = Intl.DateTimeFormat().resolvedOptions().timeZone
  afterEach(() => {
    vi.stubEnv('TZ', started)
    vi.unstubAllEnvs()
  })

  const open = async (field: string, operator = 'isAfter') => {
    const user = userEvent.setup()
    const session = createBuilderSession(log)
    render(<LogicPanel session={session} keyPath={['note']} />)
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    await user.selectOptions(screen.getByLabelText('Field'), field)
    await user.selectOptions(screen.getByLabelText('Comparison'), operator)
    return { user, session, box: () => screen.getByLabelText<HTMLInputElement>('Value') }
  }

  test('its value box is typed, with the mask as the hint', async () => {
    // Left as the browser's datetime-local, a seventh digit cannot be typed and the rule
    // written is refused at publish.
    const { box } = await open('at')

    expect(box().type).toBe('text')
    expect(box().placeholder).toBe('____-__-__ __:__:__.___')
    expect(box().inputMode).toBe('numeric')
  })

  test('digits typed are written as the instant at the field width', async () => {
    // Written at version 5's width, to the second, the rule is a comparison across widths, which
    // the validator does not read and publish refuses. `canPublish` is the validator's verdict, so
    // the check asked is publish's own.
    vi.stubEnv('TZ', 'Europe/Zurich')
    const { user, session, box } = await open('at')
    await user.type(box(), '20261115140327415')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))

    expect(crossWidthComparisons(session.document())).toEqual([])
    expect(rulesOf(session)).toMatchObject([{ cel: 'at != null && at > "2026-11-15T13:03:27.415Z"' }])
  })

  test('a pasted UTC instant is stored as that instant', async () => {
    // Read as typing, an instant's Z is dropped and its digits become the author's own clock.
    vi.stubEnv('TZ', 'Europe/Zurich')
    const { user, box } = await open('at')
    await user.click(box())
    await user.paste('2026-11-15T13:03:27.415Z')

    expect(screen.getByText('at != null && at > "2026-11-15T13:03:27.415Z"')).toBeTruthy()
  })

  test('a pasted instant in the hour the clocks repeat is kept as it was', async () => {
    // Zurich shows 02:30 twice on 25 October. A row holding the typed digits turned the later
    // 01:30Z into the earlier 00:30Z; the renderer keeps it, and so must the editor.
    vi.stubEnv('TZ', 'Europe/Zurich')
    const { user, box } = await open('at', 'is')
    await user.click(box())
    await user.paste('2026-10-25T01:30:00.000Z')

    expect(screen.getByText('at == "2026-10-25T01:30:00.000Z"')).toBeTruthy()
  })

  test('a dropped instant is stored as that instant', async () => {
    // A drop reaching the mask as typing dropped the Z and stored the digits as the author's clock.
    vi.stubEnv('TZ', 'Europe/Zurich')
    const { box } = await open('at')
    fireEvent.drop(box(), { dataTransfer: { getData: () => '2026-11-15T13:03:27.415Z' } })

    expect(await screen.findByText('at != null && at > "2026-11-15T13:03:27.415Z"')).toBeTruthy()
  })

  test('a dropped instant in the hour the clocks repeat is kept as it was', async () => {
    // As for a paste: the later 01:30Z must not come back as the earlier 00:30Z.
    vi.stubEnv('TZ', 'Europe/Zurich')
    const { box } = await open('at', 'is')
    fireEvent.drop(box(), { dataTransfer: { getData: () => '2026-10-25T01:30:00.000Z' } })

    expect(await screen.findByText('at == "2026-10-25T01:30:00.000Z"')).toBeTruthy()
  })

  test('digits pasted into part of the box are typed there', async () => {
    // A fragment is typing, placed by the mask as the same keystrokes, not an answer of its own.
    vi.stubEnv('TZ', 'Europe/Zurich')
    const { user, box } = await open('at')
    await user.type(box(), '20261115')
    await user.paste('1403')

    expect(box().value.startsWith('2026-11-15 14:03')).toBe(true)
  })

  test('Delete removes the digit after the caret', async () => {
    // Read as a backspace, the mask removed the digit before the caret instead.
    const { user, box } = await open('at')
    await user.type(box(), '2026')
    box().setSelectionRange(0, 0)
    await user.keyboard('{Delete}')

    expect(box().value.startsWith('026')).toBe(true)
  })

  test('a time with a precision is typed and written as typed', async () => {
    // A time is not zoned, so its stored answer is its digits formatted.
    const { user, box } = await open('clock')
    await user.type(box(), '140327')

    expect(box().placeholder).toBe('__:__:__')
    expect(screen.getByText('clock != null && clock > "14:03:27"')).toBeTruthy()
  })

  test('a field without a precision keeps the browser box', async () => {
    // The version 5 control is unchanged for a field that declares none.
    const { box } = await open('plain')

    expect(box().type).toBe('datetime-local')
  })
})

describe('a rule that is being written when another field is chosen', () => {
  test('is of a kind that field may have, which is the one the box shows', async () => {
    // The kind picked before stayed, though a group is not offered it: the box showed the first there is, and a rule was written that asks for nothing (0323).
    const session = createBuilderSession({
      ...schema,
      model: {
        fields: [...schema.model.fields, { key: 'contact', type: 'group', label: 'Contact', fields: [{ key: 'phone', type: 'text', label: 'Phone' }] }],
      },
    })
    const user = userEvent.setup()
    const view = render(<LogicPanel session={session} keyPath={['canton']} />)
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    const kind = (): HTMLSelectElement => screen.getByLabelText<HTMLSelectElement>('What the rule does')
    await user.selectOptions(kind(), 'required')
    view.rerender(<LogicPanel session={session} keyPath={['contact']} />)
    const shown = kind().value
    expect(shown).not.toBe('required')
    await user.selectOptions(screen.getByLabelText('Field'), 'country')
    await user.type(screen.getByLabelText('Value'), 'CH')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))
    expect(rulesOf(session).map((rule) => [rule.target, rule.kind])).toEqual([['contact', shown]])
  })
})
