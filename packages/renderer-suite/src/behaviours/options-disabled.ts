import { fireEvent, screen, waitFor } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, passing } from './page.js'
import { CANTONS, WAITING, answering, by, canton, down, drawSourced, region, say } from './sourced.js'
import type { SourcedField } from './sourced.js'

/** A choice from a source that nobody may change: what it still asks for, and what it no longer says (0177). */
export function describeOptionsDisabled(renderer: PageRenderer): void {
  const page = pageOf(renderer)
  const { enter, settle } = page
  const mount = (field?: SourcedField) => drawSourced(page, field)

  const DISABLED = [{ target: 'canton', kind: 'disabled', cel: 'true' }]

  /** A checkbox ahead of the sourced field, and the rule that disables it when ticked. */
  const LOCKABLE = {
    before: [{ key: 'locked', type: 'checkbox', label: 'Locked' }],
    logic: { rules: [{ target: 'canton', kind: 'disabled', cel: 'locked == true' }] },
    initialValue: { locked: false },
  }

  describe('a sourced control a rule disables', () => {
    test.each([
      ['a select', undefined],
      ['a typeahead', 'typeahead' as const],
    ])('%s asks only for the name of what it holds, and says nothing', async (_, widget) => {
      // A form that opens a saved record read-only said "keep typing to narrow" under every
      // long lookup, and read a page from the source for each one nobody could open. It
      // still names what it holds, or a saved answer would show as a bare value.
      const { sources, asked } = answering()
      await mount({
        ...(widget === undefined ? {} : { widget }),
        sources,
        initialValue: { canton: 'VD' },
        logic: { rules: DISABLED },
      })
      const box = screen.getByRole('combobox', { name: 'Canton' })

      await waitFor(() => {
        if (widget === 'typeahead') expect((box as HTMLInputElement).value).toBe('Vaud')
        else expect(screen.getByRole('option', { name: 'Vaud', selected: true })).toBeDefined()
      }, WAITING)
      await settle(() => passing(20))

      expect(asked.filter((request) => request.kind === 'search')).toEqual([])
      expect(asked.filter((request) => request.kind === 'labels').map((request) => request.values)).toEqual([['VD']])
      expect(region().textContent).toBe('')
      expect(box.getAttribute('aria-busy')).toBeNull()
    })

    test.each([
      ['a select', undefined],
      ['a typeahead', 'typeahead' as const],
    ])('%s over a source that answers only a search says nothing about searching', async (_, widget) => {
      // The minimum is the one sentence that does not wait for an answer, so a disabled
      // field said "type at least 2 characters" into a box nobody can type into.
      const { sources } = answering(CANTONS, { minQueryLength: 2 })
      await mount({ ...(widget === undefined ? {} : { widget }), sources, initialValue: { canton: 'VD' }, logic: { rules: DISABLED } })

      // Named, so the source has answered, and the silence is not a control that never read it.
      await waitFor(() => {
        if (widget === 'typeahead') expect(canton().value).toBe('Vaud')
        else expect(screen.getByRole('option', { name: 'Vaud', selected: true })).toBeDefined()
      }, WAITING)
      await settle(() => passing(20))

      expect(region().textContent).toBe('')
    })

    test('a control disabled while its search is in flight reports no failure and is not busy', async () => {
      // Disabling aborts the search, and an abort that lands in a handler still believing it
      // is current reports the source as broken under a field nobody can change, or leaves
      // the box marked busy with nothing in flight — the reason the generation moves first.
      const signals: AbortSignal[] = []
      const engine = await mount({
        widget: 'typeahead',
        ...LOCKABLE,
        sources: {
          cantons: {
            debounceMs: 0,
            resolve: (request) =>
              new Promise((_, reject) => {
                signals.push(request.signal)
                // As `fetch` does: the abort is the only way this settles.
                request.signal.addEventListener('abort', () => {
                  reject(new DOMException('aborted', 'AbortError'))
                })
              }),
          },
        },
      })
      const box = screen.getByRole('combobox', { name: 'Canton' })

      await enter(box, 'z')
      await waitFor(() => {
        expect(box.getAttribute('aria-busy')).toBe('true')
      }, WAITING)
      const sent = signals.length

      await settle(() => engine.setValue(['locked'], true))
      await settle(() => passing(20))

      expect(box).toHaveProperty('disabled', true)
      expect(box.getAttribute('aria-busy')).toBeNull()
      // The host is told nobody wants the answer.
      expect(signals.at(-1)?.aborted).toBe(true)
      // And asked nothing in its place, for a list nobody can open.
      expect(signals).toHaveLength(sent)
      // Read off the attribute every theme styles a failure by: the text is empty either way,
      // because a disabled control says nothing.
      expect(region().getAttribute('data-state')).toBeNull()
      expect(region().textContent).toBe('')
    })

    test('a typeahead disabled while its list is open draws no list and says nothing', async () => {
      // A rule disabling the field while its list showed left the list on screen and
      // `aria-expanded` true, with rows a click would still store into a field nobody may
      // change. A box disabled under the person is not reliably blurred — jsdom fires no blur —
      // so only the rule can hide what it made read-only.
      const engine = await mount({ widget: 'typeahead', ...LOCKABLE, sources: answering().sources })
      const box = screen.getByRole('combobox', { name: 'Canton' })
      await settle(() => fireEvent.click(box))
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Zürich' })).toBeDefined()
      }, WAITING)
      expect(box.getAttribute('aria-expanded')).toBe('true')

      await settle(() => engine.setValue(['locked'], true))

      expect(box).toHaveProperty('disabled', true)
      expect(box.getAttribute('aria-expanded')).toBe('false')
      expect(screen.queryByRole('listbox')).toBeNull()
      expect(screen.queryByRole('option')).toBeNull()
      expect(region().textContent).toBe('')
      expect(region().getAttribute('data-state')).toBeNull()

      // Hidden, not closed: enabled again before anything closed it, the list the person had
      // open shows again. 0177 states this as a cost.
      await settle(() => engine.setValue(['locked'], false))
      await waitFor(() => {
        expect(box.getAttribute('aria-expanded')).toBe('true')
        expect(screen.getByRole('option', { name: 'Zürich' })).toBeDefined()
      }, WAITING)
    })

    test('a control disabled after its search failed shows no failure', async () => {
      // A source that was down when the record opened stayed drawn as a failure under a
      // field a rule has since made read-only, where nobody can do anything about it.
      const engine = await mount({
        widget: 'typeahead',
        ...LOCKABLE,
        sources: down,
      })
      await waitFor(() => {
        expect(region().textContent).toBe(say('options.failed'))
      }, WAITING)
      expect(region().getAttribute('data-state')).toBe('failed')

      await settle(() => engine.setValue(['locked'], true))

      expect(screen.getByRole('combobox', { name: 'Canton' })).toHaveProperty('disabled', true)
      expect(region().textContent).toBe('')
      expect(region().getAttribute('data-state')).toBeNull()
    })

    test('names what it holds from a page as it does from a list', async () => {
      // A labels request answered with a page — the natural shape for a source that pages —
      // was refused as a malformed list, so a disabled field, which asks for nothing else,
      // showed a bare stored value.
      const { sources, asked } = by((request) => ({
        options: CANTONS.filter((row) => request.values.includes(row.value)),
        more: false,
      }))
      await mount({ widget: 'typeahead', sources, initialValue: { canton: 'VD' }, logic: { rules: DISABLED } })

      await waitFor(() => {
        expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Canton' }).value).toBe('Vaud')
      }, WAITING)
      expect(asked.map((request) => request.kind)).toEqual(['labels'])
    })

    test.each([
      ['refused', () => ({ options: [{ value: 'VD', label: 'Vaud' }], more: false, total: 1 })],
      ['not given', () => Promise.reject(new Error('down'))],
    ])('shows the stored value itself when its name is %s', async (_, answer) => {
      // A name that cannot be had blanked the answer the form holds, or was read as the
      // source failing under a field nobody can change. A labels answer goes through the same
      // gate as a search, so a page with a key nobody knows names nothing here either: read
      // leniently, its `options` would name a value from an answer the search refuses. This
      // held before this change too; it is here because the gate it goes through is new.
      const { sources, asked } = by(answer)
      await mount({ widget: 'typeahead', sources, initialValue: { canton: 'VD' }, logic: { rules: DISABLED } })
      const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Canton' })

      await waitFor(() => {
        expect(asked.map((request) => request.kind)).toEqual(['labels'])
      }, WAITING)
      await settle(() => passing(20))

      expect(box.value).toBe('VD')
      expect(region().textContent).toBe('')
    })
  })
}
