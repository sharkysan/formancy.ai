import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/** The list of problems a refused submit leads to: what it names, where its links go, and that it takes the focus, once. */
export function describeErrorSummary(renderer: PageRenderer): void {
  const { enter, settle, show } = pageOf(renderer)

  const schema: FormSchema = {
    specVersion: '1',
    id: 'contact',
    title: 'Contact',
    model: {
      fields: [
        { key: 'email', type: 'text', required: true },
        { key: 'message', type: 'text', required: true },
      ],
    },
  }
  const labels = { email: 'Email', message: 'Message' }

  async function renderAll(engine = createFormEngine({ schema })) {
    await show(engine, { summary: true, labels })
    return engine
  }

  describe('ErrorSummary', () => {
    test('renders nothing while the form has no surfaced errors', async () => {
      // Not even an empty box: a frame a theme draws round nothing reads as a form that failed.
      await renderAll()
      expect(document.querySelector('[data-formancy-part="error-summary"]')).toBeNull()
      expect(screen.queryByRole('heading', { name: /problem/i })).toBeNull()
    })

    test('after a failed submit it lists each error as a link to its field', async () => {
      const engine = await renderAll()

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      const summary = screen.getByRole('heading', { name: /2 problems/i })
      expect(summary).toBeTruthy()
      const links = screen.getAllByRole('link')
      expect(links).toHaveLength(2)
      // The field's name and what is wrong, and an address in the page that is the control's own.
      expect(links.map((link) => link.textContent)).toEqual(['Email: This question needs an answer.', 'Message: This question needs an answer.'])
      expect(links.map((link) => link.getAttribute('href'))).toEqual(['email', 'message'].map((key) => `#${engine.getFieldSnapshot([key]).ids.control}`))
    })

    test('receives focus on failed submit INSTEAD of the first field, and is not role=alert', async () => {
      await renderAll()

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      const region = document.querySelector('[data-formancy-part="error-summary"]')!
      expect(document.activeElement).toBe(region)
      expect(region.getAttribute('tabindex')).toBe('-1')
      // Focusing it already announces it; role=alert would announce it twice.
      expect(region.getAttribute('role')).toBeNull()
      expect(region.getAttribute('aria-live')).toBeNull()
    })

    test('does not take the focus again while somebody mends a field it lists', async () => {
      // It takes the focus as errors appear. Taken with each change of them, it left the box somebody was typing in.
      await renderAll()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))
      const email = screen.getByLabelText('Email')
      await settle(() => email.focus())

      await enter(email, 'x')
      await enter(email, '')

      expect(screen.getAllByRole('link')).toHaveLength(2)
      expect(document.activeElement).toBe(email)
    })

    test('takes the focus again when the form is refused again', async () => {
      // Pressed a second time, the button seemed to do nothing: the list was there already, and nobody was taken to it.
      await renderAll()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))
      await settle(() => screen.getByLabelText('Email').focus())

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      expect(document.activeElement).toBe(document.querySelector('[data-formancy-part="error-summary"]'))
    })

    test('leaves somebody where they are when a field they have left is wrong, after a page has been checked', async () => {
      // From the first Next on, each field left with a mistake in it is listed at once. The list took the focus with it, out of the next
      // field, and whoever was typing there typed into nothing.
      await show(
        createFormEngine({
          schema: {
            ...schema,
            model: {
              fields: [
                { key: 'one', type: 'page', label: 'One', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
                {
                  key: 'two',
                  type: 'page',
                  label: 'Two',
                  fields: [
                    { key: 'code', type: 'text', label: 'Code', minLength: 5 },
                    { key: 'note', type: 'text', label: 'Note' },
                  ],
                },
              ],
            },
          },
        }),
        { summary: true },
      )
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))
      const code = await screen.findByLabelText('Code')
      await settle(() => code.focus())
      await enter(code, 'x')

      const note = screen.getByLabelText('Note')
      await settle(() => note.focus())

      expect(screen.getAllByRole('link')).toHaveLength(1)
      expect(document.activeElement).toBe(note)
    })

    test('leaves somebody in the field they are mending while a check says each time that it is still wrong', async () => {
      // While a check is out nothing is wrong, and then it is again, so the list came anew with every key and took the focus each time.
      const engine = createFormEngine({
        schema: {
          ...schema,
          specVersion: '7',
          model: { fields: [{ key: 'customer', type: 'text', label: 'Customer' }] },
          logic: { rules: [{ target: 'customer', kind: 'check', check: 'exists', code: 'unknown', runsOn: 'both' }] },
        },
        checks: { exists: ({ value }) => Promise.resolve(value === '4711' ? undefined : 'unknown') },
        initialValue: { customer: '9' },
      })
      await show(engine, { summary: true })
      await settle(() => engine.settle())
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))
      expect(document.activeElement).toBe(document.querySelector('[data-formancy-part="error-summary"]'))
      const customer = screen.getByLabelText('Customer')
      await settle(() => customer.focus())

      for (const typed of ['4', '47', '471']) {
        await enter(customer, typed)
        await settle(() => engine.settle())
        expect(screen.getAllByRole('link')).toHaveLength(1)
        expect(document.activeElement).toBe(customer)
      }
      await enter(customer, '4711')
      await settle(() => engine.settle())
      expect(screen.queryByRole('link')).toBeNull()
    })

    test('of another form is none of this one’s: its first wrong field takes the focus', async () => {
      // Two forms in a page, the other one refused before and with a list of its errors. This one took that list for its own, which would
      // take the focus, and left it at the button: nothing seemed to happen.
      await show(createFormEngine({ schema }), {})
      const other = document.createElement('div')
      other.setAttribute('data-formancy-part', 'error-summary')
      other.tabIndex = -1
      document.body.append(other)

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      expect(document.activeElement).toBe(screen.getAllByRole('textbox')[0])
    })

    test('clicking an error link focuses the offending control', async () => {
      await renderAll()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      await settle(() => fireEvent.click(screen.getAllByRole('link')[1]!))

      expect(document.activeElement).toBe(screen.getByLabelText('Message'))
    })

    test('fixing every error makes the summary disappear', async () => {
      const engine = await renderAll()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      await enter(screen.getByLabelText('Email'), 'a@b.ch')
      await enter(screen.getByLabelText('Message'), 'hi')
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      expect(engine.validate().valid).toBe(true)
      expect(screen.queryByRole('heading', { name: /problem/i })).toBeNull()
    })
  })

  describe('ErrorSummary without a labels prop', () => {
    /*
     * A field's label is in the document, and the engine resolves it in the form's language.
     * The summary named a field by its data path unless the host passed `labels` — "email:
     * required" as a link's accessible name, and "items[0].qty" for a row — so the one list a
     * screen reader is sent to after a failed submit read like a stack trace.
     */
    const labelled: FormSchema = {
      specVersion: '1',
      id: 'contact',
      title: 'Contact',
      model: {
        fields: [
          { key: 'email', type: 'text', label: 'Your email', required: true },
          { key: 'code', type: 'text', required: true },
        ],
      },
    }

    test('names each field by its own label, and by its key only when it has none', async () => {
      await show(createFormEngine({ schema: labelled }), { summary: true })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      // Each said, not coded (0191).
      expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Your email: This question needs an answer.',
        'code: This question needs an answer.',
      ])
    })
  })
}
