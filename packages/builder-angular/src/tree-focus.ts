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
 * So after a command, and only then, a focus found there comes back to the row, or to the tree
 * where no row is left. A focus still on something stays: whoever pressed a button may want to
 * press it again.
 *
 * @returns what a command, or a dialog left, calls to have that seen to once it is drawn.
 */
export function followFocus({ tree, rows, index, dialogOpen }: FocusedTree): () => void {
  const injector = inject(Injector)
  const focusRow = (): void => (rows()[index()] ?? tree())?.nativeElement.focus()

  effect(() => {
    index()
    rows()
    const root = tree()?.nativeElement
    untracked(() => {
      if (!dialogOpen() && root?.contains(document.activeElement) === true) focusRow()
    })
  })

  return () =>
    void afterNextRender(
      () => {
        const active = document.activeElement
        if (!dialogOpen() && (active === null || active === document.body)) focusRow()
      },
      { injector },
    )
}
