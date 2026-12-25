import { fireEvent, screen, waitFor } from '@testing-library/dom'
import axe from 'axe-core'
import { describe, expect, test } from 'vitest'
import { ACCESSIBILITY_EXCLUSIONS, ACCESSIBILITY_TAGS, ACCESSIBILITY_UNMEASURABLE_IN_JSDOM } from '@formancy/conformance'
import type { OptionsRequest } from '../host-services.js'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, passing } from './page.js'
import { CANTONS, MANY, WAITING, answering, by, canton, cappedAtFive, down, drawSourced, paging, region, say } from './sourced.js'
import type { SourcedField } from './sourced.js'

/**
 * What a sourced control says about the rows it does not show, and when
 * ([0177](../../../../docs/decisions/0177-a-source-may-say-its-list-goes-on.md)).
 *
 * A source backed by a database pages: it reads `limit + 1` rows to know there are more,
 * and does not count them. Handed only rows, it either looked complete or claimed a total
 * of `limit + 1`. The sentence itself is decided once, by `optionsStatus` in
 * `@formancy/core/words`; these cases hold a renderer to feeding it what it decides
 * from, at the moments a person can act on it.
 *
 * Here and not in a fixture, because the conformance driver cannot supply a source.
 */
export function describeOptionsStatus(renderer: PageRenderer): void {
  const page = pageOf(renderer)
  const { clear, enter, settle } = page
  const mount = (field?: SourcedField) => drawSourced(page, field)

  describe('a typeahead over a source that pages', () => {
    test('says there are more, with how many it shows and no total', async () => {
      // The defect: a page could not say "more", so a paging source either looked complete
      // or returned one row extra and was announced as "the first 5 of 6" — a total nobody
      // counted. Read as a page, it says what it knows and no number it does not.
      const { sources, asked } = paging()
      await mount({ widget: 'typeahead', sources })

      await enter(screen.getByRole('combobox', { name: 'Canton' }), 'r')

      await waitFor(() => {
        expect(region().textContent).toBe(say('options.more', { count: 5 }))
      }, WAITING)
      expect(region().textContent).not.toMatch(/\bof\b|6|12/)
      expect(screen.getAllByRole('option')).toHaveLength(5)
      // Asked at the size the control shows, which is what the source pages by.
      expect(asked.find((request) => request.query === 'r')?.limit).toBe(5)
    })

    test('says what its list leaves out only while the list is open', async () => {
      // A status under the field at rest: the cut list's sentence stayed after a choice and
      // after Escape, where nobody is looking at a list and nobody can act on it.
      const { sources, asked } = cappedAtFive()
      await mount({ widget: 'typeahead', sources })
      const box = screen.getByRole('combobox', { name: 'Canton' })
      const capped = say('options.capped', { shown: 5, total: 12 })

      // It asks before anybody opens it, and says nothing of what came: a form opened on a saved record said "keep typing
      // to narrow" under every long lookup nobody was using.
      await waitFor(() => {
        expect(asked.some((request) => request.kind === 'search')).toBe(true)
        expect(box.getAttribute('aria-busy')).toBeNull()
      }, WAITING)
      expect(region().textContent).toBe('')

      await settle(() => fireEvent.click(box))
      await waitFor(() => {
        expect(region().textContent).toBe(capped)
      }, WAITING)

      await settle(() => fireEvent.click(screen.getByRole('option', { name: 'Row 2' })))
      expect(region().textContent).toBe('')
      await settle(() => passing(0))
      expect(region().textContent).toBe('')

      // Opening it again says it again: that is when it is news.
      await settle(() => fireEvent.keyDown(box, { key: 'ArrowDown' }))
      expect(region().textContent).toBe(capped)

      await settle(() => fireEvent.keyDown(box, { key: 'Escape' }))
      expect(region().textContent).toBe('')

      await settle(() => fireEvent.click(box))
      expect(region().textContent).toBe(capped)
    })

    test('a search that settles on what is already said writes nothing to the region', async () => {
      // The repetition the issue measured: every debounced search took the region through
      // "Searching…" and back to the same sentence, so a screen reader heard the cut list
      // announced again after every keystroke. Held while the next search is in flight, the
      // sentence that still describes the rows on screen is never taken away, and an answer
      // that leaves it standing changes nothing anybody hears.
      const pending: Array<{ query: string; settle: () => void }> = []
      await mount({
        widget: 'typeahead',
        sources: {
          cantons: {
            debounceMs: 0,
            maxRows: 5,
            resolve: (request) =>
              new Promise((resolve) => {
                pending.push({ query: request.query, settle: () => resolve(MANY) })
              }),
          },
        },
      })
      const box = screen.getByRole('combobox', { name: 'Canton' })
      const capped = say('options.capped', { shown: 5, total: 12 })

      await enter(box, 'r')
      await waitFor(() => {
        expect(pending.some((request) => request.query === 'r')).toBe(true)
      }, WAITING)
      await settle(() => {
        for (const request of pending) request.settle()
      })
      await waitFor(() => {
        expect(region().textContent).toBe(capped)
      }, WAITING)

      const changes: MutationRecord[] = []
      const observer = new MutationObserver((records) => changes.push(...records))
      observer.observe(region(), { childList: true, characterData: true, subtree: true })

      await enter(box, 'ro')
      // The search really is in flight, so the silence below is a held sentence and not a
      // search that never ran.
      await waitFor(() => {
        expect(box.getAttribute('aria-busy')).toBe('true')
      }, WAITING)
      await settle(() => {
        pending.find((request) => request.query === 'ro')!.settle()
      })
      await waitFor(() => {
        expect(box.getAttribute('aria-busy')).toBeNull()
      }, WAITING)
      changes.push(...observer.takeRecords())
      observer.disconnect()

      expect(changes).toHaveLength(0)
      expect(region().textContent).toBe(capped)
    })

    test('says what was withheld when nothing else is left out, and that there are more over it', async () => {
      // A source that cannot hand a row over withholds and counts it rather than dropping it
      // silently. While more rows match, that count covers only this page — a lower bound —
      // so "more" is said and the number is not.
      const { sources } = by((request) => ({ options: CANTONS, more: request.query === 'b', withheld: 2 }))
      await mount({ widget: 'typeahead', sources })
      const box = screen.getByRole('combobox', { name: 'Canton' })

      await enter(box, 'a')
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.withheld', { count: 2 }))
      }, WAITING)

      await enter(box, 'b')
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.more', { count: 3 }))
      }, WAITING)
    })

    test('a page with a key it does not know is a failure, not a list', async () => {
      // A misspelt `moer: true`, or a `total` read as nothing, would show a cut list as the
      // whole one. Refused whole, it is a source that failed, which the field says.
      const { sources } = by((request) => ({ options: CANTONS, more: false, ...(request.query === 'z' ? { total: 40 } : {}) }))
      await mount({ widget: 'typeahead', sources })

      await enter(canton(), 'z')

      await waitFor(() => {
        expect(region().textContent).toBe(say('options.failed'))
      }, WAITING)
      expect(screen.queryAllByRole('option', { hidden: true })).toHaveLength(0)

      // The same page without the key is a list, so what was refused is the key and not every page.
      await enter(canton(), 'zu')
      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(3)
      }, WAITING)
      expect(region().textContent).toBe('')
    })

    /**
     * A sentence is held through a search only while it describes the rows on screen. Each
     * of the three ways those rows go — a failure, an answer refused whole, a query under
     * the minimum — empties the list, and a sentence kept past it said "the first 5 of 12"
     * over a list with nothing in it.
     */
    async function searchAfter(between: string, answer?: () => Promise<never>): Promise<void> {
      await mount({
        widget: 'typeahead',
        sources: {
          cantons: {
            debounceMs: 0,
            maxRows: 5,
            minQueryLength: 2,
            resolve: (request) => {
              if (request.query === 'ab') return Promise.resolve(MANY)
              if (request.query === between && answer !== undefined) return answer()
              return new Promise(() => undefined)
            },
          },
        },
      })
      const box = screen.getByRole('combobox', { name: 'Canton' })

      await enter(box, 'ab')
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.capped', { shown: 5, total: 12 }))
      }, WAITING)
      await enter(box, between)
      await waitFor(() => {
        expect(region().textContent).toBe(answer === undefined ? say('options.tooShort', { count: 2 }) : say('options.failed'))
      }, WAITING)

      await enter(box, 'abz')
      await waitFor(() => {
        expect(box.getAttribute('aria-busy')).toBe('true')
      }, WAITING)
      expect(region().textContent).toBe(say('options.searching'))
    }

    test('a search after a failure says it is searching, not what the failed list left out', async () => {
      await searchAfter('abc', () => Promise.reject(new Error('down')))
    })

    test('a search after an answer refused whole says it is searching, not what the refused list left out', async () => {
      await searchAfter('abc', () => Promise.resolve({ options: CANTONS, more: 'yes' } as never))
    })

    test('a search after dropping under the minimum says it is searching, not what the emptied list left out', async () => {
      await searchAfter('a')
    })
  })

  describe('a plain select over a source, which nobody can type into', () => {
    test('asks nothing more when an answer is chosen or the field is left', async () => {
      // A select asks once, for the empty query. Moving to it asks again only after a
      // failure, so choosing an answer and leaving the field — each a change to the field's
      // state — must not send the same unchanged question to the source again.
      const { sources, asked } = answering()
      await mount({ sources })
      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(4)
      }, WAITING)

      const select = screen.getByRole('combobox', { name: 'Canton' })
      await enter(select, 'BE')
      await settle(() => select.focus())
      await settle(() => select.blur())
      await settle(() => passing(20))

      expect(asked.filter((request) => request.kind === 'search')).toHaveLength(1)
    })

    test('says how many it shows in words of its own, and never asks anybody to keep typing', async () => {
      // "Keep typing to narrow" under a control nobody can type into, past its cap, and the
      // same borrowed sentence over a page that goes on.
      const { sources } = cappedAtFive()
      await mount({ sources })
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.cappedListed', { count: 5, total: 12 }))
      }, WAITING)
      expect(region().textContent).not.toBe(say('options.capped', { shown: 5, total: 12 }))
      clear()

      await mount({ sources: paging().sources })
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.moreListed', { count: 5 }))
      }, WAITING)
      expect(region().textContent).not.toBe(say('options.more', { count: 5 }))
    })

    test('over a source that answers only a search, says so and asks nothing', async () => {
      // A select's query is always empty, so "type at least 2 characters" asked for what
      // the control cannot take, over a source that will never be asked.
      const { sources, asked } = by(() => CANTONS, { minQueryLength: 2 })
      await mount({ sources })

      await settle(() => passing(20))

      expect(region().textContent).toBe(say('options.searchOnly'))
      expect(asked.filter((request) => request.kind === 'search')).toEqual([])
    })

    test('whose source failed says so in its own words, and asks again when the person moves to it', async () => {
      // The select that could never try again: its sentence said "Type to try again" under a
      // control nobody can type into, and its query never changes, so nothing ever re-asked.
      // Focus comes before every way of opening a native select, by pointer or by keyboard.
      const searches: OptionsRequest[] = []
      await mount({
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: (request) => {
              if (request.kind === 'search') searches.push(request)
              return searches.length === 1 ? Promise.reject(new Error('down')) : Promise.resolve(CANTONS)
            },
          },
        },
      })
      const select = screen.getByRole('combobox', { name: 'Canton' })

      await waitFor(() => {
        expect(region().textContent).toBe(say('options.failedListed'))
      }, WAITING)
      expect(searches).toHaveLength(1)

      await settle(() => select.focus())

      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(4)
      }, WAITING)
      expect(searches).toHaveLength(2)
      expect(region().textContent).toBe('')

      // Moving to it when nothing failed asks nothing: a select is not refetched on every visit.
      await settle(() => select.blur())
      await settle(() => select.focus())
      await settle(() => passing(20))
      expect(searches).toHaveLength(2)
    })
  })

  describe('an auditor over what a sourced control says', () => {
    /** The conformance suite's rule set, as `typeahead.ts` runs it. */
    async function violationsNow(): Promise<string[]> {
      const off = { ...ACCESSIBILITY_EXCLUSIONS, ...ACCESSIBILITY_UNMEASURABLE_IN_JSDOM }
      const results = await axe.run(document.body, {
        runOnly: { type: 'tag', values: [...ACCESSIBILITY_TAGS] },
        rules: Object.fromEntries(Object.keys(off).map((id) => [id, { enabled: false }])),
        resultTypes: ['violations'],
      })
      return results.violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.html ?? ''}`)
    }

    test('finds nothing under an open page that goes on, a failed select or a disabled lookup', async () => {
      // The states this change adds, which no conformance fixture reaches: its driver cannot
      // supply a source. Run here as the typeahead's own suite runs it on its three states.
      await mount({ widget: 'typeahead', sources: paging().sources })
      await enter(screen.getByRole('combobox', { name: 'Canton' }), 'r')
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.more', { count: 5 }))
      }, WAITING)
      expect(await violationsNow()).toEqual([])
      clear()

      await mount({ sources: down })
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.failedListed'))
      }, WAITING)
      expect(await violationsNow()).toEqual([])
      clear()

      await mount({
        widget: 'typeahead',
        sources: answering().sources,
        initialValue: { canton: 'VD' },
        logic: { rules: [{ target: 'canton', kind: 'disabled', cel: 'true' }] },
      })
      await waitFor(() => {
        expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Canton' }).value).toBe('Vaud')
      }, WAITING)
      expect(await violationsNow()).toEqual([])
    }, 20_000)
  })
}
