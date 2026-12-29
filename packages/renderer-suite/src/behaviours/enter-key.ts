import { screen } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/**
 * Enter in a box, in a form the host has put in a `<form>` (0325).
 *
 * The browser presses the form's first submit button for it. The renderers had none, so nothing happened; and in a form with a single box,
 * which a browser sends without a button, the page was left with the answer in it.
 */
export function describeEnterKey(renderer: PageRenderer): void {
  const { draw, settle } = pageOf(renderer)

  /** The browser's own sending, which leaves the page unless somebody stops it. */
  const left = vi.fn((event: Event) => event.preventDefault())
  beforeEach(() => {
    left.mockClear()
    document.addEventListener('submit', left, true)
  })
  afterEach(() => document.removeEventListener('submit', left, true))

  const NAME = { key: 'name', type: 'text', label: 'Name' }
  const CITY = { key: 'city', type: 'text', label: 'City' }
  const form = (fields: unknown[]): FormSchema => ({ specVersion: '1', id: 'f', title: 'F', model: { fields } }) as unknown as FormSchema
  const paged = form([
    { key: 'one', type: 'page', label: 'One', fields: [NAME] },
    { key: 'two', type: 'page', label: 'Two', fields: [CITY] },
  ])
  const enterIn = async (name: string): Promise<void> => {
    screen.getByRole('textbox', { name }).focus()
    await settle(() => userEvent.keyboard('{Enter}'))
  }

  describe('Enter in a form the host put in a <form>', () => {
    test.each([
      ['several boxes', [NAME, CITY]],
      ['one box', [NAME]],
    ])('sends the answers of %s once, and does not leave the page', async (_, fields) => {
      const onSubmit = vi.fn()
      await draw(form(fields), { inForm: true, initialValue: { name: 'Ada' }, onSubmit })
      await enterIn('Name')
      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ ok: true, data: { name: 'Ada' } })
      expect(left).not.toHaveBeenCalled()
    })

    // A submit button sends the browser's form as well as ours, which reloads the page and loses the answers.
    test('a press on the button sends them once too, and does not leave the page', async () => {
      const onSubmit = vi.fn()
      await draw(form([NAME, CITY]), { inForm: true, onSubmit })
      await settle(() => userEvent.click(screen.getByRole('button', { name: 'Submit' })))
      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(left).not.toHaveBeenCalled()
    })

    // The first submit button in the page is the one Enter presses: Back stands before Next, and "Add" before both.
    test('goes on to the next page, and sends from the last', async () => {
      const onSubmit = vi.fn()
      await draw(paged, { inForm: true, onSubmit })
      await enterIn('Name')
      expect(screen.queryByRole('textbox', { name: 'City' })).not.toBeNull()
      expect(onSubmit).not.toHaveBeenCalled()
      await enterIn('City')
      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(left).not.toHaveBeenCalled()
    })

    test('in a row, adds and takes away none', async () => {
      const onSubmit = vi.fn()
      const engine = await draw(form([{ key: 'rows', type: 'repeater', label: 'Rows', fields: [NAME] }]), {
        inForm: true,
        initialValue: { rows: [{ name: 'Ada' }] },
        onSubmit,
      })
      await enterIn('Name')
      expect(engine.value()).toMatchObject({ rows: [{ name: 'Ada' }] })
      expect(onSubmit).toHaveBeenCalledTimes(1)
    })

    // Sending what was to be checked first would skip the check.
    test('shows the answers to check, where they are checked first', async () => {
      const onSubmit = vi.fn()
      await draw(form([NAME, CITY]), { inForm: true, review: true, onSubmit })
      await enterIn('Name')
      expect(screen.queryByRole('heading', { name: /Check your answers/ })).not.toBeNull()
      expect(onSubmit).not.toHaveBeenCalled()
      expect(left).not.toHaveBeenCalled()
    })
  })
}
