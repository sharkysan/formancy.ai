import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { BUILDER_MESSAGES_DE, BUILDER_MESSAGES_FR, SCHEMA_WORDS_DE, SCHEMA_WORDS_FR, createBuilderSession, createBuilderText } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { PropertyPanel } from './property-panel.js'

afterEach(cleanup)

const schema: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email' },
      { key: 'qty', type: 'number', label: 'Quantity' },
    ],
  },
}

const mountFor = (key: string): ReturnType<typeof createBuilderSession> => {
  const session = createBuilderSession(schema)
  render(<PropertyPanel session={session} keyPath={[key]} />)
  return session
}

const fieldNamed = (key: string, session: ReturnType<typeof createBuilderSession>): Record<string, unknown> =>
  session.document().model.fields.find((f) => f.key === key) as unknown as Record<string, unknown>

describe('the property panel', () => {
  test('offers what the schema says this type has, and nothing it does not', async () => {
    mountFor('email')

    // Text properties, from the schema's own conditionals.
    expect(screen.getByLabelText('Maximum length')).toBeTruthy()
    expect(screen.getByLabelText('Pattern')).toBeTruthy()
    // A number property, which a text field does not have.
    expect(screen.queryByLabelText('Minimum')).toBeNull()
  })

  test('each control carries the description the spec already wrote', async () => {
    mountFor('email')

    const clearOnHide = screen.getByLabelText('Clear when hidden')
    const hintId = clearOnHide.getAttribute('aria-describedby')

    expect(hintId).toBeTruthy()
    expect(document.getElementById(hintId!)?.textContent).toContain('What happens to an answer')
  })

  test('typing into a box sets the property on the document', async () => {
    const user = userEvent.setup()
    const session = mountFor('email')

    // Plain text: user-event reads [ and { as key descriptors.
    await user.type(screen.getByLabelText('Pattern'), 'abc')

    expect(fieldNamed('email', session)['pattern']).toBe('abc')
  })

  test('a checkbox sets a boolean rather than the string "on"', async () => {
    const user = userEvent.setup()
    const session = mountFor('email')

    await user.click(screen.getByLabelText('Required'))

    expect(fieldNamed('email', session)['required']).toBe(true)
  })

  test('a number box sets a number, not a numeric string', async () => {
    const user = userEvent.setup()
    const session = mountFor('qty')

    await user.type(screen.getByLabelText('Minimum'), '3')

    expect(fieldNamed('qty', session)['min']).toBe(3)
  })

  test('clearing a box removes the property instead of storing an empty string', async () => {
    const user = userEvent.setup()
    const session = mountFor('email')
    await user.type(screen.getByLabelText('Pattern'), 'x')
    expect(fieldNamed('email', session)['pattern']).toBe('x')

    await user.clear(screen.getByLabelText('Pattern'))

    // `pattern: ''` is not what the author meant and is not what the schema
    // accepts; absent is.
    expect('pattern' in fieldNamed('email', session)).toBe(false)
  })

  test('a closed list is a select of exactly the values the schema allows', async () => {
    mountFor('email')

    const format = screen.getByLabelText<HTMLSelectElement>('Format')
    const values = [...format.options].map((option) => option.value)

    expect(values).toEqual(['', 'email', 'url', 'uuid'])
  })
})

/**
 * The one property the generic renderer cannot handle. Until this existed the
 * panel said so and stopped, which meant a select or radio field could be
 * created by the builder and then not finished in it.
 */
describe('editing a field\u2019s choices', () => {
  const selectSchema: FormSchema = {
    specVersion: '1',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        {
          key: 'country',
          type: 'select',
          label: 'Country',
          options: [
            { value: 'ch', label: 'Switzerland' },
            { value: 'de', label: 'Germany' },
          ],
        },
      ],
    },
  }

  const mountSelect = (): ReturnType<typeof createBuilderSession> => {
    const session = createBuilderSession(selectSchema)
    render(<PropertyPanel session={session} keyPath={['country']} />)
    return session
  }

  const optionsOf = (session: ReturnType<typeof createBuilderSession>): unknown =>
    (session.document().model.fields[0] as unknown as Record<string, unknown>)['options']

  test('the existing choices are shown as label and stored value', () => {
    mountSelect()

    expect(screen.getAllByLabelText('Choice label').map((input) => (input as HTMLInputElement).value)).toEqual(['Switzerland', 'Germany'])
    expect(screen.getAllByLabelText('Stored value').map((input) => (input as HTMLInputElement).value)).toEqual(['ch', 'de'])
  })

  test('rewording a label leaves the stored value alone', async () => {
    const user = userEvent.setup()
    const session = mountSelect()

    await user.clear(screen.getAllByLabelText('Choice label')[0]!)
    await user.type(screen.getAllByLabelText('Choice label')[0]!, 'Schweiz')

    // The label is what a person reads; the value is what is already sitting
    // in every submission. Changing one must not change the other.
    expect(optionsOf(session)).toEqual([
      { value: 'ch', label: 'Schweiz' },
      { value: 'de', label: 'Germany' },
    ])
  })

  test('adding a choice does not collide with a value already in use', async () => {
    const user = userEvent.setup()
    const session = mountSelect()

    await user.click(screen.getByRole('button', { name: 'Add a choice' }))

    const values = (optionsOf(session) as Array<{ value: string }>).map((o) => o.value)
    expect(new Set(values).size).toBe(values.length)
    expect(session.canPublish().valid).toBe(true)
  })

  test('each remove button says what it removes', () => {
    mountSelect()

    // Five identical "remove" buttons are five identical announcements.
    expect(screen.getByRole('button', { name: 'Remove Switzerland' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove Germany' })).toBeTruthy()
  })

  test('removing one leaves the rest', async () => {
    const user = userEvent.setup()
    const session = mountSelect()

    await user.click(screen.getByRole('button', { name: 'Remove Switzerland' }))

    expect(optionsOf(session)).toEqual([{ value: 'de', label: 'Germany' }])
  })
})

describe('a choice can be retyped, not only appended to', () => {
  test('clearing a label and typing a new one replaces it', async () => {
    const user = userEvent.setup()
    const session = createBuilderSession({
      specVersion: '1',
      id: 'order',
      title: 'Order',
      model: {
        fields: [{ key: 'c', type: 'select', label: 'Country', options: [{ value: 'ch', label: 'Switzerland' }] }],
      },
    })
    render(<PropertyPanel session={session} keyPath={['c']} />)

    await user.clear(screen.getByLabelText('Choice label'))
    await user.type(screen.getByLabelText('Choice label'), 'Schweiz')

    // An empty label is momentarily invalid, so the session refuses it. A
    // purely controlled box snaps back to the old text and the next keystroke
    // appends to it — this produced "SwitzerlandSchweiz".
    const options = (session.document().model.fields[0] as unknown as Record<string, unknown>)['options']
    expect(options).toEqual([{ value: 'ch', label: 'Schweiz' }])
  })
})

describe('a choice’s picture', () => {
  const pets = (type: 'radio' | 'select', image?: { src: string }) =>
    createBuilderSession({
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
  const optionsOf = (session: ReturnType<typeof createBuilderSession>) => (session.document().model.fields[0] as unknown as Record<string, unknown>)['options']

  test('can be given and described on a radio group', async () => {
    const user = userEvent.setup()
    const session = pets('radio')
    render(<PropertyPanel session={session} keyPath={['pet']} />)

    await user.type(screen.getByLabelText('Picture address'), '/cat.png')
    await user.type(screen.getByLabelText('What the picture shows'), 'A tabby')

    expect(optionsOf(session)).toEqual([{ value: 'cat', label: 'Cat', image: { src: '/cat.png', alt: 'A tabby' } }])
  })

  test('and clearing its address takes the picture away rather than keeping it', async () => {
    // Merged into the choice as a patch, an emptied picture is a missing key, and the
    // old picture survived it.
    const user = userEvent.setup()
    const session = pets('radio', { src: '/cat.png' })
    render(<PropertyPanel session={session} keyPath={['pet']} />)

    await user.clear(screen.getByLabelText('Picture address'))

    expect(optionsOf(session)).toEqual([{ value: 'cat', label: 'Cat' }])
  })

  test('is not offered on a dropdown, which could not show it', () => {
    render(<PropertyPanel session={pets('select')} keyPath={['pet']} />)

    expect(screen.queryByLabelText('Picture address')).toBeNull()
  })
})

describe('a choice chosen only on its own (0199)', () => {
  const allergies = (type: 'selectboxes' | 'radio') =>
    createBuilderSession({
      specVersion: '5',
      id: 'health',
      title: 'Health',
      model: { fields: [{ key: 'allergies', type, label: 'Allergies', options: [{ value: 'none', label: 'None of these' }] }] },
    })
  const optionsOf = (session: ReturnType<typeof createBuilderSession>) => (session.document().model.fields[0] as unknown as Record<string, unknown>)['options']

  test('can be set on a list of ticks, and taken off again leaves no flag', async () => {
    const user = userEvent.setup()
    const session = allergies('selectboxes')
    render(<PropertyPanel session={session} keyPath={['allergies']} />)

    await user.click(screen.getByRole('checkbox', { name: 'Only on its own' }))
    expect(optionsOf(session)).toEqual([{ value: 'none', label: 'None of these', exclusive: true }])
    await user.click(screen.getByRole('checkbox', { name: 'Only on its own' }))
    expect(optionsOf(session)).toEqual([{ value: 'none', label: 'None of these' }])
  })

  // In a radio group every option is already chosen alone; the document refuses the flag.
  test('is not offered where every option already is', () => {
    render(<PropertyPanel session={allergies('radio')} keyPath={['allergies']} />)

    expect(screen.queryByRole('checkbox', { name: 'Only on its own' })).toBeNull()
  })
})

describe('a choice that keeps its place (0200)', () => {
  // Where the options can be shuffled, so "Other" stays after the rest.
  test('can be set on a radio group, and taken off again leaves no flag', async () => {
    const user = userEvent.setup()
    const session = createBuilderSession({
      specVersion: '5',
      id: 'survey',
      title: 'Survey',
      model: { fields: [{ key: 'channel', type: 'radio', label: 'Channel', shuffle: true, options: [{ value: 'other', label: 'Other' }] }] },
    })
    render(<PropertyPanel session={session} keyPath={['channel']} />)
    const options = () => (session.document().model.fields[0] as unknown as Record<string, unknown>)['options']

    await user.click(screen.getByRole('checkbox', { name: 'Keeps its place when shuffled' }))
    expect(options()).toEqual([{ value: 'other', label: 'Other', keepPlace: true }])
    await user.click(screen.getByRole('checkbox', { name: 'Keeps its place when shuffled' }))
    expect(options()).toEqual([{ value: 'other', label: 'Other' }])
  })
})

describe('"Other, please specify" (0202)', () => {
  const channel = (type: 'radio' | 'text') =>
    createBuilderSession({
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

  test('is one button on a choice, which adds the option and the field asking what', async () => {
    const user = userEvent.setup()
    const session = channel('radio')
    render(<PropertyPanel session={session} keyPath={['channel']} />)

    await user.click(screen.getByRole('button', { name: 'Add “Other, please specify”' }))

    expect(session.document().model.fields.map((field) => field.key)).toEqual(['channel', 'channelOther'])
    // Offered once: the choice offers "other" now.
    expect(screen.queryByRole('button', { name: 'Add “Other, please specify”' })).toBeNull()
  })

  test('is not offered on a field that is not a choice', () => {
    render(<PropertyPanel session={channel('text')} keyPath={['channel']} />)
    expect(screen.queryByRole('button', { name: 'Add “Other, please specify”' })).toBeNull()
  })
})

describe('a matrix in the property panel', () => {
  /*
   * Its rows are value/label pairs like choices, and they arrived as a text box asking for
   * JSON while the panel chose the options editor by the property's name (0139). They get
   * that editor now, under their own words: a "Choices" heading over the rows and "New
   * choice" added to them would name the wrong thing.
   */
  const matrixSchema = {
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
  } as unknown as FormSchema

  test('edits its rows as rows, beside its choices', async () => {
    const user = userEvent.setup()
    const session = createBuilderSession(matrixSchema)
    render(<PropertyPanel session={session} keyPath={['rating']} />)

    expect(screen.getByText('Rows')).toBeTruthy()
    expect(screen.getAllByLabelText('Row label').map((input) => (input as HTMLInputElement).value)).toEqual(['Taste'])

    await user.click(screen.getByRole('button', { name: 'Add a row' }))

    const field = session.document().model.fields[0] as unknown as Record<string, unknown>
    expect(field['rows']).toEqual([
      { value: 'taste', label: 'Taste' },
      { value: 'row-2', label: 'New row' },
    ])
    expect(screen.queryByLabelText('Picture address')).toBeNull()
  })
})

describe('the kind of question', () => {
  // Changing a field's type was impossible from the panel: `type` is not a property, so
  // the only way was to delete the field and add another, losing its label, its options
  // and its rules' target (0192).
  test('is chosen in the panel, and what still applies is kept', async () => {
    const user = userEvent.setup()
    const session = mountFor('email')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Kind of question' }), 'textarea')
    expect(fieldNamed('email', session)).toEqual({ key: 'email', type: 'textarea', label: 'Email' })
  })

  // A repeater holds other fields; offering to make it a question would offer to throw them away.
  test('is not offered for a field that holds others', () => {
    const session = createBuilderSession({
      ...schema,
      specVersion: '4',
      model: { fields: [{ key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'x', type: 'text', label: 'X' }] }] },
    })
    render(<PropertyPanel session={session} keyPath={['items']} />)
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

  // The panel is generated from the schema, so a type the schema's conditional does not name
  // would offer no box and the property would be reachable only by editing JSON.
  test('is offered on a time and on a date and time, and on no other type', () => {
    for (const [key, offered] of [
      ['opens', true],
      ['departs', true],
      ['born', false],
      ['note', false],
    ] as const) {
      mountFor(key)
      expect(screen.queryByLabelText('Precision') !== null, key).toBe(offered)
      cleanup()
    }

    function mountFor(key: string): void {
      render(<PropertyPanel session={createBuilderSession(temporal)} keyPath={[key]} />)
    }
  })

  // The person using a German or French builder reads the property in their language, or the
  // box is the one English word on the panel.
  test('is named in German and in French', () => {
    for (const [text, name] of [
      [createBuilderText({ locale: 'de', messages: BUILDER_MESSAGES_DE, schema: SCHEMA_WORDS_DE }), 'Genauigkeit'],
      [createBuilderText({ locale: 'fr', messages: BUILDER_MESSAGES_FR, schema: SCHEMA_WORDS_FR }), 'Précision'],
    ] as const) {
      render(<PropertyPanel session={createBuilderSession(temporal, { text })} keyPath={['opens']} />)
      expect(screen.getByLabelText(name)).toBeTruthy()
      cleanup()
    }
  })

  // Setting the number in the panel carries the field's bounds, or the document would be
  // refused the moment a digit is typed.
  test('typing a precision rewrites the bound written at the old width', async () => {
    const user = userEvent.setup()
    const session = createBuilderSession(temporal)
    render(<PropertyPanel session={session} keyPath={['opens']} />)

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

describe('a translated form in the property panel (0288)', () => {
  const open = (key: string) => {
    const session = createBuilderSession(inTwoLanguages)
    render(<PropertyPanel session={session} keyPath={[key]} />)
    return session
  }
  const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
  const german = (session: ReturnType<typeof open>) => session.document().i18n!.messages['de']

  // The box was empty, which reads as "this field has no label", beside a heading that names it.
  test('shows what a text says rather than an empty box', () => {
    open('name')
    expect(box('Label').value).toBe('Name')
    expect(box('Description').value).toBe('As in your passport')
  })

  // Typed over the reference, one English word took the German label out of the form.
  test('typing changes that language and keeps the others', async () => {
    const user = userEvent.setup()
    const session = open('name')

    await user.clear(box('Label'))
    await user.type(box('Label'), 'Full name')

    expect(box('Label').value).toBe('Full name')
    expect(fieldNamed('name', session)['label']).toEqual({ $t: 'name' })
    expect(session.document().i18n!.messages['en']!['name']).toBe('Full name')
    expect(german(session)).toEqual(inTwoLanguages.i18n!.messages['de'])
  })

  test('a text emptied and left is gone, and one emptied on the way to others is not', async () => {
    const user = userEvent.setup()
    const session = open('name')

    await user.clear(box('Description'))
    expect(fieldNamed('name', session)['description']).toEqual({ $t: 'name.help' })

    await user.tab()
    expect('description' in fieldNamed('name', session)).toBe(false)
  })

  test('shows and changes a choice’s label the same way, and names its remove button by it', async () => {
    const user = userEvent.setup()
    const session = open('kind')
    const first = () => screen.getAllByLabelText<HTMLInputElement>('Choice label')[0]!
    expect(first().value).toBe('Holiday')
    expect(screen.getByRole('button', { name: 'Remove Other' })).toBeTruthy()

    await user.clear(first())
    await user.type(first(), 'Annual leave')

    expect(first().value).toBe('Annual leave')
    expect(fieldNamed('kind', session)['options']).toEqual(inTwoLanguages.model.fields[1]!.options)
    expect(german(session)).toEqual(inTwoLanguages.i18n!.messages['de'])
  })

  test('says which language is being edited, where there is another to keep', () => {
    open('name')
    expect(screen.getByText('The words here are the form’s own language, en. Its other languages keep what they say.')).toBeTruthy()
  })

  test('and says nothing of the kind on a form nobody translated', () => {
    mountFor('email')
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
    const user = userEvent.setup()
    const session = createBuilderSession(listsInTwoLanguages)
    render(<PropertyPanel session={session} keyPath={[key]} />)
    const input = () => screen.getByLabelText<HTMLInputElement>(box)

    await user.clear(input())
    await user.type(input(), 'New')
    expect(fieldNamed(key, session)[property]).toEqual(held())
    expect(session.document().i18n!.messages['en']![id]).toBe('New')
    expect(session.document().i18n!.messages['de']).toEqual(listsInTwoLanguages.i18n!.messages['de'])

    await user.clear(input())
    expect(fieldNamed(key, session)[property]).toEqual(held())
    await user.tab()
    expect(JSON.stringify(fieldNamed(key, session)[property])).not.toContain('$t')
  })
})

/** Sequences in which a text took another's words, or lost some, in the first version of this (0288). */
describe('a translated form edited in steps the document refuses, or beside another window', () => {
  const session = (form: FormSchema = inTwoLanguages) => createBuilderSession(form)
  const labels = () => screen.getAllByLabelText<HTMLInputElement>('Choice label')
  const all = inTwoLanguages.i18n!.messages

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

  // The editor shows no row where the document still has one, and the next one added was given
  // the words of the one still there: a new row that said "Personal" in German.
  test('an added row starts with words of its own', async () => {
    const user = userEvent.setup()
    const held = session(rated)
    render(<PropertyPanel session={held} keyPath={['rate']} />)

    await user.click(screen.getByRole('button', { name: 'Remove Food' }))
    await user.click(screen.getByRole('button', { name: 'Remove Staff' }))
    expect(fieldNamed('rate', held)['rows']).toEqual([{ value: 'staff', label: { $t: 'staff' } }])
    await user.click(screen.getByRole('button', { name: 'Add a row' }))

    expect(fieldNamed('rate', held)['rows']).toEqual([{ value: 'row-1', label: 'New row' }])
    expect(held.document().i18n).toEqual(rated.i18n)
  })

  test('another window taking the focus while a box is empty is not somebody leaving it', () => {
    const held = session()
    render(<PropertyPanel session={held} keyPath={['name']} />)
    const label = screen.getByLabelText<HTMLInputElement>('Label')

    label.focus()
    fireEvent.change(label, { target: { value: '' } })
    // What the browser sends: a blur, with the box still the active element.
    fireEvent.blur(label)
    fireEvent.change(label, { target: { value: 'Full name' } })

    expect(fieldNamed('name', held)['label']).toEqual({ $t: 'name' })
    expect(held.document().i18n!.messages['de']).toEqual(all['de'])
  })

  const plain: FormSchema = {
    specVersion: '5',
    id: 'leave',
    title: 'Leave',
    model: { fields: [{ key: 'kind', type: 'radio', label: 'Kind', options: [{ value: 'holiday', label: 'Holiday' }] }] },
  }
  test.each([
    { form: 'translated', of: inTwoLanguages },
    { form: 'plain', of: plain },
  ])('a host drawing the panel of a $form form again does not put a cleared label back', async ({ of }) => {
    const user = userEvent.setup()
    const held = session(of)
    const { rerender } = render(<PropertyPanel session={held} keyPath={['kind']} />)

    await user.clear(labels()[0]!)
    rerender(<PropertyPanel session={held} keyPath={['kind']} />)

    expect(labels()[0]!.value).toBe('')
  })

  test('a field chosen by the host while a box is empty shows its own words', async () => {
    const user = userEvent.setup()
    const twice: FormSchema = { ...inTwoLanguages, model: { fields: [...inTwoLanguages.model.fields, { key: 'again', type: 'text', label: { $t: 'name' } }] } }
    const held = session(twice)
    const { rerender } = render(<PropertyPanel session={held} keyPath={['name']} />)

    await user.clear(screen.getByLabelText('Label'))
    rerender(<PropertyPanel session={held} keyPath={['again']} />)

    expect(screen.getByLabelText<HTMLInputElement>('Label').value).toBe('Name')
    expect(held.document()).toEqual(twice)
  })
})

describe('a group', () => {
  const grouped = (required?: true): FormSchema => ({
    ...schema,
    model: {
      fields: [{ key: 'contact', type: 'group', label: 'Contact', ...(required && { required }), fields: [{ key: 'phone', type: 'text', label: 'Phone' }] }],
    },
  })
  const mount = (form: FormSchema): ReturnType<typeof createBuilderSession> => {
    const session = createBuilderSession(form)
    render(<PropertyPanel session={session} keyPath={['contact']} />)
    return session
  }

  test('is not offered to be required, which would ask for nothing, and can be freed of it', async () => {
    // The box stood there for a group as for a question, and ticking it changed nothing for whoever fills the form in (0323).
    mount(grouped())
    expect(screen.getByLabelText('Clear when hidden')).toBeTruthy()
    expect(screen.queryByLabelText('Required')).toBeNull()
    cleanup()

    const session = mount(grouped(true))
    await userEvent.click(screen.getByLabelText('Required'))
    expect(fieldNamed('contact', session)['required']).not.toBe(true)
  })
})
