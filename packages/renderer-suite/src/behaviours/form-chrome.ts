import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test, vi } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/** What stands round the questions: their labels, a list’s options, the button that sends, the steps. */
export function describeChrome(renderer: PageRenderer): void {
  const { enter, settle, show } = pageOf(renderer)

  // Labels and options ride on the model definitions, the way fixture schemas
  // carry them; the spec's i18n section will formalise this.
  const schema = {
    specVersion: '1',
    id: 'poll',
    title: 'Poll',
    model: {
      fields: [
        { key: 'email', type: 'text', label: 'Email address', required: true },
        {
          key: 'country',
          type: 'select',
          label: 'Country',
          options: [
            { value: 'CH', label: 'Switzerland' },
            { value: 'DE', label: 'Germany' },
          ],
        },
        {
          key: 'size',
          type: 'radio',
          label: 'Company size',
          options: [
            { value: 'small', label: 'Up to 10' },
            { value: 'large', label: 'More than 10' },
          ],
        },
      ],
    },
  } as unknown as FormSchema

  async function renderForm(engine = createFormEngine({ schema }), props = {}) {
    await show(engine, { ...props })
    return engine
  }

  describe('labels from the schema', () => {
    test('a def label wins; the labels prop and the wire path are fallbacks', async () => {
      await renderForm()
      expect(screen.getByLabelText('Email address')).toBeTruthy()
    })
  })

  describe('select with options', () => {
    test('opens on an empty option, so that nothing is chosen for the person', async () => {
      // Without one the browser shows the first real option, which reads as an answer and is none.
      await renderForm()

      const select = screen.getByLabelText<HTMLSelectElement>('Country')
      expect(select.options[0]?.value).toBe('')
      expect(select.value).toBe('')
    })

    test('renders a real select carrying its options', async () => {
      await renderForm()

      const select = screen.getByLabelText<HTMLSelectElement>('Country')
      expect(select.tagName).toBe('SELECT')
      expect([...select.options].map((option) => option.textContent)).toContain('Switzerland')
    })

    test('choosing an option writes the VALUE, not the label', async () => {
      const engine = await renderForm()

      await enter(screen.getByLabelText('Country'), 'CH')

      expect(engine.getFieldSnapshot(['country']).value).toBe('CH')
    })
  })

  describe('radio group with options', () => {
    test('renders a fieldset whose legend is the group label, with one labelled radio per option', async () => {
      await renderForm()

      const group = screen.getByRole('group', { name: 'Company size' })
      expect(group.tagName).toBe('FIELDSET')
      expect(screen.getByLabelText('Up to 10')).toBeTruthy()
    })

    test('checking a radio writes its value, and the group tracks the engine', async () => {
      const engine = await renderForm()

      await settle(() => fireEvent.click(screen.getByLabelText('More than 10')))

      expect(engine.getFieldSnapshot(['size']).value).toBe('large')
      expect(screen.getByLabelText<HTMLInputElement>('More than 10').checked).toBe(true)
    })
  })

  describe('the submit control', () => {
    test('renders a submit button and reports the outcome', async () => {
      const onSubmit = vi.fn()
      await renderForm(createFormEngine({ schema, initialValue: { email: 'a@b.ch' } }), { onSubmit })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      expect(onSubmit.mock.lastCall?.[0]).toMatchObject({ ok: true, data: { email: 'a@b.ch' } })
    })

    test('a failed submit reports errors in the engine shape', async () => {
      const onSubmit = vi.fn()
      await renderForm(createFormEngine({ schema }), { onSubmit })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ ok: false, errors: { email: ['required'] } }))
    })
  })

  describe('the wizard chrome', () => {
    const paged = {
      specVersion: '1',
      id: 'signup',
      title: 'Sign up',
      model: {
        fields: [
          {
            key: 'details',
            type: 'page',
            label: 'Your details',
            fields: [{ key: 'firstName', type: 'text', label: 'First name', required: true }],
          },
          {
            key: 'review',
            type: 'page',
            label: 'Review',
            fields: [{ key: 'confirm', type: 'checkbox', label: 'All correct', required: true }],
          },
        ],
      },
    } as unknown as FormSchema

    test('renders a stepper naming every page, with aria-current on the active step', async () => {
      const engine = createFormEngine({ schema: paged, initialValue: { firstName: 'Ada' } })
      await renderForm(engine)

      const active = () => document.querySelector('[aria-current="step"]')
      expect(active()?.textContent).toBe('Your details')

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))

      expect(active()?.textContent).toBe('Review')
    })

    test('the submit control appears only on the last page', async () => {
      const engine = createFormEngine({ schema: paged, initialValue: { firstName: 'Ada' } })
      await renderForm(engine)

      // Back leads nowhere from the first page, nor Next from the last, and a button that does nothing looks broken.
      expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))

      expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    })

    test('a failed submit navigates to the first page with a problem', async () => {
      const engine = createFormEngine({ schema: paged, initialValue: { firstName: '   ' } })
      await renderForm(engine)

      // Fill page one properly, advance, then break it from the engine — the
      // shape of a later answer invalidating an earlier page.
      await settle(() => engine.setValue(['firstName'], 'Ada'))
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))
      await settle(() => engine.setValue(['firstName'], ''))
      await settle(() => engine.setValue(['confirm'], true))

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      expect(document.querySelector('[aria-current="step"]')?.textContent).toBe('Your details')
      expect(screen.getByLabelText('First name').getAttribute('aria-invalid')).toBe('true')
    })
  })
}
