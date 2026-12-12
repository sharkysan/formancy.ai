import { provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render } from '@testing-library/angular'
import { afterEach, describe, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, provideFormancy, provideFormancyOptionsSources } from './index'
import type { OptionsRequest, OptionsSources } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * `optionsReads` in Angular — the React binding's cases, by name (0252).
 *
 * A near-copy rather than a shared helper, as the options-source suites are (0033). What both
 * share is `optionsAnswers` in `@formancy/spec`, which the server reads too; these cases hold
 * the binding to asking with it, and asking again exactly when what it says changes.
 */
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

async function mount(sources: OptionsSources, initialValue: Record<string, unknown> = {}): Promise<{ engine: FormEngine; settle: () => Promise<void> }> {
  const engine = createFormEngine({ schema: SCHEMA, initialValue })
  const view = await render(FormancyForm, {
    providers: [provideZonelessChangeDetection(), provideFormancy(engine), provideFormancyOptionsSources(sources)],
  })
  await view.fixture.whenStable()
  return { engine, settle: () => view.fixture.whenStable() }
}

const searches = (requests: readonly OptionsRequest[]): OptionsRequest[] => requests.filter((request) => request.kind === 'search')

/**
 * Poll until an assertion holds, flushing Angular between tries: zoneless, nothing re-renders
 * on its own when a promise settles, as `options-source.test.ts` says at length.
 */
async function until(settle: () => Promise<void>, assertion: () => void): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await settle()
    try {
      assertion()
      return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  await settle()
  assertion()
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

describe('a sourced field that reads other answers', () => {
  test('tells its source the answers it reads, keyed as the document writes them', async () => {
    // Without them a source has nothing to narrow by, and every canton of every country is
    // offered. The unanswered region is left out rather than sent as nothing.
    const { sources, asked } = recording()
    const { settle } = await mount(sources, { country: 'CH' })

    await until(settle, () => {
      expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'CH' })
    })
  })

  test('tells a source that reads nothing an empty object, never nothing at all', async () => {
    // Every request carries `answers`, so a source written for one field reads it without
    // asking whether it is there.
    const { sources, asked } = recording()
    const { settle } = await mount(sources, { country: 'CH' })

    await until(settle, () => {
      expect(searches(asked['anything']!).at(-1)?.answers).toEqual({})
    })
  })

  test('reads a field of its own row, in that row', async () => {
    // Row 1's rooms are narrowed by row 1's building. Reading the first row's, or the same
    // answer for every row, would offer the rooms of another building.
    const { sources, asked } = recording()
    const { settle } = await mount(sources, { country: 'CH', sites: [{ building: 'B1' }, { building: 'B2' }] })

    await until(settle, () => {
      const byPath = Object.fromEntries(searches(asked['rooms']!).map((request) => [request.path, request.answers]))
      expect(byPath).toEqual({
        'sites[0].room': { 'sites[].building': 'B1', country: 'CH' },
        'sites[1].room': { 'sites[].building': 'B2', country: 'CH' },
      })
    })
  })

  test('asks again when an answer changes, and aborts the search in flight', async () => {
    // A list narrowed by the old country must not land after the new one is asked for, and a
    // source honouring the signal stops reading for a question nobody is asking any more.
    const { sources, asked } = recording({ hold: true })
    const { engine, settle } = await mount(sources, { country: 'CH' })
    await until(settle, () => {
      expect(searches(asked['cantons']!)).toHaveLength(1)
    })

    engine.setValue(['country'], 'DE')

    await until(settle, () => {
      expect(searches(asked['cantons']!).map((request) => request.answers)).toEqual([{ country: 'CH' }, { country: 'DE' }])
    })
    expect(searches(asked['cantons']!)[0]!.signal.aborted).toBe(true)
    expect(searches(asked['cantons']!)[1]!.signal.aborted).toBe(false)
  })

  test('asks nothing again when a read field changes nothing it says', async () => {
    // Touching the country, or writing the value it already holds, gives the field a new
    // snapshot and the same answer: a search per blur elsewhere is a read from the source for a
    // list that cannot differ. A change to a field it does not read reaches it not at all.
    const { sources, asked } = recording()
    const { engine, settle } = await mount(sources, { country: 'CH' })
    await until(settle, () => {
      expect(searches(asked['cantons']!)).toHaveLength(1)
    })

    engine.touch(['country'])
    engine.setValue(['country'], 'CH')
    engine.setValue(['note'], 'Leave it at the door.')
    await settle()
    await pause(50)
    await settle()

    expect(searches(asked['cantons']!)).toHaveLength(1)
  })

  test('names a stored answer once, with the answers as they are, and not again when one changes', async () => {
    // A stored value is named the same whatever the list is narrowed by, so a name asked again
    // on every change would be a request whose answer is already on screen.
    const { sources, asked } = recording()
    const { engine, settle } = await mount(sources, { country: 'CH', canton: 'ZH' })
    await until(settle, () => {
      expect(asked['cantons']!.filter((request) => request.kind === 'labels').map((request) => request.answers)).toEqual([{ country: 'CH' }])
    })

    engine.setValue(['country'], 'DE')
    await until(settle, () => {
      expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'DE' })
    })
    await pause(50)
    await settle()

    expect(asked['cantons']!.filter((request) => request.kind === 'labels')).toHaveLength(1)
  })
})
