import { provideZonelessChangeDetection } from '@angular/core'
import type { Type } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/angular'
import { userEvent } from '@testing-library/user-event'
import { createBuilderSession, layoutCommands, treeCommands } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyBuilder } from './builder'
import { FormancyLayoutPane } from './layout-pane'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * What the two trees can be told, by key and by button, and where the focus is afterwards (0289).
 *
 * Both trees by one set of cases, and the same set in `packages/builder-react/src/tree-commands.test.tsx`: a review
 * found the same dozen faults in all four, and each had tests of its own that did not see them.
 */
interface Pane {
  session: BuilderSession
  /** What the pane is drawn in. */
  element: HTMLElement
  press(keys: string): Promise<void>
  click(element: Element): Promise<void>
  /** A change the pane did not make, such as a host's own undo button. */
  outside(change: () => void): Promise<void>
  unmount(): void
}

const mounted = async (component: Type<unknown>, form: FormSchema, inputs: Record<string, unknown> = {}): Promise<Pane> => {
  const session = createBuilderSession(form)
  const view = await render(component, { componentInputs: { session, ...inputs }, providers: [provideZonelessChangeDetection()] })
  const user = userEvent.setup()
  const settle = async (): Promise<void> => {
    await view.fixture.whenStable()
  }
  await settle()
  return {
    session,
    element: view.fixture.nativeElement as HTMLElement,
    // One key at a time, with the render each causes awaited: user-event knows nothing of Angular's.
    press: async (keys) => {
      for (const key of keys.match(/(?:\{\w+>\})+.(?:\{\/\w+\})+|\{[^}]+\}|./g) ?? []) {
        await user.keyboard(key.replace('{Tab}', '[Tab]'))
        await settle()
      }
    },
    click: async (element) => {
      await user.click(element)
      await settle()
    },
    outside: async (change) => {
      change()
      await settle()
    },
    unmount: () => {
      view.fixture.destroy()
      TestBed.resetTestingModule()
      document.body.innerHTML = ''
    },
  }
}
const mountTree = (form: FormSchema): Promise<Pane> => mounted(FormancyBuilder, form, { blocks: [] })
const mountArrangement = (form: FormSchema): Promise<Pane> => mounted(FormancyLayoutPane, form)

const customer = { key: 'customer', type: 'text', label: 'Customer' } as const
const order: FormSchema = {
  specVersion: '2',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      customer,
      { key: 'billing', type: 'group', label: 'Billing address', fields: [{ key: 'city', type: 'text', label: 'City' }] },
      { key: 'email', type: 'text', label: 'Email' },
    ],
  },
}
const empty: FormSchema = { ...order, model: { fields: [] } }
const arranged: FormSchema = {
  ...order,
  model: { fields: [customer, { key: 'city', type: 'text', label: 'City' }, { key: 'email', type: 'text', label: 'Email' }] },
  layouts: [
    {
      name: 'web',
      nodes: [
        { kind: 'row', children: [{ kind: 'field', path: 'customer' }] },
        { kind: 'field', path: 'city' },
        { kind: 'field', path: 'email' },
      ],
    },
  ],
}
const nothingPlaced: FormSchema = { ...arranged, layouts: [{ name: 'web', nodes: [] }] }

const tree = (): HTMLElement => screen.getByRole('tree')
const rows = (): string[] => screen.queryAllByRole('treeitem').map((item) => item.textContent?.trim() ?? '')
const row = (name: string): HTMLElement => screen.getByRole('treeitem', { name })
const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name })
const dialog = (): HTMLElement | null => screen.queryByRole('dialog')
const said = (): string => screen.getByRole('status').textContent?.trim() ?? ''
const focused = (): string => document.activeElement?.textContent?.trim() ?? ''
const chosen = (): string[] => screen.queryAllByRole('treeitem', { selected: true }).map((item) => item.textContent?.trim() ?? '')
/** A dialog's first choice: every button in one but the way out of it, in the order they stand. */
const firstChoice = (): HTMLElement => within(dialog()!).getAllByRole('button')[0]!

/** The two trees, each with a form to work on, one with nothing in it, and what its legend says. */
const trees = [
  {
    tree: 'the structure tree',
    mount: mountTree,
    form: order,
    none: empty,
    add: 'Add a field',
    on: 'Customer',
    container: 'Billing address',
    commands: treeCommands(createBuilderSession(order), { blocks: true }),
  },
  {
    tree: 'the arrangement',
    mount: mountArrangement,
    form: arranged,
    none: nothingPlaced,
    add: 'Add to the arrangement',
    on: 'City',
    container: 'Row with Customer',
    commands: layoutCommands(createBuilderSession(arranged)),
  },
] as const

/** A key as a legend names it, the way a keyboard sends it. */
const pressed = (keys: string): string =>
  keys.startsWith('Ctrl+') ? `{Control>}${keys.slice(5).toLowerCase()}{/Control}` : keys.length === 1 ? keys : `{${keys}}`

describe.each(trees)('$tree', ({ mount, form, none, add, on, container, commands }) => {
  /**
   * The key and the button of a row, side by side to the end of what they start. A button that
   * opened its dialog and then placed nothing passed a check that only looked for the dialog.
   */
  test.each(commands.filter(({ command }) => command !== undefined))('“$what” does with its button what $keys does', async ({ keys, what, command }) => {
    const outcomes: unknown[] = []
    for (const way of ['key', 'button']) {
      const pane = await mount(form)
      await pane.click(row(command === 'unwrap' ? container : on))
      // Something to undo, and for a redo something undone.
      if (command === 'undo' || command === 'redo') await pane.press('{Delete}')
      if (command === 'redo') await pane.press('{Control>}z{/Control}')
      const before = JSON.stringify(pane.session.document())

      if (way === 'key') await pane.press(pressed(keys))
      else await pane.click(button(what))
      const asked: string[] = []
      while (dialog() !== null) {
        asked.push(dialog()!.getAttribute('aria-label') ?? '')
        const confirm = within(dialog()!).queryByRole('button', { name: 'Save block' })
        await pane.click(confirm ?? firstChoice())
      }

      const after = JSON.stringify(pane.session.document())
      // Saving a block hands it to the host and leaves the form as it is.
      if (command !== 'saveBlock') expect(after).not.toBe(before)
      expect(said()).not.toBe('')
      outcomes.push({ after, said: said(), asked })
      pane.unmount()
    }
    expect(outcomes[1]).toEqual(outcomes[0])
  })

  // The button stands between the tree and its dialogs, so Tab reached it before the choices, and
  // Enter opened a second question over the first.
  test('after a key that asks something, Tab goes to the choices', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    for (const { keys } of commands.filter(({ command }) => command === 'add' || command === 'move' || command === 'wrap')) {
      await pane.press(keys)
      await pane.press('{Tab}')
      expect(document.activeElement).toBe(firstChoice())
      await pane.press('{Escape}')
      expect(dialog()).toBeNull()
      expect(focused()).toBe(on)
    }
  })

  // Escape reached a dialog opened from the tree, where the focus was, and none opened by a button.
  test('Escape closes what a button opened, and the tree has the focus', async () => {
    const pane = await mount(form)
    for (const name of [add, 'move the focused ']) {
      await pane.click(screen.queryByRole('button', { name }) ?? button(new RegExp(`^${name}`)))
      expect(dialog()).not.toBeNull()
      await pane.press('{Escape}')
      expect(dialog()).toBeNull()
      expect(tree().contains(document.activeElement)).toBe(true)
    }
  })

  // The dialog kept the row it was opened for, by its place, while the rows moved under it: titled
  // for one item, it moved another.
  test('a question about a row is over once the form is another one', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    await pane.press('m')
    expect(dialog()).not.toBeNull()
    await pane.click(button(/^(remove it|take it out)/))
    expect(dialog()).toBeNull()

    await pane.press('m')
    if (dialog() === null) await pane.click(button(/^move the focused/))
    expect(dialog()).not.toBeNull()
    await pane.outside(() => pane.session.undo())
    expect(dialog()).toBeNull()
  })

  test('a second command takes the place of the question before it', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    await pane.press('m')
    await pane.click(button(add))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(dialog()!.getAttribute('aria-label')).toBe(add)
  })

  // Every key the tree saw, Tab among them, told the next render to fetch the focus. So a button
  // reached by Tab worked once, and the second press went to a row.
  test('a button pressed from the keyboard keeps the focus, and can be pressed again', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    const undo = button('undo')
    await pane.press('{Delete}')
    await pane.press('{Delete}')
    const left = rows().length
    while (document.activeElement !== undo) await pane.press('{Tab}')
    await pane.press('{Enter}')
    expect(document.activeElement).toBe(undo)
    await pane.press(' ')
    expect(document.activeElement).toBe(undo)
    expect(rows().length).toBeGreaterThan(left + 1)
  })

  test('a change made elsewhere leaves the focus where the person went', async () => {
    const pane = await mount(none)
    const elsewhere = document.body.appendChild(document.createElement('input'))
    await pane.press('{Tab}')
    expect(document.activeElement).toBe(tree())
    // The key that leaves the tree is one the tree sees.
    await pane.press('{Tab}')
    elsewhere.focus()
    await pane.outside(() => pane.session.replaceDocument(form))
    expect(rows()).not.toEqual([])
    expect(document.activeElement).toBe(elsewhere)
    elsewhere.remove()
  })

  // The focus is on the button then, where the tree's own keys do not reach.
  test('Ctrl+Z takes back what a button did, from that button', async () => {
    const pane = await mount(form)
    const before = rows()
    await pane.click(row(on))
    await pane.click(button(/^(remove it|take it out)/))
    expect(rows()).not.toEqual(before)
    await pane.press('{Control>}z{/Control}')
    expect(rows()).toEqual(before)
  })

  // With its last row gone there was nothing to give the focus to, so it fell to the page, and the
  // key that would have brought the row back went there too.
  test('the last row can be deleted by key and brought back by key', async () => {
    const pane = await mount(form)
    await pane.click(row(rows()[0]!))
    for (let left = rows().length; left > 0; left = rows().length) await pane.press('{Delete}')
    expect(document.activeElement).toBe(tree())
    await pane.press('{Control>}z{/Control}')
    expect(rows()).toHaveLength(1)
    expect(focused()).toBe(rows()[0])
    await pane.press('a')
    expect(dialog()).not.toBeNull()
  })

  test('the last row can be removed by its button, which keeps the focus and says it has nothing to do', async () => {
    const pane = await mount(form)
    const remove = button(/^(remove it|take it out)/)
    for (let left = rows().length; left > 0; left = rows().length) await pane.click(remove)
    expect(document.activeElement).toBe(remove)
    expect(remove.getAttribute('aria-disabled')).toBe('true')
    const before = pane.session.document()
    await pane.click(remove)
    expect(pane.session.document()).toBe(before)
  })

  test('with no rows, what needs one says so, and the rest is offered', async () => {
    await mount(none)
    for (const { what, command } of commands) {
      if (command === undefined) continue
      const needsARow = !['add', 'addPage', 'undo', 'redo'].includes(command)
      expect(button(what).getAttribute('aria-disabled'), what).toBe(needsARow ? 'true' : null)
    }
  })

  // End set the place to the one before the first, and the row added next was chosen by nobody.
  test('with no rows, the arrows and End leave a place for the first one', async () => {
    const pane = await mount(none)
    await pane.press('{Tab}')
    await pane.press('{ArrowDown}{End}')
    await pane.click(button(add))
    while (dialog() !== null) await pane.click(firstChoice())
    expect(rows()).toHaveLength(1)
    expect(chosen()).toEqual(rows())
    expect(focused()).toBe(rows()[0])
  })

  test('with no rows, Cancel gives the focus to the tree, and a key with nothing to do is left to the page', async () => {
    const pane = await mount(none)
    await pane.click(button(add))
    await pane.click(within(dialog()!).getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(tree())

    const taken: string[] = []
    const listen = (event: KeyboardEvent): void => void (event.defaultPrevented && taken.push(event.key))
    document.addEventListener('keydown', listen)
    await pane.press('u{Delete}{Backspace}m{Escape}')
    document.removeEventListener('keydown', listen)
    expect(taken).toEqual([])
  })

  // The mark of a command that has run stayed up, and the next change on the page, whoever made it,
  // fetched a focus that was nowhere.
  test('and leaves it nowhere, where it was nowhere, after a command as before one', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    await pane.press('{Delete}')
    ;(document.activeElement as HTMLElement).blur()
    await pane.outside(() => pane.session.undo())
    expect(document.activeElement).toBe(document.body)
  })

  test('a question somebody was in, and that a change elsewhere closed, gives the focus to the tree', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    await pane.press('m')
    await pane.press('{Tab}')
    await pane.outside(() => pane.session.removeField(['email']))
    expect(dialog()).toBeNull()
    expect(tree().contains(document.activeElement)).toBe(true)
  })

  // The dialog was there already, so nothing was drawn anew that would have taken the focus.
  test('a button pressed again while its question is open goes to the question, from the start', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    for (const name of [/^move the focused/, add]) {
      await pane.click(button(name))
      const asked = dialog()!.getAttribute('aria-label')
      if (name === add) await pane.click(firstChoice())
      await pane.click(button(name))
      expect(dialog()!.getAttribute('aria-label')).toBe(asked)
      expect(document.activeElement).toBe(dialog())
      await pane.press('{Escape}')
    }
  })

  // The button that moves the form forward goes with the reason for it, and took the focus along.
  test('moving the form to a later version from the add dialog keeps the dialog, and Escape leaves it', async () => {
    const pane = await mount({ ...form, specVersion: '1' })
    await pane.click(button(add))
    for (let step = 0; step < 12; step += 1) {
      const move = within(dialog()!).queryAllByRole('button', { name: /^Move it to version/ })[0]
      if (move === undefined) break
      await pane.click(move)
      expect(dialog()!.contains(document.activeElement)).toBe(true)
    }
    expect(pane.session.document().specVersion).not.toBe('1')
    await pane.press('{Escape}')
    expect(dialog()).toBeNull()
  })

  test('a button with nothing to act on leaves the question that is open', async () => {
    const pane = await mount(none)
    await pane.click(button(add))
    await pane.click(button(/^(remove it|take it out)/))
    expect(dialog()).not.toBeNull()
  })

  // A builder in a dialog of the host's: one press of Escape closed both.
  test('Escape that closes a question is heard by nobody else, and the next one is', async () => {
    const pane = await mount(form)
    let heard = 0
    const listen = (event: KeyboardEvent): void => void (event.key === 'Escape' && (heard += 1))
    document.addEventListener('keydown', listen)
    await pane.click(row(on))
    await pane.press('m')
    await pane.press('{Escape}')
    expect(heard).toBe(0)
    await pane.press('{Escape}')
    document.removeEventListener('keydown', listen)
    expect(heard).toBe(1)
  })

  test('Ctrl+Z with Alt or the Windows key is not the builder’s', async () => {
    const pane = await mount(form)
    await pane.click(row(on))
    await pane.click(button(/^(remove it|take it out)/))
    const left = rows()
    await pane.press('{Control>}{Alt>}z{/Alt}{/Control}')
    await pane.press('{Control>}{Meta>}z{/Meta}{/Control}')
    expect(rows()).toEqual(left)
  })

  // The page names a shadow root's host as what has the focus, and nothing in it.
  test('the focus follows the arrows in a shadow root too', async () => {
    const pane = await mount(form)
    const host = document.body.appendChild(document.createElement('div'))
    const shadow = host.attachShadow({ mode: 'open' })
    shadow.append(pane.element)
    const inside = within(pane.element)
    inside.getAllByRole('treeitem')[0]!.focus()
    await pane.press('{ArrowDown}')
    expect(shadow.activeElement).toBe(inside.getAllByRole('treeitem')[1])
    host.remove()
  })
})

describe('the arrangement', () => {
  /** Two items placed, and a field that is not. */
  const unplaced: FormSchema = {
    ...arranged,
    layouts: [
      {
        name: 'web',
        nodes: [
          { kind: 'field', path: 'customer' },
          { kind: 'field', path: 'city' },
        ],
      },
    ],
  }
  const noArrangement: FormSchema = { ...order, layouts: [] }

  // The question names the field, so it was drawn anew with each letter typed into the field's label,
  // and took the focus out of the box after the first.
  test('a question whose words change leaves the focus where somebody is typing', async () => {
    const pane = await mountArrangement(unplaced)
    const elsewhere = document.body.appendChild(document.createElement('input'))
    await pane.click(button('Add to the arrangement'))
    await pane.click(within(dialog()!).getByRole('button', { name: /Email/ }))
    const asked = dialog()!.getAttribute('aria-label')
    elsewhere.focus()
    await pane.outside(() => pane.session.setFieldProperty(['email'], 'label', 'Email address'))
    expect(dialog()!.getAttribute('aria-label')).not.toBe(asked)
    expect(document.activeElement).toBe(elsewhere)
    elsewhere.remove()
  })

  test('the second question of adding takes the focus as the first did', async () => {
    const pane = await mountArrangement(unplaced)
    await pane.click(button('Add to the arrangement'))
    await pane.click(firstChoice())
    expect(document.activeElement).toBe(dialog())
  })

  // An item is known by its place, for what goes beside it as for where it goes.
  test('the question what to put beside an item is over once the form is another one', async () => {
    const pane = await mountArrangement(arranged)
    await pane.click(row('City'))
    await pane.press('w')
    expect(dialog()).not.toBeNull()
    await pane.outside(() => pane.session.removeField(['customer']))
    expect(dialog()).toBeNull()
  })

  // Its question was kept while there was no arrangement to ask it about, and came back with it.
  test('an arrangement that goes takes its question along', async () => {
    const pane = await mountArrangement(noArrangement)
    await pane.click(button('Add an arrangement'))
    expect(document.activeElement).toBe(tree())
    await pane.press('a')
    expect(dialog()).not.toBeNull()
    await pane.outside(() => pane.session.undo())
    await pane.outside(() => pane.session.redo())
    expect(screen.queryByRole('tree')).not.toBeNull()
    expect(dialog()).toBeNull()
  })

  test('Ctrl+Z is heard where there is no arrangement', async () => {
    const pane = await mountArrangement(noArrangement)
    await pane.outside(() => pane.session.setFieldProperty(['email'], 'label', 'Changed'))
    button('Add an arrangement').focus()
    await pane.press('{Control>}z{/Control}')
    expect(JSON.stringify(pane.session.document())).not.toContain('Changed')
  })
})

// The box has an undo of its own, for what was typed in it.
test('Ctrl+Z in the name of a block is the box’s, and Escape leaves the box', async () => {
  const pane = await mountTree(order)
  await pane.click(row('Customer'))
  await pane.press('d')
  const before = pane.session.document()
  await pane.press('b')
  const name = screen.getByRole('textbox', { name: 'Block name' })
  expect(document.activeElement).toBe(name)
  await pane.press('{Control>}z{/Control}')
  expect(pane.session.document()).toBe(before)
  await pane.press('{Escape}')
  expect(dialog()).toBeNull()
})
