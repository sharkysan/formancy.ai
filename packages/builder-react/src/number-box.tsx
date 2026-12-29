import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { numberOffered, numberTyped } from '@formancy/builder-core'
import type { BuilderText } from '@formancy/builder-core'
import { decimalKeypad } from '@formancy/spec'

/** What stands in a box while it is another text than the document's number. */
interface Typed {
  readonly text: string
  /** What the document held as the typing began. */
  readonly held: number | undefined
  /** What was offered to the document for the text. */
  readonly offered: number | undefined
  readonly isRefused: boolean
}

/**
 * A box for a number the document holds: a bound, the width of a column (0326).
 *
 * It keeps the text as it is typed, since the document refuses states a person passes through: "0" on the way to "0,5" is a width nobody
 * may have. A number is offered at once and an emptied box takes the number away. Text that is no number, and a number the document
 * refuses, put back what the document held as the typing began, and a sentence says so while it is typed: one that came as the box is left
 * would move the button that is being pressed. Such a text stays in the box with its sentence; any other gives way, once the box is left,
 * to the number as the document writes it.
 */
export function NumberBox({
  id,
  value,
  minimum,
  describedBy,
  text,
  onChange,
  onRefused,
}: {
  id: string
  value: number | undefined
  /** The least it may be, which decides the keypad a phone offers. */
  minimum?: number | undefined
  describedBy?: string | undefined
  text: BuilderText
  onChange: (value: number | undefined) => void
  /** The document refused the number: whoever keeps a copy of it that has the number shows the document's again. */
  onRefused?: () => void
}): ReactElement {
  const problemId = useId()
  const [typed, setTyped] = useState<Typed>()
  // Also beside the state, since keys may come before the last one is drawn.
  const latest = useRef<Typed | undefined>(undefined)
  const keep = (next: Typed | undefined): void => {
    latest.current = next
    setTyped(next)
  }

  const drawn = useRef<{ readonly value: number | undefined; readonly typed: Typed | undefined }>({ value, typed: undefined })
  // Before the browser goes on: a box that is left at once has to know by then whether its number was taken.
  useLayoutEffect(() => {
    const now = latest.current
    const before = drawn.current
    drawn.current = { value, typed: now }
    // Taken, or nothing typed.
    if (now === undefined || now.offered === value) return
    // Nothing new was typed, so the number is a change from elsewhere, an undo, and is shown over the text.
    if (now === before.typed) {
      if (value !== before.value) keep(undefined)
      return
    }
    const back: Typed = { ...now, offered: now.held, isRefused: true }
    drawn.current = { value, typed: back }
    keep(back)
    if (now.held !== value) onChange(now.held)
    onRefused?.()
  }, [value, typed, onChange, onRefused])

  const shown = typed?.text ?? asText(value)
  const problem = numberTyped(shown) === undefined ? 'property.notANumber' : typed?.isRefused === true ? 'property.refusedNumber' : undefined
  const described = [describedBy, problem === undefined ? undefined : problemId].filter((name) => name !== undefined).join(' ')
  return (
    <>
      <input
        id={id}
        type="text"
        inputMode={minimum !== undefined && decimalKeypad({ min: minimum }) ? 'decimal' : undefined}
        aria-describedby={described === '' ? undefined : described}
        aria-invalid={problem === undefined ? undefined : true}
        value={shown}
        onChange={(event) => {
          const next = event.target.value
          const before = latest.current ?? { held: value, offered: value }
          const offered = numberOffered(next, before.held)
          keep({ text: next, held: before.held, offered, isRefused: false })
          if (offered !== before.offered) onChange(offered)
        }}
        onBlur={() => {
          if (problem === undefined) keep(undefined)
        }}
      />
      {problem === undefined ? null : (
        <p id={problemId} data-formancy-part="property-problem">
          {text(problem)}
        </p>
      )}
    </>
  )
}

const asText = (value: number | undefined): string => (value === undefined ? '' : String(value))
