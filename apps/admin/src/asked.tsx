import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'

/** What the server was asked for: on its way, there, or not to be had. An empty list is an answer, and the other two are none. */
export type Asked<T> = { readonly state: 'asking' } | { readonly state: 'failed' } | { readonly state: 'there'; readonly value: T }

/** Asks once `ask` is known, and again when told to. `ask` has to stay the same for as long as the question does. */
export function useAsked<T>(ask: () => Promise<T>): readonly [Asked<T>, () => void] {
  const [asked, setAsked] = useState<Asked<T>>({ state: 'asking' })
  const [time, setTime] = useState(0)
  useEffect(() => {
    let live = true
    setAsked({ state: 'asking' })
    ask().then(
      (value) => {
        if (live) setAsked({ state: 'there', value })
      },
      () => {
        if (live) setAsked({ state: 'failed' })
      },
    )
    return () => {
      live = false
    }
  }, [ask, time])
  return [asked, useCallback(() => setTime((n) => n + 1), [])]
}

/**
 * What stands where an answer will be, or why there is none.
 *
 * It keeps the focus of whoever presses "Try again", which takes itself away: from here Tab goes on into what comes.
 */
export function WhenThere<T>({
  asked,
  failed,
  onAgain,
  children,
}: {
  asked: Asked<T>
  /** The sentence for that. */
  failed: string
  onAgain: () => void
  /** Given the way to ask again as well, for a button that goes with what it is drawn in. */
  children: (value: T, askAgain: () => void) => ReactNode
}): ReactElement {
  const place = useRef<HTMLDivElement>(null)
  const askAgain = (): void => {
    place.current?.focus()
    onAgain()
  }
  return (
    <div ref={place} tabIndex={-1} className="wb-awaited">
      {asked.state === 'asking' ? (
        <p className="wb-empty-note">Loading…</p>
      ) : asked.state === 'there' ? (
        children(asked.value, askAgain)
      ) : (
        <div className="wb-not-there">
          <p role="alert">{failed}</p>
          <button type="button" className="wb-button" onClick={askAgain}>
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
