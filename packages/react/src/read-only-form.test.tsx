import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, FormancyProvider, OptionsSourcesProvider } from './index.js'
import type { OptionsRequest, OptionsSources } from './index.js'

afterEach(cleanup)

const CLOCK = { now: () => 0, today: () => '2026-09-27', random: () => 0.5 }

/**
 * A form opened read-only, as React draws it (0258): the chrome the conformance suite cannot
 * reach — the check-answers step a host asks for with `review`, the last page of a wizard — and a
 * choice whose words come from a source, which no fixture can carry. The rest, a submit, a row's
 * controls and every box's `readonly`, is held in both renderers by the suite's
 * `read-only-form` fixture.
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

function view(
  schema: FormSchema,
  initialValue: Record<string, unknown>,
  { review = false, sources }: { review?: boolean; sources?: OptionsSources } = {},
): void {
  const engine = createFormEngine({ schema, capabilities: CLOCK, initialValue, readOnly: true })
  const form = <FormancyForm onSubmit={() => undefined} review={review} />
  render(
    <FormancyProvider engine={engine}>
      {sources === undefined ? form : <OptionsSourcesProvider value={sources}>{form}</OptionsSourcesProvider>}
    </FormancyProvider>,
  )
}

describe('a form opened read-only, in React', () => {
  // "Check your answers" leads to a submit, so a form that offers no submit offers no way there:
  // a person pressing it would reach a review ending in a button that does nothing.
  test('offers no check-answers step where the host asks for one', () => {
    view(order, { customer: 'Ada' }, { review: true })

    expect(screen.queryByRole('button', { name: 'Check your answers' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  })

  // A wizard's last page ends in the submit; read-only, it ends in nothing, while Next and Back
  // still move between pages — a stored record is read a page at a time like any other, and a
  // required field left empty in it does not hold the reader on the page.
  test('moves through a wizard and offers no submit on its last page', async () => {
    view(paged, {})

    await act(async () => screen.getByRole('button', { name: 'Next' }).click())

    expect(screen.getByRole('textbox', { name: 'Note' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  })

  // The suite's fixture holds add and remove by name; this holds that nothing else is left in a
  // list either — a move up or down is a change to the record as much as a row taken from it.
  test('draws no control in a list, of two rows that could each move', () => {
    view(listed, { lines: [{ note: 'first' }, { note: 'second' }] })

    expect(within(screen.getByRole('group', { name: 'Lines' })).queryAllByRole('button')).toEqual([])
  })

  // A sourced choice drawn as its answer said its stored key — `de` for Germany — because only the
  // live chooser asked the source for names. Read-only, it asks once for the name of what is
  // stored and never searches: a search would read the source for a list nobody can open.
  test('says a sourced choice by its source’s name for the stored key, asking for names once and never searching', async () => {
    const { sources, asked } = answering()
    view(order, { country: 'de' }, { sources })

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'Germany'))
    expect(asked.map((request) => [request.kind, request.values])).toEqual([['labels', ['de']]])
  })

  // Every field of a form opened read-only is read-only, which picked the answer box ahead of a
  // hidden field's nothing and static text's words: the record showed a value the document never
  // shows, and the text became an empty box. The suite holds that neither is a control; this
  // holds what is drawn instead — the words, and nowhere the hidden value.
  test('draws static text as its words and a hidden field as nothing', () => {
    view(noted, { customer: 'Ada', token: 'TOKEN-123' })

    expect(screen.getByText('Prices include tax.').tagName).toBe('P')
    expect(screen.getAllByRole('textbox').map((box) => (box as HTMLInputElement).value)).toEqual(['Ada'])
    expect(screen.queryByDisplayValue('TOKEN-123')).toBeNull()
    expect(document.body.textContent).not.toContain('TOKEN-123')
  })

  // The review is the form's state, and the end of the form asked the engine whether to offer it:
  // a host that swapped the provider's engine for a read-only one while a person was on the review
  // kept it, and its Submit, which threw when pressed. A review is of the engine it checked.
  test.each([
    ['a flat form', order, { customer: 'Ada' }, 0],
    ['a wizard', paged, { customer: 'Ada' }, 1],
  ] as const)('in %s, closes the review when a read-only engine replaces the one it checked', async (_, schema, initialValue, nexts) => {
    const form = (engine: ReturnType<typeof createFormEngine>) => (
      <FormancyProvider engine={engine}>
        <OptionsSourcesProvider value={answering().sources}>
          <FormancyForm onSubmit={() => undefined} review />
        </OptionsSourcesProvider>
      </FormancyProvider>
    )
    const { rerender } = render(form(createFormEngine({ schema, capabilities: CLOCK, initialValue })))
    for (let step = 0; step < nexts; step++) await act(async () => screen.getByRole('button', { name: 'Next' }).click())
    await act(async () => screen.getByRole('button', { name: 'Check your answers' }).click())
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDefined()

    rerender(form(createFormEngine({ schema, capabilities: CLOCK, initialValue, readOnly: true })))

    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Customer' })).toHaveProperty('readOnly', true)
  })

  // StrictMode runs an effect, cleans it up and runs it again. The first run marked the stored
  // value as asked before asking, the cleanup aborted the request, and the second asked nothing:
  // a source that honours its signal never answered, and the box said `de` for good. The live
  // chooser recovers when somebody searches; an answer box has no search to recover by.
  test('says a sourced choice by its name under StrictMode, with a source that honours its signal', async () => {
    const asked: OptionsRequest[] = []
    const sources: OptionsSources = {
      countries: {
        debounceMs: 0,
        resolve: (request) =>
          new Promise((resolve, reject) => {
            asked.push(request)
            const answer = setTimeout(() => resolve(COUNTRIES.filter((row) => request.values.includes(row.value))), 5)
            request.signal.addEventListener('abort', () => {
              clearTimeout(answer)
              reject(new DOMException('The request was aborted', 'AbortError'))
            })
          }),
      },
    }
    const engine = createFormEngine({ schema: order, capabilities: CLOCK, initialValue: { country: 'de' }, readOnly: true })
    render(
      <StrictMode>
        <FormancyProvider engine={engine}>
          <OptionsSourcesProvider value={sources}>
            <FormancyForm onSubmit={() => undefined} />
          </OptionsSourcesProvider>
        </FormancyProvider>
      </StrictMode>,
    )

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'Germany'))
    // The rehearsal's request, aborted, and the one asked again in its place — and none after the
    // answer: un-marked only when aborted unanswered, so a name the source gave is not asked twice.
    expect(asked.map((request) => [request.kind, request.values])).toEqual([
      ['labels', ['de']],
      ['labels', ['de']],
    ])
  })

  // A host's content under a field is drawn read-only too — a link to the record a lookup points
  // to is a view — which is why the documentation tells a control in it to read `field.readOnly`
  // before it changes an answer. A renderer that dropped it would take the link away from a reader.
  test('draws the host’s content under a field', () => {
    const engine = createFormEngine({ schema: noted, capabilities: CLOCK, initialValue: { customer: 'Ada' }, readOnly: true })
    const addition = (path: string) => (path === 'customer' ? <a href="/customers/ada">Open the customer</a> : null)
    render(
      <FormancyProvider engine={engine}>
        <FormancyForm onSubmit={() => undefined} fieldAddition={addition} />
      </FormancyProvider>,
    )

    expect(screen.getByRole('link', { name: 'Open the customer' })).toBeDefined()
  })

  // A key the source no longer names is the record's answer still: said as stored, not blanked.
  test('says a key the source does not name as it is stored', async () => {
    const { sources, asked } = answering()
    view(order, { country: 'xx' }, { sources })

    await waitFor(() => expect(asked).toHaveLength(1))
    expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'xx')
  })
})

/**
 * The one change outside a form opened read-only: a choice from a source that a rule computes is
 * drawn as its answer (0216), and said its stored key — `de` for Germany — since only the live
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
    render(
      <FormancyProvider engine={engine}>
        <OptionsSourcesProvider value={sources}>
          <FormancyForm onSubmit={() => undefined} />
        </OptionsSourcesProvider>
      </FormancyProvider>,
    )

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Country' })).toHaveProperty('value', 'Germany'))
    expect(asked.map((request) => [request.kind, request.values])).toEqual([['labels', ['de']]])
    expect(engine.readOnly).toBe(false)
  })
})
