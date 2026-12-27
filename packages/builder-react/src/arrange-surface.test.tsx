import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createPortal } from 'react-dom'
import { createBuilderSession } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyArrangeSurface } from './arrange-surface.js'

afterEach(cleanup)

/**
 * Arranging on the preview.
 *
 * The rendered form stands in for `@formancy/react` here, carrying the two
 * attributes that package emits and nothing else — which is the point: this
 * surface works off inert markup, and depending on the real renderer would
 * hide whether that is still true.
 */
const schema = (): FormSchema => ({
  specVersion: '1',
  id: 'arranged',
  title: 'Sign-up',
  model: {
    fields: [
      { key: 'first', type: 'text', label: 'First name' },
      { key: 'last', type: 'text', label: 'Last name' },
      { key: 'email', type: 'text', label: 'Email' },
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
        { kind: 'field', path: 'email' },
      ],
    },
  ],
})

/** What `@formancy/react` renders for that layout, reduced to the attributes. */
function Preview() {
  return (
    <div>
      <div data-formancy-part="layout-row" data-formancy-layout-path="0">
        <div data-formancy-part="field" data-formancy-field-path="first">
          First name
        </div>
        <div data-formancy-part="field" data-formancy-field-path="last">
          Last name
        </div>
      </div>
      <div data-formancy-part="field" data-formancy-field-path="email">
        Email
      </div>
    </div>
  )
}

const open = (): BuilderSession => createBuilderSession(schema())

const surfaceWith = (session: BuilderSession, enabled = true) =>
  render(
    <FormancyArrangeSurface session={session} layout="web" enabled={enabled}>
      <Preview />
    </FormancyArrangeSurface>,
  )

const fieldNamed = (text: string): HTMLElement => screen.getByText(text)

/** jsdom has no DataTransfer, and the surface writes to the one it is given. */
const transfer = (): object => ({
  effectAllowed: '',
  dropEffect: '',
  setData: () => undefined,
  getData: () => '',
})

/**
 * A drag event that actually carries coordinates.
 *
 * jsdom has no `DragEvent`, and Testing Library's fallback drops `clientX` and
 * `clientY` on the floor — so `fireEvent.dragOver(el, { clientX: -1 })` arrives
 * with both undefined and every comparison against a midpoint comes out the
 * same way. Which half of an element a pointer is over is the whole decision
 * this surface makes, so it is dispatched as a `MouseEvent`, which keeps them.
 */
const dragEvent = (type: string, at: { clientX: number; clientY: number }, dataTransfer: object): Event => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...at })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  return event
}

const NOWHERE = { clientX: 0, clientY: 0 }

/** One whole drag, as the browser fires it: start, over, drop. */
const drag = (from: HTMLElement, to: HTMLElement, at: { clientX: number; clientY: number }): void => {
  const dataTransfer = transfer()
  fireEvent(from, dragEvent('dragstart', NOWHERE, dataTransfer))
  fireEvent(to, dragEvent('dragover', at, dataTransfer))
  fireEvent(to, dragEvent('drop', at, dataTransfer))
}

const boxOf = (element: HTMLElement, side: 'start' | 'end'): { clientX: number; clientY: number } => {
  const box = element.getBoundingClientRect()
  // jsdom gives every element a zero rectangle, so the midpoint is 0 and the
  // half a point falls in is decided by its sign. Said here once rather than
  // left as an unexplained -1 in every test.
  return side === 'start' ? { clientX: box.left - 1, clientY: box.top - 1 } : { clientX: box.left + 1, clientY: box.top + 1 }
}

describe('enabling', () => {
  test('off, nothing is draggable and the form is only a form', () => {
    const session = open()
    surfaceWith(session, false)

    expect(document.querySelectorAll('[data-arrangeable="true"]')).toHaveLength(0)
    expect(document.querySelector('[data-formancy-part="arrange-surface"]')).toBeNull()
  })

  test('on, every node that maps to the arrangement is picked out', () => {
    surfaceWith(open())

    // The row, and the three fields. Nothing else in the preview maps to a
    // layout node, and marking something that cannot be moved would offer a
    // drag that always fails.
    expect(document.querySelectorAll('[data-arrangeable="true"]')).toHaveLength(4)
  })
})

describe('what somebody sees of it', () => {
  test('says that a question can be dragged, and what the side of another is for, only where it can', () => {
    // The form was drawn with dashed frames and not a word, and that two questions can stand side by side was found by accident.
    const { unmount } = surfaceWith(open())
    expect(screen.getByText('Drag a question to move it. Drop it at another’s side to put the two next to each other.')).toBeTruthy()
    unmount()
    surfaceWith(open(), false)
    expect(screen.queryByText('Drag a question to move it. Drop it at another’s side to put the two next to each other.')).toBeNull()
  })

  test('marks the question that is held, until it is let go of or dropped', () => {
    // A theme fades it, as a row of either tree: on the form nothing showed which one was held.
    const session = open()
    surfaceWith(session)
    const held = () => [...document.querySelectorAll('[data-dragging]')].map((element) => element.getAttribute('data-formancy-field-path'))
    const email = document.querySelector<HTMLElement>('[data-formancy-field-path="email"]')!
    fireEvent(email, dragEvent('dragstart', NOWHERE, transfer()))
    expect(held()).toEqual(['email'])
    fireEvent(email, dragEvent('dragend', NOWHERE, transfer()))
    expect(held()).toEqual([])
    fireEvent(email, dragEvent('dragstart', NOWHERE, transfer()))
    fireEvent(email, dragEvent('drop', NOWHERE, transfer()))
    expect(held()).toEqual([])
  })
})

describe('dropping', () => {
  test('a field outside a row joins it, and the session is what changed', () => {
    const session = open()
    surfaceWith(session)

    drag(fieldNamed('Email'), fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))

    expect(session.document().layouts?.[0]?.nodes).toEqual([
      {
        kind: 'row',
        children: [
          { kind: 'field', path: 'email' },
          { kind: 'field', path: 'first' },
          { kind: 'field', path: 'last' },
        ],
      },
    ])
  })

  test('the move is announced, because a silent drag is a silent edit', () => {
    surfaceWith(open())

    drag(fieldNamed('Email'), fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))

    expect(screen.getByRole('status').textContent).toContain('Moved to')
  })

  test('is taken back by the key for it, straight after the drop', () => {
    // The hand that dropped it is on the pointer and the keyboard was nowhere, so the key every program takes a step back by did nothing.
    const session = open()
    surfaceWith(session)
    const before = session.document()

    drag(fieldNamed('Email'), fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))
    expect(session.document()).not.toEqual(before)

    const here = document.activeElement ?? document.body
    fireEvent.keyDown(here, { key: 'z', ctrlKey: true })
    expect(session.document()).toEqual(before)
    expect(screen.getByRole('status').textContent).toBe('Undone.')
    fireEvent.keyDown(here, { key: 'y', ctrlKey: true })
    expect(session.document()).not.toEqual(before)
  })

  test('and in a box of the form that key is the box’s', () => {
    const session = open()
    render(
      <FormancyArrangeSurface session={session} layout="web" enabled>
        <Preview />
        <input aria-label="Email" />
      </FormancyArrangeSurface>,
    )
    drag(fieldNamed('Email'), fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))
    const moved = session.document()

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Email' }), { key: 'z', ctrlKey: true })
    expect(session.document()).toBe(moved)

    // One inside a host's own element says it is the element.
    const own = document.createElement('div')
    const inside = document.createElement('input')
    own.attachShadow({ mode: 'open' }).append(inside)
    fieldNamed('Email').append(own)
    fireEvent(inside, new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, composed: true, cancelable: true }))
    expect(session.document()).toBe(moved)
  })

  test('and round the form something that says it is not to be written in is no box', () => {
    const session = open()
    render(
      <div contentEditable={false}>
        <FormancyArrangeSurface session={session} layout="web" enabled>
          <Preview />
        </FormancyArrangeSurface>
      </div>,
    )
    const before = session.document()
    drag(fieldNamed('Email'), fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'z', ctrlKey: true })
    expect(session.document()).toEqual(before)
  })

  test('a key pressed in what the form opens elsewhere on the page is not the form’s', () => {
    // React hands it up through who drew it, wherever it stands: a dialog of the host's own took the arrangement back.
    const session = open()
    render(
      <FormancyArrangeSurface session={session} layout="web" enabled>
        <Preview />
        {createPortal(<button type="button">Elsewhere</button>, document.body)}
      </FormancyArrangeSurface>,
    )
    drag(fieldNamed('Email'), fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))
    const moved = session.document()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Elsewhere' }), { key: 'z', ctrlKey: true })
    expect(session.document()).toBe(moved)
  })

  test('a whole row can be picked up, not only the fields in it', () => {
    const session = open()
    surfaceWith(session)

    const row = document.querySelector<HTMLElement>('[data-formancy-layout-path="0"]')!
    drag(row, fieldNamed('Email'), boxOf(fieldNamed('Email'), 'end'))

    expect(session.document().layouts?.[0]?.nodes[0]).toEqual({ kind: 'field', path: 'email' })
  })

  test('a drop onto itself changes nothing and pushes nothing onto undo', () => {
    const session = open()
    surfaceWith(session)

    drag(fieldNamed('Email'), fieldNamed('Email'), boxOf(fieldNamed('Email'), 'start'))

    expect(session.canUndo()).toBe(false)
  })

  test('a row cannot be dropped into its own child', () => {
    const session = open()
    surfaceWith(session)

    const row = document.querySelector<HTMLElement>('[data-formancy-layout-path="0"]')!
    drag(row, fieldNamed('First name'), boxOf(fieldNamed('First name'), 'start'))

    expect(session.canUndo()).toBe(false)
  })

  test('a drop with nothing picked up does nothing', () => {
    const session = open()
    surfaceWith(session)

    fireEvent(fieldNamed('Email'), dragEvent('drop', boxOf(fieldNamed('Email'), 'start'), transfer()))

    expect(session.canUndo()).toBe(false)
  })
})

describe('dropping on the side to make a row', () => {
  /**
   * The pointer route for what `w` does in the arrangement pane, added after it
   * rather than before — WCAG 2.2 SC 2.5.7 is satisfied by that keyboard path
   * existing, and this calls the same `wrapLayoutNodes` command.
   *
   * These tests give the target a real rectangle. jsdom reports every element as
   * zero-sized, and a side zone measured as a fraction of zero width covers
   * everything except one exact coordinate — which would also have quietly
   * turned every existing drop above into a side drop. The surface therefore
   * requires a MINIMUM WIDTH before it offers side zones at all, which is a real
   * rule and not a test accommodation: a 20px-wide side zone is one nobody can
   * aim at.
   */
  const withBox = (element: HTMLElement, box: { left: number; width: number }): void => {
    element.getBoundingClientRect = () => ({
      left: box.left,
      right: box.left + box.width,
      width: box.width,
      top: 0,
      bottom: 40,
      height: 40,
      x: box.left,
      y: 0,
      toJSON: () => ({}),
    })
  }

  test('dropping on the left of a field puts both in a row, dragged one first', () => {
    const session = open()
    surfaceWith(session)
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 400 })

    // x = 10 is inside the left zone of a 400px box.
    drag(fieldNamed('First name'), target, { clientX: 10, clientY: 20 })

    expect(session.document().layouts?.[0]?.nodes).toEqual([
      { kind: 'row', children: [{ kind: 'field', path: 'last' }] },
      {
        kind: 'row',
        children: [
          { kind: 'field', path: 'first' },
          { kind: 'field', path: 'email' },
        ],
      },
    ])
  })

  test('dropping on the right puts the dragged one second', () => {
    const session = open()
    surfaceWith(session)
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 400 })

    drag(fieldNamed('First name'), target, { clientX: 390, clientY: 20 })

    const nodes = JSON.stringify(session.document().layouts?.[0]?.nodes)
    // The side aimed at is what decides the order, which is the whole point of
    // having two zones rather than one.
    expect(nodes.indexOf('email')).toBeLessThan(nodes.indexOf('first'))
  })

  test('read right to left, the right side is the start, so the dragged one comes first', () => {
    // A line starts at its right edge in Arabic or Hebrew. The zones were measured
    // from the left whatever the page read, so aiming there put the dragged field
    // second — beside its target, on the side the author had not pointed at.
    document.body.dir = 'rtl'
    try {
      const session = open()
      surfaceWith(session)
      const target = fieldNamed('Email')
      withBox(target, { left: 0, width: 400 })

      drag(fieldNamed('First name'), target, { clientX: 390, clientY: 20 })

      const nodes = JSON.stringify(session.document().layouts?.[0]?.nodes)
      expect(nodes.indexOf('first')).toBeLessThan(nodes.indexOf('email'))
    } finally {
      document.body.removeAttribute('dir')
    }
  })

  test('the middle still moves it above or below, as it did', () => {
    const session = open()
    surfaceWith(session)
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 400 })

    // x = 200 is the middle; y above the midpoint means "before".
    drag(fieldNamed('First name'), target, { clientX: 200, clientY: 5 })

    // A move, not a wrap: the existing gesture is unchanged by the new one.
    expect(screen.getByRole('status').textContent).toContain('Moved to')
  })

  test('a narrow element offers no side zone at all', () => {
    const session = open()
    surfaceWith(session)
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 40 })

    drag(fieldNamed('First name'), target, { clientX: 1, clientY: 5 })

    // 40px wide leaves no zone anybody could aim at, so it stays a move. This
    // is also what keeps jsdom's zero-sized rectangles from turning every drop
    // in this file into a side drop.
    expect(screen.getByRole('status').textContent).toContain('Moved to')
  })

  test('the row it makes is announced, not silent', () => {
    surfaceWith(open())
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 400 })

    drag(fieldNamed('First name'), target, { clientX: 10, clientY: 20 })

    expect(screen.getByRole('status').textContent).toContain('side by side')
  })

  test('the indicator says which side, so it is not a guess', () => {
    surfaceWith(open())
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 400 })
    const dataTransfer = transfer()

    fireEvent(fieldNamed('First name'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(target, dragEvent('dragover', { clientX: 10, clientY: 20 }, dataTransfer))

    // Distinct from 'before'/'after', or somebody aiming for a row sees the
    // same line they get for a move.
    expect(target.dataset['drop']).toBe('wrap-start')
  })

  test('it will not wrap something with itself', () => {
    const session = open()
    surfaceWith(session)
    const before = JSON.stringify(session.document().layouts)
    const target = fieldNamed('Email')
    withBox(target, { left: 0, width: 400 })

    drag(target, target, { clientX: 10, clientY: 20 })

    expect(JSON.stringify(session.document().layouts)).toBe(before)
  })
})

describe('the indicator', () => {
  test('is drawn only where the session would accept a drop', () => {
    surfaceWith(open())

    const dataTransfer = transfer()
    fireEvent(fieldNamed('Email'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(fieldNamed('First name'), dragEvent('dragover', boxOf(fieldNamed('First name'), 'start'), dataTransfer))

    // Showing one over an illegal target promises a move that will not happen,
    // which is how a field ends up snapping back with no explanation.
    expect(fieldNamed('First name').dataset['drop']).toMatch(/before$/)
  })

  test('inside a row it is drawn down the side the field will land on, not across the top', () => {
    surfaceWith(open())

    const dataTransfer = transfer()
    fireEvent(fieldNamed('Email'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(fieldNamed('First name'), dragEvent('dragover', boxOf(fieldNamed('First name'), 'start'), dataTransfer))

    // Reported as "the drag and drop is strange". Inside a row the drop lands to
    // the LEFT of the field, and the indicator was a line across its TOP: the
    // stylesheet had a left-edge rule for row children and a top-edge rule for
    // every field, with equal weight, and the later one won. The value now names
    // the axis, so no two rules compete for it.
    expect(fieldNamed('First name').dataset['drop']).toBe('inline-before')
  })
})

describe('a form that another renderer drew', () => {
  test('a question in a row is known to be in one through the elements of its component', () => {
    // The playground draws the form with Angular on this surface, and Angular leaves an element round each component. The parent was asked,
    // which was one of those: a drop beside a question in a row built a row inside its half.
    render(
      <FormancyArrangeSurface session={open()} layout="web" enabled>
        <div data-formancy-part="layout-row" data-formancy-layout-path="0">
          <span>
            <div data-formancy-part="field" data-formancy-field-path="first">
              First name
            </div>
          </span>
        </div>
        <div data-formancy-part="field" data-formancy-field-path="email">
          Email
        </div>
      </FormancyArrangeSurface>,
    )
    const over = screen.getByText('First name')
    const dataTransfer = transfer()
    fireEvent(screen.getByText('Email'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(over, dragEvent('dragover', boxOf(over, 'start'), dataTransfer))
    expect(over.dataset['drop']).toMatch(/^inline-/)
  })
})

describe('in a table', () => {
  /**
   * A table lays its children out in columns, so they are side by side exactly
   * as a row's are. It was not treated that way: only a direct `layout-row`
   * parent counted, so a field in a two-column table was offered side zones,
   * and a drop there built a new row INSIDE a half-width cell -- where it had
   * no room, and the dropped field landed below the target rather than beside
   * it. Measured in the playground on "Language on the gift card".
   */
  const tableSchema = (): FormSchema => ({
    specVersion: '2',
    id: 'tabled',
    title: 'Extras',
    model: {
      fields: [
        { key: 'a', type: 'text', label: 'Alpha' },
        { key: 'b', type: 'text', label: 'Beta' },
        { key: 'c', type: 'text', label: 'Gamma' },
        { key: 'd', type: 'text', label: 'Delta' },
      ],
    },
    layouts: [
      {
        name: 'web',
        nodes: [
          {
            kind: 'table',
            columns: 2,
            children: [
              { kind: 'field', path: 'a' },
              { kind: 'field', path: 'b' },
              { kind: 'field', path: 'c', span: 'all' },
            ],
          },
          { kind: 'field', path: 'd' },
        ],
      },
    ],
  })

  /** A table's children, one of them wrapped in the cell a span produces. */
  function TablePreview() {
    return (
      <div>
        <div data-formancy-part="layout-table" data-formancy-layout-path="0">
          <div data-formancy-part="field" data-formancy-field-path="a">
            Alpha
          </div>
          <div data-formancy-part="field" data-formancy-field-path="b">
            Beta
          </div>
          <div data-formancy-part="layout-cell" data-span="all">
            <div data-formancy-part="field" data-formancy-field-path="c">
              Gamma
            </div>
          </div>
        </div>
        <div data-formancy-part="field" data-formancy-field-path="d">
          Delta
        </div>
      </div>
    )
  }

  const wide = (element: HTMLElement): void => {
    element.getBoundingClientRect = () => ({ left: 0, right: 400, width: 400, top: 0, bottom: 40, height: 40, x: 0, y: 0, toJSON: () => ({}) })
  }

  const tableSurface = (session: BuilderSession) =>
    render(
      <FormancyArrangeSurface session={session} layout="web" enabled>
        <TablePreview />
      </FormancyArrangeSurface>,
    )

  test('the side of a field in a table moves among its cells rather than nesting a row', () => {
    const session = createBuilderSession(tableSchema())
    tableSurface(session)
    const target = fieldNamed('Beta')
    wide(target)

    // x = 390 is where a side zone would be on a field outside a container.
    drag(fieldNamed('Delta'), target, { clientX: 390, clientY: 20 })

    expect(screen.getByRole('status').textContent).toContain('Moved to')
    expect(JSON.stringify(session.document().layouts)).not.toContain('"row"')
  })

  test('a spanning cell does not hide that its field is in a table', () => {
    const session = createBuilderSession(tableSchema())
    tableSurface(session)
    const target = fieldNamed('Gamma')
    wide(target)

    // The span wraps the field in a `layout-cell`, so its parent is the cell and
    // not the table -- which is exactly the step the first version did not take.
    drag(fieldNamed('Delta'), target, { clientX: 10, clientY: 20 })

    expect(screen.getByRole('status').textContent).toContain('Moved to')
    expect(JSON.stringify(session.document().layouts)).not.toContain('"row"')
  })

  test('the indicator in a table is drawn down the side, as in a row', () => {
    tableSurface(createBuilderSession(tableSchema()))
    const target = fieldNamed('Beta')
    wide(target)
    const dataTransfer = transfer()

    fireEvent(fieldNamed('Delta'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(target, dragEvent('dragover', { clientX: 390, clientY: 20 }, dataTransfer))

    expect(target.dataset['drop']).toBe('inline-after')
  })

  test('is cleared when the pointer leaves', () => {
    surfaceWith(open())

    const dataTransfer = transfer()
    fireEvent(fieldNamed('Email'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(fieldNamed('First name'), dragEvent('dragover', boxOf(fieldNamed('First name'), 'start'), dataTransfer))
    fireEvent(fieldNamed('First name'), dragEvent('dragleave', NOWHERE, transfer()))

    expect(fieldNamed('First name').dataset['drop']).toBeUndefined()
  })

  test('is cleared when the drag is abandoned', () => {
    surfaceWith(open())

    const dataTransfer = transfer()
    fireEvent(fieldNamed('Email'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(fieldNamed('First name'), dragEvent('dragover', boxOf(fieldNamed('First name'), 'start'), dataTransfer))
    fireEvent(fieldNamed('Email'), dragEvent('dragend', NOWHERE, transfer()))

    expect(fieldNamed('First name').dataset['drop']).toBeUndefined()
  })
})

describe('dropping in the space between two nodes', () => {
  /**
   * The browser reports a pointer in the gap between two fields as over their
   * container, since nothing else is there. Aimed at the container, a field dropped
   * between two others in a section landed above or below the whole section; between
   * two top-level fields, where the form itself carries no layout path, nothing was
   * offered. Inserting between two siblings without aiming at either was the one
   * arranging gesture the roadmap listed as missing.
   */
  const gapSchema = (): FormSchema => ({
    specVersion: '1',
    id: 'gaps',
    title: 'Contact',
    model: {
      fields: [
        { key: 'first', type: 'text', label: 'First name' },
        { key: 'last', type: 'text', label: 'Last name' },
        { key: 'email', type: 'text', label: 'Email' },
        { key: 'phone', type: 'text', label: 'Phone' },
      ],
    },
    layouts: [
      {
        name: 'web',
        nodes: [
          {
            kind: 'section',
            label: 'Name',
            children: [
              { kind: 'field', path: 'first' },
              { kind: 'field', path: 'last' },
            ],
          },
          { kind: 'field', path: 'email' },
          { kind: 'field', path: 'phone' },
        ],
      },
    ],
  })

  /** A section with a heading and two fields, then two fields on their own. */
  function GapPreview() {
    return (
      <form aria-label="Contact preview">
        <div data-formancy-part="layout-section" data-formancy-layout-path="0">
          <p>Name</p>
          <div data-formancy-part="field" data-formancy-field-path="first">
            First name
          </div>
          <div data-formancy-part="field" data-formancy-field-path="last">
            Last name
          </div>
        </div>
        <div data-formancy-part="field" data-formancy-field-path="email">
          Email
        </div>
        <div data-formancy-part="field" data-formancy-field-path="phone">
          Phone
        </div>
      </form>
    )
  }

  /** Where each element was drawn, top to bottom, 400 wide: jsdom draws nothing. */
  const drawn = (element: HTMLElement, top: number, bottom: number): void => {
    element.getBoundingClientRect = () => ({ left: 0, right: 400, width: 400, top, bottom, height: bottom - top, x: 0, y: top, toJSON: () => ({}) })
  }

  const section = (): HTMLElement => document.querySelector<HTMLElement>('[data-formancy-layout-path="0"]')!

  /**
   * The section from 0 to 140, its heading on top and its fields 20 apart; then Email
   * and Phone below it, 20 apart again.
   */
  const gapSurface = (session: BuilderSession) => {
    render(
      <FormancyArrangeSurface session={session} layout="web" enabled>
        <GapPreview />
      </FormancyArrangeSurface>,
    )
    drawn(section(), 0, 140)
    drawn(fieldNamed('First name'), 40, 80)
    drawn(fieldNamed('Last name'), 100, 140)
    drawn(fieldNamed('Email'), 160, 200)
    drawn(fieldNamed('Phone'), 220, 260)
  }

  const nodesOf = (session: BuilderSession) => session.document().layouts?.[0]?.nodes

  test('between two fields in a section, the drop lands between them', () => {
    const session = createBuilderSession(gapSchema())
    gapSurface(session)

    // y = 90 is the gap between First name (40–80) and Last name (100–140), which the
    // browser reports as the section. Aimed at the section, Phone went below it.
    drag(fieldNamed('Phone'), section(), { clientX: 200, clientY: 90 })

    expect(nodesOf(session)?.[0]).toMatchObject({
      kind: 'section',
      children: [
        { kind: 'field', path: 'first' },
        { kind: 'field', path: 'phone' },
        { kind: 'field', path: 'last' },
      ],
    })
    expect(screen.getByRole('status').textContent).toContain('between First name and Last name')
  })

  test('between two top-level fields, where nothing on screen names a node, too', () => {
    const session = createBuilderSession(gapSchema())
    gapSurface(session)

    // y = 150 is between the section (to 140) and Email (from 160). The form carries no
    // layout path, so no drop was offered here at all.
    drag(fieldNamed('Phone'), screen.getByRole('form', { name: 'Contact preview' }), {
      clientX: 200,
      clientY: 150,
    })

    expect(nodesOf(session)?.map((node) => (node.kind === 'field' ? node.path : node.kind))).toEqual(['section', 'phone', 'email'])
  })

  test('the line is drawn on the nearer neighbour, on the side the gap is', () => {
    const session = createBuilderSession(gapSchema())
    gapSurface(session)
    const dataTransfer = transfer()

    fireEvent(fieldNamed('Phone'), dragEvent('dragstart', NOWHERE, dataTransfer))
    fireEvent(section(), dragEvent('dragover', { clientX: 200, clientY: 95 }, dataTransfer))

    // Nearer Last name, so above it — and not on the section, which is not where it lands.
    expect(fieldNamed('Last name').dataset['drop']).toBe('before')
    expect(section().dataset['drop']).toBeUndefined()
  })

  test('a gap beside the field being dragged moves nothing, so it offers nothing', () => {
    const session = createBuilderSession(gapSchema())
    gapSurface(session)
    const before = JSON.stringify(nodesOf(session))

    // Between Email and Phone, dragging Phone: the gap is where it already is.
    drag(fieldNamed('Phone'), screen.getByRole('form', { name: 'Contact preview' }), {
      clientX: 200,
      clientY: 210,
    })

    expect(JSON.stringify(nodesOf(session))).toBe(before)
  })

  test("over a section's own heading, the section is still what is aimed at", () => {
    const session = createBuilderSession(gapSchema())
    gapSurface(session)

    // y = 10 is the heading, above the section's fields: not between two of them. The
    // top half of the section means before it, as it always did.
    drag(fieldNamed('Phone'), section(), { clientX: 200, clientY: 10 })

    expect(nodesOf(session)?.map((node) => (node.kind === 'field' ? node.path : node.kind))).toEqual(['phone', 'section', 'email'])
  })
})

describe('when something other than this surface redraws the preview', () => {
  /**
   * The marks were put on when this surface rendered, and the preview is not always
   * redrawn then. The playground holds its Angular preview inside this surface, and
   * Angular replaces that markup after a drop on its own schedule; a field a rule shows
   * is mounted by its own slot without this surface rendering at all. Either way the
   * new elements carried no mark and could not be picked up — measured in Chromium,
   * the Angular preview went from 33 nodes that could be dragged to none after one
   * drop, and the canton appeared unmarked when Switzerland was chosen.
   */
  const redraw = (field: string, name: string): HTMLElement => {
    const before = fieldNamed(name)
    const after = document.createElement('div')
    after.dataset['formancyPart'] = 'field'
    after.dataset['formancyFieldPath'] = field
    after.textContent = name
    before.replaceWith(after)
    return after
  }

  test('what it draws can be picked up', async () => {
    surfaceWith(open())

    const email = redraw('email', 'Email')

    await waitFor(() => expect(email.dataset['arrangeable']).toBe('true'))
    expect(email.draggable).toBe(true)
  })

  test('and is let go of when arranging stops', async () => {
    const session = open()
    const view = surfaceWith(session)
    const email = redraw('email', 'Email')
    await waitFor(() => expect(email.dataset['arrangeable']).toBe('true'))

    view.rerender(
      <FormancyArrangeSurface session={session} layout="web" enabled={false}>
        <Preview />
      </FormancyArrangeSurface>,
    )

    expect(email.dataset['arrangeable']).toBeUndefined()
    expect(email.draggable).toBe(false)
  })
})

describe('a repeater on the preview', () => {
  /**
   * A repeater names itself on its fieldset, and its rows name their fields —
   * `items[0].name` — which no arrangement places. The surface took the nearest element
   * naming anything, so a pointer on a row stopped at the row's field, found no node, and
   * aimed at nothing: the repeater could be dropped on only by its legend.
   */
  const repeaterSchema = (): FormSchema => ({
    specVersion: '1',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        {
          key: 'items',
          type: 'repeater',
          label: 'Items',
          fields: [{ key: 'name', type: 'text', label: 'Name' }],
        },
        { key: 'email', type: 'text', label: 'Email' },
      ],
    },
    layouts: [
      {
        name: 'web',
        nodes: [
          { kind: 'field', path: 'items' },
          { kind: 'field', path: 'email' },
        ],
      },
    ],
  })

  /** What a renderer draws for it: the repeater's fieldset, a row, and the row's field. */
  function RepeaterPreview() {
    return (
      <div>
        <fieldset data-formancy-part="repeater" data-formancy-field-path="items">
          <legend>Items</legend>
          <div data-formancy-part="row">
            <div data-formancy-part="field" data-formancy-field-path="items[0].name">
              Name
            </div>
          </div>
        </fieldset>
        <div data-formancy-part="field" data-formancy-field-path="email">
          Email
        </div>
      </div>
    )
  }

  const repeaterSurface = (session: BuilderSession) =>
    render(
      <FormancyArrangeSurface session={session} layout="web" enabled>
        <RepeaterPreview />
      </FormancyArrangeSurface>,
    )

  test('it can be picked up, and a row’s field cannot be on its own', () => {
    repeaterSurface(createBuilderSession(repeaterSchema()))

    expect(screen.getByRole('group', { name: 'Items' }).dataset['arrangeable']).toBe('true')
    expect(fieldNamed('Name').dataset['arrangeable']).toBeUndefined()
  })

  test('a drop on one of its rows is a drop on the repeater', () => {
    const session = createBuilderSession(repeaterSchema())
    repeaterSurface(session)

    // jsdom draws nothing, so the row's top half is any point above zero.
    drag(fieldNamed('Email'), fieldNamed('Name'), boxOf(fieldNamed('Name'), 'start'))

    expect(session.document().layouts?.[0]?.nodes).toEqual([
      { kind: 'field', path: 'email' },
      { kind: 'field', path: 'items' },
    ])
  })
})
