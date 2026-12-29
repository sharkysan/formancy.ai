import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { numberOffered, numberTyped } from '@formancy/builder-core'
import type { BuilderText } from '@formancy/builder-core'
import { decimalKeypad } from '@formancy/spec'

/**
 * A box for a number the document holds: a bound, the width of a column (0326).
 *
 * It keeps the text as it is typed, since the document refuses states a person passes through: "0" on the way to "0,5" is a width nobody
 * may have. A number is offered at once and an emptied box takes the number away. Text that is neither puts back what the document held,
 * and a sentence says so as it is typed: one that came as the box is left would move the button that is being pressed. Left, the box shows
 * what the document holds, and so a number that was refused is not taken for one that is in it.
 */
export function NumberBox({
  id,
  value,
  minimum,
  describedBy,
  text,
  onChange,
  onLeft,
}: {
  id: string
  value: number | undefined
  /** The least it may be, which decides the keypad a phone offers. */
  minimum?: number | undefined
  describedBy?: string | undefined
  text: BuilderText
  onChange: (value: number | undefined) => void
  /** The box was left: whoever keeps a copy of the document shows it again. */
  onLeft?: () => void
}): ReactElement {
  const problemId = useId()
  /** The text, while it is another than the document's number, what that was as the typing began, and what was offered for the text last. */
  const [typed, setTyped] = useState<{ readonly text: string; readonly held: number | undefined; readonly offered: number | undefined }>()
  const seen = useRef(value)
  useEffect(() => {
    if (value === seen.current) return
    seen.current = value
    // The echo of what was offered leaves the text alone. Any other number is a change from elsewhere, an undo, and is shown over it.
    setTyped((now) => (now === undefined || now.offered === value ? now : undefined))
  }, [value])

  const shown = typed?.text ?? asText(value)
  const wrong = numberTyped(shown) === undefined
  const described = [describedBy, wrong ? problemId : undefined].filter((name) => name !== undefined).join(' ')
  return (
    <>
      <input
        id={id}
        type="text"
        inputMode={minimum !== undefined && decimalKeypad({ min: minimum }) ? 'decimal' : undefined}
        aria-describedby={described === '' ? undefined : described}
        aria-invalid={wrong ? true : undefined}
        value={shown}
        onChange={(event) => {
          const next = event.target.value
          const held = typed === undefined ? value : typed.held
          const offered = numberOffered(next, held)
          setTyped({ text: next, held, offered })
          if (offered !== value) onChange(offered)
        }}
        onBlur={() => {
          if (!wrong) setTyped(undefined)
          onLeft?.()
        }}
      />
      {wrong ? (
        <p id={problemId} data-formancy-part="property-problem">
          {text('property.notANumber')}
        </p>
      ) : null}
    </>
  )
}

const asText = (value: number | undefined): string => (value === undefined ? '' : String(value))
