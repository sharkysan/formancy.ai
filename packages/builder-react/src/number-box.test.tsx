import { afterEach, describe, expect, test } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createBuilderSession } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { LogicPanel } from './logic-panel.js'
import { PropertyPanel } from './property-panel.js'

/** The boxes of the builder that take a number: a bound, the width of a column, a value to compare with. */
afterEach(cleanup)

const schema: FormSchema = {
  specVersion: '7',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'qty', type: 'number', label: 'Quantity', min: 2 },
      { key: 'note', type: 'text', label: 'Note' },
      { key: 'items', type: 'repeater', widget: 'datagrid', label: 'Items', fields: [{ key: 'sku', type: 'text', label: 'SKU' }], columns: [{ field: 'sku' }] },
    ],
  },
} as unknown as FormSchema

interface Shown {
  readonly session: BuilderSession
  readonly user: ReturnType<typeof userEvent.setup>
  readonly settle: (action: () => unknown) => Promise<void>
}
const settle = async (action: () => unknown): Promise<void> => {
  await act(async () => void (await action()))
}
const panel = async (key: string): Promise<Shown> => {
  const session = createBuilderSession(schema)
  render(<PropertyPanel session={session} keyPath={[key]} />)
  return { session, user: userEvent.setup(), settle }
}
const rules = async (): Promise<Shown> => {
  const session = createBuilderSession(schema)
  render(<LogicPanel session={session} keyPath={['note']} />)
  return { session, user: userEvent.setup(), settle }
}

const field = (session: BuilderSession, key: string): Record<string, unknown> =>
  session.document().model.fields.find((candidate) => candidate.key === key) as unknown as Record<string, unknown>

describe('a box of the builder that takes a number', () => {
  // An English Chrome left the comma out of the browser's number box, and a bound of a half was written as 5.
  test('writes a bound typed with a decimal comma, and shows what it read once it is left', async () => {
    const { session, user } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Minimum' })
    await user.clear(box)
    await user.type(box, '0,5')
    expect(box.value).toBe('0,5')
    expect(field(session, 'qty')['min']).toBe(0.5)
    await user.tab()
    expect(box.value).toBe('0.5')
  })

  // Read as cleared, as the browser's box handed it over, half a number took the bound away that the form had.
  test('keeps what the form has where the text is no number, and says so once it is left', async () => {
    const { session, user } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Minimum' })
    await user.type(box, 'x')
    expect(field(session, 'qty')['min']).toBe(2)
    expect(box.getAttribute('aria-invalid')).toBeNull()
    await user.tab()
    expect(box.getAttribute('aria-invalid')).toBe('true')
    const said = (box.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent?.trim())
    expect(said).toContain('This is no number, so the form keeps what it had. Write it like 1234.5.')
    await user.clear(box)
    expect(field(session, 'qty')['min']).toBeUndefined()
    await user.tab()
    expect(box.getAttribute('aria-invalid')).toBeNull()
  })

  test('shows a bound that comes from elsewhere', async () => {
    const { session, user, settle } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Minimum' })
    await user.clear(box)
    await user.type(box, '7')
    await settle(() => session.undo())
    expect(box.value).toBe('')
    await settle(() => session.undo())
    expect(box.value).toBe('2')
  })

  // "0" on the way to "0,5" is a width nobody may have, and the box went back to empty under the hand that typed it.
  test('lets a width of a column be typed that begins with nought', async () => {
    const { session, user } = await panel('items')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Width, as a share' })
    await user.type(box, '0,5')
    expect(box.value).toBe('0,5')
    expect(field(session, 'items')['columns']).toEqual([{ field: 'sku', width: 0.5 }])
  })

  test('compares with the number typed, and adds no rule without one', async () => {
    const { session, user } = await rules()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    const add = screen.getByRole<HTMLButtonElement>('button', { name: 'Add rule' })
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' })
    expect(add.disabled).toBe(true)
    await user.type(box, '1,234')
    expect(add.disabled).toBe(true)
    await user.tab()
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent?.trim()).toBe('Enter a number, such as 1234.5.')
    // The sentence is about the box and no part of its name.
    expect(screen.getByRole('textbox', { name: 'Value' })).toBe(box)
    await user.clear(box)
    await user.type(box, '0,5')
    await user.click(add)
    expect(session.document().logic?.rules[0]?.cel).toContain('0.5')
  })
})
