import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, FormancyProvider, OptionsSourcesProvider } from './index.js'
import type { OptionsRequest, OptionsSources } from './index.js'

afterEach(cleanup)

/**
 * `optionsReads` — a list from a source told the answers it depends on (0252).
 *
 * The same cases, by name, as the Angular binding's `options-reads.test.ts`: two renderers
 * agreeing is the claim, and the way it stops being true is one of them quietly not passing the
 * answers, or passing last keystroke's. What both share is `optionsAnswers` in `@formancy/spec`,
 * which the server reads too; these cases hold the binding to asking with it, and asking again
 * exactly when what it says changes.
 */
const WAITING = { timeout: 5_000 }

const SCHEMA: FormSchema = {
  specVersion: '7',
  id: 'delivery',
  title: 'Delivery',
  model: {
    fields: [
      {
        key: 'country',
        type: 'select',
        label: 'Country',
        options: [
          { value: 'CH', label: 'Switzerland' },
          { value: 'DE', label: 'Germany' },
        ],
      },
      { key: 'address', type: 'group', label: 'Address', fields: [{ key: 'region', type: 'text', label: 'Region' }] },
      { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons', optionsReads: ['country', 'address.region'] },
      { key: 'anything', type: 'select', label: 'Anything', optionsSource: 'anything' },
      { key: 'note', type: 'text', label: 'Note' },
      {
        key: 'sites',
        type: 'repeater',
        label: 'Sites',
        fields: [
          { key: 'building', type: 'text', label: 'Building' },
          { key: 'room', type: 'select', label: 'Room', optionsSource: 'rooms', optionsReads: ['sites[].building', 'country'] },
        ],
      },
    ],
  },
}

/** Every request, by source, and a way to hold a search open until it is aborted. */
function recording({ hold = false }: { hold?: boolean } = {}): { sources: OptionsSources; asked: Record<string, OptionsRequest[]> } {
  const asked: Record<string, OptionsRequest[]> = { cantons: [], anything: [], rooms: [] }
  const source = (name: string) => ({
    debounceMs: 0,
    resolve: (request: OptionsRequest) => {
      asked[name]!.push(request)
      if (hold && request.kind === 'search') return new Promise<never>(() => undefined)
      return Promise.resolve(request.kind === 'labels' ? request.values.map((value) => ({ value, label: value })) : [])
    },
  })
  return { asked, sources: { cantons: source('cantons'), anything: source('anything'), rooms: source('rooms') } }
}

function mount(sources: OptionsSources, initialValue: Record<string, unknown> = {}): FormEngine {
  const engine = createFormEngine({ schema: SCHEMA, initialValue })
  render(
    <FormancyProvider engine={engine}>
      <OptionsSourcesProvider value={sources}>
        <FormancyForm onSubmit={() => undefined} />
      </OptionsSourcesProvider>
    </FormancyProvider>,
  )
  return engine
}

const searches = (requests: readonly OptionsRequest[]): OptionsRequest[] => requests.filter((request) => request.kind === 'search')

const settle = async (ms = 0): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
}

describe('a sourced field that reads other answers', () => {
  test('tells its source the answers it reads, keyed as the document writes them', async () => {
    // Without them a source has nothing to narrow by, and every canton of every country is
    // offered. The unanswered region is left out rather than sent as nothing.
    const { sources, asked } = recording()
    mount(sources, { country: 'CH' })

    await waitFor(() => {
      expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'CH' })
    }, WAITING)
  })

  test('tells a source that reads nothing an empty object, never nothing at all', async () => {
    // Every request carries `answers`, so a source written for one field reads it without
    // asking whether it is there.
    const { sources, asked } = recording()
    mount(sources, { country: 'CH' })

    await waitFor(() => {
      expect(searches(asked['anything']!).at(-1)?.answers).toEqual({})
    }, WAITING)
  })

  test('reads a field of its own row, in that row', async () => {
    // Row 1's rooms are narrowed by row 1's building. Reading the first row's, or the same
    // answer for every row, would offer the rooms of another building.
    const { sources, asked } = recording()
    mount(sources, { country: 'CH', sites: [{ building: 'B1' }, { building: 'B2' }] })

    await waitFor(() => {
      const byPath = Object.fromEntries(searches(asked['rooms']!).map((request) => [request.path, request.answers]))
      expect(byPath).toEqual({
        'sites[0].room': { 'sites[].building': 'B1', country: 'CH' },
        'sites[1].room': { 'sites[].building': 'B2', country: 'CH' },
      })
    }, WAITING)
  })

  test('asks again when an answer changes, and aborts the search in flight', async () => {
    // A list narrowed by the old country must not land after the new one is asked for, and a
    // source honouring the signal stops reading for a question nobody is asking any more.
    const { sources, asked } = recording({ hold: true })
    const engine = mount(sources, { country: 'CH' })
    await waitFor(() => {
      expect(searches(asked['cantons']!)).toHaveLength(1)
    }, WAITING)

    act(() => {
      engine.setValue(['country'], 'DE')
    })

    await waitFor(() => {
      expect(searches(asked['cantons']!).map((request) => request.answers)).toEqual([{ country: 'CH' }, { country: 'DE' }])
    }, WAITING)
    expect(searches(asked['cantons']!)[0]!.signal.aborted).toBe(true)
    expect(searches(asked['cantons']!)[1]!.signal.aborted).toBe(false)
  })

  test('asks nothing again when a read field changes nothing it says', async () => {
    // Touching the country, or writing the value it already holds, gives the field a new
    // snapshot and the same answer: a search per blur elsewhere is a read from the source for a
    // list that cannot differ. A change to a field it does not read reaches it not at all.
    const { sources, asked } = recording()
    const engine = mount(sources, { country: 'CH' })
    await waitFor(() => {
      expect(searches(asked['cantons']!)).toHaveLength(1)
    }, WAITING)

    act(() => {
      engine.touch(['country'])
      engine.setValue(['country'], 'CH')
      engine.setValue(['note'], 'Leave it at the door.')
    })
    await settle(50)

    expect(searches(asked['cantons']!)).toHaveLength(1)
  })

  test('names a stored answer once, with the answers as they are, and not again when one changes', async () => {
    // A stored value is named the same whatever the list is narrowed by, so a name asked again
    // on every change would be a request whose answer is already on screen.
    const { sources, asked } = recording()
    const engine = mount(sources, { country: 'CH', canton: 'ZH' })
    await waitFor(() => {
      expect(asked['cantons']!.filter((request) => request.kind === 'labels').map((request) => request.answers)).toEqual([{ country: 'CH' }])
    }, WAITING)

    act(() => {
      engine.setValue(['country'], 'DE')
    })
    await waitFor(() => {
      expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'DE' })
    }, WAITING)
    await settle(50)

    expect(asked['cantons']!.filter((request) => request.kind === 'labels')).toHaveLength(1)
  })
})
