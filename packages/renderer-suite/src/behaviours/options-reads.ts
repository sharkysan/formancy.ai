import { screen, waitFor, within } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { OptionsRequest, OptionsSources } from '../host-services.js'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/**
 * `optionsReads` — a list from a source told the answers it depends on (0252).
 *
 * Two renderers agreeing is the claim, and the way it stops being true is one of them quietly not
 * passing the answers, or passing last keystroke's. What they share is `optionsAnswers` in
 * `@formancy/spec`, which the server reads too; these cases hold a renderer to asking with it, and
 * asking again exactly when what it says changes.
 */
export function describeOptionsReads(renderer: PageRenderer): void {
  const { enter, settle, show } = pageOf(renderer)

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

  async function mount(sources: OptionsSources, initialValue: Record<string, unknown> = {}): Promise<FormEngine> {
    const engine = createFormEngine({ schema: SCHEMA, initialValue })
    await show(engine, { optionsSources: sources })
    return engine
  }

  const searches = (requests: readonly OptionsRequest[]): OptionsRequest[] => requests.filter((request) => request.kind === 'search')

  const pause = (ms = 0): Promise<void> =>
    settle(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, ms)
        }),
    )

  describe('a sourced field that reads other answers', () => {
    test('tells its source the answers it reads, keyed as the document writes them', async () => {
      // Without them a source has nothing to narrow by, and every canton of every country is
      // offered. The unanswered region is left out rather than sent as nothing.
      const { sources, asked } = recording()
      await mount(sources, { country: 'CH' })

      await waitFor(() => {
        expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'CH' })
      }, WAITING)
    })

    test('tells a source that reads nothing an empty object, never nothing at all', async () => {
      // Every request carries `answers`, so a source written for one field reads it without
      // asking whether it is there.
      const { sources, asked } = recording()
      await mount(sources, { country: 'CH' })

      await waitFor(() => {
        expect(searches(asked['anything']!).at(-1)?.answers).toEqual({})
      }, WAITING)
    })

    test('reads a field of its own row, in that row', async () => {
      // Row 1's rooms are narrowed by row 1's building. Reading the first row's, or the same
      // answer for every row, would offer the rooms of another building.
      const { sources, asked } = recording()
      await mount(sources, { country: 'CH', sites: [{ building: 'B1' }, { building: 'B2' }] })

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
      const engine = await mount(sources, { country: 'CH' })
      await waitFor(() => {
        expect(searches(asked['cantons']!)).toHaveLength(1)
      }, WAITING)

      await settle(() => engine.setValue(['country'], 'DE'))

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
      const engine = await mount(sources, { country: 'CH' })
      await waitFor(() => {
        expect(searches(asked['cantons']!)).toHaveLength(1)
      }, WAITING)

      await settle(async () => {
        engine.touch(['country'])
        await settle(() => engine.setValue(['country'], 'CH'))
        await settle(() => engine.setValue(['note'], 'Leave it at the door.'))
      })
      await pause(50)

      expect(searches(asked['cantons']!)).toHaveLength(1)
    })

    test('names a stored answer once, with the answers as they are, and not again when one changes', async () => {
      // A stored value is named the same whatever the list is narrowed by, so a name asked again
      // on every change would be a request whose answer is already on screen. The country is
      // written with the canton, as a host restoring both writes them: written alone, it clears the
      // canton (0253), and a value nobody holds any more is named by nobody, so the case would pass
      // whether or not a change of the answers asked for its name.
      const { sources, asked } = recording()
      const engine = await mount(sources, { country: 'CH', canton: 'ZH' })
      await waitFor(() => {
        expect(asked['cantons']!.filter((request) => request.kind === 'labels').map((request) => request.answers)).toEqual([{ country: 'CH' }])
      }, WAITING)

      await settle(() => engine.setValue([], { country: 'DE', canton: 'ZH' }))
      await waitFor(() => {
        expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'DE' })
      }, WAITING)
      await pause(50)

      expect(asked['cantons']!.filter((request) => request.kind === 'labels')).toHaveLength(1)
    })

    test('empties the answer chosen when a person changes an answer its list reads, and asks with the new one', async () => {
      // Zürich, chosen under Switzerland, stayed the canton under Germany: the control showed it
      // among Germany's cantons, and the person heard at submission, where a source reading the
      // answers refused it (0252). The engine clears it now (0253); this holds the control to
      // showing nothing chosen, rather than the option it last drew, and the search to asking for
      // the new country's list.
      const asked: OptionsRequest[] = []
      const sources: OptionsSources = {
        ...recording().sources,
        cantons: {
          debounceMs: 0,
          resolve: (request: OptionsRequest) => {
            asked.push(request)
            if (request.kind === 'labels') return Promise.resolve([])
            const cantons = { CH: [{ value: 'ZH', label: 'Zürich' }], DE: [{ value: 'BY', label: 'Bavaria' }] }
            return Promise.resolve(cantons[request.answers['country'] as 'CH' | 'DE'] ?? [])
          },
        },
      }
      const engine = await mount(sources)
      const country = screen.getByRole('combobox', { name: 'Country' })
      const canton = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Canton' })

      await enter(country, 'CH')
      await waitFor(() => {
        expect(within(canton).queryByRole('option', { name: 'Zürich' })).not.toBeNull()
      }, WAITING)
      await enter(canton, 'ZH')
      expect(canton.value).toBe('ZH')

      await enter(country, 'DE')

      await waitFor(() => {
        expect(within(canton).queryByRole('option', { name: 'Bavaria' })).not.toBeNull()
      }, WAITING)
      expect(canton.value).toBe('')
      expect(engine.value()).toEqual({ country: 'DE' })
      expect(searches(asked).at(-1)?.answers).toEqual({ country: 'DE' })
    })
  })

  describe('a sourced field in a row that moves or goes', () => {
    /** The last search each field asked, by its path: what each row's list is narrowed by now. */
    const latest = (requests: readonly OptionsRequest[]): Record<string, unknown> =>
      Object.fromEntries(searches(requests).map((request) => [request.path, request.answers]))

    test('tells a row moved its new row’s answers, and asks with them when they change', async () => {
      // After a move each row's list is narrowed by its own row's building, and a change to it asks
      // again. A control kept across the move with the answers of the path it was mounted at reads
      // the building of the row it came from — the rooms of another building — and asks nothing when
      // its own changes. A row's controls are keyed by their position and remount today; this fails
      // if they are kept instead, keyed by field, and the hook stops following its new path.
      const { sources, asked } = recording()
      const engine = await mount(sources, { country: 'CH', sites: [{ building: 'B1' }, { building: 'B2' }] })
      await waitFor(() => {
        expect(Object.keys(latest(asked['rooms']!)).sort()).toEqual(['sites[0].room', 'sites[1].room'])
      }, WAITING)

      await settle(() => engine.moveRow(['sites'], 0, 1))
      await waitFor(() => {
        expect(latest(asked['rooms']!)).toEqual({
          'sites[0].room': { 'sites[].building': 'B2', country: 'CH' },
          'sites[1].room': { 'sites[].building': 'B1', country: 'CH' },
        })
      }, WAITING)

      await settle(() => engine.setValue(['sites', 1, 'building'], 'B9'))
      await waitFor(() => {
        expect(latest(asked['rooms']!)['sites[1].room']).toEqual({ 'sites[].building': 'B9', country: 'CH' })
      }, WAITING)
    })

    test('tells the row after a removed one its new row’s answers', async () => {
      // Row 1 becomes row 0. Bound to the wire it had, its room would read `sites[1].building`,
      // which no longer exists, and offer the rooms of no building at all.
      const { sources, asked } = recording()
      const engine = await mount(sources, { country: 'CH', sites: [{ building: 'B1' }, { building: 'B2' }] })
      await waitFor(() => {
        expect(Object.keys(latest(asked['rooms']!)).sort()).toEqual(['sites[0].room', 'sites[1].room'])
      }, WAITING)

      await settle(() => {
        engine.removeRow(['sites'], 0)
      })
      await waitFor(() => {
        expect(searches(asked['rooms']!).at(-1)).toMatchObject({ path: 'sites[0].room', answers: { 'sites[].building': 'B2', country: 'CH' } })
      }, WAITING)

      await settle(() => engine.setValue(['sites', 0, 'building'], 'B7'))
      await waitFor(() => {
        expect(searches(asked['rooms']!).at(-1)).toMatchObject({ path: 'sites[0].room', answers: { 'sites[].building': 'B7', country: 'CH' } })
      }, WAITING)
    })

    test('tells a row of a datagrid moved its new row’s answers, and asks with them when they change', async () => {
      // A datagrid draws a row's fields in cells, by another template from the plain rows': the
      // same failure there would pass every case above.
      const { sources, asked } = recording()
      const grid = structuredClone(SCHEMA)
      const sites = grid.model.fields.find((field) => field.key === 'sites')!
      ;(sites as { widget?: string }).widget = 'datagrid'
      const engine = createFormEngine({ schema: grid, initialValue: { country: 'CH', sites: [{ building: 'B1' }, { building: 'B2' }] } })
      await show(engine, { optionsSources: sources })
      expect(document.querySelector('[data-formancy-part="datagrid"]')).not.toBeNull()
      await waitFor(() => {
        expect(Object.keys(latest(asked['rooms']!)).sort()).toEqual(['sites[0].room', 'sites[1].room'])
      }, WAITING)

      await settle(() => engine.moveRow(['sites'], 0, 1))
      await waitFor(() => {
        expect(latest(asked['rooms']!)).toEqual({
          'sites[0].room': { 'sites[].building': 'B2', country: 'CH' },
          'sites[1].room': { 'sites[].building': 'B1', country: 'CH' },
        })
      }, WAITING)

      await settle(() => engine.setValue(['sites', 0, 'building'], 'B8'))
      await waitFor(() => {
        expect(latest(asked['rooms']!)['sites[0].room']).toEqual({ 'sites[].building': 'B8', country: 'CH' })
      }, WAITING)
    })

    test('asks again when the group holding a read field is written whole', async () => {
      // A host restoring an address writes `address` as one object. A binding woken only by a write
      // to `address.region` itself would miss it, and the cantons stay narrowed by the region before.
      const { sources, asked } = recording()
      const engine = await mount(sources, { country: 'CH' })
      await waitFor(() => {
        expect(searches(asked['cantons']!)).toHaveLength(1)
      }, WAITING)

      await settle(() => engine.setValue(['address'], { region: 'Alps' }))
      await waitFor(() => {
        expect(searches(asked['cantons']!).at(-1)?.answers).toEqual({ country: 'CH', 'address.region': 'Alps' })
      }, WAITING)
    })
  })

  describe('the rows on screen when an answer changes', () => {
    test('are none of those asked for with the old answers, before the new search answers', async () => {
      // Until the new country's list arrived, the old country's cantons stayed in the list, and a
      // person could choose Zürich under Germany from rows nobody would offer them any more. A
      // change of the query keeps the rows through its search: they are still the answer to what
      // the list is narrowed by.
      const asked: OptionsRequest[] = []
      const sources: OptionsSources = {
        ...recording().sources,
        cantons: {
          debounceMs: 0,
          resolve: (request: OptionsRequest) => {
            asked.push(request)
            if (request.kind === 'labels') return Promise.resolve([])
            // Germany's never answers, so whatever is on screen after the change is what was there.
            return request.answers['country'] === 'CH' ? Promise.resolve([{ value: 'ZH', label: 'Zürich' }]) : new Promise<never>(() => undefined)
          },
        },
      }
      const engine = await mount(sources, { country: 'CH' })
      const canton = screen.getByRole('combobox', { name: 'Canton' })
      await waitFor(() => {
        expect(within(canton).queryByRole('option', { name: 'Zürich' })).not.toBeNull()
      }, WAITING)

      await settle(() => engine.setValue(['country'], 'DE'))
      expect(within(canton).queryByRole('option', { name: 'Zürich' })).toBeNull()

      await waitFor(() => {
        expect(searches(asked).at(-1)?.answers).toEqual({ country: 'DE' })
      }, WAITING)
      expect(within(canton).queryByRole('option', { name: 'Zürich' })).toBeNull()
    })
  })
}
