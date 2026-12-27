import { provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, test } from 'vitest'
import { render, screen } from '@testing-library/angular'
import { userEvent } from '@testing-library/user-event'
import { BUILDER_MESSAGES_DE, BUILDER_MESSAGES_FR, SCHEMA_WORDS_DE, SCHEMA_WORDS_FR, createBuilderSession, createBuilderText } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyPropertyPanel } from './property-panel'

/**
 * The property panel, which must behave as the React one does.
 *
 * Generated from the spec's own JSON Schema rather than written out per field
 * type — hand-write twenty-five panels and they rot within two releases — so
 * what these cases really hold is that the generation arrives as real labelled
 * controls with the schema's own words as their hints. A form builder whose own
 * forms are not accessible would be a poor advertisement.
 */
afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

const schema: FormSchema = {
  specVersion: '3',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email' },
      { key: 'qty', type: 'number', label: 'Quantity' },
      {
        key: 'country',
        type: 'select',
        label: 'Country',
        // One choice, because the schema requires at least one: a select with
        // none is a control that offers nothing.
        options: [{ value: 'ch', label: 'Switzerland' }],
      },
    ],
  },
}

interface Mounted {
  session: BuilderSession
  type(element: Element, text: string): Promise<void>
  clear(element: Element): Promise<void>
  click(element: Element): Promise<void>
  select(element: Element, value: string): Promise<void>
}

const mountFor = async (key: string, form: FormSchema = schema): Promise<Mounted> => {
  const session = createBuilderSession(form)
  const view = await render(FormancyPropertyPanel, {
    componentInputs: { session, keyPath: [key] },
    providers: [provideZonelessChangeDetection()],
  })
  await view.fixture.whenStable()

  const user = userEvent.setup()
  const settle = async (): Promise<void> => {
    await view.fixture.whenStable()
  }
  return {
    session,
    type: async (element, text) => {
      await user.type(element, text)
      await settle()
    },
    clear: async (element) => {
      await user.clear(element)
      await settle()
    },
    click: async (element) => {
      await user.click(element)
      await settle()
    },
    select: async (element, value) => {
      await user.selectOptions(element, value)
      await settle()
    },
  }
}

const fieldNamed = (key: string, session: BuilderSession): Record<string, unknown> =>
  session.document().model.fields.find((field) => field.key === key) as unknown as Record<string, unknown>

describe('the property panel', () => {
  test('offers what the schema says this type has, and nothing it does not', async () => {
    await mountFor('email')

    // A text field has a format; a number field does not, and has bounds the
    // text field does not. Derived from the schema rather than listed here.
    expect(screen.getByLabelText(/label/i)).toBeTruthy()
    expect(screen.queryByLabelText(/^minimum$/i)).toBeNull()
    expect(screen.getByLabelText(/format/i)).toBeTruthy()
  })

  test('each control carries the description the spec already wrote', async () => {
    await mountFor('email')

    const box = screen.getByLabelText(/label/i)
    const describedBy = box.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    expect(document.getElementById(describedBy ?? '')?.textContent).toBeTruthy()
  })

  test('typing into a box sets the property on the document', async () => {
    const { session, type } = await mountFor('email')

    await type(screen.getByLabelText(/label/i), 'X')

    expect(String(fieldNamed('email', session)['label'])).toContain('X')
  })

  test('a checkbox sets a boolean rather than the string "on"', async () => {
    const { session, click } = await mountFor('email')

    await click(screen.getByLabelText(/required/i))

    expect(fieldNamed('email', session)['required']).toBe(true)
  })

  test('a number box sets a number, not a numeric string', async () => {
    const { session, type } = await mountFor('qty')

    await type(screen.getByLabelText(/^minimum$/i), '3')

    // `min`, which is what the schema calls it. The title is "Minimum" and the
    // property is not — reading the title and assuming the name is how a panel
    // generated from a schema gets tested against a schema nobody read.
    expect(fieldNamed('qty', session)['min']).toBe(3)
  })

  test('clearing a box removes the property instead of storing an empty string', async () => {
    // `minLength: ''` is not a thing the schema accepts, and a property the
    // author has just cleared should not be in the document at all.
    const { session, type, clear } = await mountFor('email')
    await type(screen.getByLabelText(/label/i), 'Q')

    await clear(screen.getByLabelText(/label/i))

    expect('label' in fieldNamed('email', session)).toBe(false)
  })

  test('a closed list is a select of exactly the values the schema allows', async () => {
    const { session, select } = await mountFor('email')

    const chooser = screen.getByLabelText(/format/i)
    await select(chooser, 'email')

    expect(fieldNamed('email', session)['format']).toBe('email')
  })

  test('a label can be retyped from empty, one letter at a time', async () => {
    // Every intermediate state here is ACCEPTED — a label may be any non-empty
    // string — so this holds the ordinary path and not the draft. The case the
    // draft exists for is in `layout-property-panel.test.ts`, on `span`, because
    // no field property refuses a prefix and a draft tested here would be a
    // guard passing for the wrong reason: written against this case it passed
    // with the draft removed.
    const { session, type, clear } = await mountFor('email')
    await clear(screen.getByLabelText(/label/i))

    await type(screen.getByLabelText(/label/i), 'Full name')

    expect(fieldNamed('email', session)['label']).toBe('Full name')
  })
})

describe('editing a field’s choices', () => {
  /*
   * Everything else in this panel is generated from the JSON Schema, and a list
   * of value/label pairs has no generic rendering that is any good: the schema
   * says "array of objects" and the honest generic answer is a textarea full of
   * JSON.
   *
   * The two columns are not the same kind of thing and the panel says so.
   * `value` is what lands in the submission and is stable identity — changing it
   * orphans every answer already given, exactly as a field key does. `label` is
   * what a person reads and is safe to reword.
   */
  test('offers an editor rather than a box full of JSON', async () => {
    await mountFor('country')

    expect(screen.getByRole('button', { name: /add a choice/i })).toBeTruthy()
    expect(screen.queryByLabelText(/^options$/i)).toBeNull()
  })

  test('names a choice’s box "Choice label", because the field’s own Label is another control', async () => {
    // It was "Label" here and "Choice label" in the React editor. Two controls
    // with one name in one panel are ambiguous read aloud — a screen reader user
    // asked for "Label" cannot tell the field's from the choice's.
    await mountFor('country')

    expect(screen.getAllByLabelText('Choice label').map((box) => (box as HTMLInputElement).value)).toEqual(['Switzerland'])
    expect(screen.getAllByLabelText(/^label$/i)).toHaveLength(1)
  })

  test('is laid out in the parts a theme styles in the React editor', async () => {
    // A theme written against the React editor's parts left this one bare.
    await mountFor('country')

    for (const part of ['options-heading', 'options-list', 'option-row']) {
      expect(document.querySelector(`[data-formancy-part="${part}"]`), part).not.toBeNull()
    }
  })

  test('adding a choice writes one the document accepts', async () => {
    const { session, click } = await mountFor('country')

    await click(screen.getByRole('button', { name: /add a choice/i }))

    const options = fieldNamed('country', session)['options'] as Array<Record<string, unknown>>
    expect(options).toHaveLength(2)
    expect(typeof options[1]?.['value']).toBe('string')
    expect(options[1]?.['value']).not.toBe('')
  })

  test('rewording a label leaves the stored value alone', async () => {
    // The distinction the two columns exist to make.
    const { session, click, type } = await mountFor('country')
    await click(screen.getByRole('button', { name: /add a choice/i }))
    const before = (fieldNamed('country', session)['options'] as Array<Record<string, unknown>>)[1]?.['value']

    await type(screen.getAllByLabelText(/label/i).at(-1)!, 'Zurich')

    const options = fieldNamed('country', session)['options'] as Array<Record<string, unknown>>
    expect(options[1]?.['label']).toContain('Zurich')
    expect(options[1]?.['value']).toBe(before)
  })

  test('each remove button says what it removes', async () => {
    // "Remove" three times over is three buttons a screen reader cannot tell
    // apart, on a list where getting the wrong one is losing a choice.
    const { click } = await mountFor('country')
    await click(screen.getByRole('button', { name: /add a choice/i }))

    const removes = screen.getAllByRole('button', { name: /remove/i })
    expect(removes.length).toBeGreaterThan(0)
    for (const button of removes) {
      expect(button.getAttribute('aria-label') ?? button.textContent ?? '').not.toBe('Remove')
    }
  })

  test('removing one leaves the rest', async () => {
    const { session, click } = await mountFor('country')
    await click(screen.getByRole('button', { name: /add a choice/i }))

    await click(screen.getAllByRole('button', { name: /remove/i })[0]!)

    expect(fieldNamed('country', session)['options']).toHaveLength(1)
  })
})

describe('a choice’s picture', () => {
  // The cases React's panel is held to, for the same reasons (0126).
  const mountPets = async (type: 'radio' | 'select', image?: { src: string }) => {
    const session = createBuilderSession({
      specVersion: '4',
      id: 'pets',
      title: 'Pets',
      model: {
        fields: [
          {
            key: 'pet',
            type,
            label: 'Pet',
            options: [{ value: 'cat', label: 'Cat', ...(image === undefined ? {} : { image }) }],
          },
        ],
      },
    })
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['pet'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
    const user = userEvent.setup()
    const settle = async (): Promise<void> => void (await view.fixture.whenStable())
    return { session, user, settle }
  }

  test('can be given and described on a radio group', async () => {
    const { session, user, settle } = await mountPets('radio')

    await user.type(screen.getByLabelText('Picture address'), '/cat.png')
    await settle()
    await user.type(screen.getByLabelText('What the picture shows'), 'A tabby')
    await settle()

    expect(fieldNamed('pet', session)['options']).toEqual([{ value: 'cat', label: 'Cat', image: { src: '/cat.png', alt: 'A tabby' } }])
  })

  test('and clearing its address takes the picture away rather than keeping it', async () => {
    const { session, user, settle } = await mountPets('radio', { src: '/cat.png' })

    await user.clear(screen.getByLabelText('Picture address'))
    await settle()

    expect(fieldNamed('pet', session)['options']).toEqual([{ value: 'cat', label: 'Cat' }])
  })

  test('is not offered on a dropdown, which could not show it', async () => {
    await mountPets('select')

    expect(screen.queryByLabelText('Picture address')).toBeNull()
  })
})

describe('a choice chosen only on its own (0199)', () => {
  // The cases React's panel is held to.
  const mountAllergies = async (type: 'selectboxes' | 'radio') => {
    const session = createBuilderSession({
      specVersion: '5',
      id: 'health',
      title: 'Health',
      model: { fields: [{ key: 'allergies', type, label: 'Allergies', options: [{ value: 'none', label: 'None of these' }] }] },
    })
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['allergies'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
    const user = userEvent.setup()
    const settle = async (): Promise<void> => void (await view.fixture.whenStable())
    return { session, user, settle }
  }

  test('can be set on a list of ticks, and taken off again leaves no flag', async () => {
    const { session, user, settle } = await mountAllergies('selectboxes')

    await user.click(screen.getByRole('checkbox', { name: 'Only on its own' }))
    await settle()
    expect(fieldNamed('allergies', session)['options']).toEqual([{ value: 'none', label: 'None of these', exclusive: true }])
    await user.click(screen.getByRole('checkbox', { name: 'Only on its own' }))
    await settle()
    expect(fieldNamed('allergies', session)['options']).toEqual([{ value: 'none', label: 'None of these' }])
  })

  test('is not offered where every option already is', async () => {
    await mountAllergies('radio')

    expect(screen.queryByRole('checkbox', { name: 'Only on its own' })).toBeNull()
  })
})

describe('a choice that keeps its place (0200)', () => {
  // The case React's panel is held to.
  test('can be set on a radio group, and taken off again leaves no flag', async () => {
    const session = createBuilderSession({
      specVersion: '5',
      id: 'survey',
      title: 'Survey',
      model: { fields: [{ key: 'channel', type: 'radio', label: 'Channel', shuffle: true, options: [{ value: 'other', label: 'Other' }] }] },
    })
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['channel'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
    const user = userEvent.setup()

    await user.click(screen.getByRole('checkbox', { name: 'Keeps its place when shuffled' }))
    await view.fixture.whenStable()
    expect(fieldNamed('channel', session)['options']).toEqual([{ value: 'other', label: 'Other', keepPlace: true }])
    await user.click(screen.getByRole('checkbox', { name: 'Keeps its place when shuffled' }))
    await view.fixture.whenStable()
    expect(fieldNamed('channel', session)['options']).toEqual([{ value: 'other', label: 'Other' }])
  })
})

describe('"Other, please specify" (0202)', () => {
  // The cases React's panel is held to.
  const mountChannel = async (type: 'radio' | 'text') => {
    const session = createBuilderSession({
      specVersion: '5',
      id: 'survey',
      title: 'Survey',
      model: {
        fields: [
          type === 'radio'
            ? { key: 'channel', type, label: 'Channel', options: [{ value: 'friend', label: 'A friend' }] }
            : { key: 'channel', type, label: 'Channel' },
        ],
      },
    })
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['channel'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
    return { session, settle: async (): Promise<void> => void (await view.fixture.whenStable()) }
  }

  test('is one button on a choice, which adds the option and the field asking what', async () => {
    const { session, settle } = await mountChannel('radio')

    await userEvent.setup().click(screen.getByRole('button', { name: 'Add “Other, please specify”' }))
    await settle()

    expect(session.document().model.fields.map((field) => field.key)).toEqual(['channel', 'channelOther'])
    expect(screen.queryByRole('button', { name: 'Add “Other, please specify”' })).toBeNull()
  })

  test('is not offered on a field that is not a choice', async () => {
    await mountChannel('text')
    expect(screen.queryByRole('button', { name: 'Add “Other, please specify”' })).toBeNull()
  })
})

describe('editing a datagrid’s columns', () => {
  /*
   * The other shape generation cannot produce: the schema says "array of
   * objects" and the honest generic answer is a textarea full of JSON.
   *
   * Two things this editor exists to say. A column NAMES a child that already
   * exists, so the answer is a choice and never a text box — a typed name is a
   * column over nothing, refused at publish rather than at the keystroke. And a
   * column list is an ORDERING rather than a choice of which answers to keep, so
   * removing one does not remove the answer.
   */
  const grid: FormSchema = {
    specVersion: '3',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        {
          key: 'lines',
          type: 'repeater',
          label: 'Lines',
          widget: 'datagrid',
          fields: [
            { key: 'sku', type: 'text', label: 'SKU' },
            { key: 'qty', type: 'number', label: 'Quantity' },
          ],
        },
      ],
    },
  } as unknown as FormSchema

  const onGrid = async (): Promise<Mounted> => {
    const session = createBuilderSession(grid)
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['lines'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
    const user = userEvent.setup()
    const settle = async (): Promise<void> => {
      await view.fixture.whenStable()
    }
    return {
      session,
      type: async (element, text) => {
        await user.type(element, text)
        await settle()
      },
      clear: async (element) => {
        await user.clear(element)
        await settle()
      },
      click: async (element) => {
        await user.click(element)
        await settle()
      },
      select: async (element, value) => {
        await user.selectOptions(element, value)
        await settle()
      },
    }
  }

  test('offers an editor rather than a box of JSON, and says what no column means', async () => {
    await onGrid()

    expect(screen.getByText(/no columns configured/i)).toBeTruthy()
    // Said out loud, because an author who removes a column expects the answer
    // to disappear with it.
    expect(screen.getByText(/every answer still gets one/i)).toBeTruthy()
  })

  test('a column names a child that exists, chosen rather than typed', async () => {
    const { session, click } = await onGrid()

    await click(screen.getByRole('button', { name: /configure the sku column/i }))

    const columns = (session.document().model.fields[0] as unknown as Record<string, unknown>)['columns'] as Array<Record<string, unknown>>
    expect(columns).toEqual([{ field: 'sku' }])
    // A choice, never a text box: a typed name is a column over nothing.
    expect(screen.getByRole('combobox', { name: /answer/i })).toBeTruthy()
  })

  test('a width is written as a share, and clearing it removes the property', async () => {
    // A length in a document is the format choosing the consumer's design system
    // for them, and no renderer can honour one on a narrow screen.
    const { session, click, type, clear } = await onGrid()
    await click(screen.getByRole('button', { name: /configure the sku column/i }))

    await type(screen.getByRole('spinbutton', { name: /width, as a share/i }), '2')
    let columns = (session.document().model.fields[0] as unknown as Record<string, unknown>)['columns'] as Array<Record<string, unknown>>
    expect(columns[0]?.['width']).toBe(2)

    await clear(screen.getByRole('spinbutton', { name: /width, as a share/i }))
    columns = (session.document().model.fields[0] as unknown as Record<string, unknown>)['columns'] as Array<Record<string, unknown>>
    // Absent means "an even share"; `width: 0` is refused outright as a column
    // nobody can see.
    expect('width' in (columns[0] ?? {})).toBe(false)
  })

  test('a heading cleared is a column with no heading, not a heading of nothing', async () => {
    /*
     * The one thing this editor genuinely holds by building the column property
     * by property. `width` would be caught anyway — the session copies through
     * JSON and `undefined` does not survive that — but `''` IS a value JSON
     * keeps, so an empty heading would reach the document and mean "a heading
     * that says nothing" rather than "no heading".
     *
     * Measured: writing the naive spread leaves the width case green and this
     * one red, which is why both are here.
     */
    const { session, click, type, clear } = await onGrid()
    await click(screen.getByRole('button', { name: /configure the sku column/i }))

    await type(screen.getByRole('textbox', { name: /short heading/i }), 'Code')
    await clear(screen.getByRole('textbox', { name: /short heading/i }))

    const columns = (session.document().model.fields[0] as unknown as Record<string, unknown>)['columns'] as Array<Record<string, unknown>>
    expect('header' in (columns[0] ?? {})).toBe(false)
  })

  test('each remove button says which column it removes', async () => {
    const { click } = await onGrid()
    await click(screen.getByRole('button', { name: /configure the sku column/i }))

    expect(screen.getByRole('button', { name: /remove the sku column/i })).toBeTruthy()
  })

  test('and once every answer is named, it says removing one does not remove the answer', async () => {
    const { click } = await onGrid()

    await click(screen.getByRole('button', { name: /configure the sku column/i }))
    await click(screen.getByRole('button', { name: /configure the qty column/i }))

    expect(screen.getByText(/puts its answer back at the end/i)).toBeTruthy()
  })
})

describe('a matrix in the property panel', () => {
  /*
   * As the React panel: the rows get the options editor under their own words, rather than
   * a text box asking for JSON (0139).
   */
  test('edits its rows as rows, beside its choices', async () => {
    const session = createBuilderSession({
      specVersion: '4',
      id: 'meal',
      title: 'Meal',
      model: {
        fields: [
          {
            key: 'rating',
            type: 'matrix',
            label: 'How was it?',
            rows: [{ value: 'taste', label: 'Taste' }],
            options: [
              { value: 'poor', label: 'Poor' },
              { value: 'great', label: 'Great' },
            ],
          },
        ],
      },
    } as unknown as FormSchema)
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['rating'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()

    expect(screen.getByText('Rows')).toBeTruthy()
    expect(screen.getAllByLabelText('Row label').map((input) => (input as HTMLInputElement).value)).toEqual(['Taste'])

    await userEvent.setup().click(screen.getByRole('button', { name: 'Add a row' }))
    await view.fixture.whenStable()

    const field = session.document().model.fields[0] as unknown as Record<string, unknown>
    expect(field['rows']).toEqual([
      { value: 'taste', label: 'Taste' },
      { value: 'row-2', label: 'New row' },
    ])
    expect(screen.queryByLabelText('Picture address')).toBeNull()
  })
})

describe('the kind of question', () => {
  // The React panel's case: a field's type was not changeable from the panel at all (0192).
  test('is chosen in the panel, and what still applies is kept', async () => {
    const { session, select } = await mountFor('email')
    await select(screen.getByRole('combobox', { name: 'Kind of question' }), 'textarea')
    expect(session.document().model.fields.find((field) => field.key === 'email')).toEqual({
      key: 'email',
      type: 'textarea',
      label: 'Email',
    })
  })

  test('is not offered for a field that holds others', async () => {
    const session = createBuilderSession({
      ...schema,
      specVersion: '4',
      model: { fields: [{ key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'x', type: 'text', label: 'X' }] }] },
    })
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: ['items'] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
    expect(screen.queryByRole('combobox', { name: 'Kind of question' })).toBeNull()
  })
})

describe('the precision of a time or a date and time (0238)', () => {
  const temporal: FormSchema = {
    specVersion: '6',
    id: 'shop',
    title: 'Shop',
    model: {
      fields: [
        { key: 'opens', type: 'time', label: 'Opens', earliest: '08:00' },
        { key: 'departs', type: 'datetime', label: 'Departs' },
        { key: 'born', type: 'date', label: 'Born' },
        { key: 'note', type: 'text', label: 'Note' },
      ],
    },
  }

  const mountSession = async (session: BuilderSession, key: string): Promise<void> => {
    const view = await render(FormancyPropertyPanel, {
      componentInputs: { session, keyPath: [key] },
      providers: [provideZonelessChangeDetection()],
    })
    await view.fixture.whenStable()
  }

  // The panel is generated from the schema, so a type the schema's conditional does not name
  // would offer no box and the property would be reachable only by editing JSON.
  test('is offered on a time and on a date and time, and on no other type', async () => {
    for (const [key, offered] of [
      ['opens', true],
      ['departs', true],
      ['born', false],
      ['note', false],
    ] as const) {
      await mountSession(createBuilderSession(temporal), key)
      expect(screen.queryByLabelText('Precision') !== null, key).toBe(offered)
      TestBed.resetTestingModule()
      document.body.innerHTML = ''
    }
  })

  // The person using a German or French builder reads the property in their language, or the
  // box is the one English word on the panel.
  test('is named in German and in French', async () => {
    for (const [text, name] of [
      [createBuilderText({ locale: 'de', messages: BUILDER_MESSAGES_DE, schema: SCHEMA_WORDS_DE }), 'Genauigkeit'],
      [createBuilderText({ locale: 'fr', messages: BUILDER_MESSAGES_FR, schema: SCHEMA_WORDS_FR }), 'Précision'],
    ] as const) {
      await mountSession(createBuilderSession(temporal, { text }), 'opens')
      expect(screen.getByLabelText(name)).toBeTruthy()
      TestBed.resetTestingModule()
      document.body.innerHTML = ''
    }
  })

  // Setting the number in the panel carries the field's bounds, or the document would be
  // refused the moment a digit is typed.
  test('typing a precision rewrites the bound written at the old width', async () => {
    const session = createBuilderSession(temporal)
    await mountSession(session, 'opens')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Precision'), '3')

    expect(fieldNamed('opens', session)).toMatchObject({ precision: 3, earliest: '08:00:00.000' })
  })
})

/** A form in two languages: each of its words is a reference into the catalogue. */
const inTwoLanguages: FormSchema = {
  specVersion: '5',
  id: 'leave',
  title: 'Leave',
  model: {
    fields: [
      { key: 'name', type: 'text', label: { $t: 'name' }, description: { $t: 'name.help' } },
      {
        key: 'kind',
        type: 'radio',
        label: { $t: 'kind' },
        options: [
          { value: 'holiday', label: { $t: 'kind.holiday' } },
          { value: 'other', label: { $t: 'kind.other' } },
        ],
      },
    ],
  },
  i18n: {
    defaultLocale: 'en',
    messages: {
      en: { name: 'Name', 'name.help': 'As in your passport', kind: 'Kind of leave', 'kind.holiday': 'Holiday', 'kind.other': 'Other' },
      de: { name: 'Vorname', 'name.help': 'Wie im Pass', kind: 'Abwesenheitsart', 'kind.holiday': 'Ferien', 'kind.other': 'Andere' },
    },
  },
}

/** The React panel's cases, on this one: the decision is builder-core's, the wiring is each builder's own. */
describe('a translated form in the property panel (0288)', () => {
  const box = (name: string): HTMLInputElement => screen.getByLabelText<HTMLInputElement>(name)
  const german = (session: BuilderSession): unknown => session.document().i18n!.messages['de']

  test('shows what a text says rather than an empty box', async () => {
    await mountFor('name', inTwoLanguages)
    expect(box('Label').value).toBe('Name')
    expect(box('Description').value).toBe('As in your passport')
  })

  test('typing changes that language and keeps the others', async () => {
    const panel = await mountFor('name', inTwoLanguages)

    await panel.clear(box('Label'))
    await panel.type(box('Label'), 'Full name')

    expect(box('Label').value).toBe('Full name')
    expect(fieldNamed('name', panel.session)['label']).toEqual({ $t: 'name' })
    expect(panel.session.document().i18n!.messages['en']!['name']).toBe('Full name')
    expect(german(panel.session)).toEqual(inTwoLanguages.i18n!.messages['de'])
  })

  test('a text emptied and left is gone, and one emptied on the way to others is not', async () => {
    const panel = await mountFor('name', inTwoLanguages)

    await panel.clear(box('Description'))
    expect(fieldNamed('name', panel.session)['description']).toEqual({ $t: 'name.help' })

    await panel.click(box('Label'))
    expect('description' in fieldNamed('name', panel.session)).toBe(false)
  })

  test('shows and changes a choice’s label the same way, and names its remove button by it', async () => {
    const panel = await mountFor('kind', inTwoLanguages)
    const first = (): HTMLInputElement => screen.getAllByLabelText<HTMLInputElement>('Choice label')[0]!
    expect(first().value).toBe('Holiday')
    expect(screen.getByRole('button', { name: 'Remove Other' })).toBeTruthy()

    await panel.clear(first())
    await panel.type(first(), 'Annual leave')

    expect(first().value).toBe('Annual leave')
    expect(fieldNamed('kind', panel.session)['options']).toEqual(inTwoLanguages.model.fields[1]!.options)
    expect(german(panel.session)).toEqual(inTwoLanguages.i18n!.messages['de'])
  })

  test('says which language is being edited, where there is another to keep', async () => {
    await mountFor('name', inTwoLanguages)
    expect(screen.getByText('The words here are the form’s own language, en. Its other languages keep what they say.')).toBeTruthy()
  })

  test('and says nothing of the kind on a form nobody translated', async () => {
    await mountFor('email')
    expect(screen.queryByText(/other languages keep/)).toBeNull()
  })
})

/** A picture's description and a column's heading: words inside a list, each in a box of its own. */
const listsInTwoLanguages: FormSchema = {
  specVersion: '5',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      {
        key: 'size',
        type: 'radio',
        label: 'Size',
        options: [{ value: 'l', label: 'Large', image: { src: 'https://example.com/l.png', alt: { $t: 'large.alt' } } }],
      },
      {
        key: 'items',
        type: 'repeater',
        widget: 'datagrid',
        label: 'Items',
        columns: [{ field: 'qty', header: { $t: 'qty' } }],
        fields: [{ key: 'qty', type: 'number', label: 'Quantity' }],
      },
    ],
  },
  i18n: { defaultLocale: 'en', messages: { en: { 'large.alt': 'A large box', qty: 'Qty' }, de: { 'large.alt': 'Eine grosse Kiste', qty: 'Anz.' } } },
}

describe('translated words inside a list (0288)', () => {
  const cases = [
    {
      what: 'a picture’s description',
      key: 'size',
      box: 'What the picture shows',
      id: 'large.alt',
      held: () => listsInTwoLanguages.model.fields[0]!.options,
      property: 'options',
    },
    {
      what: 'a column’s heading',
      key: 'items',
      box: 'Short heading',
      id: 'qty',
      held: () => listsInTwoLanguages.model.fields[1]!.columns,
      property: 'columns',
    },
  ]
  test.each(cases)('$what is retyped without costing its translation, and taken away once left empty', async ({ key, box, id, held, property }) => {
    const panel = await mountFor(key, listsInTwoLanguages)
    const input = (): HTMLInputElement => screen.getByLabelText<HTMLInputElement>(box)

    await panel.clear(input())
    await panel.type(input(), 'New')
    expect(fieldNamed(key, panel.session)[property]).toEqual(held())
    expect(panel.session.document().i18n!.messages['en']![id]).toBe('New')
    expect(panel.session.document().i18n!.messages['de']).toEqual(listsInTwoLanguages.i18n!.messages['de'])

    await panel.clear(input())
    expect(fieldNamed(key, panel.session)[property]).toEqual(held())
    await panel.click(screen.getByLabelText('Label'))
    expect(JSON.stringify(fieldNamed(key, panel.session)[property])).not.toContain('$t')
  })
})

/**
 * What Chromium does and jsdom does not: a box taken out of the page while it has the focus is
 * blurred first, still connected and no longer active, which is what leaving it looks like.
 */
const blursWhatItRemoves = (): (() => void) => {
  const { removeChild } = Node.prototype
  const { remove } = Element.prototype
  const blur = (gone: Node): void => {
    if (document.activeElement instanceof HTMLElement && gone.contains(document.activeElement)) document.activeElement.blur()
  }
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    blur(child)
    return removeChild.call(this, child) as T
  }
  Element.prototype.remove = function (this: Element): void {
    blur(this)
    remove.call(this)
  }
  return () => {
    Node.prototype.removeChild = removeChild
    Element.prototype.remove = remove
  }
}

/** The React panel's cases (0288). */
describe('a translated form edited in steps the document refuses, or beside another window', () => {
  /** A matrix needs a row, so removing its last one is refused. */
  const rated: FormSchema = {
    specVersion: '5',
    id: 'rated',
    title: 'Rated',
    model: {
      fields: [
        {
          key: 'rate',
          type: 'matrix',
          label: 'Rate',
          rows: [
            { value: 'food', label: { $t: 'food' } },
            { value: 'staff', label: { $t: 'staff' } },
          ],
          options: [
            { value: 'good', label: 'Good' },
            { value: 'bad', label: 'Bad' },
          ],
        },
      ],
    },
    i18n: { defaultLocale: 'en', messages: { en: { food: 'Food', staff: 'Staff' }, de: { food: 'Essen', staff: 'Personal' } } },
  }

  test('an added row starts with words of its own', async () => {
    const panel = await mountFor('rate', rated)

    await panel.click(screen.getByRole('button', { name: 'Remove Food' }))
    await panel.click(screen.getByRole('button', { name: 'Remove Staff' }))
    await panel.click(screen.getByRole('button', { name: 'Add a row' }))

    // The refused removal leaves the row on the screen here, and the new one stands after it.
    expect(fieldNamed('rate', panel.session)['rows']).toEqual([
      { value: 'staff', label: { $t: 'staff' } },
      { value: 'row-2', label: 'New row' },
    ])
    expect(panel.session.document().i18n).toEqual(rated.i18n)
  })

  test('another window taking the focus while a box is empty is not somebody leaving it', async () => {
    const panel = await mountFor('name', inTwoLanguages)
    const label = screen.getByLabelText<HTMLInputElement>('Label')

    await panel.clear(label)
    // What the browser sends: a blur, with the box still the active element.
    expect(document.activeElement).toBe(label)
    label.dispatchEvent(new FocusEvent('blur'))
    await panel.type(label, 'Full name')

    expect(fieldNamed('name', panel.session)['label']).toEqual({ $t: 'name' })
    expect(panel.session.document().i18n!.messages['de']).toEqual(inTwoLanguages.i18n!.messages['de'])
  })

  test('a field chosen by the host while a box is empty shows its own words, and neither field loses any', async () => {
    const twice: FormSchema = { ...inTwoLanguages, model: { fields: [...inTwoLanguages.model.fields, { key: 'again', type: 'text', label: { $t: 'name' } }] } }
    const session = createBuilderSession(twice)
    const view = await render(FormancyPropertyPanel, { componentInputs: { session, keyPath: ['name'] }, providers: [provideZonelessChangeDetection()] })
    await view.fixture.whenStable()

    // By hand: user-event answers the blur of a box it typed in with a render of its own, and the
    // one below comes in the middle of a render.
    const label = screen.getByLabelText<HTMLInputElement>('Label')
    label.focus()
    label.value = ''
    label.dispatchEvent(new Event('input', { bubbles: true }))
    await view.fixture.whenStable()
    const undo = blursWhatItRemoves()
    view.fixture.componentRef.setInput('keyPath', ['again'])
    await view.fixture.whenStable()
    undo()

    expect(screen.getByLabelText<HTMLInputElement>('Label').value).toBe('Name')
    expect(session.document()).toEqual(twice)
  })
})

describe('a group', () => {
  const grouped = (required?: true): FormSchema => ({
    ...schema,
    model: {
      fields: [{ key: 'contact', type: 'group', label: 'Contact', ...(required && { required }), fields: [{ key: 'phone', type: 'text', label: 'Phone' }] }],
    },
  })

  test('is not offered to be required, which would ask for nothing', async () => {
    // The box stood there for a group as for a question, and ticking it changed nothing for whoever fills the form in (0323).
    await mountFor('contact', grouped())
    expect(screen.getByLabelText('Clear when hidden')).toBeTruthy()
    expect(screen.queryByLabelText('Required')).toBeNull()
  })

  test('and can be freed of it where it is', async () => {
    const { session, click } = await mountFor('contact', grouped(true))
    await click(screen.getByLabelText('Required'))
    expect(session.document().model.fields[0]?.required).not.toBe(true)
  })
})
