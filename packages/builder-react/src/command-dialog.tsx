import { useEffect, useRef } from 'react'
import type { ReactElement, ReactNode } from 'react'

/**
 * A question a command asks before it acts: what to add, where to put it, what to call it.
 *
 * It takes the focus when it opens, so Tab goes to the first answer and Escape is heard, whether a
 * key in the tree opened it or a button after it
 * ([0289](../../../docs/decisions/0289-every-command-of-a-tree-has-a-button.md)). The dialog itself
 * and not its first answer, which Enter would then choose before anybody had read the question.
 *
 * Once, when it opens: its words name fields, and may change under somebody typing in another pane.
 * So a question that follows another in the same place is given a `key` of its own.
 */
export function CommandDialog({ part, label, children }: { part: string; label: string; children: ReactNode }): ReactElement {
  const element = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const dialog = element.current
    // A box in it that took the focus as it was drawn keeps it.
    if (dialog?.contains((dialog.getRootNode() as Document | ShadowRoot).activeElement) === false) dialog.focus()
  }, [])

  return (
    <div ref={element} role="dialog" aria-label={label} data-formancy-part={part} tabIndex={-1}>
      {children}
    </div>
  )
}
