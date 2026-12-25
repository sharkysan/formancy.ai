import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, FormancyProvider, OptionsSourcesProvider } from './index.js'
import type { OptionsRequest, OptionsSources } from './index.js'

afterEach(cleanup)

const CLOCK = { now: () => 0, today: () => '2026-09-27', random: () => 0.5 }

/**
 * A form opened read-only (0258), where the case is React's own: a provider given another engine, StrictMode, and a host's
 * content handed over as a function. What it is in any renderer is in `packages/renderer-suite/src/behaviours/read-only.ts`.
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

const COUNTRIES = [
  { value: 'ch', label: 'Switzerland' },
  { value: 'de', label: 'Germany' },
]

const countries: OptionsSources = { countries: { debounceMs: 0, resolve: () => Promise.resolve(COUNTRIES) } }

describe('a form opened read-only, in React', () => {
  // The review is the form's state, and the end of the form asked the engine whether to offer it:
  // a host that swapped the provider's engine for a read-only one while a person was on the review
  // kept it, and its Submit, which threw when pressed. A review is of the engine it checked.
  test.each([
    ['a flat form', order, { customer: 'Ada' }, 0],
    ['a wizard', paged, { customer: 'Ada' }, 1],
  ] as const)('in %s, closes the review when a read-only engine replaces the one it checked', async (_, schema, initialValue, nexts) => {
    const form = (engine: ReturnType<typeof createFormEngine>) => (
      <FormancyProvider engine={engine}>
        <OptionsSourcesProvider value={countries}>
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
    const engine = createFormEngine({ schema: order, capabilities: CLOCK, initialValue: { customer: 'Ada' }, readOnly: true })
    const addition = (path: string) => (path === 'customer' ? <a href="/customers/ada">Open the customer</a> : null)
    render(
      <FormancyProvider engine={engine}>
        <FormancyForm onSubmit={() => undefined} fieldAddition={addition} />
      </FormancyProvider>,
    )

    expect(screen.getByRole('link', { name: 'Open the customer' })).toBeDefined()
  })
})
