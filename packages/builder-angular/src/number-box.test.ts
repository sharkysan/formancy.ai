import { provideZonelessChangeDetection } from '@angular/core'
import type { Type } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen } from '@testing-library/angular'
import { userEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, test } from 'vitest'
import { createBuilderSession } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyLogicPanel, FormancyPropertyPanel } from './index'

/** The boxes of the builder that take a number: a bound, the width of a column, a value to compare with. */
afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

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
  readonly user: Pick<ReturnType<typeof userEvent.setup>, 'click' | 'type' | 'clear' | 'tab'>
  readonly settle: (action: () => unknown) => Promise<void>
}
const shown = async (component: Type<unknown>, key: string): Promise<Shown> => {
  const session = createBuilderSession(schema)
  const view = await render(component, { componentInputs: { session, keyPath: [key] }, providers: [provideZonelessChangeDetection()] })
  await view.fixture.whenStable()
  const user = userEvent.setup()
  const settle = async (action: () => unknown): Promise<void> => {
    await action()
    await view.fixture.whenStable()
  }
  return {
    session,
    settle,
    user: {
      click: (element) => settle(() => user.click(element)),
      type: (element, text) => settle(() => user.type(element, text)),
      clear: (element) => settle(() => user.clear(element)),
      tab: () => settle(() => user.tab()),
    },
  }
}
const panel = (key: string): Promise<Shown> => shown(FormancyPropertyPanel, key)
const rules = (): Promise<Shown> => shown(FormancyLogicPanel, 'note')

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
