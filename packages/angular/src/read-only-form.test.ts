import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection, viewChild } from '@angular/core'
import type { TemplateRef } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen, within } from '@testing-library/angular'
import { afterEach, describe, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, provideFormancy, provideFormancyOptionsSources } from './index'
import type { FormancyFieldAddition, FormancyFieldAdditionContext, OptionsRequest, OptionsSources } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

const CLOCK = { now: () => 0, today: () => '2026-09-27', random: () => 0.5 }

/**
 * A form opened read-only, as Angular draws it (0258) — the React binding's
 * `read-only-form.test.tsx`, case for case: the chrome the conformance suite cannot reach, the
 * check-answers step a host asks for with `review` and the last page of a wizard, and a choice
 * whose words come from a source, which no fixture can carry.
 */
const order = {
  specVersion: '2',
  id: 'order',
  title: 'An order',
  model: {
    fields: [
      { key: 'customer', type: 'text', label: 'Customer' },
      { key: 'country', type: 'select', label: 'Country', optionsSource: 'countries' },
    ],
  },
} as unknown as FormSchema

const paged = {
  specVersion: '2',
  id: 'paged',
  title: 'In two steps',
  model: {
    fields: [
      { key: 'first', type: 'page', label: 'First', fields: [{ key: 'customer', type: 'text', label: 'Customer', required: true }] },
      { key: 'second', type: 'page', label: 'Second', fields: [{ key: 'note', type: 'text', label: 'Note' }] },
    ],
  },
} as unknown as FormSchema

const listed = {
  specVersion: '2',
  id: 'listed',
  title: 'A list',
  model: {
    fields: [{ key: 'lines', type: 'repeater', label: 'Lines', fields: [{ key: 'note', type: 'text', label: 'Note' }] }],
  },
} as unknown as FormSchema

const noted = {
  specVersion: '2',
  id: 'noted',
  title: 'A note',
  model: {
    fields: [
      { key: 'intro', type: 'static', label: 'Prices include tax.' },
      { key: 'customer', type: 'text', label: 'Customer' },
      { key: 'token', type: 'hidden', label: 'Internal reference' },
    ],
  },
} as unknown as FormSchema

/** A host drawing a link under the customer, as the documentation's example does. */
@Component({
  imports: [FormancyForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <formancy-form [fieldAddition]="addition" />
    <ng-template #open><a href="/customers/ada">Open the customer</a></ng-template>
  `,
})
class WithAddition {
  private readonly open = viewChild<TemplateRef<FormancyFieldAdditionContext>>('open')
  protected readonly addition: FormancyFieldAddition = (path) => (path === 'customer' ? this.open() : undefined)
}

const COUNTRIES = [
  { value: 'ch', label: 'Switzerland' },
  { value: 'de', label: 'Germany' },
]

function answering(): { sources: OptionsSources; asked: OptionsRequest[] } {
  const asked: OptionsRequest[] = []
  return {
    asked,
    sources: {
      countries: {
        debounceMs: 0,
        resolve: (request) => {
          asked.push(request)
          return Promise.resolve(request.kind === 'labels' ? COUNTRIES.filter((row) => request.values.includes(row.value)) : COUNTRIES)
        },
      },
    },
  }
}

async function view(
  schema: FormSchema,
  initialValue: Record<string, unknown>,
  { review = false, sources }: { review?: boolean; sources?: OptionsSources } = {},
): Promise<() => Promise<void>> {
  const engine = createFormEngine({ schema, capabilities: CLOCK, initialValue, readOnly: true })
  const rendered = await render(FormancyForm, {
    providers: [provideZonelessChangeDetection(), provideFormancy(engine), ...(sources === undefined ? [] : [provideFormancyOptionsSources(sources)])],
    componentInputs: { review },
  })
  await rendered.fixture.whenStable()
  return async () => {
    // Zoneless: nothing re-renders when a promise settles, so a source's answer is let in and
    // drawn before the case reads it.
    await new Promise((resolve) => setTimeout(resolve, 20))
    await rendered.fixture.whenStable()
  }
}

describe('a form opened read-only, in Angular', () => {
  // "Check your answers" leads to a submit, so a form that offers no submit offers no way there:
  // a person pressing it would reach a review ending in a button that does nothing.
  test('offers no check-answers step where the host asks for one', async () => {
    await view(order, { customer: 'Ada' }, { review: true })

    expect(screen.queryByRole('button', { name: 'Check your answers' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  })

  // A wizard's last page ends in the submit; read-only, it ends in nothing, while Next and Back
  // still move between pages — a stored record is read a page at a time like any other, and a
  // required field left empty in it does not hold the reader on the page.
  test('moves through a wizard and offers no submit on its last page', async () => {
    const settle = await view(paged, {})

    screen.getByRole('button', { name: 'Next' }).click()
    await settle()

    expect(screen.getByRole('textbox', { name: 'Note' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  })

  // The suite's fixture holds add and remove by name; this holds that nothing else is left in a
  // list either — a move up or down is a change to the record as much as a row taken from it.
  test('draws no control in a list, of two rows that could each move', async () => {
    await view(listed, { lines: [{ note: 'first' }, { note: 'second' }] })

    expect(within(screen.getByRole('group', { name: 'Lines' })).queryAllByRole('button')).toEqual([])
  })

  // A sourced choice drawn as its answer said its stored key — `de` for Germany — because only the
  // live chooser asked the source for names. Read-only, it asks once for the name of what is
  // stored and never searches: a search would read the source for a list nobody can open.
  test('says a sourced choice by its source’s name for the stored key, asking for names once and never searching', async () => {
    const { sources, asked } = answering()
    const settle = await view(order, { country: 'de' }, { sources })

    await settle()

    expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'Germany')
    expect(asked.map((request) => [request.kind, request.values])).toEqual([['labels', ['de']]])
  })

  // Every field of a form opened read-only is read-only, which picked the answer box ahead of a
  // hidden field's nothing and static text's words: the record showed a value the document never
  // shows, and the text became an empty box. The suite holds that neither is a control; this
  // holds what is drawn instead — the words, and nowhere the hidden value.
  test('draws static text as its words and a hidden field as nothing', async () => {
    await view(noted, { customer: 'Ada', token: 'TOKEN-123' })

    expect(screen.getByText('Prices include tax.').tagName).toBe('P')
    expect(screen.getAllByRole('textbox').map((box) => (box as HTMLInputElement).value)).toEqual(['Ada'])
    expect(screen.queryByDisplayValue('TOKEN-123')).toBeNull()
    expect(document.body.textContent).not.toContain('TOKEN-123')
  })

  // A host's content under a field is drawn read-only too — a link to the record a lookup points
  // to is a view — which is why the documentation tells a control in it to read the binding's
  // `readOnly` before it changes an answer. A renderer that dropped it would take the link away.
  test('draws the host’s content under a field', async () => {
    const engine = createFormEngine({ schema: noted, capabilities: CLOCK, initialValue: { customer: 'Ada' }, readOnly: true })
    const rendered = await render(WithAddition, { providers: [provideZonelessChangeDetection(), provideFormancy(engine)] })
    await rendered.fixture.whenStable()

    expect(screen.getByRole('link', { name: 'Open the customer' })).toBeDefined()
  })

  // A key the source no longer names is the record's answer still: said as stored, not blanked.
  test('says a key the source does not name as it is stored', async () => {
    const { sources, asked } = answering()
    const settle = await view(order, { country: 'xx' }, { sources })

    await settle()

    expect(asked).toHaveLength(1)
    expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'xx')
  })
})

/**
 * The one change outside a form opened read-only, as React's case has it: a choice from a source
 * that a rule computes is drawn as its answer (0216), and said its stored key since only the live
 * chooser asked the source for names. Drawn by the same box, it now asks once, in any form.
 */
describe('a choice from a source a rule computes, in a form opened to edit', () => {
  test('is said by the source’s name for the key the rule wrote, asked for once', async () => {
    const computedCountry = {
      ...order,
      logic: { rules: [{ target: 'country', kind: 'computed', cel: "'de'" }] },
    } as unknown as FormSchema
    const { sources, asked } = answering()
    const engine = createFormEngine({ schema: computedCountry, capabilities: CLOCK })
    const rendered = await render(FormancyForm, {
      providers: [provideZonelessChangeDetection(), provideFormancy(engine), provideFormancyOptionsSources(sources)],
    })
    await rendered.fixture.whenStable()
    await new Promise((resolve) => setTimeout(resolve, 20))
    await rendered.fixture.whenStable()

    expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'Germany')
    expect(asked.map((request) => [request.kind, request.values])).toEqual([['labels', ['de']]])
    expect(engine.readOnly).toBe(false)
  })
})
