import { provideZonelessChangeDetection } from '@angular/core'
import type { EnvironmentProviders, Provider } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { fireEvent, render, screen, within } from '@testing-library/angular'
import { afterEach, describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { FormancyForm, provideFormancy } from './index'
import { provideFormancyMaterial } from '../material/src/index'
import { createAngularDriver } from './conformance-driver'
import axe from 'axe-core'
import { ACCESSIBILITY_EXCLUSIONS, ACCESSIBILITY_TAGS, ACCESSIBILITY_UNMEASURABLE_IN_JSDOM } from '@formancy/conformance'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * The React binding's `offered.test.tsx`, case for case (0262): an option an `offered` rule
 * withdraws is left out of every control that chooses from a field's own options, and still
 * drawn, chosen, when the field holds it. Material's three controls of its own — its native
 * select, its radio group, its group of ticks — run the same cases; a typeahead and a tag picker
 * there are the default controls.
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

async function mount(control: Control, providers: Array<Provider | EnvironmentProviders>, initialValue?: Record<string, unknown>) {
  const schema: FormSchema = {
    specVersion: '7',
    id: 'review',
    title: 'Review',
    model: { fields: [fieldFor(control), { key: 'note', type: 'text', label: 'Note' }] },
    logic: { rules: [{ target: 'status', kind: 'offered', option: 'rejected', cel: 'note == "checked"' }] },
  }
  const engine = createFormEngine({ schema, capabilities: CLOCK, ...(initialValue === undefined ? {} : { initialValue }) })
  const view = await render(FormancyForm, { providers: [provideZonelessChangeDetection(), provideFormancy(engine), ...providers] })
  await view.fixture.whenStable()
  return { engine, stable: () => view.fixture.whenStable() }
}

/** The option labels a control draws, opening the list first where it has one to open. */
async function drawn(control: Control, stable: () => Promise<unknown>): Promise<string[]> {
  switch (control) {
    case 'select':
      // The empty choice is the select's own, not one of the field's options.
      return within(screen.getByRole('combobox', { name: 'Status' }))
        .getAllByRole('option')
        .map((option) => option.textContent?.trim() ?? '')
        .filter((label) => label !== '')
    case 'radio':
    case 'selectboxes':
      return screen.getAllByRole<HTMLInputElement>(control === 'radio' ? 'radio' : 'checkbox').map((input) => input.labels?.[0]?.textContent?.trim() ?? '')
    default: {
      fireEvent.click(screen.getByRole('combobox', { name: 'Status' }))
      await stable()
      const labels = screen.queryAllByRole('option').map((option) => option.textContent?.trim() ?? '')
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Status' }), { key: 'Escape' })
      await stable()
      return labels
    }
  }
}

/** Every case, for the controls a set of providers draws. */
function withdrawnOptionCases(renderer: string, controls: readonly Control[], providers: Array<Provider | EnvironmentProviders>): void {
  describe.each(controls)(`a withdrawn option, in ${renderer}’s %s`, (control) => {
    // The rule's purpose on screen: a control that drew every option would let anybody newly
    // choose the one the rule withdraws, and the engine would not refuse it.
    test('is not drawn while the rule’s condition is false, and is once it holds', async () => {
      const { engine, stable } = await mount(control, providers)
      expect(await drawn(control, stable)).toEqual(['Draft', 'Approved'])

      engine.setValue(['note'], 'checked')
      await stable()
      expect(await drawn(control, stable)).toEqual(['Draft', 'Approved', 'Rejected'])
    })

    // A record holding the withdrawn value shows it, chosen. Left out, a select would show an
    // empty box over a stored answer, and the next change would look as though the viewer had
    // cleared it.
    test('the field already holds is drawn, chosen', async () => {
      const multiple = control === 'selectboxes' || control === 'tagpicker'
      const { engine, stable } = await mount(control, providers, { status: multiple ? ['rejected'] : 'rejected' })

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
      if (control !== 'tagpicker' && control !== 'typeahead') expect(await drawn(control, stable)).toEqual(['Draft', 'Approved', 'Rejected'])
      expect(engine.getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
    })
  })
}

withdrawnOptionCases('the default controls', ['select', 'typeahead', 'radio', 'selectboxes', 'tagpicker'], [])
withdrawnOptionCases('Material', ['select', 'radio', 'selectboxes'], [...provideFormancyMaterial()])

describe.each([
  ['the default list of ticks', []],
  ['Material’s group of ticks', [...provideFormancyMaterial()]],
] as Array<[string, Array<Provider | EnvironmentProviders>]>)('a held, withdrawn box unticked, in %s', (_name, providers) => {
  // Unticked, the box is no longer drawn, and it had the focus: focus fell to the page's body, and
  // a keyboard user was sent back to the top of the page (WCAG 2.4.3).
  test('hands the focus to the box drawn beside it', async () => {
    const { stable } = await mount('selectboxes', providers, { status: ['rejected'] })
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Rejected' })
    box.focus()
    fireEvent.click(box)
    await stable()

    expect(screen.queryByRole('checkbox', { name: 'Rejected' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Approved' }))
  })

  // The last box drawn, unticked, left no box to hand the focus to, and it fell to the page's body.
  // The group takes it, named by its legend, and is focusable only then: a group focusable while it
  // holds boxes would be one more place for a pointer to drop the focus on.
  test('hands it to the group when no box is left drawn', async () => {
    const schema: FormSchema = {
      specVersion: '7',
      id: 'review',
      title: 'Review',
      model: {
        fields: [
          {
            key: 'status',
            type: 'selectboxes',
            label: 'Status',
            options: [
              { value: 'draft', label: 'Draft' },
              { value: 'rejected', label: 'Rejected' },
            ],
          },
          { key: 'note', type: 'text', label: 'Note' },
        ],
      },
      logic: {
        rules: [
          { target: 'status', kind: 'offered', option: 'draft', cel: 'note == "checked"' },
          { target: 'status', kind: 'offered', option: 'rejected', cel: 'note == "checked"' },
        ],
      },
    }
    const engine = createFormEngine({ schema, capabilities: CLOCK, initialValue: { status: ['rejected'] } })
    const view = await render(FormancyForm, { providers: [provideZonelessChangeDetection(), provideFormancy(engine), ...providers] })
    await view.fixture.whenStable()
    const group = screen.getByRole('group', { name: 'Status' })
    expect(group.getAttribute('tabindex')).toBeNull()
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Rejected' })
    box.focus()
    fireEvent.click(box)
    await view.fixture.whenStable()

    expect(screen.queryAllByRole('checkbox')).toEqual([])
    expect(document.activeElement).toBe(group)
    expect(group.getAttribute('tabindex')).toBe('-1')
    // Audited as the conformance suite audits a form, by its rule set.
    const disabled = Object.keys({ ...ACCESSIBILITY_EXCLUSIONS, ...ACCESSIBILITY_UNMEASURABLE_IN_JSDOM })
    const audit = await axe.run(document.body, {
      runOnly: { type: 'tag', values: [...ACCESSIBILITY_TAGS] },
      rules: Object.fromEntries(disabled.map((id) => [id, { enabled: false }])),
      resultTypes: ['violations'],
    })
    expect(audit.violations.map((violation) => violation.id)).toEqual([])
  })

  // A box that stays drawn keeps the focus where the person put it: moving it would steal it.
  test('but a box that stays drawn keeps it', async () => {
    const { stable } = await mount('selectboxes', providers, { status: ['rejected', 'draft'] })
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Draft' })
    box.focus()
    fireEvent.click(box)
    await stable()

    expect(box.checked).toBe(false)
    expect(document.activeElement).toBe(box)
  })
})

describe('the conformance driver, asked what a choice offers', () => {
  // A typeahead or a tag picker lists nothing until somebody types. Read as offering nothing, an
  // expectation of `{ status: [] }` passed for any renderer, one drawing every option included.
  test.each(['typeahead', 'tagpicker'] as const)('refuses a %s rather than read it as offering nothing', async (control) => {
    const driver = createAngularDriver()
    await driver.mount({ specVersion: '7', id: 'listing', title: 'Listing', model: { fields: [fieldFor(control)] } })

    await expect(driver.optionsOf?.('status')).rejects.toThrow('"status" is drawn with no list of options to read')
  })
})
