import { afterEach, describe, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { FormancyForm, FormancyProvider } from './index.js'
import { createReactDriver } from './conformance-driver.js'

afterEach(cleanup)

/**
 * An option an `offered` rule withdraws (0262), in every control that chooses from a field's own
 * options: left out of what can be newly chosen, and still drawn, chosen, when the field holds it.
 * The rule reads `note`, so each case can show it withdrawn and then offered once the condition holds.
 */
const CLOCK = { now: () => 0, today: () => '2026-12-14', random: () => 0.5 }

const STATUS = [
  { value: 'draft', label: 'Draft' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

type Control = 'select' | 'typeahead' | 'radio' | 'selectboxes' | 'tagpicker'

const fieldFor = (control: Control): FieldDef => ({
  key: 'status',
  label: 'Status',
  options: STATUS,
  ...(control === 'typeahead'
    ? { type: 'select', widget: 'typeahead' }
    : control === 'tagpicker'
      ? { type: 'selectboxes', widget: 'tagpicker' }
      : { type: control }),
})

const mount = (control: Control, initialValue?: Record<string, unknown>): FormEngine => {
  const schema: FormSchema = {
    specVersion: '7',
    id: 'review',
    title: 'Review',
    model: { fields: [fieldFor(control), { key: 'note', type: 'text', label: 'Note' }] },
    logic: { rules: [{ target: 'status', kind: 'offered', option: 'rejected', cel: 'note == "checked"' }] },
  }
  const engine = createFormEngine({ schema, capabilities: CLOCK, ...(initialValue === undefined ? {} : { initialValue }) })
  render(
    <FormancyProvider engine={engine}>
      <FormancyForm />
    </FormancyProvider>,
  )
  return engine
}

/** The option labels a control draws, opening the list first where it has one to open. */
const drawn = (control: Control): string[] => {
  switch (control) {
    case 'select':
      // The empty choice is the select's own, not one of the field's options.
      return within(screen.getByRole('combobox', { name: 'Status' }))
        .getAllByRole('option')
        .map((option) => option.textContent ?? '')
        .filter((label) => label !== '')
    case 'radio':
    case 'selectboxes':
      return screen.getAllByRole<HTMLInputElement>(control === 'radio' ? 'radio' : 'checkbox').map((input) => input.labels?.[0]?.textContent?.trim() ?? '')
    default: {
      fireEvent.click(screen.getByRole('combobox', { name: 'Status' }))
      const labels = screen.queryAllByRole('option').map((option) => option.textContent ?? '')
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Status' }), { key: 'Escape' })
      return labels
    }
  }
}

const CONTROLS: Control[] = ['select', 'typeahead', 'radio', 'selectboxes', 'tagpicker']

describe.each(CONTROLS)('a withdrawn option, in the %s', (control) => {
  // The rule's purpose on screen: a control that drew every option would let anybody newly choose
  // the one the rule withdraws, and the engine would not refuse it.
  test('is not drawn while the rule’s condition is false, and is once it holds', () => {
    const engine = mount(control)
    expect(drawn(control)).toEqual(['Draft', 'Approved'])

    act(() => engine.setValue(['note'], 'checked'))
    expect(drawn(control)).toEqual(['Draft', 'Approved', 'Rejected'])
  })

  // A record holding the withdrawn value shows it, chosen. Left out, a select would show an empty
  // box over a stored answer, and the next change would look as though the viewer had cleared it.
  test('the field already holds is drawn, chosen', () => {
    const multiple = control === 'selectboxes' || control === 'tagpicker'
    const engine = mount(control, { status: multiple ? ['rejected'] : 'rejected' })

    switch (control) {
      case 'select':
        expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Status' }).value).toBe('rejected')
        break
      case 'typeahead':
        expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Status' }).value).toBe('Rejected')
        break
      case 'radio':
        expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Rejected' }).checked).toBe(true)
        break
      case 'selectboxes':
        expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Rejected' }).checked).toBe(true)
        break
      case 'tagpicker':
        expect(screen.getByRole('button', { name: /Rejected/ })).toBeTruthy()
        break
    }
    // Drawn among the others rather than in a place of its own, in a control that lists what it holds.
    if (control !== 'tagpicker' && control !== 'typeahead') expect(drawn(control)).toEqual(['Draft', 'Approved', 'Rejected'])
    expect(engine.getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
  })
})

describe('a held, withdrawn box unticked', () => {
  // Unticked, the box is no longer drawn, and it had the focus: focus fell to the page's body, and a
  // keyboard user was sent back to the top of the page (WCAG 2.4.3).
  test('hands the focus to the box drawn beside it', async () => {
    mount('selectboxes', { status: ['rejected'] })
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Rejected' })
    box.focus()
    await act(async () => {
      fireEvent.click(box)
    })

    expect(screen.queryByRole('checkbox', { name: 'Rejected' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Approved' }))
  })

  // A box that stays drawn keeps the focus where the person put it: moving it would steal it.
  test('but a box that stays drawn keeps it', async () => {
    mount('selectboxes', { status: ['rejected', 'draft'] })
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Draft' })
    box.focus()
    await act(async () => {
      fireEvent.click(box)
    })

    expect(box.checked).toBe(false)
    expect(document.activeElement).toBe(box)
  })
})

describe('the conformance driver, asked what a choice offers', () => {
  // A typeahead or a tag picker lists nothing until somebody types. Read as offering nothing, an
  // expectation of `{ status: [] }` passed for any renderer, one drawing every option included.
  test.each(['typeahead', 'tagpicker'] as const)('refuses a %s rather than read it as offering nothing', async (control) => {
    const driver = createReactDriver()
    await driver.mount({ specVersion: '7', id: 'listing', title: 'Listing', model: { fields: [fieldFor(control)] } })

    await expect(driver.optionsOf?.('status')).rejects.toThrow('"status" is drawn with no list of options to read')
  })
})
