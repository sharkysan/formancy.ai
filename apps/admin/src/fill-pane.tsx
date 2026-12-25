import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { createFormEngine } from '@formancy/core'
import { checksThatPass } from '@formancy/core/authoring'
import { ResumeNotice } from '@formancy/react'
import type { ResumeMigration } from '@formancy/react'
import type { FormSchema } from '@formancy/spec'
import { sessionHolder } from './api.js'
import { focusOnArrival } from './focus.js'
import { FormSheet } from './form-sheet.js'
import { fetchPublicForm, resumeDraft, saveDraft, startDraft, submitForm } from './public-plane.js'

/**
 * Filling in a published form, against the server, with a draft behind it.
 *
 * The parts all existed and nothing put them together. The roadmap said so in as
 * many words — "the debounce, the stored token and the read-only path are
 * described and not demonstrated" — and this repository has already shipped one
 * feature that was documented and inert. A page nobody can open is a claim
 * nobody checked.
 *
 * It lives in the admin because that is where the server already is. The other
 * two apps are client-only: the playground has no backend and the marketing site
 * must not depend on one. Seeing what a respondent sees is also a thing an author
 * wants, so it earns its tab rather than only demonstrating a flow.
 *
 * What it is **not** is the anonymous path end to end. The admin is signed in,
 * so a submission from here skips the proof-of-work challenge an anonymous one
 * must solve. Starting and saving a draft take no identity at all, so those are
 * exactly the public ones — which is the half this exists to demonstrate. Reading
 * the form and resuming a draft are signed in as sending it is, so a server that
 * names its senders' roles hands this pane the administrator's, and its replay
 * judges the same person the pane drew the form for (0263).
 */

/** Where the key to a draft is kept. One per form, per browser. */
const PREFIX = 'formancy.draft.'
const keyFor = (path: string): string => `${PREFIX}${path}`

/** Every response begun under "Try it" in this browser: its key opens it for whoever has it. */
export function forgetDrafts(): void {
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(PREFIX)) window.localStorage.removeItem(key)
  } catch {
    /* A storage that cannot be read has none. */
  }
}

interface DraftKey {
  id: string
  token: string
}

function rememberedDraft(path: string, of: string | undefined): DraftKey | undefined {
  try {
    const held = window.localStorage.getItem(keyFor(path))
    if (held === null) return undefined
    const parsed = JSON.parse(held) as Partial<DraftKey> & { of?: string }
    // Begun by somebody else at this browser, and theirs.
    if (parsed.of !== of) return undefined
    if (typeof parsed.id !== 'string' || typeof parsed.token !== 'string') return undefined
    return { id: parsed.id, token: parsed.token }
  } catch {
    // A private window, cleared storage, or something else in this key. The
    // form still works; it just will not survive the tab closing.
    return undefined
  }
}

function remember(path: string, of: string | undefined, key: DraftKey | undefined): void {
  try {
    if (key === undefined) window.localStorage.removeItem(keyFor(path))
    else window.localStorage.setItem(keyFor(path), JSON.stringify({ ...key, of }))
  } catch {
    /* as above */
  }
}

/**
 * Two seconds of quiet, which is the floor the documentation gives.
 *
 * The obvious implementation saves on every change, and every save is a database
 * write: a form somebody is typing into produces one per keystroke. The draft
 * routes are rate-limited on the same terms as submissions, so an undebounced
 * save does not quietly cost money — it starts answering 429 while somebody is
 * typing hardest, which is worse.
 */
const QUIET_MS = 2_000

export interface FillPaneProps {
  path: string
  /**
   * How long the typing has to stop for, in milliseconds.
   *
   * A parameter because the tests needed one. Holding a fake clock over a
   * component whose save is two awaited fetches deep raced: advancing the timer
   * runs the callback, the assertion runs before the promises settle, and
   * whether that passes depends on how a runner schedules microtasks. It passed
   * here and failed on CI, which is the timing test that tells you nothing about
   * the code. A short interval and a real clock is deterministic.
   */
  quietMs?: number
  /** Whether the form is being changed, so that what is drawn here is not what is being written. */
  changed?: boolean
  onSeeResponses?: () => void
}

type Status = { kind: 'loading' } | { kind: 'failed'; message: string } | { kind: 'ready' }

export function FillPane({ path, quietMs = QUIET_MS, changed = false, onSeeResponses }: FillPaneProps): ReactElement {
  // Whose session it was opened in, which a save may outlive: the draft's routes ask for none.
  const [of] = useState(sessionHolder)
  const [status, setStatus] = useState<Status>({ kind: 'loading' })
  const [schema, setSchema] = useState<FormSchema | undefined>(undefined)
  const [schemaHash, setSchemaHash] = useState<string | undefined>(undefined)
  /** The version the server handed out, which somebody else may have published since the form was opened. */
  const [version, setVersion] = useState<number | undefined>(undefined)
  /**
   * The roles the server handed out with the form or the draft, which its replay will judge the
   * response by (0263). Undefined from a server that names nobody's, and then the engine is given
   * none, as before: a form calling `hasRole` is refused rather than drawn for a guessed viewer.
   */
  const [roles, setRoles] = useState<readonly string[] | undefined>(undefined)
  const [initialValue, setInitialValue] = useState<Record<string, unknown> | undefined>(undefined)
  const [migration, setMigration] = useState<ResumeMigration | undefined>(undefined)
  const [readOnly, setReadOnly] = useState(false)
  const [saved, setSaved] = useState<string | undefined>(undefined)
  const [sent, setSent] = useState(false)
  /** Why it was not sent, in a sentence. */
  const [refused, setRefused] = useState<string | undefined>(undefined)
  /** Bumped by "start over", so the engine and every control are built again. */
  const [generation, setGeneration] = useState(0)
  /** The same, for an answer of the server's that comes later than the form it is about. */
  const current = useRef(0)

  const draft = useRef<DraftKey | undefined>(undefined)
  /**
   * What the response is sent with (0169): the form's token, until a draft is started or
   * resumed, and the draft's after that — the one a resume hands back, so a response whose
   * answer was lost and is sent again after a reload is the same response.
   */
  const sendWith = useRef<string | undefined>(undefined)
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /**
   * How many responses this page has seen stored. A save that was already starting its draft
   * when one was compares it before and after, and lets the draft go: its answers are the ones
   * just stored, and the draft's token is one nothing has spent.
   */
  const stored = useRef(0)
  /**
   * The draft the server is still starting. A save made meanwhile, by somebody typing past the quiet
   * while the server is slow, waits for this one: starting its own would replace it in what the
   * page remembers and leave it on the server with nothing to finish it.
   */
  const starting = useRef<ReturnType<typeof startDraft> | undefined>(undefined)

  useEffect(() => {
    let live = true
    const load = async (): Promise<void> => {
      setStatus({ kind: 'loading' })
      setMigration(undefined)
      setReadOnly(false)
      setSent(false)
      setRefused(undefined)
      setSaved(undefined)

      const held = rememberedDraft(path, of)
      if (held !== undefined) {
        let resumed: Awaited<ReturnType<typeof resumeDraft>>
        try {
          resumed = await resumeDraft(path, held.id, held.token)
        } catch (error) {
          if (!live) return
          // Not gone: the server failed or was not reached. The key is kept, and no fresh form is
          // drawn, whose first save would start a draft and put its key in this one's place.
          setStatus({ kind: 'failed', message: error instanceof Error ? error.message : 'The draft could not be reopened. It is kept: try again.' })
          return
        }
        if (!live) return
        if (resumed === undefined) {
          // Swept, or a token that no longer matches. Both answer the same way
          // on purpose, so the reply cannot be used to discover which ids exist.
          remember(path, of, undefined)
        } else {
          draft.current = held
          sendWith.current = resumed.submissionToken
          setSchema(resumed.schema)
          setSchemaHash(resumed.schemaHash)
          setVersion(resumed.version)
          setRoles(resumed.roles)
          setInitialValue(resumed.data)
          setMigration(resumed.migration)
          // A read-only draft is shown against its OWN version. Saving it would
          // overwrite the answers being shown with ones the server could not
          // rebind, so the timer below never starts.
          setReadOnly(resumed.outcome === 'readOnly')
          setStatus({ kind: 'ready' })
          return
        }
      }

      try {
        const published = await fetchPublicForm(path)
        if (!live) return
        draft.current = undefined
        sendWith.current = published.submissionToken
        setSchema(published.schema)
        setSchemaHash(published.schemaHash)
        setVersion(published.version)
        setRoles(published.roles)
        setInitialValue(undefined)
        setStatus({ kind: 'ready' })
      } catch (error) {
        if (!live) return
        setStatus({ kind: 'failed', message: error instanceof Error ? error.message : 'Could not load the form.' })
      }
    }
    void load()
    return () => {
      live = false
      clearTimeout(pending.current)
    }
  }, [path, of, generation])

  /** The engine, or the engine's own reason for refusing the document: said, rather than a pane that draws nothing. */
  const built = useMemo(() => {
    if (schema === undefined) return undefined
    try {
      return {
        engine: createFormEngine({
          schema,
          capabilities: {
            now: () => Date.now(),
            today: () => new Date().toISOString().slice(0, 10),
            random: () => Math.random(),
            ...(roles === undefined ? {} : { roles: () => roles }),
          },
          // The deployment gives its checks to the server and none to this page. The server asks them as the response is sent, and
          // what they find wrong is shown at the fields; without one here, a rule for both sides would hold the form for good.
          checks: checksThatPass(schema),
          ...(initialValue === undefined ? {} : { initialValue }),
        }),
      }
    } catch (error) {
      return { refused: error instanceof Error ? error.message : String(error) }
    }
    // `generation` is bumped to start over: a new one makes a new engine though the schema and the answers are the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- generation is a restart signal the memo does not read
  }, [schema, roles, initialValue, generation])
  const engine = built !== undefined && 'engine' in built ? built.engine : undefined

  const save = useCallback(
    async (value: unknown): Promise<void> => {
      if (readOnly) return
      if (draft.current === undefined) {
        const before = stored.current
        const start = (starting.current ??= startDraft(path))
        const started = await start
        if (starting.current === start) starting.current = undefined
        if (stored.current !== before) return
        if (started === undefined) {
          setSaved('Could not start a draft.')
          return
        }
        draft.current = { id: started.id, token: started.token }
        sendWith.current = started.submissionToken
        remember(path, of, draft.current)
      }
      const ok = await saveDraft(path, draft.current.id, draft.current.token, value)
      setSaved(ok ? 'Saved.' : 'Could not save.')
    },
    [path, of, readOnly],
  )

  /*
   * A layout effect, so the pane listens from the commit that draws the form. React runs a plain
   * effect a task after that commit, and a change made in between — by whatever fills a field the
   * moment it appears — would schedule no save, and start no draft until something changed again.
   * What it does not cover: React runs a child's layout effects before this one, so a control that
   * wrote to the engine from its own layout effect would still be missed. None does today.
   */
  useLayoutEffect(() => {
    if (engine === undefined || readOnly) return
    return engine.subscribe(() => {
      // Of the answers as they were sent, and one is another now.
      setRefused(undefined)
      clearTimeout(pending.current)
      pending.current = setTimeout(() => void save(engine.value()), quietMs)
    })
  }, [engine, readOnly, save, quietMs])

  // Stays as what is in it goes, and keeps the focus of whoever pressed a button that goes with it.
  const pane = useRef<HTMLDivElement>(null)
  const again = (): void => {
    pane.current?.focus()
    current.current += 1
    setGeneration(current.current)
  }

  const startOver = (): void => {
    clearTimeout(pending.current)
    remember(path, of, undefined)
    draft.current = undefined
    again()
  }

  /**
   * The response is stored, so its draft is finished: forget the key, or the next visit
   * resumes it as though nothing had been sent. And drop the save still waiting out the quiet —
   * Submit pressed straight after the last keystroke leaves one — which would otherwise find no
   * draft, start one holding the answers just stored, and remember that instead.
   */
  const finish = (): void => {
    clearTimeout(pending.current)
    stored.current += 1
    remember(path, of, undefined)
    draft.current = undefined
  }

  if (status.kind === 'loading') {
    return (
      <div ref={pane} tabIndex={-1} className="wb-fill">
        <p className="wb-hint">Loading the published form…</p>
      </div>
    )
  }
  if (status.kind === 'failed') {
    return (
      <div ref={pane} tabIndex={-1} className="wb-fill">
        <p className="wb-hint">{status.message}</p>
        <button type="button" className="wb-button" onClick={again}>
          Try again
        </button>
      </div>
    )
  }
  if (built !== undefined && 'refused' in built) {
    return (
      <div ref={pane} tabIndex={-1} className="wb-fill">
        <p className="wb-problem">{built.refused}</p>
      </div>
    )
  }
  if (engine === undefined || schemaHash === undefined) {
    return (
      <div ref={pane} tabIndex={-1} className="wb-fill">
        <p className="wb-hint">No form.</p>
      </div>
    )
  }

  // In the place of the form, which stayed as it was, filled in and with its button live, over a line that said
  // "Submitted." outside the window: people pressed again.
  if (sent) {
    return (
      <div ref={pane} tabIndex={-1} className="wb-fill">
        <section className="wb-sent">
          <h3 ref={focusOnArrival} tabIndex={-1}>
            Sent
          </h3>
          <p>The response is stored, as one from anybody else would be.</p>
          <div className="wb-said-do">
            <button type="button" className="wb-button" onClick={onSeeResponses}>
              See it under Responses
            </button>
            <button type="button" className="wb-button" onClick={startOver}>
              Fill it in again
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div ref={pane} tabIndex={-1} className="wb-fill">
      {/* Not of a draft that is shown as it was left: that is a version of its own, and says so. */}
      {changed && !readOnly && version !== undefined ? (
        <p className="wb-hint">{`This is version ${String(version)}, as others fill it in. What you have changed and not published is not in it.`}</p>
      ) : null}
      <ResumeNotice {...(migration === undefined ? {} : { migration })} />

      {readOnly ? (
        <p className="wb-hint">
          <button type="button" className="wb-button" onClick={startOver}>
            Start over with the current form
          </button>
        </p>
      ) : null}

      <FormSheet
        engine={engine}
        onSubmit={(pressed) => {
          if (!pressed.ok || readOnly || sendWith.current === undefined) return
          const about = current.current
          void submitForm(path, schemaHash, sendWith.current, pressed.data).then((outcome) => {
            // Of a response that was finished or left meanwhile, and not of the one that has been begun since.
            if (current.current !== about) return
            // Refused as already sent is stored as surely as a 201: the first send of it was
            // (0169). The server's sentence says so, and the answers stay on the page.
            if (outcome.ok || outcome.error === 'submission_token_spent') finish()
            if (outcome.ok) {
              setSent(true)
              return
            }
            if (outcome.errors === undefined) {
              setRefused(outcome.message)
              return
            }
            // The replay's verdict, shown where a local one is: on the fields it names. One naming
            // the response rather than a field, `_files`, has no field to show it, so it is said.
            engine.applyServerErrors(outcome.errors)
            setRefused(
              engine.firstInvalid() === null
                ? `The server did not accept the response: ${Object.values(outcome.errors).flat().join(', ')}.`
                : 'The server did not accept every answer: the fields say why.',
            )
          })
        }}
      />

      <p className="wb-fill-said" role="status" data-state={refused === undefined ? undefined : 'refused'}>
        {refused ?? saved ?? (readOnly ? 'This draft cannot be submitted.' : 'Saves two seconds after you stop typing.')}
      </p>
    </div>
  )
}
