import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/** A form in pages and in rows: one page at a time, and a row’s buttons with the place it has in their names. */
export function describeFormStructure(renderer: PageRenderer): void {
  const { enter, settle, show } = pageOf(renderer)

  describe('paged rendering', () => {
    const paged: FormSchema = {
      specVersion: '1',
      id: 'onboarding',
      title: 'Onboarding',
      model: {
        fields: [
          { key: 'who', type: 'page', fields: [{ key: 'email', type: 'text', required: true }] },
          { key: 'what', type: 'page', fields: [{ key: 'message', type: 'text' }] },
        ],
      },
    }
    const labels = { email: 'Email', message: 'Message' }

    test('renders only the current page, with working navigation', async () => {
      const engine = createFormEngine({ schema: paged, initialValue: { email: 'a@b.ch' } })
      await show(engine, { labels })

      expect(screen.getByLabelText('Email')).toBeTruthy()
      expect(screen.queryByLabelText('Message')).toBeNull()

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))

      expect(screen.queryByLabelText('Email')).toBeNull()
      expect(screen.getByLabelText('Message')).toBeTruthy()

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Back' })))
      expect(screen.getByLabelText('Email')).toBeTruthy()
    })

    test('a blocked next stays on the page and surfaces the error', async () => {
      const engine = createFormEngine({ schema: paged })
      await show(engine, { labels })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))

      expect(screen.getByLabelText('Email')).toBeTruthy()
      expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true')
    })
  })

  describe('repeater rendering', () => {
    const withRows: FormSchema = {
      specVersion: '1',
      id: 'order',
      title: 'Order',
      model: {
        fields: [
          {
            key: 'items',
            type: 'repeater',
            fields: [{ key: 'name', type: 'text' }],
          },
        ],
      },
    }
    const labels = { items: 'Item', 'items[].name': 'Name' }

    test('renders each row with named add and remove controls', async () => {
      const engine = createFormEngine({ schema: withRows, initialValue: { items: [{ name: 'a' }, { name: 'b' }] } })
      await show(engine, { labels })

      expect(screen.getAllByLabelText('Name')).toHaveLength(2)
      expect(screen.getByRole('button', { name: 'Add Item' })).toBeTruthy()
      // "2 of 2" context, so a screen reader user knows which row a button kills.
      expect(screen.getByRole('button', { name: 'Remove Item 2 of 2' })).toBeTruthy()
    })

    test('add and remove drive the engine and re-render the rows', async () => {
      const engine = createFormEngine({ schema: withRows })
      await show(engine, { labels })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Add Item' })))
      expect(screen.getAllByLabelText('Name')).toHaveLength(1)
      expect(engine.rowCount(['items'])).toBe(1)

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Remove Item 1 of 1' })))
      expect(screen.queryByLabelText('Name')).toBeNull()
    })

    test('row fields resolve labels through the template wire', async () => {
      const engine = createFormEngine({ schema: withRows, initialValue: { items: [{}] } })
      await show(engine, { labels })

      await enter(screen.getByLabelText('Name'), 'typed')
      expect(engine.getFieldSnapshot(['items', 0, 'name']).value).toBe('typed')
    })
  })

  describe('repeater schema chrome', () => {
    const seeded = {
      specVersion: '1',
      id: 'crm',
      title: 'CRM',
      model: {
        fields: [
          {
            key: 'contacts',
            type: 'repeater',
            label: 'Contacts',
            minItems: 1,
            addLabel: 'Add contact',
            removeLabel: 'Remove contact',
            fields: [{ key: 'name', type: 'text', label: 'Name' }],
          },
        ],
      },
    } as unknown as FormSchema

    test('minItems seeds empty rows on mount', async () => {
      const engine = createFormEngine({ schema: seeded })
      await show(engine)

      expect(engine.rowCount(['contacts'])).toBe(1)
      expect(screen.getByLabelText('Name')).toBeTruthy()
    })

    test('add and remove controls take their names from the schema, position appended', async () => {
      const engine = createFormEngine({ schema: seeded, initialValue: { contacts: [{}, {}] } })
      await show(engine)

      expect(screen.getByRole('button', { name: 'Add contact' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Remove contact 2 of 2' })).toBeTruthy()
    })
  })
}
