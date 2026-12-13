import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { FORM_WORDS } from '@formancy/core/words'
import { App } from './app.js'

/*
 * The playground's Read-only switch: the form opened again with what each renderer holds, to be
 * looked at or to edit (0258). Queried by role and accessible name only (0034), in both regions.
 *
 * A file of its own rather than a block in `two-renderers.test.tsx`, for the CI schedule. With no
 * earlier results to go by, which CI never has, Vitest runs the largest files first, as many at
 * once as the runner has cores but one. These cases made that file larger than
 * `theme-editor.test.tsx`, so it moved into the first files run, beside every other package's
 * suite, and its cases took 15 to 25 s on CI on 2026-12-13, past the 20 s of `RENDER_TIMEOUT_MS`.
 * The theme editor's suite, moved down one place, got faster by about as much. What the cases
 * run had not got slower: measured here on main's renderers and on these, with coverage and
 * without, each case takes the same time.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value?: string }) => <textarea readOnly aria-label="Schema" value={value ?? ''} />,
  useMonaco: () => null,
}))

afterEach(cleanup)

const reactPane = (): HTMLElement => screen.getByRole('region', { name: 'React' })
const angularPane = (): HTMLElement => screen.getByRole('region', { name: 'Angular' })

/** Mount the app and wait for the Angular half, which bootstraps asynchronously, to draw a field. */
const mounted = async (): Promise<void> => {
  render(<App />)
  await waitFor(
    () => {
      const found = within(angularPane()).queryByRole('textbox', { name: 'First name' })
      expect(found, 'the Angular renderer never rendered a field').not.toBeNull()
    },
    { timeout: 10_000 },
  )
}

describe('the Read-only switch', () => {
  // A record opened to be looked at (0258), shown with what each renderer holds: a visitor answers
  // a question, opens the form read-only and finds the answer there in a box that takes none, with
  // nothing to send — and opened to edit again, the answer is still theirs to change. Without the
  // answers handed over, the switch would show an empty form and demonstrate nothing.
  test('opens both renderers read-only with their answers, and to edit again', async () => {
    const user = userEvent.setup()
    await mounted()
    for (const pane of [reactPane(), angularPane()]) await user.type(within(pane).getByRole('textbox', { name: 'First name' }), 'Ada')

    await user.click(screen.getByRole('checkbox', { name: 'Read-only' }))

    await waitFor(
      () => {
        for (const pane of [reactPane(), angularPane()]) {
          const box = within(pane).getByRole('textbox', { name: 'First name' })
          expect(box).toHaveProperty('value', 'Ada')
          expect(box).toHaveProperty('readOnly', true)
          expect(within(pane).queryByRole('button', { name: FORM_WORDS['review.open'] })).toBeNull()
        }
      },
      { timeout: 10_000 },
    )

    await user.click(screen.getByRole('checkbox', { name: 'Read-only' }))

    await waitFor(
      () => {
        for (const pane of [reactPane(), angularPane()]) {
          const box = within(pane).getByRole('textbox', { name: 'First name' })
          expect(box).toHaveProperty('value', 'Ada')
          expect(box).toHaveProperty('readOnly', false)
        }
      },
      { timeout: 10_000 },
    )
  })

  // The Clear beside the country is the playground's own, and a form opened read-only draws no
  // control that would change the record, so neither may the host's. Neither renderer draws content
  // beside a field drawn as its answer, which every select is when read-only; an answer box that
  // drew it would offer a Clear whose press the engine ignores, copied by whoever reads the
  // playground for how to draw one. Failed with React's answer box drawing the content beside it.
  test('draws no Clear beside the country of a form opened read-only, in both renderers', async () => {
    const user = userEvent.setup()
    await mounted()
    for (const pane of [reactPane(), angularPane()]) expect(within(pane).queryByRole('button', { name: 'Clear the country' })).not.toBeNull()

    await user.click(screen.getByRole('checkbox', { name: 'Read-only' }))

    await waitFor(
      () => {
        for (const pane of [reactPane(), angularPane()]) {
          expect(within(pane).getByRole('textbox', { name: 'First name' })).toHaveProperty('readOnly', true)
          expect(within(pane).queryByRole('button', { name: 'Clear the country' })).toBeNull()
        }
      },
      { timeout: 10_000 },
    )
  })
})
