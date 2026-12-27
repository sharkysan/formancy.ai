import { provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { afterEach, describe, expect, test } from 'vitest'
import { render, screen, within } from '@testing-library/angular'
import { userEvent } from '@testing-library/user-event'
import { createBuilderSession, paletteEntries } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyBuilder } from './builder'

/**
 * The structure tree, which must behave as the React one does.
 *
 * The same assertions as `packages/builder-react/src/builder.test.tsx`, by role
 * and accessible name — the restriction [0034](../../../docs/decisions/0034-accessible-name-only.md)
 * puts on the conformance drivers, applied here for the same reason. A builder
 * whose tree cannot be queried by role and name is one a screen reader cannot
 * use, so the query style is the accessibility contract rather than a testing
 * preference.
 *
 * The conformance fixtures cannot carry these: their vocabulary is filling in
 * and clicking on a rendered FORM, and there is no way to say "press `m` and
 * choose a destination" in it. So the parity is held here, deliberately and by
 * hand, exactly as the renderers hold the signature control.
 */
afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

const schema: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'customer', type: 'text', label: 'Customer' },
      {
        key: 'billing',
        type: 'group',
        label: 'Billing address',
        fields: [
          { key: 'street', type: 'text', label: 'Street' },
          { key: 'city', type: 'text', label: 'City' },
        ],
      },
    ],
  },
}

interface Mounted {
  session: BuilderSession
  /** Flush the render a change causes, as `press` and `click` already do. */
  settle(): Promise<void>
  /** A keystroke, with the render it causes awaited. */
  press(keys: string): Promise<void>
  /** A click, likewise. */
  click(element: Element): Promise<void>
  /** Tab into the tree. */
  tab(): Promise<void>
}

/**
 * Mount the builder, and flush after every interaction.
 *
 * Zoneless Angular runs effects on a change-detection cycle, and `userEvent`
 * knows nothing about Angular's scheduler — so a keystroke set the signal and
 * the effect that moves focus had not run by the time the assertion read
 * `document.activeElement`. React's testing library does this inside `act`; here
 * it is said out loud, which is the honest version: the component is idiomatic
 * and the test waits for the framework rather than the component working around
 * the test.
 */
const mount = async (form: FormSchema = schema, inputs: { onArrange?: () => void } = {}): Promise<Mounted> => {
  const session = createBuilderSession(form)
  const view = await render(FormancyBuilder, {
    componentInputs: { session, ...inputs },
    providers: [provideZonelessChangeDetection()],
  })
  await view.fixture.whenStable()

  const user = userEvent.setup()
  const settle = async (): Promise<void> => {
    await view.fixture.whenStable()
  }
  return {
    session,
    settle,
    press: async (keys) => {
      await user.keyboard(keys)
      await settle()
    },
    click: async (element) => {
      await user.click(element)
      await settle()
    },
    tab: async () => {
      await user.tab()
      await settle()
    },
  }
}

const keys = (): string[] => screen.getAllByRole('treeitem').map((item) => item.textContent?.trim() ?? '')

/** A dialog's choices, which are its buttons minus the way out of it. */
const choices = (dialog: HTMLElement): HTMLElement[] =>
  within(dialog)
    .getAllByRole('button')
    .filter((button) => !/cancel/i.test(button.textContent ?? ''))

describe('what the tree says of itself', () => {
  test('that a question can be dragged, to who reads and to who listens', async () => {
    // As in the React builder: nothing said so, and the word was nowhere on the page.
    await mount()
    const hint = screen.getByText('Drag a question to move it, or press m.')
    expect(screen.getByRole('tree').getAttribute('aria-describedby')).toBe(hint.id)
    expect(hint.compareDocumentPosition(screen.getByRole('tree')) & Node.DOCUMENT_POSITION_FOLLOWING, 'before the tree').toBeTruthy()
  })

  test('and leads to the arrangement, where the host has one to show and the form is drawn by it', async () => {
    const arranged: FormSchema = { ...schema, layouts: [{ name: 'web', nodes: [{ kind: 'field', path: 'customer' }] }] }
    let asked = 0
    const { click } = await mount(arranged, { onArrange: () => (asked += 1) })
    await click(screen.getByRole('button', { name: 'Arrange the form' }))
    expect(asked).toBe(1)
  })

  test.each([
    ['a host that has none to show', { ...schema, layouts: [{ name: 'web', nodes: [] }] }, {}],
    ['a form that has none', schema, { onArrange: () => undefined }],
  ])('but not for %s', async (_, form, inputs) => {
    await mount(form, inputs)
    expect(screen.queryByRole('button', { name: 'Arrange the form' })).toBeNull()
  })

  test('and is on a question that was just added, so that what is set beside it is that one’s', async () => {
    const { click } = await mount()
    await click(screen.getByRole('button', { name: 'Add a field' }))
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Number' }))
    await click(choices(screen.getByRole('dialog'))[1]!)
    const selected = screen.getAllByRole('treeitem').filter((row) => row.getAttribute('aria-selected') === 'true')
    expect(selected.map(({ textContent }) => textContent?.trim())).toEqual(['Number'])
    expect(document.activeElement).toBe(selected[0])
  })
})

describe('the structure tree', () => {
  test('is one tab stop, not one per field', async () => {
    const { tab } = await mount()

    await tab()

    // A hundred-field form must not cost a hundred tabs to get past. Roving
    // tabindex: exactly one item is reachable, and arrows do the rest.
    expect(screen.getAllByRole('treeitem').filter((item) => item.tabIndex === 0)).toHaveLength(1)
    expect(document.activeElement?.textContent?.trim()).toBe('Customer')
  })

  test('arrows walk it in the order a person reads the form', async () => {
    const { press, tab } = await mount()
    await tab()

    await press('{ArrowDown}')
    expect(document.activeElement?.textContent?.trim()).toBe('Billing address')

    await press('{ArrowDown}')
    expect(document.activeElement?.textContent?.trim()).toBe('Street')

    await press('{ArrowUp}')
    expect(document.activeElement?.textContent?.trim()).toBe('Billing address')
  })

  test('lists a container before what is inside it, with the depth said out loud', async () => {
    await mount()

    expect(keys()).toEqual(['Customer', 'Billing address', 'Street', 'City'])
    // `aria-level` is how a screen reader announces nesting; indentation is not.
    const levels = screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-level'))
    expect(levels).toEqual(['1', '1', '2', '2'])
  })

  test('Home and End go to the ends, because a long form is a long walk', async () => {
    const { press, tab } = await mount()
    await tab()

    await press('{End}')
    expect(document.activeElement?.textContent?.trim()).toBe('City')

    await press('{Home}')
    expect(document.activeElement?.textContent?.trim()).toBe('Customer')
  })

  test('Delete removes the focused field and says so', async () => {
    const { session, press, tab } = await mount()
    await tab()

    await press('{Delete}')

    expect(session.document().model.fields.map((field) => field.key)).toEqual(['billing'])
    expect(screen.getByRole('status').textContent).toMatch(/removed/i)
  })

  test('and a refusal is announced rather than swallowed', async () => {
    // Every command here reports through one live region. A command that failed
    // silently would leave somebody pressing the key again.
    const { press, tab } = await mount()
    await tab()

    await press('u')

    expect(screen.getByRole('status').textContent).toMatch(/nothing inside/i)
  })

  test('Ctrl+Z undoes, and Ctrl+Y puts it back', async () => {
    const { session, press, tab } = await mount()
    await tab()
    await press('{Delete}')

    await press('{Control>}z{/Control}')
    expect(session.document().model.fields.map((field) => field.key)).toEqual(['customer', 'billing'])

    await press('{Control>}y{/Control}')
    expect(session.document().model.fields.map((field) => field.key)).toEqual(['billing'])
  })

  test('the tree keeps the keyboard after a command, or the next key goes nowhere', async () => {
    // Removing the focused row detaches it from the document and focus falls to
    // <body>. Without putting it back the tree silently stops responding, which
    // is the defect the React builder has a flag for.
    const { press, tab } = await mount()
    await tab()

    await press('{Delete}')

    expect(document.activeElement?.getAttribute('role')).toBe('treeitem')
  })
})

describe('adding a field', () => {
  test('a opens a palette of types, described rather than listed', async () => {
    const { press, tab } = await mount()
    await tab()

    await press('a')

    const palette = screen.getByRole('dialog', { name: /add a field/i })
    // Every type the document's spec version allows, derived rather than counted
    // here: a palette that quietly shrank would otherwise still pass a number.
    expect(choices(palette).length).toBeGreaterThanOrEqual(paletteEntries('1').length)
  })

  test('and choosing one then a destination inserts it there', async () => {
    const { session, press, tab, click } = await mount()
    await tab()
    await press('a')

    // The first type the palette offers, whatever it is called: the names come
    // from the spec's own titles and this case is about the two steps, not about
    // which word the first one uses.
    await click(choices(screen.getByRole('dialog'))[0]!)
    // The second step: where it goes, in words rather than as an index.
    await click(choices(screen.getByRole('dialog'))[0]!)

    expect(session.document().model.fields.length).toBe(3)
    expect(screen.getByRole('status').textContent).toMatch(/added/i)
  })

  test('Escape leaves the palette without adding anything', async () => {
    const { session, press, tab } = await mount()
    await tab()
    await press('a')

    await press('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(session.document().model.fields.length).toBe(2)
    // And the keyboard comes back to the tree rather than being left in a
    // dialog that is gone.
    expect(document.activeElement?.getAttribute('role')).toBe('treeitem')
  })
})

describe('moving a field', () => {
  test('m offers every destination as a sentence, not as a number', async () => {
    const { press, tab } = await mount()
    await tab()

    await press('m')

    const dialog = screen.getByRole('dialog', { name: /move/i })
    const labels = choices(dialog).map((button) => button.textContent?.trim() ?? '')
    expect(labels.length).toBeGreaterThan(0)
    for (const label of labels) expect(label).not.toMatch(/^\d+$/)
  })

  test('and choosing one moves the field, which is the keyboard half of a drag', async () => {
    // WCAG 2.2 SC 2.5.7: the keyboard path has to do the same job as the
    // pointer, not a reduced one. It was built first here for that reason.
    const { session, press, tab, click } = await mount()
    await tab()
    await press('m')

    const dialog = screen.getByRole('dialog', { name: /move/i })
    await click(choices(dialog).find(({ textContent }) => textContent?.trim() === 'Billing address, before Street')!)

    expect(session.document().model.fields.map((field) => field.key)).toEqual(['billing'])
    expect(screen.getByRole('status').textContent).toMatch(/moved/i)
    // And stays on it, though its path is another in there: the next key was about the row that had taken its place.
    expect(document.activeElement?.textContent?.trim()).toBe('Customer')
  })

  test('and a field with nowhere legal to go is told so, rather than shown an empty dialog', async () => {
    const { press, tab } = await mount({
      specVersion: '1',
      id: 'one',
      title: 'One',
      model: { fields: [{ key: 'only', type: 'text', label: 'Only' }] },
    })
    await tab()

    await press('m')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(/cannot be moved/i)
  })
})

describe('making and unmaking a wizard', () => {
  test('p makes the form a wizard and says what it did to the fields', async () => {
    const { session, press, tab } = await mount()
    await tab()

    await press('p')

    const fields = session.document().model.fields
    expect(fields.map((field) => field.type)).toEqual(['page'])
    expect(fields[0]?.fields?.map((field) => field.key)).toEqual(['customer', 'billing'])
    expect(screen.getByRole('status').textContent).toMatch(/2 fields|two fields/i)
  })

  test('u takes the page away again and keeps the questions', async () => {
    const { session, press, tab } = await mount()
    await tab()
    await press('p')
    await press('{Home}')

    await press('u')

    expect(session.document().model.fields.map((field) => field.key)).toEqual(['customer', 'billing'])
    expect(screen.getByRole('status').textContent).toMatch(/wizard/i)
  })
})

describe('what the tree says it is', () => {
  test('every shortcut is listed, so it can be found without being told', async () => {
    await mount()

    // The legend is how somebody discovers `m` and `Delete`. A command missing
    // from it is a command only its author knows about.
    for (const key of ['a', 'm', 'p', 'u', 'Delete']) {
      expect(screen.getByText(key), `no legend entry for ${key}`).toBeTruthy()
    }
  })

  test('and carries the part names a theme dresses, with the React builder spelling', async () => {
    await mount()

    const parts = [...document.querySelectorAll('[data-formancy-part]')].map((element) => element.getAttribute('data-formancy-part'))
    for (const part of ['builder', 'builder-tree', 'builder-node', 'builder-keys']) {
      expect(parts, `no ${part}`).toContain(part)
    }
  })
})

/*
 * Dragging is a SECOND way to reach commands that already work without it. WCAG
 * 2.2 SC 2.5.7 wants an equivalent alternative to every dragging movement, and
 * the way to get one is to write it first — which is the order this was built
 * in, so removing the drag would lose the convenience and nothing else.
 */
describe('dragging', () => {
  const dragFromTo = (from: string, to: string, edge: 'top' | 'bottom'): void => {
    const source = screen.getByRole('treeitem', { name: from })
    const target = screen.getByRole('treeitem', { name: to })

    const dataTransfer = {
      effectAllowed: '',
      dropEffect: '',
      setData: () => undefined,
      getData: () => '',
    }

    // Dispatched as MouseEvents rather than through a DragEvent helper. jsdom
    // has no DragEvent, and the fallback drops `clientY` — so both edges arrive
    // as `undefined` and every drop lands below the target, which is half of
    // what this code decides. jsdom also gives every element a zero-sized box,
    // so the midpoint is 0 and the sign of clientY picks the edge.
    const at = (type: string): Event => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientY: edge === 'top' ? -1 : 1,
      })
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
      return event
    }

    source.dispatchEvent(at('dragstart'))
    target.dispatchEvent(at('dragover'))
    target.dispatchEvent(at('drop'))
  }

  test('a field can be dragged to another position', async () => {
    const { settle } = await mount()

    // Dropped below "City", which is inside the group — so it lands inside the
    // group, after City. That is the drop model's answer and not an accident:
    // where a row sits in the TREE is where the field goes.
    dragFromTo('Customer', 'City', 'bottom')
    await settle()

    expect(keys()).toEqual(['Billing address', 'Street', 'City', 'Customer'])
  })

  test('what was dragged is what the next key is about, in another group as well', async () => {
    const { settle, press } = await mount()
    screen.getByRole('treeitem', { name: 'Customer' }).focus()
    dragFromTo('Customer', 'City', 'top')
    await settle()
    expect(document.activeElement?.textContent?.trim()).toBe('Customer')
    await press('{Delete}')
    expect(keys()).toEqual(['Billing address', 'Street', 'City'])
  })

  test('and after an undo of that as well, where its path is the old one again', async () => {
    const { settle, press } = await mount()
    screen.getByRole('treeitem', { name: 'Customer' }).focus()
    dragFromTo('Customer', 'City', 'top')
    await settle()
    await press('{Control>}z{/Control}')
    expect(keys()).toEqual(['Customer', 'Billing address', 'Street', 'City'])
    await press('{Delete}')
    expect(keys()).toEqual(['Billing address', 'Street', 'City'])
  })

  test('a drop is announced by the name of the field that moved, not the row it landed on', async () => {
    const { settle } = await mount()

    // Both builders named the drop handler's own argument — the row under the
    // pointer — so this said "Moved City."
    dragFromTo('Customer', 'City', 'bottom')
    await settle()

    expect(screen.getByRole('status').textContent?.trim()).toBe('Moved Customer.')
  })

  test('the upper half of a row means before it, not after', async () => {
    // The other half of the decision, and the one a test that loses clientY
    // silently cannot reach.
    const { session, settle } = await mount()

    dragFromTo('City', 'Street', 'top')
    await settle()

    const billing = session.document().model.fields.find((field) => field.key === 'billing')
    expect(billing?.fields?.map((field) => field.key)).toEqual(['city', 'street'])
  })

  test('a drop the session would refuse is not offered', async () => {
    // An indicator over an illegal target promises a move that will not happen,
    // and a field that snaps back has told somebody nothing.
    const { session, settle } = await mount()
    const before = JSON.stringify(session.document())

    // A container onto something inside itself.
    dragFromTo('Billing address', 'Street', 'bottom')
    await settle()

    expect(JSON.stringify(session.document())).toBe(before)
  })

  test('and a drop is announced through the same region the keyboard uses', async () => {
    // A drag that changes the document silently is a change somebody using a
    // screen reader with a pointer never hears about.
    const { settle } = await mount()

    dragFromTo('Customer', 'City', 'bottom')
    await settle()

    expect(keys()).toEqual(['Billing address', 'Street', 'City', 'Customer'])
    expect(screen.getByRole('status').textContent).toMatch(/moved/i)
  })

  test('the keyboard path still works afterwards, because it never depended on this', async () => {
    const { press, settle } = await mount()

    dragFromTo('Customer', 'City', 'bottom')
    await settle()
    // From the question that was dragged, which has the focus: a Tab would leave the list.
    await press('{ArrowUp}')

    expect(document.activeElement?.textContent?.trim()).toBe('City')
  })
})

describe('d duplicates the focused field', () => {
  // A copy straight after the original, its rules with it, said aloud (0192) — the React
  // builder's case, and listed in the legend as every other command is.
  test('puts a copy after it and says so', async () => {
    const { session, press, tab } = await mount({
      specVersion: '4',
      id: 'contact',
      title: 'Contact',
      model: {
        fields: [
          { key: 'email', type: 'text', label: 'Email' },
          { key: 'phone', type: 'text', label: 'Phone' },
        ],
      },
    })
    await tab()
    await press('d')

    expect(session.document().model.fields.map((field) => field.key)).toEqual(['email', 'email2', 'phone'])
    expect(screen.getByRole('status').textContent).toBe('Duplicated Email.')
    expect(screen.getByText('d')).toBeTruthy()
  })
})
