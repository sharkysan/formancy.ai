import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'

const schema: FormSchema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact us',
  model: {
    fields: [
      {
        key: 'intro',
        type: 'page',
        fields: [
          { key: 'email', type: 'text', required: true },
          {
            key: 'address',
            type: 'group',
            fields: [
              { key: 'city', type: 'text', required: true },
              { key: 'zip', type: 'text' },
            ],
          },
        ],
      },
      {
        key: 'details',
        type: 'page',
        fields: [
          { key: 'newsletter', type: 'checkbox' },
          { key: 'message', type: 'textarea' },
        ],
      },
    ],
  },
}

describe('createFormEngine: the schema walk', () => {
  test('lists every input field with its data path', () => {
    const engine = createFormEngine({ schema })

    expect(engine.fieldPaths().sort()).toEqual(['email', 'address.city', 'address.zip', 'newsletter', 'message'].sort())
  })

  test('a group scopes its children into a nested object path', () => {
    const engine = createFormEngine({ schema })
    expect(engine.fieldPaths()).toContain('address.city')
  })

  test('a page does NOT scope data: moving a field between pages must never be a data migration', () => {
    const engine = createFormEngine({ schema })

    expect(engine.fieldPaths()).toContain('email')
    expect(engine.fieldPaths().some((p) => p.startsWith('intro'))).toBe(false)
  })

  test('remembers which page a field lives on, for wizard-scoped validation', () => {
    const engine = createFormEngine({ schema })

    expect(engine.pageOf(['email'])).toBe(0)
    expect(engine.pageOf(['address', 'city'])).toBe(0)
    expect(engine.pageOf(['message'])).toBe(1)
  })
})

describe('createFormEngine: snapshots', () => {
  test('a field snapshot carries value, requiredness, touched state and its ids', () => {
    const engine = createFormEngine({ schema, initialValue: { email: 'a@b.ch' } })

    const snapshot = engine.getFieldSnapshot(['email'])

    expect(snapshot.value).toBe('a@b.ch')
    expect(snapshot.required).toBe(true)
    expect(snapshot.touched).toBe(false)
    expect(snapshot.ids.control).toContain('email')
  })

  test('setValue is visible in the next snapshot', () => {
    const engine = createFormEngine({ schema })

    engine.setValue(['email'], 'x@y.ch')

    expect(engine.getFieldSnapshot(['email']).value).toBe('x@y.ch')
  })

  test('snapshots are identity-stable: an untouched field keeps the same snapshot object', () => {
    const engine = createFormEngine({ schema })
    const emailBefore = engine.getFieldSnapshot(['email'])
    const cityBefore = engine.getFieldSnapshot(['address', 'city'])

    engine.setValue(['email'], 'x@y.ch')

    expect(engine.getFieldSnapshot(['address', 'city'])).toBe(cityBefore)
    expect(engine.getFieldSnapshot(['email'])).not.toBe(emailBefore)
  })

  test('touching a field changes only that field snapshot', () => {
    const engine = createFormEngine({ schema })
    const email = engine.getFieldSnapshot(['email'])
    const city = engine.getFieldSnapshot(['address', 'city'])

    engine.touch(['email'])

    expect(engine.getFieldSnapshot(['email'])).not.toBe(email)
    expect(engine.getFieldSnapshot(['email']).touched).toBe(true)
    expect(engine.getFieldSnapshot(['address', 'city'])).toBe(city)
  })

  test('subscribeField wakes exactly the fields whose snapshot changed', () => {
    const engine = createFormEngine({ schema })
    const woken: string[] = []
    engine.subscribeField(['email'], () => woken.push('email'))
    engine.subscribeField(['message'], () => woken.push('message'))

    engine.setValue(['email'], 'x@y.ch')

    expect(woken).toEqual(['email'])
  })

  test('a write to the whole form wakes every field and the form, and no snapshot is stale', () => {
    // A host loading a whole value through `setValue([], …)` saw every field keep what it showed
    // before: nothing was told, and a snapshot read before the write was served again after it.
    const engine = createFormEngine({ schema })
    const before = engine.getFieldSnapshot(['address', 'city'])
    const woken: string[] = []
    let heard = 0
    engine.subscribeField(['email'], () => woken.push('email'))
    engine.subscribeField(['address', 'city'], () => woken.push('city'))
    engine.subscribe(() => heard++)

    engine.setValue([], { email: 'x@y.ch', address: { city: 'Bern' } })

    expect(woken.toSorted()).toEqual(['city', 'email'])
    expect(heard).toBeGreaterThan(0)
    expect(before.value).toBeUndefined()
    expect(engine.getFieldSnapshot(['address', 'city']).value).toBe('Bern')
    expect(engine.getFieldSnapshot(['email']).value).toBe('x@y.ch')
  })
})

describe('createFormEngine: required validation', () => {
  test('an empty required field reports the "required" error code', () => {
    const engine = createFormEngine({ schema })

    const report = engine.validate()

    expect(report.valid).toBe(false)
    expect(report.errors['email']).toEqual(['required'])
    expect(report.errors['address.city']).toEqual(['required'])
  })

  test('a filled required field is clean, and optional fields never require', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { email: 'a@b.ch', address: { city: 'Zurich' } },
    })

    const report = engine.validate()

    expect(report.valid).toBe(true)
    expect(report.errors).toEqual({})
  })

  test('whitespace does not satisfy a required text field', () => {
    const engine = createFormEngine({ schema, initialValue: { email: '   ', address: { city: 'x' } } })

    expect(engine.validate().errors['email']).toEqual(['required'])
  })

  test('a required checkbox is only satisfied by true', () => {
    const withRequiredBox: FormSchema = {
      ...schema,
      model: { fields: [{ key: 'accept', type: 'checkbox', required: true }] },
    }
    const engine = createFormEngine({ schema: withRequiredBox, initialValue: { accept: false } })

    expect(engine.validate().errors['accept']).toEqual(['required'])
  })

  test('field errors land in the snapshot after validate', () => {
    const engine = createFormEngine({ schema })

    engine.validate()

    expect(engine.getFieldSnapshot(['email']).errors).toEqual(['required'])
  })

  test('submit touches every field and reports the outcome', () => {
    const engine = createFormEngine({ schema })

    const outcome = engine.submit()

    expect(outcome.ok).toBe(false)
    expect(engine.getFieldSnapshot(['email']).touched).toBe(true)
    expect(engine.getFieldSnapshot(['message']).touched).toBe(true)
  })
})

describe('snapshot field type', () => {
  test('a snapshot names its field type, so registries can dispatch on it', () => {
    const engine = createFormEngine({ schema })
    expect(engine.getFieldSnapshot(['email']).type).toBe('text')
    expect(engine.getFieldSnapshot(['message']).type).toBe('textarea')
    expect(engine.getFieldSnapshot(['newsletter']).type).toBe('checkbox')
  })
})

describe('form-level error aggregation', () => {
  test('visibleErrors is empty on a pristine form, even an invalid one', () => {
    const engine = createFormEngine({ schema })
    engine.validate()
    expect(engine.visibleErrors()).toEqual([])
  })

  test('after submit, visibleErrors lists touched invalid fields in document order', () => {
    const engine = createFormEngine({ schema })
    engine.submit()

    expect(engine.visibleErrors()).toEqual([
      { path: 'email', codes: ['required'] },
      { path: 'address.city', codes: ['required'] },
    ])
  })

  test('visibleErrors keeps its identity until something changes', () => {
    const engine = createFormEngine({ schema })
    engine.submit()

    const first = engine.visibleErrors()
    expect(engine.visibleErrors()).toBe(first)

    engine.setValue(['email'], 'a@b.ch')
    engine.validate()
    expect(engine.visibleErrors()).not.toBe(first)
    expect(engine.visibleErrors().some((e) => e.path === 'email')).toBe(false)
  })

  test('an engine-level subscriber hears validation and value changes alike', () => {
    const engine = createFormEngine({ schema })
    let heard = 0
    engine.subscribe(() => heard++)

    engine.setValue(['email'], 'x')
    const afterValue = heard
    engine.submit()

    expect(afterValue).toBeGreaterThan(0)
    expect(heard).toBeGreaterThan(afterValue)
  })
})

describe('schema access for renderers', () => {
  test('a snapshot carries its model definition, extras included', () => {
    const labelled = {
      ...schema,
      model: { fields: [{ key: 'email', type: 'text', label: 'Email address' }] },
    } as unknown as FormSchema
    const engine = createFormEngine({ schema: labelled })

    const def = engine.getFieldSnapshot(['email']).def
    expect(def.type).toBe('text')
    expect((def as { label?: string }).label).toBe('Email address')
  })

  test('pages() lists page keys with their definitions, in order', () => {
    const engine = createFormEngine({ schema })

    expect(engine.pages().map((page) => page.key)).toEqual(['intro', 'details'])
    expect(engine.pages()[0]!.def.type).toBe('page')
  })

  test('pages() is empty for an unpaged form', () => {
    const flat = { ...schema, model: { fields: [{ key: 'a', type: 'text' }] } } as FormSchema
    expect(createFormEngine({ schema: flat }).pages()).toEqual([])
  })
})

describe('continuous revalidation', () => {
  test('after the first validation, fixing a field clears its error on the spot', () => {
    const engine = createFormEngine({ schema })
    engine.submit()
    expect(engine.getFieldSnapshot(['email']).errors).toEqual(['required'])

    engine.setValue(['email'], 'a@b.ch')

    expect(engine.getFieldSnapshot(['email']).errors).toEqual([])
  })

  test('and breaking a field surfaces its error on the spot too', () => {
    const engine = createFormEngine({
      schema,
      initialValue: { email: 'a@b.ch', address: { city: 'x' } },
    })
    engine.submit()
    expect(engine.validate().valid).toBe(true)

    engine.setValue(['email'], '')

    expect(engine.getFieldSnapshot(['email']).errors).toEqual(['required'])
  })

  test('but a pristine form stays silent while the user types for the first time', () => {
    const engine = createFormEngine({ schema })

    engine.setValue(['email'], 'a')
    engine.setValue(['email'], '')

    expect(engine.getFieldSnapshot(['email']).errors).toEqual([])
  })
})

describe('resolved text', () => {
  const translated = {
    specVersion: '1',
    id: 'contact',
    title: 'Contact',
    model: {
      fields: [
        { key: 'email', type: 'text', label: { $t: 'email.label' } },
        { key: 'note', type: 'text', label: 'A plain string' },
        { key: 'bare', type: 'text' },
      ],
    },
    i18n: {
      defaultLocale: 'en',
      messages: { en: { 'email.label': 'Email' }, de: { 'email.label': 'E-Mail' } },
    },
  } as FormSchema

  test('a snapshot carries its label already resolved', () => {
    const engine = createFormEngine({ schema: translated })
    expect(engine.getFieldSnapshot(['email']).label).toBe('Email')
    expect(engine.getFieldSnapshot(['note']).label).toBe('A plain string')
    expect(engine.getFieldSnapshot(['bare']).label).toBeUndefined()
  })

  test('the locale option chooses the catalogue', () => {
    const engine = createFormEngine({ schema: translated, locale: 'de' })
    expect(engine.getFieldSnapshot(['email']).label).toBe('E-Mail')
  })

  test('an untranslated locale falls back rather than showing an id', () => {
    const engine = createFormEngine({ schema: translated, locale: 'fr' })
    expect(engine.getFieldSnapshot(['email']).label).toBe('Email')
  })

  test('text() resolves anything else a renderer needs, in the same locale', () => {
    const engine = createFormEngine({ schema: translated, locale: 'de' })
    expect(engine.text({ $t: 'email.label' })).toBe('E-Mail')
    expect(engine.text('literal')).toBe('literal')
    expect(engine.text(undefined)).toBeUndefined()
  })
})
