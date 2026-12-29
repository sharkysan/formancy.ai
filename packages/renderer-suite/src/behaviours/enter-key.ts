import { fireEvent, screen } from '@testing-library/dom'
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

    // Where the box was goes with the page, and the focus with it to nowhere: whoever types on would type into nothing.
    test('turning the page puts the person in its first box', async () => {
      await draw(paged, { inForm: true })
      await enterIn('Name')
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'City' }))
    })

    // A button is not what somebody types on in: "Remove" or "Bold" would be pressed by the next Enter, or by this one while it is held.
    const OPTIONS = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ]
    test.each([
      ['a tag picker with an answer', { key: 'first', type: 'selectboxes', label: 'First', widget: 'tagpicker', options: OPTIONS }, { first: ['a'] }, 'INPUT'],
      ['a formatted text', { key: 'first', type: 'richtext', label: 'First' }, {}, 'TEXTAREA'],
      ['a ranking', { key: 'first', type: 'ranking', label: 'First', options: OPTIONS }, {}, undefined],
      ['an empty list', { key: 'first', type: 'repeater', label: 'First', fields: [CITY] }, {}, undefined],
    ])('nor in a button, where the page begins with %s', async (_, first, initialValue, box) => {
      const pages = [
        { key: 'one', type: 'page', label: 'One', fields: [NAME] },
        // A list is drawn after the single questions, so on a page of its own here.
        { key: 'two', type: 'page', label: 'Two', fields: first.type === 'repeater' ? [first] : [first, CITY] },
      ]
      const engine = await draw({ ...form(pages), specVersion: '3' }, { inForm: true, initialValue })
      const before = engine.value()
      await enterIn('Name')
      const at = document.activeElement
      // In the question the page begins with, and not in the next that has a box: it would be passed over without a word.
      expect(at?.closest('[data-formancy-field-path]')?.getAttribute('data-formancy-field-path')).toBe('first')
      expect(at?.tagName).not.toBe('BUTTON')
      if (box !== undefined) expect(at?.tagName).toBe(box)
      // The key is held still: whatever has the focus now is not what it was pressed in.
      expect(fireEvent.keyDown(at!, { key: 'Enter', repeat: true })).toBe(false)
      expect(engine.value()).toEqual(before)
    })

    // What is hidden takes no focus: the tab it stands behind has to open first, or the person is left nowhere.
    test('opens the tab that the first question to answer stands behind', async () => {
      const pages = [
        { key: 'one', type: 'page', label: 'One', fields: [NAME] },
        { key: 'two', type: 'page', label: 'Two', fields: [{ key: 'shut', type: 'text', label: 'Shut' }, CITY] },
      ]
      const tabs = [
        { kind: 'section', label: 'First', children: [{ kind: 'field', path: 'shut' }] },
        { kind: 'section', label: 'Second', children: [{ kind: 'field', path: 'city' }] },
      ]
      const schema = {
        ...form(pages),
        logic: { rules: [{ target: 'shut', kind: 'disabled', cel: 'true' }] },
        layouts: [
          {
            name: 'web',
            nodes: [
              { kind: 'field', path: 'name' },
              { kind: 'tabs', children: tabs },
            ],
          },
        ],
      }
      await draw(schema as unknown as FormSchema, { inForm: true, layout: 'web' })
      await enterIn('Name')
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'City' }))
    })

    // The answer that is chosen, as the arrow keys would come to it.
    test('puts the person on the answer a group of radios has', async () => {
      const choice = { key: 'choice', type: 'radio', label: 'Choice', options: OPTIONS }
      const pages = [
        { key: 'one', type: 'page', label: 'One', fields: [NAME] },
        { key: 'two', type: 'page', label: 'Two', fields: [choice] },
      ]
      await draw(form(pages), { inForm: true, initialValue: { choice: 'b' } })
      await enterIn('Name')
      expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'B' }))
    })

    // A box that takes the focus from somebody who presses buttons opens the keyboard of a phone over the page.
    test('and a press on the button does not', async () => {
      await draw(paged, { inForm: true })
      const next = screen.getByRole('button', { name: 'Next' })
      next.focus()
      await settle(() => userEvent.click(next))
      expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'City' }))
    })

    // A key that is held down is pressed again and again: one Enter sent a form three times, or went through its pages to the end.
    test('held down, counts once', async () => {
      await draw(form([NAME, CITY]), { inForm: true })
      const box = screen.getByRole('textbox', { name: 'Name' })
      expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(true)
      expect(fireEvent.keyDown(box, { key: 'Enter', repeat: true })).toBe(false)
      expect(fireEvent.keyDown(screen.getByRole('button', { name: 'Submit' }), { key: 'Enter', repeat: true })).toBe(false)
      // Its own keys are left alone.
      expect(fireEvent.keyDown(box, { key: 'a', repeat: true })).toBe(true)
    })

    // In a text of several lines Enter is a new line, and held down it is several.
    test('and is left to a text of several lines that it was pressed in', async () => {
      await draw(form([{ key: 'text', type: 'textarea', label: 'Text' }, CITY]), { inForm: true })
      const text = screen.getByRole('textbox', { name: 'Text' })
      expect(fireEvent.keyDown(text, { key: 'Enter' })).toBe(true)
      expect(fireEvent.keyDown(text, { key: 'Enter', repeat: true })).toBe(true)
    })
  })

  /**
   * A press on the button leaves the box first, which puts it back to the answer it holds; Enter does not. So the form was sent with an
   * answer while the box said something else.
   */
  describe('Enter over text that is no answer yet', () => {
    const OPTIONS = [
      { value: 'ch', label: 'Switzerland' },
      { value: 'de', label: 'Germany' },
    ]
    const COUNTRY = { key: 'country', type: 'select', label: 'Country', widget: 'typeahead', options: OPTIONS }
    const COUNTRIES = { key: 'countries', type: 'selectboxes', label: 'Countries', widget: 'tagpicker', options: OPTIONS }
    const picking = (fields: unknown[]): FormSchema => ({ ...form(fields), specVersion: '3' })
    const enter = (): Promise<void> => settle(() => userEvent.keyboard('{Enter}'))

    test('sends nothing while a typeahead says what it does not hold, and the answer once it is let go', async () => {
      const onSubmit = vi.fn()
      await draw(picking([COUNTRY, NAME]), { inForm: true, initialValue: { country: 'ch' }, onSubmit })
      const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Country' })
      await settle(() => userEvent.clear(box))
      await settle(() => userEvent.type(box, 'Austria'))
      await enter()
      await enter()
      expect(onSubmit).not.toHaveBeenCalled()
      expect(box.value).toBe('Austria')
      await settle(() => userEvent.keyboard('{Escape}'))
      expect(box.value).toBe('Switzerland')
      await enter()
      expect(onSubmit.mock.calls).toEqual([[expect.objectContaining({ data: { country: 'ch' } })]])
    })

    // Typed out, an option is the one that is meant. Enter opened and closed the list over it for as long as somebody pressed it.
    test('takes the option whose name was typed in full, and sends it with the next', async () => {
      const onSubmit = vi.fn()
      await draw(picking([COUNTRY, NAME]), { inForm: true, initialValue: { country: 'ch' }, onSubmit })
      const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Country' })
      await settle(() => userEvent.clear(box))
      await settle(() => userEvent.type(box, 'germany'))
      await enter()
      expect(box.value).toBe('Germany')
      expect(onSubmit).not.toHaveBeenCalled()
      await enter()
      expect(onSubmit.mock.calls).toEqual([[expect.objectContaining({ data: { country: 'de' } })]])
    })

    // Emptied is an answer: none. The first Enter puts the list away that is open over the empty box.
    test('sends no answer for a typeahead that was emptied', async () => {
      const onSubmit = vi.fn()
      await draw(picking([COUNTRY, NAME]), { inForm: true, initialValue: { country: 'ch' }, onSubmit })
      await settle(() => userEvent.clear(screen.getByRole('combobox', { name: 'Country' })))
      await enter()
      await enter()
      expect(onSubmit.mock.calls).toEqual([[expect.objectContaining({ data: { country: null } })]])
    })

    test('sends nothing while a tag picker has text that is no option', async () => {
      const onSubmit = vi.fn()
      await draw(picking([COUNTRIES, NAME]), { inForm: true, onSubmit })
      const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Countries' })
      await settle(() => userEvent.type(box, 'Austria'))
      await enter()
      expect(onSubmit).not.toHaveBeenCalled()
      await settle(() => userEvent.clear(box))
      await settle(() => userEvent.keyboard('{Escape}'))
      await enter()
      expect(onSubmit).toHaveBeenCalledTimes(1)
    })
  })
}
