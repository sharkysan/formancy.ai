import { useEffect, useRef } from 'react'
import type { ReactElement, ReactNode } from 'react'

/**
 * A question a command asks before it acts: what to add, where to put it, what to call it.
 *
 * It takes the focus when it opens, and again when it asks the next question, so Tab goes to the
 * first answer and Escape is heard, whether a key in the tree opened it or a button after it
 * ([0289](../../../docs/decisions/0289-every-command-of-a-tree-has-a-button.md)). The dialog itself
 * and not its first answer, which Enter would then choose before anybody had read the question.
 */
export function CommandDialog({ part, label, children }: { part: string; label: string; children: ReactNode }): ReactElement {
  const element = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    // A box in it that took the focus as it was drawn keeps it.
    if (element.current?.contains(document.activeElement) !== true) element.current?.focus()
  }, [part, label])

  return (
    <div ref={element} role="dialog" aria-label={label} data-formancy-part={part} tabIndex={-1}>
      {children}
    </div>
  )
}
