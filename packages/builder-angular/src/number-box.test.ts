import { provideZonelessChangeDetection } from '@angular/core'
import type { Type } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen } from '@testing-library/angular'
import { userEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, test } from 'vitest'
import { createBuilderSession, offerFieldWords } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyLayoutPropertyPanel, FormancyLogicPanel, FormancyPropertyPanel } from './index'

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
      { key: 'qty', type: 'number', label: 'Quantity', min: 2, max: 500, decimals: 4 },
      { key: 'note', type: 'text', label: 'Note' },
      {
        key: 'items',
        type: 'repeater',
        widget: 'datagrid',
        label: 'Items',
        fields: [
          { key: 'sku', type: 'text', label: 'SKU' },
          { key: 'size', type: 'text', label: 'Size' },
        ],
        columns: [{ field: 'sku' }, { field: 'size' }],
      },
    ],
  },
  layouts: [{ name: 'web', nodes: [{ kind: 'table', columns: 3, children: [{ kind: 'field', path: 'note' }] }] }],
} as unknown as FormSchema

interface Shown {
  readonly session: BuilderSession
  readonly user: Pick<ReturnType<typeof userEvent.setup>, 'click' | 'type' | 'clear' | 'tab'>
  readonly settle: (action: () => unknown) => Promise<void>
}
const shown = async (component: Type<unknown>, inputs: Record<string, unknown>): Promise<Shown> => {
  const session = createBuilderSession(schema)
  const view = await render(component, { componentInputs: { session, ...inputs }, providers: [provideZonelessChangeDetection()] })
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
const panel = (key: string): Promise<Shown> => shown(FormancyPropertyPanel, { keyPath: [key] })
const rules = (): Promise<Shown> => shown(FormancyLogicPanel, { keyPath: ['note'] })
const table = (): Promise<Shown> => shown(FormancyLayoutPropertyPanel, { address: { layout: 'web', path: [0] } })

/** A text as the browser writes it, past the setter a framework may have put on the box: the test library's own events have each one drawn. */
const write = (box: HTMLInputElement, text: string): void => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, text)
  box.dispatchEvent(new InputEvent('input', { bubbles: true }))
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

  /** What is said of a box, by the ids it names. */
  const saidOf = (box: HTMLElement): (string | undefined)[] =>
    (box.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent?.trim())

  // Every number on the way is offered as it is typed: 1.23 stood in the form for "1,234", under a sentence that it kept what it had. And as
  // the browser's box handed it over, half a number took the bound away.
  test.each(['1,234', '12abc', '1e', '-x'])('puts back what the form had where %s is no number, and says so', async (text) => {
    const { session, user } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Maximum' })
    await user.clear(box)
    await user.type(box, text)
    expect(field(session, 'qty')['max']).toBe(500)
    // While it is typed, and not once it is left: a sentence that comes then moves the button that is being pressed.
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(saidOf(box)).toContain('This cannot be read as a number, so the form keeps what it had. Write it like 1234.')
    await user.tab()
    expect(box.value).toBe(text)
    expect(field(session, 'qty')['max']).toBe(500)
    await user.clear(box)
    expect(field(session, 'qty')['max']).toBeUndefined()
    expect(box.getAttribute('aria-invalid')).toBeNull()
  })

  // A sign alone is the beginning of a number and wrong only if nothing follows. It took the bound away.
  test('shows what the form has again where only a sign was typed', async () => {
    const { session, user } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Minimum' })
    await user.clear(box)
    await user.type(box, '-')
    expect(box.getAttribute('aria-invalid')).toBeNull()
    await user.tab()
    expect(field(session, 'qty')['min']).toBe(2)
    expect(box.value).toBe('2')
  })

  // The document takes twenty places at most, and whole ones. The 2 on the way was left in it, and the 4 was gone.
  test.each(['21', '2,5'])('puts back what the form had where it refuses %s, and says so', async (text) => {
    const { session, user } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Places shown' })
    await user.clear(box)
    await user.type(box, text)
    expect(field(session, 'qty')['decimals']).toBe(4)
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(saidOf(box)).toContain('The form does not take this number here, so it keeps what it had.')
    await user.tab()
    expect(field(session, 'qty')['decimals']).toBe(4)
    expect(box.value).toBe(text)
    await user.clear(box)
    await user.type(box, '3')
    expect(field(session, 'qty')['decimals']).toBe(3)
    expect(box.getAttribute('aria-invalid')).toBeNull()
  })

  // A table has to have a number of columns. "This number" was said of an empty box.
  test('says of an emptied box that a number is needed, where one is', async () => {
    const { session, user } = await table()
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Columns' })
    await user.clear(box)
    expect(saidOf(box)).toContain('The form needs a number here, so it keeps what it had.')
    expect(session.document().layouts?.[0]?.nodes[0]).toMatchObject({ columns: 3 })
    await user.type(box, '4')
    expect(box.getAttribute('aria-invalid')).toBeNull()
    expect(session.document().layouts?.[0]?.nodes[0]).toMatchObject({ columns: 4 })
  })

  // A quick press on Undo leaves the box and changes the form before anything is drawn. Angular took the old number for a refusal of the new.
  test('shows the number an undo brings back, pressed straight from the box', async () => {
    const { session, user, settle } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Maximum' })
    await user.type(box, '7')
    await settle(() => {
      box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      box.dispatchEvent(new FocusEvent('blur'))
      session.undo()
    })
    expect(field(session, 'qty')['max']).toBe(500)
    expect(box.value).toBe('500')
    expect(box.getAttribute('aria-invalid')).toBeNull()
  })

  // On a busy page the keys come faster than the box is drawn. Angular's asked what it had drawn last, and 1.23 stayed in the form.
  test('puts it back too where the keys come before anything is drawn', async () => {
    const { session, settle } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Maximum' })
    const type = (...texts: string[]) => settle(() => texts.forEach((text) => write(box, text)))
    await type('1', '1,', '1,2', '1,23', '1,234')
    expect(field(session, 'qty')['max']).toBe(500)
    expect(box.getAttribute('aria-invalid')).toBe('true')
    // Left before it is drawn, too: a sign alone, which is forgotten, and a number that is refused, which is not.
    const leave = () => box.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) && box.dispatchEvent(new FocusEvent('blur'))
    await type('')
    await type('500')
    await settle(leave)
    await settle(() => {
      write(box, '-')
      leave()
    })
    expect(box.value).toBe('500')
    await type('5', '50', '500')
    expect(field(session, 'qty')['max']).toBe(500)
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
    const box = screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Width, as a share' })[0]!
    await user.type(box, '0,5')
    expect(box.value).toBe('0,5')
    expect(field(session, 'items')['columns']).toEqual([{ field: 'sku', width: 0.5 }, { field: 'size' }])
  })

  // The width that was refused stayed in the editor and went along with the next change, which was refused for it.
  test('keeps a width the form refused out of the next change', async () => {
    const { session, user } = await panel('items')
    const box = screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Width, as a share' })[0]!
    await user.type(box, '0')
    await user.tab()
    expect(field(session, 'items')['columns']).toEqual([{ field: 'sku' }, { field: 'size' }])
    await user.click(screen.getByRole('button', { name: 'Remove the size column' }))
    expect(field(session, 'items')['columns']).toEqual([{ field: 'sku' }])
  })

  // The rows are told apart by their place, and the text typed for a column that was taken away stood in the next one.
  test('takes the text of a column along with the column', async () => {
    const { user } = await panel('items')
    await user.type(screen.getAllByRole('textbox', { name: 'Width, as a share' })[0]!, 'x')
    await user.click(screen.getByRole('button', { name: 'Remove the sku column' }))
    const [box, ...more] = screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Width, as a share' })
    expect(more).toEqual([])
    expect(box?.value).toBe('')
    expect(box?.getAttribute('aria-invalid')).toBeNull()
  })

  // Keys and Tab before anything is drawn: Angular read the text it had drawn last as the box was left, and the rule was written without the number, or with another.
  test('compares with the number typed where the box is left before anything is drawn', async () => {
    const { session, user, settle } = await rules()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' })
    await settle(() => {
      write(box, '0,5')
      box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      box.dispatchEvent(new FocusEvent('blur'))
    })
    expect(box.value).toBe('0.5')
    await user.click(screen.getByRole('button', { name: 'Add rule' }))
    expect(session.document().logic?.rules[0]?.cel).toContain('0.5')
  })

  // The form was changed by somebody else in the same moment: what it had before is not to be put over that.
  test('leaves alone what comes from elsewhere before the number typed is drawn', async () => {
    const { session, settle } = await panel('qty')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Maximum' })
    await settle(() => {
      write(box, '300')
      offerFieldWords(session, ['qty'], 'max', 800)
    })
    expect(field(session, 'qty')['max']).toBe(800)
    expect(box.value).toBe('800')
  })

  test('compares with the number typed, and adds no rule without one', async () => {
    const { session, user } = await rules()
    await user.click(screen.getByRole('button', { name: 'Add a rule' }))
    const add = screen.getByRole<HTMLButtonElement>('button', { name: 'Add rule' })
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' })
    expect(add.disabled).toBe(true)
    await user.type(box, '1,234')
    expect(add.disabled).toBe(true)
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
