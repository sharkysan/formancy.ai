import { useCallback, useEffect, useRef, useState } from 'react'
import { WebhooksPane } from './webhooks-pane.js'
import { SignIn } from './sign-in.js'
import '@formancy/themes/workbench.css'
// After the workbench, whose light defaults its --wb-* recolour: both say :root.
import '@formancy/themes/room.css'
import '@formancy/themes/blueprint.css'
import './admin.css'
import { Mark } from './mark.js'
import { FormWorkspace } from './workspace.js'
import { currentToken, fetchForms, fetchModel, onSessionEnded, sessionHolder, setToken } from './api.js'
import { forgetDrafts } from './fill-pane.js'
import type { FormListEntry, ServerModel } from './api.js'

/**
 * The self-hosted admin. On the left what the server has: its forms, and under them what concerns all of
 * them. Beside it the one form that is open, in its places (`workspace.tsx`).
 */
export function App() {
  const [forms, setForms] = useState<FormListEntry[]>([])
  /** The form that is open, by its path, or what belongs to the server and to no form. */
  const [open, setOpen] = useState<{ form: string } | 'webhooks' | undefined>(undefined)
  // Each form that was opened stays, out of sight: closed, it took along what somebody had written in it and
  // not published.
  const [opened, setOpened] = useState<readonly string[]>([])
  const [creating, setCreating] = useState('')
  const [signedIn, setSignedIn] = useState(() => currentToken() !== null)
  // Whose what is open is, and where they were in it when the session ran out.
  const who = useRef(sessionHolder())
  const wasAt = useRef<Element | null>(null)
  // Whether the server has a model for the builders, asked once per sign-in (0165).
  const [model, setModel] = useState<ServerModel | undefined>(undefined)

  const openForm = (path: string): void => {
    setOpen({ form: path })
    setOpened((held) => (held.includes(path) ? held : [...held, path]))
  }

  /** Nothing of what was being written is left for whoever comes next. */
  const forget = (): void => {
    setForms([])
    setOpen(undefined)
    setOpened([])
  }

  // Which leaves what is open as it is, under the sign-in: a session is a quarter of an hour.
  useEffect(
    () =>
      onSessionEnded(() => {
        wasAt.current = document.activeElement
        setSignedIn(false)
      }),
    [],
  )
  useEffect(() => {
    if (signedIn && wasAt.current instanceof HTMLElement) wasAt.current.focus()
    if (signedIn) wasAt.current = null
  }, [signedIn])

  const reloadForms = useCallback(async () => {
    setForms(await fetchForms())
  }, [])

  useEffect(() => {
    if (!signedIn) return
    void reloadForms().catch(() => setForms([]))
  }, [reloadForms, signedIn])

  useEffect(() => {
    if (!signedIn) return
    // None, rather than an error: a viewer is refused the answer, and a server without
    // the route has no model to offer either. A server with none says so in a 200 (0183).
    void fetchModel()
      .then(setModel)
      .catch(() => setModel(undefined))
  }, [signedIn])

  const signIn = (
    <SignIn
      over={opened.length > 0}
      onSignedIn={() => {
        // Of an account that cannot be read it is not known that it is the same one.
        const holder = sessionHolder()
        if (holder === undefined || holder !== who.current) forget()
        who.current = holder
        setSignedIn(true)
      }}
    />
  )
  if (!signedIn && opened.length === 0) return signIn

  return (
    <>
      {signedIn ? null : signIn}
      <div className="wb-app" hidden={!signedIn}>
        <nav className="wb-nav">
          <div className="wb-brand">
            <h1>
              <Mark />
              formancy.ai
            </h1>
            <span className="wb-badge">admin</span>
          </div>
          <button
            className="wb-quiet"
            onClick={() => {
              setToken(null)
              forget()
              forgetDrafts()
              setSignedIn(false)
            }}
          >
            Sign out
          </button>
          <p className="wb-nav-heading" id="wb-forms-heading">
            Forms
          </p>
          <ul aria-labelledby="wb-forms-heading">
            {forms.map((form) => (
              <li key={form.path}>
                <button aria-current={typeof open === 'object' && form.path === open.form} onClick={() => openForm(form.path)}>
                  {form.title} <small>v{form.version}</small>
                </button>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (creating !== '') {
                openForm(creating)
                setCreating('')
              }
            }}
          >
            <label>
              New form path <input value={creating} onChange={(event) => setCreating(event.target.value)} placeholder="contact-us" />
            </label>
          </form>
          <p className="wb-nav-heading wb-nav-server" id="wb-server-heading">
            Server
          </p>
          <ul aria-labelledby="wb-server-heading">
            <li>
              <button aria-current={open === 'webhooks'} onClick={() => setOpen('webhooks')}>
                Webhooks
              </button>
            </li>
          </ul>
        </nav>
        <main>
          {open === undefined ? (
            <div className="wb-empty-state">
              <p className="wb-empty-title">No form open</p>
              <p>Pick a form, or type a new path on the left.</p>
            </div>
          ) : null}
          {signedIn && open === 'webhooks' ? (
            <div className="wb-main">
              <div className="wb-titlebar">
                <h2>Webhooks</h2>
              </div>
              <WebhooksPane />
            </div>
          ) : null}
          {opened.map((path) => (
            <FormWorkspace
              key={path}
              path={path}
              session={signedIn}
              shown={signedIn && typeof open === 'object' && open.form === path}
              onPublished={reloadForms}
              model={model}
            />
          ))}
        </main>
      </div>
    </>
  )
}
