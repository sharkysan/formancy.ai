import { Injector, afterNextRender, effect, inject, untracked } from '@angular/core'
import type { ElementRef, Signal } from '@angular/core'

/** What of a pane decides where its focus belongs. */
export interface FocusedTree {
  readonly tree: Signal<ElementRef<HTMLElement> | undefined>
  /** The rows as they stand in the tree, by position. */
  readonly rows: Signal<ReadonlyArray<ElementRef<HTMLElement>>>
  /** The position of the row somebody is on. */
  readonly index: Signal<number>
  readonly dialogOpen: Signal<boolean>
}

/**
 * Where the focus is in a tree of the builder, for the structure and for the arrangement
 * ([0289](../../../docs/decisions/0289-every-command-of-a-tree-has-a-button.md)). Called in the
 * component's constructor.
 *
 * Inside the tree it follows the row somebody is on. It is never fetched from elsewhere: a tree
 * that took it on mount would take it from the preview beside it.
 *
 * What a command draws anew may take the element that had the focus with it, a deleted row or
 * the button pressed in a dialog, and the focus is then on the page and the next key goes nowhere.
 * So after a command, and when a dialog closes, a focus found there comes back to the row, or to the
 * tree where no row is left. A focus still on something stays: whoever pressed a button may want to
 * press it again. While a dialog is open the command was about it, and the focus goes there, also
 * where the dialog was open before and nothing was drawn that would have taken it.
 *
 * @returns what a command calls to have that seen to once it is drawn.
 */
export function followFocus({ tree, rows, index, dialogOpen }: FocusedTree): () => void {
  const injector = inject(Injector)
  const focusRow = (): void => (rows()[index()] ?? tree())?.nativeElement.focus()

  effect(() => {
    index()
    rows()
    const at = tree()?.nativeElement
    untracked(() => {
      if (at !== undefined && !dialogOpen() && at.contains(focusedNear(at))) focusRow()
    })
  })

  const settle = (): void =>
    void afterNextRender(
      () => {
        const at = tree()?.nativeElement
        if (at === undefined) return
        if (dialogOpen()) {
          const dialog = at.parentElement?.querySelector<HTMLElement>('[role="dialog"]')
          if (dialog?.contains(focusedNear(at)) === false) dialog.focus()
          return
        }
        const page = at.ownerDocument
        if (page.activeElement === null || page.activeElement === page.body) focusRow()
      },
      { injector },
    )

  let open = false
  effect(() => {
    const closed = open && !dialogOpen()
    open = dialogOpen()
    if (closed) untracked(settle)
  })

  return settle
}

/** What has the focus, seen from where the element stands: of what is in a shadow root the page names only the host. */
export function focusedNear(element: HTMLElement): Element | null {
  return (element.getRootNode() as Document | ShadowRoot).activeElement
}
