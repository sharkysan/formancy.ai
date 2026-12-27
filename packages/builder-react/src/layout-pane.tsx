import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { BuilderSession, LayoutCommand, LayoutLocation } from '@formancy/builder-core'
import type { FormSchema, LayoutNode } from '@formancy/spec'
import { layoutDropLocation } from '@formancy/builder-core'
import { describeLayoutTarget, flattenLayout, nameOfPath } from '@formancy/builder-core'
import {
  layoutRowKeys,
  addLayoutAndSay,
  dropLayoutAndSay,
  historyCommandFor,
  isAboutARow,
  layoutCommandFor,
  layoutCommands,
  moveLayoutAndSay,
  redoAndSay,
  removeLayoutAndSay,
  undoAndSay,
  unwrapLayoutAndSay,
  wrapAndSay,
  wrapCandidates,
} from '@formancy/builder-core'
import type { LayoutTreeNode } from '@formancy/builder-core'
import { CommandDialog } from './command-dialog.js'
import { CommandLegend } from './command-legend.js'
import { LayoutAdd } from './layout-add.js'
import { useBuilder } from './use-builder.js'
import { useTreeFocus } from './use-tree-focus.js'

/**
 * The arrangement editor: rows, columns and sections, moved by keyboard first.
 *
 * Same shape and the same order of construction as the structure editor, for
 * the same reason — WCAG 2.2 SC 2.5.7 wants an equivalent alternative to every
 * dragging movement, and the way to get one is to write it before the drag
 * rather than after. Dragging here is a second route to commands that already
 * work without it.
 *
 * Why a separate pane rather than a mode of the structure tree: the model
 * answers "what does this form collect" and the layout answers "where does it
 * appear", and a field can be in the model without being in the layout. One
 * tree that showed both would have to pretend those are the same question.
 */

export interface LayoutPaneProps {
  session: BuilderSession
  /** Which arrangement to edit. Defaults to the first one the form has. */
  layout?: string
  /** The tree's accessible name, before the arrangement's own. The session's words by default. */
  label?: string
  /**
   * The node the person is on, whenever that changes, as its index path — or `null`
   * when the arrangement is empty.
   *
   * The pane keeps owning its own focus; this only reports it. A consumer uses it to
   * show a property panel beside the tree, which is how a layout node's `span`,
   * `columns` and `label` became settable at all.
   */
  onSelect?: (path: readonly number[] | null) => void
}

export function FormancyLayoutPane({ session, layout, label, onSelect }: LayoutPaneProps): ReactElement {
  const view = useBuilder(session)
  // The words, the offer and every sentence a command produces come from
  // builder-core, shared with the Angular pane: the two had drifted into offering
  // different things for one document (0116).
  const { text } = session
  const layouts = view.document.layouts ?? []
  const name = layout ?? layouts[0]?.name

  const [focusedIndex, setFocusedIndex] = useState(0)
  const [moving, setMoving] = useState<Asked | null>(null)
  /**
   * The item waiting to be paired into a row.
   *
   * The same two-step shape the move command uses — press the key, then choose
   * from a list — rather than a second idiom to learn. The focused item is the
   * one that ends up FIRST in the row, because a rule somebody can state beats
   * an order that depends on document position.
   */
  const [wrapping, setWrapping] = useState<Asked | null>(null)
  /**
   * The add conversation, while it is open: about which arrangement, and which time it was asked,
   * so that asking again starts it over. Its three steps are `LayoutAdd`'s.
   */
  const [adding, setAdding] = useState<{ layout: string; time: number } | null>(null)
  const times = useRef(0)
  const [announcement, setAnnouncement] = useState('')
  const hint = useId()
  const [dragging, setDragging] = useState<readonly number[] | null>(null)
  const [dropTarget, setDropTarget] = useState<{ index: number; edge: 'before' | 'after' } | null>(null)

  // Both are about one item of one form, and an item is known by its place: in another form that
  // place is somebody else's.
  if (moving !== null && moving.document !== view.document) setMoving(null)
  if (wrapping !== null && wrapping.document !== view.document) setWrapping(null)
  // And this about one arrangement, which may go and come back while nobody is asking.
  if (adding !== null && adding.layout !== name) setAdding(null)

  const items = name === undefined ? [] : flattenLayout(view.document, name, session.text)
  const count = items.length

  // On the ITEM across an edit and not on the number, as the structure tree is: during render for the reason given there.
  const keys = layoutRowKeys(items)
  const listing = keys.join('|')
  const listed = useRef(listing)
  const focusedKey = useRef<string | null>(null)
  if (listed.current !== listing) {
    listed.current = listing
    const at = focusedKey.current === null ? -1 : keys.indexOf(focusedKey.current)
    if (at !== -1 && at !== focusedIndex) setFocusedIndex(at)
  }

  const index = count === 0 ? 0 : Math.min(focusedIndex, count - 1)
  const focused = items[index]
  focusedKey.current = keys[index] ?? null
  // Report the focused node outward, so a consumer can show a property panel beside
  // the tree without reading our DOM. Keyed on the PATH rather than the index: an edit
  // that reorders the arrangement leaves the index pointing at a different node.
  const selectedPath = focused === undefined ? null : focused.path.join('.')
  useEffect(() => {
    onSelect?.(selectedPath === null ? null : selectedPath.split('.').map(Number))
    // `onSelect` is deliberately absent: a consumer passing an inline arrow would
    // otherwise make this fire on every render of theirs.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onSelect is absent so an inline arrow from a consumer does not fire this on every render
  }, [selectedPath])

  const unplaced = name === undefined ? [] : session.unplacedFields(name)

  const dialogOpen = moving !== null || wrapping !== null || adding !== null
  const { tree, rows, settle } = useTreeFocus(index, dialogOpen, view.document)

  const announce = useCallback((message: string) => setAnnouncement(message), [])

  const targetsFor = (what: LayoutNode | readonly number[]): Array<{ location: LayoutLocation; label: string }> => {
    if (name === undefined) return []
    const from = Array.isArray(what) ? (what as readonly number[]) : undefined
    return session.validLayoutTargets(name, what).map((location) => ({
      location,
      label: describeLayoutTarget(view.document, location, from, session.text),
    }))
  }

  /** One command, from its key or from its button (0289). */
  const run = (command: LayoutCommand): void => {
    // About the item somebody is on, and an arrangement that places nothing has none: said by the
    // button already.
    if (focused === undefined && isAboutARow(command)) return
    // One question at a time, and the last one asked is the one that is meant.
    closeDialogs()
    settle()
    switch (command) {
      case 'add':
        if (name === undefined) return
        times.current += 1
        setAdding({ layout: name, time: times.current })
        return
      case 'undo':
        announce(undoAndSay(session))
        return
      case 'redo':
        announce(redoAndSay(session))
        return
      default:
        if (focused !== undefined && name !== undefined) runOn(focused, name, command)
    }
  }

  const runOn = (focused: LayoutTreeNode, name: string, command: Exclude<LayoutCommand, 'add' | 'undo' | 'redo'>): void => {
    switch (command) {
      case 'move':
        // An empty palette is a real answer — the only row in a layout has
        // nowhere else to be — and saying so beats opening an empty dialog.
        if (targetsFor(focused.path).length === 0) announce(text('said.nowhereToMove', { name: focused.name }))
        else setMoving({ item: focused, document: view.document })
        return
      case 'wrap':
        // Saying so beats opening an empty dialog: a form with one item in its
        // arrangement has nothing to pair with.
        if (wrapCandidates(items, focused).length === 0) announce(text('said.nothingBeside', { name: focused.name }))
        else setWrapping({ item: focused, document: view.document })
        return
      case 'unwrap':
        announce(unwrapLayoutAndSay(session, { layout: name, path: focused.path }))
        return
      case 'remove':
        // Said plainly by builder-core: the field is still collected, it only has
        // no place in this arrangement. Anything else reads as a deletion.
        // By its number from here on: a second one that is the same in everything would be taken for it.
        focusedKey.current = null
        announce(removeLayoutAndSay(session, { layout: name, path: focused.path }))
        return
    }
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>): void => {
    // Let the browser have its own shortcuts. Undo and redo are the pane's, below.
    if (event.altKey || event.metaKey || event.ctrlKey) return

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setFocusedIndex(Math.max(0, Math.min(index + 1, count - 1)))
        return
      case 'ArrowUp':
        event.preventDefault()
        setFocusedIndex(Math.max(index - 1, 0))
        return
      case 'Home':
        event.preventDefault()
        setFocusedIndex(0)
        return
      case 'End':
        event.preventDefault()
        setFocusedIndex(Math.max(0, count - 1))
        return
      default:
        break
    }

    const command = layoutCommandFor(event.key)
    // A command about an item is nobody's key where there is none.
    if (command === undefined || (focused === undefined && isAboutARow(command))) return
    event.preventDefault()
    run(command)
  }

  /**
   * What is heard wherever in the pane the focus is: the way out of a dialog, and undo and redo.
   *
   * On the pane rather than on the document, so it cannot swallow a key from anything else on the
   * page.
   */
  const onPaneKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape' && dialogOpen) {
      event.preventDefault()
      // Not the host's dialog as well, where the builder stands in one.
      event.stopPropagation()
      cancelDialog()
      return
    }
    if (!event.ctrlKey || event.altKey || event.metaKey) return
    const command = historyCommandFor(event.key)
    if (command === undefined) return
    event.preventDefault()
    run(command)
  }

  const closeDialogs = (): void => {
    setAdding(null)
    setMoving(null)
    setWrapping(null)
  }

  const cancelDialog = (): void => {
    closeDialogs()
    settle()
  }

  const completeWrap = (partner: LayoutTreeNode): void => {
    const subject = wrapping?.item
    setWrapping(null)
    if (subject === undefined || name === undefined) return

    // The focused item first, so the order is the one the person chose rather
    // than the one the document happened to have.
    announce(wrapAndSay(session, name, subject.path, partner.path))
    settle()
  }

  const completeMove = (target: { location: LayoutLocation; label: string }): void => {
    const node = moving?.item
    setMoving(null)
    if (node === undefined || name === undefined) return

    announce(moveLayoutAndSay(session, { layout: name, path: node.path }, target))
    settle()
  }

  const guide = (
    <div data-formancy-part="tree-guide">
      {name === undefined ? null : (
        <p id={hint} data-formancy-part="tree-hint">
          {text('layout.hint')}
        </p>
      )}
      {/* One polite region for this pane. role="status" already implies
          aria-live="polite"; setting both announces everything twice. */}
      <p role="status" data-formancy-part="layout-status">
        {announcement}
      </p>
    </div>
  )

  if (name === undefined) {
    return (
      <div data-formancy-part="layout-pane" onKeyDown={onPaneKeyDown}>
        {guide}
        <p data-formancy-part="layout-empty">{text('layout.none')}</p>
        <button
          type="button"
          onClick={() => {
            announce(addLayoutAndSay(session))
            settle()
          }}
        >
          {text('layout.addLayout')}
        </button>
      </div>
    )
  }

  return (
    <div data-formancy-part="layout-pane" onKeyDown={onPaneKeyDown}>
      {guide}
      <ul
        ref={tree}
        role="tree"
        aria-describedby={hint}
        aria-label={text('layout.treeName', { label: label ?? text('layout.label'), name })}
        data-formancy-part="layout-tree"
        tabIndex={count === 0 ? 0 : -1}
        // Once, on the tree. Keys bubble from the focused item, and a handler
        // on both fires every command twice.
        onKeyDown={onKeyDown}
      >
        {items.map((row, position) => (
          <li
            key={row.path.join('.')}
            ref={(element) => {
              rows.current[position] = element
            }}
            role="treeitem"
            aria-level={row.depth + 1}
            aria-selected={position === index}
            data-formancy-part="layout-node"
            data-kind={row.node.kind}
            tabIndex={position === index ? 0 : -1}
            onFocus={() => setFocusedIndex(position)}
            // The focus brings it here already, except where a tap does not move the focus.
            onClick={() => setFocusedIndex(position)}
            draggable
            data-dragging={dragging !== null && samePath(dragging, row.path) ? 'true' : undefined}
            data-drop={dropTarget?.index === position ? dropTarget.edge : undefined}
            onDragStart={(event) => {
              setDragging(row.path)
              event.dataTransfer.effectAllowed = 'move'
              // Some browsers refuse to start a drag without data set.
              event.dataTransfer.setData('text/plain', row.path.join('.'))
            }}
            onDragEnd={() => {
              setDragging(null)
              setDropTarget(null)
            }}
            onDragOver={(event) => {
              if (dragging === null) return
              const edge = edgeOf(event)
              // Only a legal drop shows an indicator and accepts one. Allowing
              // one the session will refuse means the row snaps back with no
              // explanation.
              if (layoutDropLocation(view.document, name, dragging, row.path, edge) === undefined) {
                setDropTarget(null)
                return
              }
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setDropTarget({ index: position, edge })
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={(event) => {
              event.preventDefault()
              const from = dragging
              setDragging(null)
              setDropTarget(null)
              if (from === null) return

              const location = layoutDropLocation(view.document, name, from, row.path, edgeOf(event))
              if (location === undefined) return

              // Through the same live region the keyboard path uses, so a drag
              // is not a silent command for somebody who uses both — and naming
              // what moved, which "Moved." did not.
              // And the one that moved is the one that is meant next, by a key as well.
              focusedKey.current = keys[items.findIndex(({ path }) => samePath(path, from))] ?? null
              announce(dropLayoutAndSay(session, { layout: name, path: from }, location))
              settle()
            }}
          >
            {row.name}
          </li>
        ))}
      </ul>

      {count === 0 ? <p data-formancy-part="layout-empty">{text('layout.placesNothing')}</p> : null}

      <button type="button" data-formancy-part="tree-add" onClick={() => run('add')}>
        {text('layout.addTitle')}
      </button>

      {unplaced.length === 0 ? null : (
        <div data-formancy-part="layout-unplaced">
          {/* Named, not hidden. A field the only arrangement leaves out is
              collected by the form and invisible to everyone filling it in,
              and that is exactly the mistake this pane can prevent. */}
          <h3>{text('layout.unplaced')}</h3>
          <ul>
            {unplaced.map((path) => (
              <li key={path}>{nameOfPath(view.document, path)}</li>
            ))}
          </ul>
        </div>
      )}

      {adding === null ? null : (
        <LayoutAdd
          key={adding.time}
          session={session}
          layout={name}
          onSaid={(said) => {
            announce(said)
            settle()
          }}
          onClose={cancelDialog}
        />
      )}

      {wrapping === null ? null : (
        <CommandDialog part="layout-wrap" label={text('layout.wrapTitle', { name: wrapping.item.name })}>
          <p>{text('layout.wrapHelp', { name: wrapping.item.name })}</p>
          <ul>
            {wrapCandidates(items, wrapping.item).map((candidate) => (
              <li key={candidate.path.join('.')}>
                <button type="button" onClick={() => completeWrap(candidate)}>
                  {candidate.name}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => cancelDialog()}>
            {text('dialog.cancel')}
          </button>
        </CommandDialog>
      )}

      {moving === null ? null : (
        <CommandDialog part="layout-move" label={text('tree.moveTitle', { name: moving.item.name })}>
          <ul>
            {targetsFor(moving.item.path).map((target) => (
              <li key={`${target.location.parent.join('.')}:${String(target.location.index)}`}>
                <button type="button" onClick={() => completeMove(target)}>
                  {target.label}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => cancelDialog()}>
            {text('dialog.cancel')}
          </button>
        </CommandDialog>
      )}

      <CommandLegend part="layout-keys" commands={layoutCommands(session)} hasRow={focused !== undefined} onRun={run} />
    </div>
  )
}

/** The item a question is about, and the form it was asked of. */
interface Asked {
  readonly item: LayoutTreeNode
  readonly document: FormSchema
}

/** Which half of the row the pointer is over. */
function edgeOf(event: React.DragEvent<HTMLElement>): 'before' | 'after' {
  const box = event.currentTarget.getBoundingClientRect()
  return event.clientY < box.top + box.height / 2 ? 'before' : 'after'
}

function samePath(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((step, at) => b[at] === step)
}
