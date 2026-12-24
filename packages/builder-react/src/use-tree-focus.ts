import { useEffect, useReducer, useRef } from 'react'
import type { RefObject } from 'react'

export interface TreeFocus {
  readonly tree: RefObject<HTMLUListElement | null>
  /** The rows as they stand in the tree, by position. */
  readonly rows: RefObject<Array<HTMLLIElement | null>>
  /** After a command, or a dialog left: see to it that the pane still has the focus. */
  readonly settle: () => void
}

/**
 * Where the focus is in a tree of the builder, for the structure and for the arrangement
 * ([0289](../../../docs/decisions/0289-every-command-of-a-tree-has-a-button.md)).
 *
 * Inside the tree it follows the row somebody is on. It is never fetched from elsewhere: a tree
 * that took it on mount would take it from the preview beside it.
 *
 * What a command draws anew may take the element that had the focus with it, a deleted row or
 * the button pressed in a dialog, and the focus is then on the page and the next key goes nowhere.
 * So after a command, and only then, a focus found there comes back to the row, or to the tree
 * where no row is left. A focus still on something stays: whoever pressed a button may want to
 * press it again.
 */
export function useTreeFocus(index: number, dialogOpen: boolean, document: unknown): TreeFocus {
  const tree = useRef<HTMLUListElement | null>(null)
  const rows = useRef<Array<HTMLLIElement | null>>([])
  // State rather than a mark in a ref: asking draws once more, so it is answered then and is
  // not left for whatever is drawn next, which may be a change somebody else made.
  const [asked, settle] = useReducer((times: number) => times + 1, 0)
  const answered = useRef(0)

  useEffect(() => {
    // The dialog has the focus, and the question is answered when it closes.
    if (dialogOpen) return
    const asking = asked !== answered.current
    answered.current = asked
    const active = window.document.activeElement
    const inside = active !== null && tree.current?.contains(active) === true
    const lost = active === null || active === window.document.body
    if (inside || (asking && lost)) (rows.current[index] ?? tree.current)?.focus()
  }, [index, dialogOpen, document, asked])

  return { tree, rows, settle }
}
