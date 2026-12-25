import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { FORM_WORDS } from '@formancy/core/words'
import { App } from './app.js'
import { DRAWN_WITH, drawWith, formOf } from './testing/drawn-with.js'

/*
 * The playground's Read-only switch: the form opened again with what it holds, to be looked at or
 * to edit (0258), whatever draws it. Queried by role and accessible name only (0034).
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

describe.each(DRAWN_WITH)('the Read-only switch, over the form drawn with %s', (name) => {
  // A record opened to be looked at (0258), shown with what it holds: a visitor answers
  // a question, opens the form read-only and finds the answer there in a box that takes none, with
  // nothing to send — and opened to edit again, the answer is still theirs to change. Without the
  // answers handed over, the switch would show an empty form and demonstrate nothing.
  test('opens it read-only with its answers, and to edit again', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(within(await drawWith(name)).getByRole('textbox', { name: 'First name' }), 'Ada')

    await user.click(screen.getByRole('checkbox', { name: 'Read-only' }))

    await waitFor(
      () => {
        const box = within(formOf(name)).getByRole('textbox', { name: 'First name' })
        expect(box).toHaveProperty('value', 'Ada')
        expect(box).toHaveProperty('readOnly', true)
        expect(within(formOf(name)).queryByRole('button', { name: FORM_WORDS['review.open'] })).toBeNull()
      },
      { timeout: 10_000 },
    )

    await user.click(screen.getByRole('checkbox', { name: 'Read-only' }))

    await waitFor(
      () => {
        const box = within(formOf(name)).getByRole('textbox', { name: 'First name' })
        expect(box).toHaveProperty('value', 'Ada')
        expect(box).toHaveProperty('readOnly', false)
      },
      { timeout: 10_000 },
    )
  })

  // The Clear beside the country is the playground's own, and a form opened read-only draws no
  // control that would change the record, so neither may the host's. No renderer draws content
  // beside a field drawn as its answer, which every select is when read-only; an answer box that
  // drew it would offer a Clear whose press the engine ignores, copied by whoever reads the
  // playground for how to draw one. Failed with React's answer box drawing the content beside it.
  test('draws no Clear beside the country of a form opened read-only', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(within(await drawWith(name)).queryByRole('button', { name: 'Clear the country' })).not.toBeNull()

    await user.click(screen.getByRole('checkbox', { name: 'Read-only' }))

    await waitFor(
      () => {
        expect(within(formOf(name)).getByRole('textbox', { name: 'First name' })).toHaveProperty('readOnly', true)
        expect(within(formOf(name)).queryByRole('button', { name: 'Clear the country' })).toBeNull()
      },
      { timeout: 10_000 },
    )
  })
})
