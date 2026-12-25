import { useState } from 'react'
import type { ReactElement } from 'react'
import { focusOnArrival } from './focus.js'

/** Signing out, which throws away what is written and not published: asked about first, where there is any (0301). */
export function SignOut({
  unpublished,
  onSignOut,
}: {
  /** The titles of the forms it is in. */ unpublished: readonly string[]
  onSignOut: () => void
}): ReactElement {
  // Not a question yet, one that stands, or one that was answered with staying.
  const [asking, setAsking] = useState<boolean | undefined>(undefined)
  if (asking === true) {
    return (
      <div className="wb-ask" role="group" aria-label="Sign out?">
        <p>
          {unpublished.length === 1
            ? `“${unpublished[0]!}” has changes that are not published. They will be gone.`
            : `${String(unpublished.length)} forms have changes that are not published. They will be gone.`}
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
        if (unpublished.length === 0) onSignOut()
        else setAsking(true)
      }}
    >
      Sign out
    </button>
  )
}
