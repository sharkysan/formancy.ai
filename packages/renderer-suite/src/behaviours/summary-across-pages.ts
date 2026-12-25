import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { CLOCK, pageOf } from './page.js'

/**
 * The error summary on a paged form (0205): a link to a question on another page goes to that
 * page and focuses the question. It focused by element id alone, and a question on a page not
 * drawn has no element — so the link did nothing, and the person was stranded on a list of
 * problems they could not reach.
 *
 * A send that fails lists every page's problems while showing the first page with one. Next
 * checks the page it leaves, so a problem on an earlier page arrives through a rule: here the
 * phone number is required once a later page says to call.
 */
export function describeSummaryAcrossPages(renderer: PageRenderer): void {
  const { settle, show } = pageOf(renderer)

  const form: FormSchema = {
    specVersion: '5',
    id: 'call',
    title: 'Call',
    model: {
      fields: [
        { key: 'you', type: 'page', label: 'You', fields: [{ key: 'phone', type: 'text', label: 'Phone' }] },
        {
          key: 'how',
          type: 'page',
          label: 'How',
          fields: [
            { key: 'call', type: 'checkbox', label: 'Call me' },
            { key: 'when', type: 'text', label: 'When', required: true },
          ],
        },
      ],
    },
    logic: { rules: [{ target: 'phone', kind: 'required', cel: 'call == true' }] },
  }

  describe('the error summary on a paged form', () => {
    test('takes a link to a question on another page to that page, and focuses it', async () => {
      await show(createFormEngine({ schema: form, capabilities: CLOCK }), { summary: true })
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Next' })))
      await settle(async () => fireEvent.click(await screen.findByRole('checkbox', { name: 'Call me' })))
      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      // The send failed and went to the first page with a problem; the summary lists both.
      await screen.findByRole('textbox', { name: 'Phone' })
      await settle(() => fireEvent.click(screen.getByRole('link', { name: /^When/ })))
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'When' }))

      // And back again, to the page it started on.
      await settle(() => fireEvent.click(screen.getByRole('link', { name: /^Phone/ })))
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Phone' }))
    })
  })
}
