import { useEffect, useRef, useState } from 'react'
import { login } from './api.js'
import { Mark } from './mark.js'

/**
 * The admin's sign-in.
 *
 * It exists because the management plane requires an identity and this app
 * was written before it did — every call was returning 401 and the admin
 * rendered an empty list with no explanation, which looks like "there are no
 * forms" rather than "you are not signed in".
 */
export function SignIn({ onSignedIn, over = false }: { onSignedIn: () => void; /** Over work whose session ran out, which is kept. */ over?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [failed, setFailed] = useState<'refused' | 'unavailable' | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  // Where somebody was is gone from under them, so they are put where they can go on, and told why.
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (over) first.current?.focus()
  }, [over])

  return (
    <div className="wb-signin">
      <form
        className="wb-signin-card"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          void login(email, password)
            .then((outcome) => {
              setFailed(outcome === 'signed-in' ? undefined : outcome)
              if (outcome === 'signed-in') onSignedIn()
            })
            .finally(() => setBusy(false))
        }}
      >
        {/* Not a heading: the page has one, and it says what to do here. */}
        <div className="wb-signin-brand" aria-hidden="true">
          <Mark />
          <span>formancy.ai</span>
          <span className="wb-badge">admin</span>
        </div>
        <h1>{over ? 'Sign in again' : 'Sign in to formancy.ai'}</h1>
        <p className="wb-signin-lede" id="admin-lede">
          {over
            ? 'Your session ran out. What you were working on is still here, and comes back once you have signed in. Do not close or reload this page.'
            : 'The admin for the forms this server publishes.'}
        </p>

        <label htmlFor="admin-email">Email</label>
        <input
          ref={first}
          id="admin-email"
          aria-describedby="admin-lede"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <button type="submit" className="wb-primary wb-signin-submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        {/* The server does not say whether the address exists, and neither does
            this: repeating a specific reason would undo the enumeration
            resistance the login endpoint was built for. */}
        {failed === undefined ? null : (
          <p role="alert" className="wb-signin-alert">
            {failed === 'refused' ? 'That email and password did not match.' : 'The server did not take this sign-in just now. Try again in a minute.'}
          </p>
        )}
      </form>
    </div>
  )
}
