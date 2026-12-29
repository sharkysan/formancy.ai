import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { numberTyped } from '@formancy/builder-core'
import type { BuilderText } from '@formancy/builder-core'
import { decimalKeypad } from '@formancy/spec'

/**
 * A box for a number the document holds: a bound, the width of a column (0326).
 *
 * It keeps the text as it is typed, since the document refuses states a person passes through: "0" on the way to "0,5" is a width nobody
 * may have. A number is offered at once and an emptied box takes the number away. Text that is neither changes nothing, and once somebody
 * has left the box it says so; what was read stands in it then as the document writes it.
 */
export function NumberBox({
  id,
  value,
  minimum,
  describedBy,
  text,
  onChange,
}: {
  id: string
  value: number | undefined
  /** The least it may be, which decides the keypad a phone offers. */
  minimum?: number | undefined
  describedBy?: string | undefined
  text: BuilderText
  onChange: (value: number | undefined) => void
}): ReactElement {
  const problemId = useId()
  const [draft, setDraft] = useState(() => asText(value))
  const [left, setLeft] = useState(false)
  // What was offered last, so that its echo is not taken for a change from elsewhere: an undo, or another node.
  const pushed = useRef(value)
  useEffect(() => {
    if (value === pushed.current) return
    pushed.current = value
    setDraft(asText(value))
  }, [value])

  const wrong = left && numberTyped(draft) === undefined
  const described = [describedBy, wrong ? problemId : undefined].filter((name) => name !== undefined).join(' ')
  return (
    <>
      <input
        id={id}
        type="text"
        inputMode={minimum !== undefined && decimalKeypad({ min: minimum }) ? 'decimal' : undefined}
        aria-describedby={described === '' ? undefined : described}
        aria-invalid={wrong ? true : undefined}
        value={draft}
        onChange={(event) => {
          const typed = numberTyped(event.target.value)
          setDraft(event.target.value)
          setLeft(false)
          if (typed === undefined) return
          pushed.current = typed ?? undefined
          onChange(typed ?? undefined)
        }}
        onBlur={() => {
          const typed = numberTyped(draft)
          setLeft(true)
          if (typeof typed === 'number') setDraft(asText(typed))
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
