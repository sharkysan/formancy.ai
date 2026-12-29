import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

/**
 * A button that sends the form, goes on, or opens the check: the one that Enter in a box presses, where the host has put the form in a
 * `<form>` ([0325](../../../docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). The browser presses the
 * first submit button of a form for that, and then sends the form itself, which would leave the page, so that is stopped.
 *
 * A key that is held down is pressed again and again, and each time counts for the browser: the same answers were sent three times. The
 * press on the button does not say that it was one of those, so the key is stopped before it. And before whatever has the focus by then:
 * a page it turned puts the person in another question, where it would write empty lines.
 */
export function EnterButton({
  part,
  onPress,
  children,
}: {
  part?: string
  /** `inBox` says that it was Enter in a box, and not a press on the button itself. */
  onPress: (inBox: boolean) => void
  children: ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const form = button.current?.form
    if (form === null || form === undefined) return undefined
    // Where the key went down. Only a text of several lines, or a button of a list, has a use for it again.
    let at: EventTarget | null = null
    const once = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter') return
      if (!event.repeat) at = event.target
      else if (event.target !== at || (event.target as Element).matches('input, [type="submit"]')) event.preventDefault()
    }
    form.addEventListener('keydown', once)
    return () => form.removeEventListener('keydown', once)
  }, [])
  return (
    <button
      ref={button}
      type="submit"
      data-formancy-part={part}
      onClick={(event) => {
        event.preventDefault()
        const { form, ownerDocument } = event.currentTarget
        const at = ownerDocument.activeElement
        onPress(at !== event.currentTarget && form?.contains(at) === true)
      }}
    >
      {children}
    </button>
  )
}
