import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { Renderer } from '../renderers.js'

/** What the playground can draw its form with. By name, so a suite is held to the words on the page and not to the list behind them. */
export const DRAWN_WITH: readonly Renderer['name'][] = ['React', 'Angular', 'Vue']

/** The one form on the page, under the name of what draws it. */
export const formOf = (name: Renderer['name']): HTMLElement => screen.getByRole('form', { name })

export const choiceOf = (name: Renderer['name']): HTMLElement => within(screen.getByRole('group', { name: 'Drawn with' })).getByRole('button', { name })

/**
 * Has the form drawn with a renderer, and waits until it is: until `field`, found by its label, is there.
 *
 * Angular bootstraps asynchronously and Vue is fetched when it is asked for, so for a moment the page has an empty sheet. Waited for by
 * the thing that proves the form is drawn rather than by a timer.
 */
export async function drawWith(name: Renderer['name'], field = 'First name'): Promise<HTMLElement> {
  fireEvent.click(choiceOf(name))
  await waitFor(
    () => {
      if (within(formOf(name)).queryByLabelText(field) === null) throw new Error(`${name} never drew "${field}"`)
    },
    { timeout: 15_000 },
  )
  return formOf(name)
}
