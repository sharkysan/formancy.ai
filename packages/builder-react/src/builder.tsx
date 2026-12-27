import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { BuilderBlock, BuilderSession, BuilderText, Location, TreeCommand } from '@formancy/builder-core'
import { blockTargets, dropLocation } from '@formancy/builder-core'
import { newFieldOfType, nextSpecVersion, paletteEntries, typesNeedingUpgrade } from '@formancy/builder-core'
import {
  addedField,
  addPageAndSay,
  dropAndSay,
  historyCommandFor,
  insertAndSay,
  insertBlockAndSay,
  isAboutARow,
  moveAndSay,
  redoAndSay,
  removeAndSay,
  saveBlockAndSay,
  treeCommandFor,
  treeCommands,
  undoAndSay,
  unwrapAndSay,
  duplicateAndSay,
  upgradeAndSay,
} from '@formancy/builder-core'
import { CommandDialog } from './command-dialog.js'
import { CommandLegend } from './command-legend.js'
import { useBuilder } from './use-builder.js'
import { useTreeFocus } from './use-tree-focus.js'
import type { MoveTarget } from './use-builder.js'
import { nameOf } from '@formancy/builder-core'
import type { TreeNode } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'

/**
 * The structure editor, driven entirely from the keyboard.
 *
 * Built in this order on purpose. WCAG 2.2 SC 2.5.7 requires every drag
 * operation to have a single-pointer or keyboard alternative, and the reliable
 * way to get one is to build it first — a drag surface written first is a drag
 * surface shipped first, with the keyboard path filed as a follow-up that
 * competes with features. There is no drag here yet, and when there is, it will
 * be a second way to reach these same commands rather than the only way.
 *
 * Follows the ARIA tree pattern: one tab stop for the whole tree (roving
 * tabindex), arrows to move within it, and commands on the focused item.
 */

export interface BuilderProps {
  session: BuilderSession
  /** Announced as the tree's accessible name. The session's own words by default. */
  label?: string
  /**
   * The field the person is on, whenever that changes, as its key path — or `null`
   * when the form has none.
   *
   * The tree keeps owning its own focus; this only reports it. It replaces the
   * arrangement a consumer would otherwise have to improvise: the playground read the
   * focused row's POSITION among its siblings and indexed the flattened node list with
   * it, which is right only while the two lists agree about nesting.
   */
  onSelect?: (keyPath: readonly string[] | null) => void
  /**
   * Blocks to offer beside the field types when adding: pieces of a form saved to use
   * again. The host keeps them — where they are stored and who sees them is the
   * deployment's (0135).
   */
  blocks?: readonly BuilderBlock[]
  /**
   * Called with a block the person saved from the focused field, for the host to keep.
   * Without it, saving is not a command: a block handed to nobody would be lost.
   */
  onSaveBlock?: (block: BuilderBlock) => void
  /**
   * Called when somebody asks to arrange the form, for a host that has the arrangement to show: `FormancyLayoutPane`, or an arrange surface round
   * its preview. Where an arrangement says how the form stands, moving a question in this list moves nothing on the form (0319).
   */
  onArrange?: () => void
}

export function FormancyBuilder({ session, label, onSelect, blocks, onSaveBlock, onArrange }: BuilderProps): ReactElement {
  const view = useBuilder(session)
  // Every word this tree shows, in the language the session was opened in. What a
  // command SAYS afterwards is not worded here at all: builder-core decides it,
  // once, for this builder and the Angular one (0114).
  const { text } = session
  /**
   * Where focus is, remembered as a POSITION and corrected to the FIELD.
   *
   * The position is what the arrow keys move, and it is the right state for that. It
   * is the wrong state to survive an edit: move the focused field up and the list
   * reorders under the index, so focus lands on whatever is now at that number. Moving
   * `billing` to the top left focus on `billing.street` — a field nobody chose, in a
   * builder whose whole premise is the keyboard.
   *
   * So the key path of the focused field is remembered alongside, and after an edit the
   * index is corrected to wherever that field went. A field that is gone — deleted —
   * has no position to return to, and the clamped index is then the right answer.
   */
  const [focusedIndex, setFocusedIndex] = useState(0)
  const focusedKey = useRef<string | null>(null)
  const [moving, setMoving] = useState<{ node: TreeNode; targets: MoveTarget[]; document: FormSchema } | null>(null)
  // Adding is two choices: what, then where. Kept as one piece of state so the
  // second question cannot be asked without an answer to the first.
  // A block is the other answer to "what": a saved piece of a form rather than a type.
  const [adding, setAdding] = useState<{ type: string } | { block: BuilderBlock } | null>(null)
  /** The field being saved as a block, and the name it will have. */
  const [saving, setSaving] = useState<{ node: TreeNode; name: string } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const hint = useId()
  /**
   * The drag in progress, if any.
   *
   * A second way to reach the same commands — never the only way. WCAG 2.2
   * SC 2.5.7 requires an equivalent alternative to every dragging movement,
   * and the alternative here is the whole keyboard interface, which was built
   * first and does not depend on this.
   */
  const [dragging, setDragging] = useState<readonly string[] | null>(null)
  const [dropTarget, setDropTarget] = useState<{ index: number; edge: 'before' | 'after' } | null>(null)

  // A question about where a field goes is about the form it was asked of.
  if (moving !== null && moving.document !== view.document) setMoving(null)

  // A command can remove the focused row, or the document can change under it.
  // Clamping here rather than at each call site means there is one place where
  // focus cannot end up past the end of the list.
  const count = view.nodes.length

  /*
   * Keep focus on the FIELD across an edit, not on the number.
   *
   * Only when the list itself changed, which is the whole subtlety: correcting on
   * every render would override the arrow keys, because the key remembered a moment
   * ago is the key the arrows just moved away from. The arrows own the index between
   * edits; an edit hands it back to the field.
   *
   * During render, and not in an effect. An effect runs after the commit, so the pass
   * in between would report the field that slid into that position to `onSelect` — a
   * consumer's property panel flashing a field nobody chose, which is the bug this
   * fixes, one frame shorter. Adjusting state during render is React's own answer to
   * this: the output is discarded and the component runs again before anything is
   * committed.
   */
  const listing = view.nodes.map((node) => node.keyPath.join('.')).join('|')
  const listed = useRef(listing)
  if (listed.current !== listing) {
    listed.current = listing
    const wanted = focusedKey.current
    const at = wanted === null ? -1 : view.nodes.findIndex((node) => node.keyPath.join('.') === wanted)
    // Gone — deleted — and the clamped index below is then the right answer.
    if (at !== -1 && at !== focusedIndex) setFocusedIndex(at)
  }

  const index = count === 0 ? 0 : Math.min(focusedIndex, count - 1)
  const focused = view.nodes[index]
  // Report the focused field outward, so a consumer can show a property panel beside
  // the tree without reading our DOM. Keyed on the key path rather than the index,
  // because an edit that reorders the list leaves the index pointing at a different
  // field and would announce a selection nobody made.
  const selectedKey = focused === undefined ? null : focused.keyPath.join('.')

  // Remembered on the way out, so the next edit has a field to return to. A ref
  // rather than state: this records where focus already is, and setting state to say
  // so would render again to say it.
  focusedKey.current = selectedKey

  useEffect(() => {
    onSelect?.(selectedKey === null ? null : selectedKey.split('.'))
    // `onSelect` is deliberately absent: a consumer passing an inline arrow would
    // otherwise make this fire on every render of theirs.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onSelect is absent so an inline arrow from a consumer does not fire this on every render
  }, [selectedKey])

  const dialogOpen = moving !== null || adding !== null || saving !== null
  const { tree, rows, settle } = useTreeFocus(index, dialogOpen, view.document)

  const announce = useCallback((message: string) => {
    setAnnouncement(message)
  }, [])

  /** One command, from its key or from its button (0289). */
  const run = (command: TreeCommand): void => {
    // About the field somebody is on, and an empty form has none: said by the button already.
    if (focused === undefined && isAboutARow(command)) return
    // One question at a time, and the last one asked is the one that is meant.
    closeDialogs()
    settle()
    switch (command) {
      case 'add':
        setAdding({ type: '' })
        return
      case 'addPage':
        announce(addPageAndSay(session))
        return
      case 'undo':
        announce(undoAndSay(session))
        return
      case 'redo':
        announce(redoAndSay(session))
        return
      default:
        if (focused !== undefined) runOn(focused, command)
    }
  }

  const runOn = (focused: TreeNode, command: Exclude<TreeCommand, 'add' | 'addPage' | 'undo' | 'redo'>): void => {
    switch (command) {
      case 'move': {
        const targets = view.moveTargetsFor(focused.keyPath)
        // An empty palette is a real answer — a page cannot go inside a group —
        // and saying so is better than opening an empty dialog.
        if (targets.length === 0) announce(text('said.nowhereToMove', { name: nameOf(view.document, focused.def) }))
        else setMoving({ node: focused, targets, document: view.document })
        return
      }
      case 'saveBlock':
        setSaving({ node: focused, name: nameOf(view.document, focused.def) })
        return
      case 'unwrap':
        announce(unwrapAndSay(session, focused.keyPath))
        return
      case 'duplicate':
        announce(duplicateAndSay(session, focused.keyPath))
        return
      case 'remove':
        announce(removeAndSay(session, focused.keyPath))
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

    const command = treeCommandFor(event.key)
    // Saving a block only where a host keeps blocks; otherwise the key is nobody's.
    if (command === undefined || (command === 'saveBlock' && onSaveBlock === undefined)) return
    // So is one about a field where there is none.
    if (focused === undefined && isAboutARow(command)) return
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
    // A box of text has an undo of its own.
    if ((event.target as HTMLElement).tagName === 'INPUT') return
    const command = historyCommandFor(event.key)
    if (command === undefined) return
    event.preventDefault()
    run(command)
  }

  const existingKeys = new Set(view.nodes.map((node) => node.keyPath[node.keyPath.length - 1]!))
  /** Types this document's spec version does not define yet. */
  const locked = typesNeedingUpgrade(view.document.specVersion, text)

  const insertTargets = (type: string): MoveTarget[] => view.insertTargetsFor(newFieldOfType(type, existingKeys, session.text))

  const closeDialogs = (): void => {
    setAdding(null)
    setMoving(null)
    setSaving(null)
  }

  const cancelDialog = (): void => {
    closeDialogs()
    settle()
  }

  /** Add, and be on what was added: the tree stayed where it was, and what a host shows beside it was about another question. */
  const addWith = (insert: () => string): void => {
    const before = session.document()
    setAdding(null)
    announce(insert())
    focusedKey.current = addedField(before, session.document())?.join('.') ?? focusedKey.current
    settle()
  }

  const completeAdd = (type: string, target: MoveTarget): void => addWith(() => insertAndSay(session, newFieldOfType(type, existingKeys, session.text), target))

  const completeBlock = (block: BuilderBlock, target: MoveTarget): void => addWith(() => insertBlockAndSay(session, block, target))

  const completeSave = (): void => {
    if (saving === null) return
    const { block, said } = saveBlockAndSay(session, saving.node.keyPath, {
      id: crypto.randomUUID(),
      name: saving.name.trim() === '' ? nameOf(view.document, saving.node.def) : saving.name.trim(),
    })
    setSaving(null)
    if (block !== undefined) onSaveBlock?.(block)
    announce(said)
    settle()
  }

  const completeMove = (target: MoveTarget): void => {
    const node = moving?.node
    setMoving(null)
    if (node === undefined) return

    moveWith(node.keyPath, target.location, () => moveAndSay(session, node.keyPath, target))
  }

  /** Move, and stay on what was moved: in another page or group its path is another, and the mark fell on the row that took its place. */
  const moveWith = (keyPath: readonly string[], location: Location, move: () => string): void => {
    const before = session.document()
    announce(move())
    if (session.document() !== before) focusedKey.current = [...location.parent, keyPath[keyPath.length - 1]!].join('.')
    settle()
  }

  return (
    <div data-formancy-part="builder" onKeyDown={onPaneKeyDown}>
      <div data-formancy-part="tree-guide">
        <p id={hint} data-formancy-part="tree-hint">
          {text('tree.hint')}
        </p>
        {onArrange === undefined || (view.document.layouts ?? []).length === 0 ? null : (
          <button type="button" data-formancy-part="tree-arrange" onClick={onArrange}>
            {text('tree.arrange')}
          </button>
        )}
        {/* One polite region for the whole builder, as in the renderers: a
            command's result is announced once, by the thing that knows it.
            role="status" already implies aria-live="polite"; setting both is the
            classic way to get an announcement twice. Over the tree and not under it,
            where a long form had it far below what somebody had just moved. */}
        <p role="status" data-formancy-part="builder-status">
          {announcement}
        </p>
      </div>
      <ul
        ref={tree}
        role="tree"
        aria-label={label ?? text('tree.label')}
        aria-describedby={hint}
        data-formancy-part="builder-tree"
        tabIndex={count === 0 ? 0 : -1}
        // Once, on the tree. Keys bubble from the focused item, and a handler
        // on both fires every command twice — which for Delete means removing
        // a field and then failing to remove it again.
        onKeyDown={onKeyDown}
      >
        {view.nodes.map((node, position) => (
          <li
            key={node.keyPath.join('.')}
            ref={(element) => {
              rows.current[position] = element
            }}
            role="treeitem"
            aria-level={node.depth + 1}
            aria-selected={position === index}
            data-formancy-part="builder-node"
            data-container={node.isContainer ? 'true' : undefined}
            // Roving tabindex: the tree is one stop, not one per field. A
            // hundred-field form should not cost a hundred tabs to get past.
            tabIndex={position === index ? 0 : -1}
            onFocus={() => setFocusedIndex(position)}
            // The focus brings it here already, except where a tap does not move the focus.
            onClick={() => setFocusedIndex(position)}
            // 2.5.7 is satisfied by the keyboard path existing, not by this.
            // Dragging is an addition for people who prefer it.
            draggable
            data-dragging={dragging !== null && samePath(dragging, node.keyPath) ? 'true' : undefined}
            data-drop={dropTarget?.index === position ? dropTarget.edge : undefined}
            onDragStart={(event) => {
              setDragging(node.keyPath)
              event.dataTransfer.effectAllowed = 'move'
              // Some browsers refuse to start a drag without data set.
              event.dataTransfer.setData('text/plain', node.keyPath.join('.'))
            }}
            onDragEnd={() => {
              setDragging(null)
              setDropTarget(null)
            }}
            onDragOver={(event) => {
              if (dragging === null) return
              const edge = edgeOf(event)
              // Only a legal drop shows an indicator and accepts. Allowing one
              // the session will refuse means the field snaps back with no
              // explanation.
              if (dropLocation(view.document, dragging, node.keyPath, edge) === undefined) {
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

              const location = dropLocation(view.document, from, node.keyPath, edgeOf(event))
              if (location === undefined) return

              // Announced through the same live region the keyboard path uses,
              // so a drag is not a silent command for somebody using both — and
              // naming the field that moved, not the row it landed on.
              moveWith(from, location, () => dropAndSay(session, from, location))
            }}
          >
            {nameOf(view.document, node.def)}
          </li>
        ))}
      </ul>

      {count === 0 ? <p data-formancy-part="builder-empty">{text('tree.empty')}</p> : null}

      <button type="button" data-formancy-part="tree-add" onClick={() => run('add')}>
        {text('palette.title')}
      </button>

      {adding === null ? null : 'block' in adding ? (
        <CommandDialog key="where" part="add-where" label={text('blocks.addWhere', { name: adding.block.name })}>
          <ul>
            {blockTargets(view.document, adding.block, session.text).map((target) => (
              <li key={`${target.location.parent.join('.')}:${String(target.location.index)}`}>
                <button type="button" onClick={() => completeBlock(adding.block, target)}>
                  {target.label}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => cancelDialog()}>
            {text('dialog.cancel')}
          </button>
        </CommandDialog>
      ) : adding.type === '' ? (
        <CommandDialog key="what" part="add-palette" label={text('palette.title')}>
          <ul>
            {paletteEntries(view.document.specVersion, text).map((entry) => (
              <li key={entry.type}>
                <button type="button" onClick={() => setAdding({ type: entry.type })}>
                  {entry.title}
                </button>
                <span data-formancy-part="palette-hint">{entry.description}</span>
              </li>
            ))}
          </ul>
          {blocks === undefined && onSaveBlock === undefined ? null : (
            <section data-formancy-part="palette-blocks" aria-labelledby="formancy-palette-blocks">
              <h3 id="formancy-palette-blocks">{text('blocks.heading')}</h3>
              {(blocks ?? []).length === 0 ? (
                <p data-formancy-part="palette-hint">{text('blocks.none')}</p>
              ) : (
                <ul>
                  {(blocks ?? []).map((block) => (
                    <li key={block.id}>
                      <button type="button" onClick={() => setAdding({ block })}>
                        {block.name}
                      </button>
                      {block.description === undefined ? null : <span data-formancy-part="palette-hint">{block.description}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {locked.length === 0 ? null : (
            <p data-formancy-part="palette-locked">
              {/* Said rather than silently omitted: a shorter palette with no
                  explanation reads as a broken builder, when what is actually
                  true is that the document is written against an older version
                  of the spec and can be moved forward in one step. */}
              {text('tree.locked', {
                types: text.list(locked.map((entry) => entry.title)),
                version: view.document.specVersion,
                count: locked.length,
              })}{' '}
              <button
                type="button"
                onClick={() => {
                  announce(upgradeAndSay(session))
                  settle()
                }}
              >
                {text('tree.upgrade', { version: nextSpecVersion(view.document.specVersion) ?? '' })}
              </button>
            </p>
          )}
          <button type="button" onClick={() => cancelDialog()}>
            {text('dialog.cancel')}
          </button>
        </CommandDialog>
      ) : (
        <CommandDialog key="where" part="add-where" label={text('tree.addWhere', { type: labelForType(adding.type, text) })}>
          <ul>
            {insertTargets(adding.type).map((target) => (
              <li key={`${target.location.parent.join('.')}:${String(target.location.index)}`}>
                <button type="button" onClick={() => completeAdd(adding.type, target)}>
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

      {moving === null ? null : (
        <CommandDialog part="move-palette" label={text('tree.moveTitle', { name: nameOf(view.document, moving.node.def) })}>
          <ul>
            {moving.targets.map((target) => (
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

      {saving === null ? null : (
        <CommandDialog part="save-block" label={text('blocks.save')}>
          <label>
            {text('blocks.name')}
            <input
              type="text"
              value={saving.name}
              autoFocus
              onChange={(event) => setSaving({ ...saving, name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') completeSave()
              }}
            />
          </label>
          <button type="button" onClick={() => completeSave()}>
            {text('blocks.saveConfirm')}
          </button>
          <button type="button" onClick={() => cancelDialog()}>
            {text('dialog.cancel')}
          </button>
        </CommandDialog>
      )}

      <CommandLegend part="builder-keys" commands={treeCommands(session, { blocks: onSaveBlock !== undefined })} hasRow={focused !== undefined} onRun={run} />
    </div>
  )
}

/** Which half of the row the pointer is over. */
function edgeOf(event: React.DragEvent<HTMLElement>): 'before' | 'after' {
  const box = event.currentTarget.getBoundingClientRect()
  return event.clientY < box.top + box.height / 2 ? 'before' : 'after'
}

function samePath(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((key, at) => key === b[at])
}

function labelForType(type: string, text: BuilderText): string {
  return paletteEntries(undefined, text).find((entry) => entry.type === type)?.title ?? type
}
