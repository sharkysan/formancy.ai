import { useState } from 'react'
import type { ReactElement } from 'react'
import { focusOnArrival } from './focus.js'

/** A form with something in it that signing out would throw away. */
export interface UnpublishedForm {
  readonly title: string
  /** Whether it was published at all. */
  readonly begun: boolean
}

/** Signing out, which throws away what is written and not published: asked about first, where there is any (0301). */
export function SignOut({ unpublished, onSignOut }: { unpublished: readonly UnpublishedForm[]; onSignOut: () => void }): ReactElement {
  // Not a question yet, one that stands, or one that was answered with staying.
  const [asking, setAsking] = useState<boolean | undefined>(undefined)
  const [one] = unpublished
  // It was published while the question stood, and there is nothing to ask any more.
  if (asking === true && one === undefined) setAsking(undefined)
  if (asking === true && one !== undefined) {
    return (
      <div
        className="wb-ask"
        role="group"
        aria-label="Sign out?"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setAsking(false)
        }}
      >
        <p>
          {unpublished.length > 1
            ? `${String(unpublished.length)} forms have something in them that is not published. It will be gone.`
            : one.begun
              ? `“${one.title}” is not published yet. It will be gone.`
              : `“${one.title}” has changes that are not published. They will be gone.`}
        </p>
        <button ref={focusOnArrival} type="button" className="wb-button" onClick={() => setAsking(false)}>
          Stay
        </button>
        <button type="button" className="wb-button" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    )
  }
  return (
    <button
      ref={asking === false ? focusOnArrival : undefined}
      className="wb-quiet"
      onClick={() => {
        if (one === undefined) onSignOut()
        else setAsking(true)
      }}
    >
      Sign out
    </button>
  )
}
