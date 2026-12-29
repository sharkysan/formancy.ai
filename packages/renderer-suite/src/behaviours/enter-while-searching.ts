import { fireEvent, screen, waitFor } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import type { FormEngine } from '@formancy/core'
import type { OptionsSources } from '../host-services.js'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, said } from './page.js'
import { WAITING } from './sourced.js'

/**
 * Enter over a list that is still being searched (0327).
 *
 * The rows of the search before stay on the screen until the source has answered for what was typed since, which keeps the list from
 * flickering at every key. Enter took one of them: Aarau was stored for somebody who had typed "land" by then.
 */
export function describeEnterWhileSearching(renderer: PageRenderer): void {
  const { draw, enter, settle } = pageOf(renderer)

  const TOWNS = ['Aarau', 'Basel', 'Bern', 'Bern-Land'].map((label) => ({ value: label.toLowerCase(), label }))
  /** A source that finds what the text is in, and takes a moment for it. */
  const finding = (minQueryLength: number): OptionsSources => ({
    towns: {
      debounceMs: 20,
      minQueryLength,
      resolve: ({ kind, query }) =>
        new Promise((resolve) => {
          setTimeout(() => resolve(kind === 'labels' ? TOWNS : TOWNS.filter(({ label }) => label.toLowerCase().includes(query.toLowerCase()))), 20)
        }),
    },
  })
  const mount = (
    type: 'select' | 'selectboxes',
    widget: 'typeahead' | 'tagpicker',
    { initialValue, minQueryLength = 0 }: { initialValue?: Record<string, unknown>; minQueryLength?: number } = {},
  ): Promise<FormEngine> => {
    const town = { key: 'town', type, widget, label: 'Town', optionsSource: 'towns' }
    const schema = { specVersion: '3', id: 'f', title: 'F', model: { fields: [town] } } as unknown as FormSchema
    return draw(schema, { optionsSources: finding(minQueryLength), ...(initialValue === undefined ? {} : { initialValue }) })
  }
  const box = (): HTMLElement => screen.getByRole('combobox', { name: 'Town' })
  /** The rows a person sees: a list put away is not one of them. */
  const shown = (): string[] => screen.queryAllByRole('option').map(said)
  /** Whether the key was left to the form, which would send it. */
  const press = async (key: string): Promise<boolean> => {
    let isLeft = true
    await settle(() => {
      isLeft = fireEvent.keyDown(box(), { key })
    })
    return isLeft
  }
  /** Something found, and something else typed since. */
  const typeOver = async (first: string, rows: readonly string[], then: string): Promise<void> => {
    await enter(box(), first)
    await waitFor(() => expect(shown()).toEqual(rows), WAITING)
    await enter(box(), then)
  }

  describe('Enter in a tag picker whose source has not answered yet', () => {
    test('takes no row of the search before, and the first one found once it is there', async () => {
      const engine = await mount('selectboxes', 'tagpicker')
      await typeOver('a', ['Aarau', 'Basel', 'Bern-Land'], 'land')
      expect(await press('Enter')).toBe(false)
      expect(engine.value()).toEqual({})
      await waitFor(() => expect(shown()).toEqual(['Bern-Land']), WAITING)
      await press('Enter')
      expect(engine.value()).toEqual({ town: ['bern-land'] })
    })

    // Emptied, the box asks for everything again; and Enter is not the form's while a list is open under it.
    test('nor where the box was emptied', async () => {
      const engine = await mount('selectboxes', 'tagpicker')
      await typeOver('land', ['Bern-Land'], '')
      expect(await press('Enter')).toBe(false)
      expect(engine.value()).toEqual({})
    })

    // Whoever types a name out in full has said which one they mean, whatever stands above it and whenever it was found.
    test('takes the option whose name was typed in full', async () => {
      const engine = await mount('selectboxes', 'tagpicker')
      await typeOver('a', ['Aarau', 'Basel', 'Bern-Land'], 'basel')
      await press('Enter')
      expect(engine.value()).toEqual({ town: ['basel'] })
    })
  })

  describe('Enter in a typeahead whose source has not answered yet', () => {
    // Typed on, Down and Enter in one go, as people do who know the list: Down stood on the first row of the search before.
    test('takes no row of the search before that Down went to, and one that was found', async () => {
      const engine = await mount('select', 'typeahead')
      await typeOver('a', ['Aarau', 'Basel', 'Bern-Land'], 'land')
      await press('ArrowDown')
      expect(await press('Enter')).toBe(false)
      expect(engine.value()).toEqual({})
      await waitFor(() => expect(shown()).toEqual(['Bern-Land']), WAITING)
      await press('ArrowDown')
      await press('Enter')
      expect(engine.value()).toEqual({ town: 'bern-land' })
    })

    // A source that is asked for nothing yet has answered, for all that will come: Enter would wait for ever over the one row there is.
    test('puts the list away over the answer it holds, where a source wants more letters first', async () => {
      const engine = await mount('select', 'typeahead', { initialValue: { town: 'bern' }, minQueryLength: 2 })
      await waitFor(() => expect((box() as HTMLInputElement).value).toBe('Bern'), WAITING)
      await press('ArrowDown')
      expect(box().getAttribute('aria-expanded')).toBe('true')
      expect(await press('Enter')).toBe(false)
      expect(box().getAttribute('aria-expanded')).toBe('false')
      expect(engine.value()).toEqual({ town: 'bern' })
    })

    test('takes the option whose name was typed in full', async () => {
      const engine = await mount('select', 'typeahead')
      await typeOver('a', ['Aarau', 'Basel', 'Bern-Land'], 'basel')
      await press('Enter')
      expect(engine.value()).toEqual({ town: 'basel' })
    })
  })
}
