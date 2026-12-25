import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PublishNote } from './publish-note.js'
import type { PublishResult } from './api.js'

afterEach(cleanup)

const says = (state: PublishResult | undefined) => {
  const ways = { onTry: vi.fn(), onResponses: vi.fn(), onClose: vi.fn() }
  return render(<PublishNote state={state} {...ways} />)
}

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
})
