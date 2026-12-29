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

  const TOWNS = ['Aarau', 'Basel', 'Near Bern', 'Bern', 'Bern-Land'].map((label) => ({ value: label.toLowerCase(), label }))
  const WITH_AN_A = ['Aarau', 'Basel', 'Near Bern', 'Bern-Land']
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
    {
      initialValue,
      minQueryLength = 0,
      fromDocument = false,
      options = TOWNS,
    }: { initialValue?: Record<string, unknown>; minQueryLength?: number; fromDocument?: boolean; options?: typeof TOWNS } = {},
  ): Promise<FormEngine> => {
    const town = { key: 'town', type, widget, label: 'Town', ...(fromDocument ? { options } : { optionsSource: 'towns' }) }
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
      await typeOver('a', WITH_AN_A, 'land')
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

    // The source is asked with the text as it is, and is free to find something else for it.
    test('nor for a text that differs by a blank', async () => {
      const engine = await mount('selectboxes', 'tagpicker')
      await typeOver('land', ['Bern-Land'], 'land ')
      expect(await press('Enter')).toBe(false)
      expect(engine.value()).toEqual({})
    })

    // Typed out in full, too: what a list leaves out, a second one of the same name, is known only once it is the list for that name.
    test('nor the option whose name was typed in full, before the rows for it are there', async () => {
      const engine = await mount('selectboxes', 'tagpicker')
      await typeOver('a', WITH_AN_A, 'basel')
      expect(await press('Enter')).toBe(false)
      expect(engine.value()).toEqual({})
      await waitFor(() => expect(shown()).toEqual(['Basel']), WAITING)
      await press('Enter')
      expect(engine.value()).toEqual({ town: ['basel'] })
    })
  })

  // Whoever types a name out in full has said which one they mean, whatever else has it in its name and stands above it.
  describe('Enter in a tag picker over an option whose name was typed in full', () => {
    test.each([
      ['a source', {}],
      ['the document', { fromDocument: true }],
    ])('takes that one and not the first, from %s', async (_, given) => {
      const engine = await mount('selectboxes', 'tagpicker', given)
      await enter(box(), 'bern')
      await waitFor(() => expect(shown()).toEqual(['Near Bern', 'Bern', 'Bern-Land']), WAITING)
      await press('Enter')
      expect(engine.value()).toEqual({ town: ['bern'] })
    })

    // Two of one name cannot be told apart by it, and one of them is still nearer than a third that has it in its own.
    test('takes the first of two that are called so, and then the other', async () => {
      const PEOPLE = ['Dr Anna Meier', 'Anna Meier', 'Anna Meier'].map((label, index) => ({ value: String(index), label }))
      const engine = await mount('selectboxes', 'tagpicker', { fromDocument: true, options: PEOPLE })
      for (const chosen of [['1'], ['1', '2']]) {
        await enter(box(), 'anna meier')
        await press('Enter')
        expect(engine.value()).toEqual({ town: chosen })
      }
    })

    test('lets go of the name where that one is chosen already and nothing else was found', async () => {
      const engine = await mount('selectboxes', 'tagpicker', { initialValue: { town: ['basel'] } })
      await enter(box(), 'basel')
      await waitFor(() => expect(box().getAttribute('aria-busy')).toBe('true'), WAITING)
      await waitFor(() => expect(box().getAttribute('aria-busy')).toBeNull(), WAITING)
      expect(await press('Enter')).toBe(false)
      expect((box() as HTMLInputElement).value).toBe('')
      expect(engine.value()).toEqual({ town: ['basel'] })
    })

    // It is not in the list any more, and the first that is was added for it. Nor is it moved: a list from a source keeps the order ticked.
    test('adds nothing where that one is chosen already', async () => {
      const engine = await mount('selectboxes', 'tagpicker', { initialValue: { town: ['bern', 'aarau'] } })
      await enter(box(), 'bern')
      await waitFor(() => expect(shown()).toEqual(['Near Bern', 'Bern-Land']), WAITING)
      await press('Enter')
      expect(engine.value()).toEqual({ town: ['bern', 'aarau'] })
      expect((box() as HTMLInputElement).value).toBe('')
    })
  })

  describe('Enter in a typeahead whose source has not answered yet', () => {
    // Typed on, Down and Enter in one go, as people do who know the list: Down stood on the first row of the search before.
    test('takes no row of the search before that Down went to, and one that was found', async () => {
      const engine = await mount('select', 'typeahead')
      await typeOver('a', WITH_AN_A, 'land')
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

    // Down had gone to another, which was the one that was read out and marked.
    test('nor the option whose name was typed in full, past the row that is marked', async () => {
      const engine = await mount('select', 'typeahead')
      await typeOver('a', WITH_AN_A, 'basel')
      await press('ArrowDown')
      await press('Enter')
      expect(engine.value()).toEqual({})
      await waitFor(() => expect(shown()).toEqual(['Basel']), WAITING)
      await press('Enter')
      expect(engine.value()).toEqual({ town: 'basel' })
    })

    // Nothing was typed that the rows could be wrong for, so nothing is waited for.
    test('puts the list away over an answer just chosen', async () => {
      const engine = await mount('select', 'typeahead')
      await enter(box(), 'basel')
      await waitFor(() => expect(shown()).toEqual(['Basel']), WAITING)
      await press('Enter')
      await press('ArrowDown')
      expect(await press('Enter')).toBe(false)
      expect(box().getAttribute('aria-expanded')).toBe('false')
      expect(engine.value()).toEqual({ town: 'basel' })
    })

    test('and over a box that was emptied, which is no answer', async () => {
      const engine = await mount('select', 'typeahead', { initialValue: { town: 'basel' } })
      await typeOver('a', WITH_AN_A, '')
      expect(await press('Enter')).toBe(false)
      expect(box().getAttribute('aria-expanded')).toBe('false')
      // And this one is the form's.
      expect(await press('Enter')).toBe(true)
      expect(engine.value()).toEqual({ town: null })
    })
  })
}
