import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { PublishNote } from './publish-note.js'
import { refusalOf } from './refusals.js'
import type { RefusedPublish } from './refusals.js'
import type { PublishResult } from './api.js'

afterEach(cleanup)

const ways = { onTry: vi.fn(), onResponses: vi.fn(), onMove: vi.fn(), onClose: vi.fn() }
const says = (result: PublishResult | undefined) => render(<PublishNote said={result === undefined ? undefined : { result, nth: 1 }} {...ways} />)

describe('what a publish came to', () => {
  // A live region that comes with its words in it is often not read out: it is there first, and empty.
  test('has its place before there is anything to say', () => {
    says(undefined)
    expect(screen.getByRole('status', { name: 'Publishing' }).textContent).toBe('')
    expect(screen.getByRole('alert').textContent).toBe('')
    expect(screen.queryByRole('button')).toBeNull()
  })

  test('a refusal interrupts, in the server’s words', () => {
    says({ ok: false, message: 'Two fields share the key "email".' })
    expect(screen.getByRole('alert').textContent).toBe('Two fields share the key "email".')
    // There is no version to try or to have been answered.
    expect(screen.queryByRole('button', { name: 'Try it' })).toBeNull()
  })

  test('and what the server thought worth checking is no refusal', () => {
    /*
     * A publish that warns has SUCCEEDED, and the two have to be told apart on
     * screen or the warning reads as a refusal and somebody presses the button
     * again. So both are present: the version it created, and the list.
     *
     * The warning worth having this for is a rule reading a path no field
     * provides — it evaluates to nothing for the life of an immutable version,
     * and nothing else anywhere reports it
     * ([0097](../../../docs/decisions/0097-a-publish-may-warn.md)).
     */
    says({ ok: true, version: 4, schemaHash: 'h4', warnings: ['Rule on "note" (visible) reads "address.nope", which no field provides.'] })
    const said = screen.getByRole('status', { name: 'Publishing' })
    expect(said.textContent).toMatch(/^Version 4 is published\./)
    expect(said.textContent).toMatch(/worth checking.*address\.nope/)
    expect(screen.getByRole('alert').textContent).toBe('')
  })

  test('and nothing extra is said when there is nothing to say', () => {
    // The case that keeps the channel worth reading. A list that appears empty,
    // or a heading with nothing under it, teaches somebody to skip the region.
    says({ ok: true, version: 4, schemaHash: 'h4', warnings: [] })
    expect(screen.getByRole('status', { name: 'Publishing' }).textContent).toBe('Version 4 is published.')
  })

  // Pressed again, the same sentence came to the same place, which is no change, and nothing was read out.
  test('the same refusal is another one the second time', () => {
    const result = { ok: false, message: 'Two fields share the key "email".' } as const
    const { rerender } = render(<PublishNote said={{ result, nth: 1 }} {...ways} />)
    const first = screen.getByText(result.message)
    rerender(<PublishNote said={{ result, nth: 2 }} {...ways} />)
    expect(screen.getByText(result.message)).not.toBe(first)
  })

  test('and what is wrong with a form is a list, one thing to a line', () => {
    says({ ok: false, message: 'It cannot be published as it is.', problems: ['/title — is missing', '/model — is missing'] })
    expect(within(screen.getByRole('alert')).getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('a refusal of the server’s, in words', () => {
  // Three of them come as a code and parts, for a client that has sentences of its own. This one had none, and
  // somebody read `unsafe_pattern`.
  test.each([
    [{ error: 'invalid_schema', errors: [{ code: 'x', path: '/title', message: 'is missing' }] }, /cannot be published/, ['/title — is missing']],
    [{ error: 'unsafe_pattern', patterns: [{ path: 'code', pattern: '(a+)+$', complexity: 'exponential' }] }, /pattern/, ['code — (a+)+$']],
    [{ error: 'unknown_options_source', sources: ['cantons'] }, /list this server does not have/, ['cantons']],
    [{ error: 'already_published', version: 3 }, /version 3 again/, []],
    [{ error: 'FORM_VERSION_CHANGED' }, /somebody else has published/, []],
    [{ error: 'invalid_logic', message: 'canton is not a field' }, /^canton is not a field$/, []],
    [{ error: 'something_new' }, /not published.*something_new/, []],
  ])('%o', (body, message, problems) => {
    const refusal = refusalOf(body as RefusedPublish)
    expect(refusal.message).toMatch(message)
    expect(refusal.problems ?? []).toEqual(problems)
  })
})
