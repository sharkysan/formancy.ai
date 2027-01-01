import { useCallback, useEffect, useRef, useState } from 'react'
import { NewForm, movedTo } from './new-form.js'
import type { BegunForm } from './new-form.js'
import { WebhooksPane } from './webhooks-pane.js'
import { SignIn } from './sign-in.js'
import { SignOut } from './sign-out.js'
import '@formancy/themes/workbench.css'
// After the workbench, whose light defaults its --wb-* recolour: both say :root.
import '@formancy/themes/room.css'
import '@formancy/themes/blueprint.css'
import './admin.css'
import { Mark } from './mark.js'
import { FormWorkspace } from './workspace.js'
import { currentToken, fetchChallengeStatus, fetchForms, fetchModel, onSessionEnded, sessionHolder, setToken } from './api.js'
import { forgetDrafts } from './fill-pane.js'
import type { FormListEntry, ServerModel } from './api.js'

/**
 * The self-hosted admin. On the left what the server has: its forms, and under them what concerns all of
 * them. Beside it the one form that is open, in its places (`workspace.tsx`).
 */
/** A form that is open, and stays so out of sight: closed, it took along what somebody had written in it. */
interface OpenForm {
  /** Not its path, which a form that is being begun shares with one that somebody else published meanwhile. */
  readonly key: number
  readonly path: string
  /** Where it was begun here, and is in no list of the server's yet. */
  readonly begun?: BegunForm
}

export function App() {
  const [forms, setForms] = useState<FormListEntry[]>([])
  /** The form that is open, by its key, or what is no form: one that is being begun, or the server's own. */
  const [open, setOpen] = useState<number | 'new' | 'webhooks' | undefined>(undefined)
  const [opened, setOpened] = useState<readonly OpenForm[]>([])
  const keys = useRef(0)
  // Whether a new form is being thought of, which stays as well when somebody looks at another one meanwhile.
  const [beginning, setBeginning] = useState(false)
  // Where somebody was last brought by what they pressed in the page, and not in the list.
  const [arrival, setArrival] = useState({ key: 0, count: 0 })
  const [signedIn, setSignedIn] = useState(() => currentToken() !== null)
  // Whose what is open is, and where they were in it when the session ran out.
  const who = useRef(sessionHolder())
  const wasAt = useRef<Element | null>(null)
  // Whether the server has a model for the builders, asked once per sign-in (0165).
  const [model, setModel] = useState<ServerModel | undefined>(undefined)
  // Whether the proof-of-work challenge is on, asked once per sign-in. Undefined when this
  // admin cannot know: a server older than the route, or a viewer refused the answer.
  const [challengeOn, setChallengeOn] = useState<boolean | undefined>(undefined)

  const add = (form: Omit<OpenForm, 'key'>): number => {
    keys.current += 1
    const key = keys.current
    setOpened((held) => [...held, { key, ...form }])
    return key
  }

  const openForm = (path: string): number => {
    const key = opened.find((form) => form.path === path && form.begun === undefined)?.key ?? add({ path })
    setOpen(key)
    return key
  }

  // The forms that were published and are being changed, by their keys.
  const [changed, setChanged] = useState<ReadonlySet<number>>(new Set())
  const isChanged = (path: string): boolean => opened.some((form) => form.path === path && form.begun === undefined && changed.has(form.key))

  const arriveAt = (key: number): void => setArrival(({ count }) => ({ key, count: count + 1 }))

  const begun = opened.flatMap((form) => (form.begun === undefined ? [] : [{ key: form.key, ...form.begun }]))
  const titleAt = (path: string): string | undefined => [...forms, ...begun].find((form) => form.path === path)?.title

  const unpublished = opened.filter(({ key, begun }) => begun !== undefined || changed.has(key))
  const anyUnpublished = unpublished.length > 0
  // The browser asks, in words of its own. Only while there is something to lose: a page that listens for this
  // is not kept for the way back.
  useEffect(() => {
    if (!anyUnpublished) return
    const ask = (event: BeforeUnloadEvent): void => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [anyUnpublished])
  const newButton = useRef<HTMLButtonElement>(null)

  /** Nothing of what was being written is left for whoever comes next. */
  const forget = (): void => {
    setForms([])
    setOpen(undefined)
    setOpened([])
    setBeginning(false)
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
    void fetchChallengeStatus()
      .then(setChallengeOn)
      .catch(() => setChallengeOn(undefined))
  }, [signedIn])

  const signIn = (
    <SignIn
      over={opened.length > 0 || beginning}
      onSignedIn={() => {
        // Of an account that cannot be read it is not known that it is the same one.
        const holder = sessionHolder()
        if (holder === undefined || holder !== who.current) forget()
        who.current = holder
        setSignedIn(true)
      }}
    />
  )
  if (!signedIn && opened.length === 0 && !beginning) return signIn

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
          <SignOut
            unpublished={unpublished.map(({ path, begun }) => ({ title: begun?.title ?? titleAt(path) ?? path, begun: begun !== undefined }))}
            onSignOut={() => {
              setToken(null)
              forget()
              forgetDrafts()
              setSignedIn(false)
            }}
          />
          <p className="wb-nav-heading" id="wb-forms-heading">
            Forms
          </p>
          <ul aria-labelledby="wb-forms-heading">
            {forms.map((form) => (
              <li key={form.path}>
                <button
                  aria-current={opened.some(({ key, path, begun }) => key === open && path === form.path && begun === undefined)}
                  onClick={() => openForm(form.path)}
                >
                  {form.title} <small>{isChanged(form.path) ? 'changed' : `v${String(form.version)}`}</small>
                </button>
              </li>
            ))}
            {begun.map((form) => (
              <li key={form.key}>
                <button aria-current={form.key === open} onClick={() => setOpen(form.key)}>
                  {form.title} <small>new</small>
                </button>
              </li>
            ))}
          </ul>
          <button
            ref={newButton}
            className="wb-new-button"
            aria-current={open === 'new'}
            onClick={() => {
              setBeginning(true)
              setOpen('new')
            }}
          >
            New form
          </button>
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
          {challengeOn === undefined ? null : <p className="wb-nav-note">Proof-of-work challenge: {challengeOn ? 'on' : 'off'}</p>}
        </nav>
        <main>
          {open === undefined ? (
            <div className="wb-empty-state">
              <p className="wb-empty-title">No form open</p>
              <p>Pick a form on the left, or begin a new one.</p>
            </div>
          ) : null}
          {beginning ? (
            <NewForm
              shown={signedIn && open === 'new'}
              titleAt={titleAt}
              onOpen={(path) => {
                // The one the button named, which is the server's where both are at the address.
                const mine = forms.some((form) => form.path === path) ? undefined : begun.find((form) => form.path === path)
                if (mine === undefined) arriveAt(openForm(path))
                else {
                  setOpen(mine.key)
                  arriveAt(mine.key)
                }
                void reloadForms().catch(() => undefined)
              }}
              onCreate={(form) => {
                const key = add({ path: form.path, begun: form })
                setBeginning(false)
                // Whoever has gone elsewhere meanwhile stays there, and finds it in the list.
                setOpen((now) => (now === 'new' ? key : now))
                arriveAt(key)
              }}
            />
          ) : null}
          {signedIn && open === 'webhooks' ? (
            <div className="wb-main">
              <div className="wb-titlebar">
                <h2>Webhooks</h2>
              </div>
              <WebhooksPane />
            </div>
          ) : null}
          {opened.map(({ key, path, begun: start }) => (
            <FormWorkspace
              key={key}
              path={path}
              session={signedIn}
              begun={start}
              shown={signedIn && open === key}
              arrived={arrival.key === key ? arrival.count : 0}
              titleAt={titleAt}
              onChanged={(is) =>
                setChanged((held) => (held.has(key) === is ? held : new Set(is ? [...held, key] : [...held].filter((other) => other !== key))))
              }
              onPublished={async () => {
                setOpened((held) => held.map((form) => (form.key === key ? { key, path } : form)))
                await reloadForms()
              }}
              onOvertaken={reloadForms}
              onMove={(to, source) => {
                if (start === undefined) return
                setOpened((held) => held.filter((form) => form.key !== key))
                const moved = add({ path: to, begun: movedTo(start, to, source) })
                setOpen((now) => (now === key ? moved : now))
                arriveAt(moved)
              }}
              onDiscard={() => {
                setOpened((held) => held.filter((form) => form.key !== key))
                setOpen(undefined)
                newButton.current?.focus()
              }}
              model={model}
            />
          ))}
        </main>
      </div>
    </>
  )
}
