import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { BuildPane } from './build-pane.js'
import { TranslationsTab } from './translations-tab.js'

afterEach(cleanup)

/**
 * The three-pane inspector: structure on the left, the form in the middle, its
 * properties on the right.
 *
 * What is worth testing here is only what this file decides, since the panes
 * themselves are tested in `@formancy/builder-react`: that the JSON text
 * follows the document so the JSON view and Publish cannot see something
 * different from the builder, that Publish is refused while the document is,
 * and that the preview renders through the arrangement — without which moving
 * two fields into a row changes nothing anybody can see.
 */
const schema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact us',
  model: {
    fields: [
      { key: 'first', type: 'text', label: 'First name' },
      { key: 'last', type: 'text', label: 'Last name' },
    ],
  },
  layouts: [
    {
      name: 'web',
      nodes: [
        {
          kind: 'row',
          children: [
            { kind: 'field', path: 'first' },
            { kind: 'field', path: 'last' },
          ],
        },
      ],
    },
  ],
}

const mount = (over: { source?: string } = {}) => {
  const onChange = vi.fn<(next: string) => void>()
  render(<BuildPane source={over.source ?? JSON.stringify(schema)} onChange={onChange} />)
  return { onChange }
}

describe('opening', () => {
  test('a document the validator refuses sends you to the JSON view', () => {
    mount({ source: '{ not json' })

    // A session opened on an invalid document makes every later refusal
    // ambiguous: you cannot tell whether your command broke the form or
    // merely failed to fix it.
    expect(screen.getByRole('heading', { name: /cannot be opened in the builder/ })).toBeTruthy()
  })

  // Every form was called one that cannot be opened until the builder had it, which somebody with many
  // questions could read.
  test('and nothing is said of one before the builder has looked at it', () => {
    const before = { source: JSON.stringify(schema), onChange: () => undefined }
    expect(renderToString(<BuildPane {...before} />)).not.toContain('cannot be opened')
    expect(renderToString(<TranslationsTab {...before} model={undefined} />)).not.toContain('cannot be opened')
  })

  test('a valid one gives the three panes', () => {
    mount()

    expect(screen.getByRole('tree', { name: 'Form structure' })).toBeTruthy()
  })
})

describe('the JSON follows the document', () => {
  test('on open, so the JSON view shows what the builder built', async () => {
    const { onChange } = mount()

    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(JSON.parse(onChange.mock.calls[0]?.[0] as string)).toEqual(schema)
  })

  test('and after every edit', async () => {
    const user = userEvent.setup()
    const { onChange } = mount()
    await waitFor(() => expect(onChange).toHaveBeenCalled())

    screen.getByRole('treeitem', { name: 'Last name' }).focus()
    await user.keyboard('{Delete}')

    await waitFor(() => {
      const latest = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] as string
      expect(JSON.parse(latest).model.fields).toHaveLength(1)
    })
  })
})

describe('the arrangement editor', () => {
  test('is a switch in the pane header, not a separate screen', async () => {
    const user = userEvent.setup()
    mount()

    await user.click(screen.getByRole('button', { name: 'Arrangement' }))

    expect(screen.getByRole('tree', { name: /Arrangement/ })).toBeTruthy()
    expect(screen.queryByRole('tree', { name: 'Form structure' })).toBeNull()
  })

  test('takes the keyboard with it when it is asked for over the list', async () => {
    // The button goes with the list, and what had the focus with it: the next Tab began at the top of the page.
    const user = userEvent.setup()
    mount()
    await user.click(screen.getByRole('button', { name: 'Arrange the form' }))
    expect(screen.getByRole('tree', { name: /Arrangement/ }).contains(document.activeElement)).toBe(true)
  })
})

describe('the preview', () => {
  test('renders through the arrangement, or editing one would change nothing visible', () => {
    const { container } = render(<BuildPane source={JSON.stringify(schema)} onChange={vi.fn()} />)

    expect(container.querySelector('[data-formancy-part="layout-row"]')).toBeTruthy()
  })

  test('says what the engine refused, verbatim, rather than rendering nothing', () => {
    mount({
      source: JSON.stringify({
        ...schema,
        logic: { rules: [{ kind: 'visible', target: 'first', cel: 'this is not CEL' }] },
      }),
    })

    // `@formancy/spec` sits below `@formancy/expressions` and cannot compile
    // CEL, so a document like this is structurally valid and the builder holds
    // it quite happily. The engine is what refuses it, and publish refuses it
    // for the same reason — so the preview has to show the compiler's own
    // words rather than an empty pane.
    expect(screen.getByText(/Unexpected character/)).toBeTruthy()
  })

  test('shows a form that asks who is filling it in as somebody holding no role sees it', () => {
    // Nobody is filling the preview in, so it says no role, as every preview does (0261). Built with
    // no roles at all, the engine refused a sound document, and the author saw that sentence where
    // the form should be, for a document a server with its senders' roles publishes (0263).
    mount({
      source: JSON.stringify({
        ...schema,
        specVersion: '7',
        logic: { rules: [{ kind: 'disabled', target: 'last', cel: '!hasRole("reviewer")' }] },
      }),
    })

    expect(screen.getByLabelText<HTMLInputElement>('Last name').disabled).toBe(true)
    expect(screen.queryByText(/capabilities\.roles/)).toBeNull()
  })
})

describe('undo and redo', () => {
  test('start disabled and follow the session', async () => {
    const user = userEvent.setup()
    mount()

    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo).toHaveProperty('disabled', true)

    screen.getByRole('treeitem', { name: 'Last name' }).focus()
    await user.keyboard('{Delete}')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Undo' })).toHaveProperty('disabled', false))

    await user.click(screen.getByRole('button', { name: 'Undo' }))

    await waitFor(() => expect(within(screen.getByRole('tree', { name: 'Form structure' })).getAllByRole('treeitem')).toHaveLength(2))
  })
})
