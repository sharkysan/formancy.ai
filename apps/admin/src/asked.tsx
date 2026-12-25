import { useCallback, useEffect, useState } from 'react'
import type { ReactElement } from 'react'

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

/** What stands where an answer will be, or why there is none. */
export function NotThere({ state, what, onAgain }: { state: 'asking' | 'failed'; what: string; onAgain: () => void }): ReactElement {
  if (state === 'asking') return <p className="wb-empty-note">Loading…</p>
  return (
    <div className="wb-not-there">
      <p role="alert">{what} could not be loaded.</p>
      <button type="button" className="wb-button" onClick={onAgain}>
        Try again
      </button>
    </div>
  )
}
