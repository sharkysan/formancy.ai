import { screen, waitFor } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import type { OptionsRequest } from '../host-services.js'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, passing } from './page.js'
import { CANTONS, WAITING, answering, canton, cappedAtFive, down, drawSourced } from './sourced.js'
import type { SourcedField } from './sourced.js'

/**
 * `optionsSource` — a select whose answers come from the deployment.
 *
 * The document names a list; the deployment says what that name means; nothing in
 * formancy ever makes a request of its own. A URL in a form document would be a
 * deployment detail in a portable format — unfixable once a version is published,
 * pointing at the wrong system the moment a form is copied between environments,
 * and an SSRF surface on an instance that sits inside a private network.
 *
 * The third instance of the inversion the uploader and the scanner already are, with
 * one deliberate difference: a MAP rather than one resolver, because the control has
 * to know *synchronously* whether a name resolves. Absence here is the file field's
 * branch and not the scanner's — a text field with no scanner still collects by
 * typing, and a select whose options come only from a source collects nothing.
 *
 * What it says of the rows it does not show is in `options-status.ts`, and what it does once a rule
 * disables it in `options-disabled.ts`.
 */
export function describeOptionsSource(renderer: PageRenderer): void {
  const page = pageOf(renderer)
  const { enter, settle } = page
  const mount = (field?: SourcedField) => drawSourced(page, field)

  describe('a select whose options come from a source', () => {
    test('says so instead of rendering an empty chooser when the deployment has none', async () => {
      // The whole field, not a missing affordance. A select with no options collects
      // nothing, so this is the file field's message and not the scanner's silence.
      await mount()

      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.getByText(/answers come from "cantons"/)).toBeDefined()
    })

    test('offers what the source returned', async () => {
      const { sources } = answering()
      await mount({ sources })

      await waitFor(() => {
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['', 'Zürich', 'Bern', 'Vaud'])
      }, WAITING)
    })

    test('asks in the locale the engine resolves text in, not the document default', async () => {
      // The request carries the locale because a remote label is a plain string: a
      // `{$t}` reference arriving at runtime is checked by nothing, resolves to
      // undefined and shows an opaque identifier. So the source answers in the right
      // language instead.
      const { sources, asked } = answering()
      await mount({ sources, locale: 'fr' })

      await waitFor(() => {
        expect(asked[0]?.locale).toBe('fr')
      }, WAITING)
      expect(asked[0]?.source).toBe('cantons')
    })

    test('stores the option value, exactly as a listed option would', async () => {
      const { sources } = answering()
      const engine = await mount({ sources })

      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(4)
      }, WAITING)
      await enter(screen.getByRole('combobox', { name: 'Canton' }), 'BE')

      expect(engine.value()).toEqual({ canton: 'BE' })
    })

    test('refuses the whole list when one row is unusable, rather than showing part of it', async () => {
      // A partial list silently lacks the row somebody came for, and they cannot tell
      // that from a source that does not have it.
      const { sources } = answering([{ value: 'ZH', label: 'Zürich' }, { value: 'BE' }] as never)
      await mount({ sources })

      await waitFor(() => {
        expect(screen.getByText(/could not be loaded/)).toBeDefined()
      }, WAITING)
      // Only the empty option: nothing from a list that could not be trusted.
      expect(screen.getAllByRole('option')).toHaveLength(1)
    })

    test('a source that rejects is reported in the status region, never as an error', async () => {
      // A source being down is not a wrong answer. The error region is the control's
      // describedby target and carries the engine's verdict — the same line the scanner
      // draws for a refused camera.
      await mount({ sources: down })

      await waitFor(() => {
        expect(screen.getByText(/The options could not be loaded/)).toBeDefined()
      }, WAITING)
      const field = screen.getByRole('combobox', { name: 'Canton' }).closest('[data-formancy-part="field"]')
      expect(field?.querySelector('[data-formancy-part="error"]')).toBeNull()
    })

    test('a source that throws instead of answering is reported as one that failed', async () => {
      // A `resolve` that is not `async` can throw before it returns a promise: a bug in a host's
      // source, or one writing into the answers it is told, which are frozen (0252). Thrown out of
      // the debounce timer, nothing caught it: the field said it was searching for as long as the
      // form was open, and the error reached the page uncaught.
      await mount({
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: () => {
              throw new Error('down')
            },
          },
        },
      })

      await waitFor(() => {
        expect(screen.getByText(/The options could not be loaded/)).toBeDefined()
      }, WAITING)
    })

    test('a source that throws when asked for names leaves the form and the stored answer standing', async () => {
      // Thrown where a renderer asks for names, the error can take the form with it: React unmounts
      // a tree an effect throws in, and a resumed draft whose source threw once lost the whole form,
      // where a name that does not arrive is only a raw value shown.
      const asked: OptionsRequest[] = []
      await mount({
        initialValue: { canton: 'VD' },
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: (request) => {
              asked.push(request)
              if (request.kind === 'labels') throw new Error('down')
              return Promise.resolve([])
            },
          },
        },
      })

      await waitFor(() => {
        expect(asked.some((request) => request.kind === 'labels')).toBe(true)
      }, WAITING)
      await settle(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Canton' }).value).toBe('VD')
    })

    test('names an answer the form already holds, so a resumed draft is not blank', async () => {
      // With no document options there is no list on mount, so a resumed draft, a wizard
      // page change or a datagrid row move — which remounts every control in the row by
      // design — would render an empty box over a stored answer.
      const { sources, asked } = answering()
      await mount({ sources, initialValue: { canton: 'VD' } })

      await waitFor(() => {
        expect(asked.some((request) => request.kind === 'labels')).toBe(true)
      }, WAITING)
      expect(asked.find((request) => request.kind === 'labels')?.values).toEqual(['VD'])
    })

    test('still offers the stored answer while a source has not answered', async () => {
      // Before anything arrives the control shows the raw value rather than nothing —
      // the same fallback an authored option with a missing label already gets.
      await mount({
        sources: { cantons: { debounceMs: 10_000, resolve: () => new Promise(() => undefined) } },
        initialValue: { canton: 'VD' },
      })

      expect(screen.getAllByRole('option').map((option) => option.textContent)).toContain('VD')
    })
  })

  describe('a typeahead whose options come from a source', () => {
    test('asks the source what was typed, rather than filtering locally', async () => {
      // A source is the authority on what matches: it was handed the query, and
      // re-folding its rows would drop ones it matched on data the person cannot see.
      const { sources, asked } = answering()
      await mount({ widget: 'typeahead', sources })

      await enter(screen.getByRole('combobox', { name: 'Canton' }), 'ber')

      await waitFor(() => {
        expect(asked.some((request) => request.query === 'ber')).toBe(true)
      }, WAITING)
      // Everything the source returned is shown, including rows a local fold would
      // have dropped.
      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(3)
      }, WAITING)
    })

    test('marks itself busy and never disables the box somebody is typing in', async () => {
      // Disabling the element somebody just typed into blurs it, and the browser then
      // resets focus to the document body — the reason the scanner's button stays
      // enabled while a scan is in flight too.
      await mount({
        widget: 'typeahead',
        sources: { cantons: { debounceMs: 0, resolve: () => new Promise(() => undefined) } },
      })

      const box = screen.getByRole('combobox', { name: 'Canton' })
      await enter(box, 'z')

      await waitFor(() => {
        expect(box.getAttribute('aria-busy')).toBe('true')
      }, WAITING)
      expect(box).toHaveProperty('disabled', false)
    })

    test('says how many rows were left out, so a cut list is not mistaken for the whole one', async () => {
      await mount({ widget: 'typeahead', sources: cappedAtFive().sources })

      await enter(screen.getByRole('combobox', { name: 'Canton' }), 'r')

      await waitFor(() => {
        expect(screen.getByText(/Showing the first 5 of 12/)).toBeDefined()
      }, WAITING)
    })

    test('asks nothing at all below the length a source set', async () => {
      const { sources, asked } = answering(CANTONS, { minQueryLength: 3 })
      await mount({ widget: 'typeahead', sources })

      await enter(screen.getByRole('combobox', { name: 'Canton' }), 'be')

      await waitFor(() => {
        expect(screen.getByText(/Type at least 3 characters/)).toBeDefined()
      }, WAITING)
      expect(asked.filter((request) => request.kind === 'search')).toHaveLength(0)
    })

    test('supersedes a request rather than letting an old answer land', async () => {
      // Aborted rather than ignored: a request nobody wants any more is one a host
      // should be able to cancel, and the signal is the only way to tell it so.
      const aborted: string[] = []
      const started: string[] = []
      await mount({
        widget: 'typeahead',
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: (request) =>
              new Promise((resolve) => {
                started.push(request.query)
                request.signal.addEventListener('abort', () => aborted.push(request.query))
                // Never settles on its own: the only way out is the abort.
                void resolve
              }),
          },
        },
      })

      const box = screen.getByRole('combobox', { name: 'Canton' })
      await enter(box, 'z')
      // Wait for the first request to actually be SENT. Typing twice quickly is the
      // debounce's job and leaves nothing to abort — which is correct, and not what
      // this case is about.
      await waitFor(() => {
        // After the empty one, which the control asks for as it is drawn.
        expect(started.at(-1)).toBe('z')
      }, WAITING)

      await enter(box, 'zu')
      // By what it asked: the empty question the control starts with is taken back as well, before this one.
      await waitFor(() => {
        expect(aborted).toContain('z')
      }, WAITING)
    })
  })

  describe('a typeahead over a source, showing the answer it holds', () => {
    test('shows the name of the stored answer in the box, not an empty one', async () => {
      // The stored value was looked for among the DOCUMENT's options, and a field with a source has
      // none, as the format forbids both: the box stood empty over an answer the form was holding.
      await mount({ widget: 'typeahead', sources: answering().sources, initialValue: { canton: 'VD' } })

      await waitFor(() => {
        expect(canton().value).toBe('Vaud')
      }, WAITING)
    })
  })

  describe('asking for a name at most once', () => {
    test('does not ask again when the answer does not contain the stored value', async () => {
      // The loop this prevents, and it is unbounded. A resumed form holds a value the
      // source no longer offers — or a host implements only `kind: 'search'` and answers
      // `[]` to a labels request. The guard is "do we already know this name?", which
      // stays false; the answer still replaced the map with a new one; a new map is a new
      // dependency identity; the effect re-runs and asks again.
      //
      // Each turn waits for a round trip, so no framework reports a loop — the control just
      // streams requests at the source's answer rate for as long as the form is open. Nothing
      // in the earlier tests could see it: they all used a source that DID know the value.
      const labelRequests: string[][] = []
      await mount({
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: (request) => {
              if (request.kind === 'labels') labelRequests.push([...request.values])
              // Knows nothing about this value, which is a legitimate answer.
              return Promise.resolve([])
            },
          },
        },
        initialValue: { canton: 'XX' },
      })

      await waitFor(() => {
        expect(labelRequests.length).toBeGreaterThan(0)
      }, WAITING)

      // Long enough for several more round trips, if it were going to make them.
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(labelRequests).toEqual([['XX']])
    })

    test('asks once more when the stored value changes, which is a different question', async () => {
      const labelRequests: string[][] = []
      const engine = await mount({
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: (request) => {
              if (request.kind === 'labels') labelRequests.push([...request.values])
              return Promise.resolve([])
            },
          },
        },
        initialValue: { canton: 'XX' },
      })

      await waitFor(() => {
        expect(labelRequests).toEqual([['XX']])
      }, WAITING)

      await settle(() => engine.setValue(['canton'], 'YY'))

      await waitFor(() => {
        expect(labelRequests).toEqual([['XX'], ['YY']])
      }, WAITING)
    })
  })

  describe('a typeahead whose source the deployment does not have', () => {
    test('says so, rather than offering a combobox that can never answer', async () => {
      // The branch order this fixes, found by review: the widget was dispatched BEFORE
      // the unavailable check, so the message was unreachable for the very widget the
      // feature was built for. What a person got instead was a working-looking combobox
      // that returned nothing and announced "No options match" — which says the list has
      // no such row, when the truth is there is no list.
      await mount({ widget: 'typeahead' })

      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.getByText(/answers come from "cantons"/)).toBeDefined()
    })

    test('and a typeahead WITH its source still renders the combobox', async () => {
      // The guard on the guard: a check that fired unconditionally would take the
      // control away from every sourced typeahead in the world.
      const { sources } = answering()
      await mount({ widget: 'typeahead', sources })

      expect(screen.getByRole('combobox', { name: 'Canton' })).toBeDefined()
    })
  })

  describe('what a resolver is told', () => {
    test('asks for one search a query, however many parts of the control read its source', async () => {
      // A select with `widget: "typeahead"` hands over to another control, and where both read the
      // source, both asked: the same document cost twice as many requests, and one set of answers
      // was read by nobody.
      const { sources, asked } = answering()
      await mount({ widget: 'typeahead', sources })

      await enter(canton(), 'be')
      await waitFor(() => {
        expect(asked.some((request) => request.query === 'be')).toBe(true)
      }, WAITING)
      await settle(() => passing(20))

      expect(asked.filter((request) => request.query === 'be')).toHaveLength(1)
    })

    test('sends the field’s DATA PATH, which is what the contract promises', async () => {
      // `OptionsRequest.path` is documented as "the field's data path, e.g. `canton` or
      // `people[1].canton`", and each renderer sent `def.key`. A resolver could
      // not tell two same-named sourced fields apart, and never saw which row of a
      // repeater it was answering for — so a host metering or logging per field was
      // metering the wrong thing.
      const { sources, asked } = answering()
      await mount({ sources })

      await waitFor(() => {
        expect(asked.length).toBeGreaterThan(0)
      }, WAITING)
      expect(asked[0]?.path).toBe('canton')
    })

    test('backspacing under the minimum does not report the source as broken', async () => {
      // The state machine bug this fixes: the generation was bumped only on the path
      // that SENDS a request, so deleting characters back under the minimum aborted
      // whatever was in flight while leaving the generation unchanged — and the abort
      // arrived at a handler that still believed it was current. Backspacing announced
      // "The options could not be loaded" for a source that was working perfectly, and
      // left the box marked busy with nothing in flight.
      const { sources } = answering(CANTONS, { minQueryLength: 3 })
      await mount({ widget: 'typeahead', sources })

      const box = screen.getByRole('combobox', { name: 'Canton' })
      await enter(box, 'ber')
      await waitFor(() => {
        expect(screen.queryByText(/Type at least 3/)).toBeNull()
      }, WAITING)

      await enter(box, 'be')

      await waitFor(() => {
        expect(screen.getByText(/Type at least 3 characters/)).toBeDefined()
      }, WAITING)
      expect(screen.queryByText(/could not be loaded/)).toBeNull()
      expect(box.getAttribute('aria-busy')).toBeNull()
    })
  })
}
