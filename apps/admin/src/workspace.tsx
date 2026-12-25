import { useCallback, useEffect, useRef, useState } from 'react'
import { Unauthorized, fetchForm, publish } from './api.js'
import type { PublishResult, ServerModel } from './api.js'
import { BuildPane } from './build-pane.js'
import { useKeptExamples } from './examples-pane.js'
import { FillPane } from './fill-pane.js'
import { BegunNote } from './begun-note.js'
import type { BegunForm } from './new-form.js'
import { HistoryPane } from './history-pane.js'
import { JsonPane } from './json-pane.js'
import { ResponsesPane } from './responses-pane.js'
import { TranslationsTab } from './translations-tab.js'

/** Where somebody is with a form: at the form itself, at what came back, or at what it was. */
const PLACES = ['Form', 'Responses', 'History'] as const

/** The ways to look at the form. The last is for whoever wants the document as it is written. */
const VIEWS = ['Build', 'Languages', 'Try it', 'JSON'] as const

/** One open form. Not `shown`, it keeps what is being written in it and asks the server for nothing. */
export function FormWorkspace({
  path,
  session,
  begun,
  shown,
  arrived,
  titleAt,
  onPublished,
  onOvertaken,
  onMove,
  onDiscard,
  model,
}: {
  path: string
  /** Whether somebody is signed in. The form stays while nobody is. */
  session: boolean
  /** What it starts from, where it was begun here and is not published yet. */
  begun: BegunForm | undefined
  shown: boolean
  /** Counts how often somebody was brought here by what they pressed elsewhere, and so has to be put here. */
  arrived: number
  titleAt: (path: string) => string | undefined
  onPublished: () => Promise<void>
  /** Somebody else published at this address, which the list may not have yet. */
  onOvertaken: () => Promise<void>
  onMove: (path: string, source: string) => void
  onDiscard: () => void
  model: ServerModel | undefined
}) {
  const [place, setPlace] = useState<(typeof PLACES)[number]>('Form')
  // Beside the place and not in it, so that somebody who looks at an answer comes back to the view they left.
  const [view, setView] = useState<(typeof VIEWS)[number]>('Build')
  const [source, setSource] = useState<string | undefined>(begun?.source)
  // The last title that could be read. In the middle of a word the JSON is no document, and the bar
  // over it changed its height with every other letter.
  const [title, setTitle] = useState(begun?.title ?? path)
  const write = useCallback((next: string) => {
    setSource(next)
    setTitle((was) => titleOf(next) ?? was)
  }, [])
  const [published, setPublished] = useState<{ version: number; schemaHash: string } | undefined>(undefined)
  const [publishState, setPublishState] = useState<PublishResult | undefined>(undefined)
  // The form's examples are the server's, beside a form it has: none before the first publish (0166).
  const kept = useKeptExamples(path, published !== undefined, session)

  const [problem, setProblem] = useState<string | undefined>(undefined)
  const loaded = source !== undefined
  // One at a time, and none once it is there. A second answer was written over what somebody had typed since
  // the first, and took the version their publish is compared with along to one they had never seen.
  const asking = useRef(false)
  const load = useCallback(() => {
    if (asking.current) return
    asking.current = true
    setProblem(undefined)
    fetchForm(path)
      .then((form) => {
        if (form === undefined) {
          setProblem('The server has no form at this address any more.')
          return
        }
        write(JSON.stringify(form.schema, null, 2))
        setPublished({ version: form.version, schemaHash: form.schemaHash })
      })
      // Not the template: the server may well have the form, and publishing over it would name no version
      // it was made from, which is what the server goes by to say that somebody else has been here.
      .catch((error: unknown) => {
        if (!(error instanceof Unauthorized)) setProblem(error instanceof Error ? error.message : String(error))
      })
      .finally(() => (asking.current = false))
  }, [path, write])

  // Once it is in sight, and again after a sign-in where the session had run out by then.
  useEffect(() => {
    if (shown && !loaded) load()
  }, [shown, loaded, load])

  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (arrived > 0 && loaded) heading.current?.focus()
  }, [arrived, loaded])

  // One publish path for every view. Two copies is how the builder starts
  // publishing something subtly different from the editor.
  const publishSource = async (): Promise<void> => {
    if (source === undefined) return
    try {
      // The hash of the version this workspace OPENED, which is what the
      // server compares against — not the hash of what is being sent. Holding it
      // and not sending it is how the second of two editors used to win in
      // silence.
      const outcome = await publish(path, JSON.parse(source), published?.schemaHash)
      if (outcome.ok) {
        setPublishState(outcome)
        setPublished(outcome)
        await onPublished()
      } else if (begun !== undefined && 'conflict' in outcome) {
        // Not that somebody published *this* form: theirs is another, which came to the address first.
        setPublishState({
          ok: false,
          message: `There is a form at this address now, “${outcome.conflict.schema.title}”. Yours was not published, and nothing you wrote was lost: change its address, above, and publish it there.`,
        })
        // The list is a help here, and what they have to do is said without it.
        await onOvertaken().catch(() => undefined)
      } else setPublishState(outcome)
    } catch (error) {
      // The sign-in says so, and once it is done there is nothing left to say.
      if (error instanceof Unauthorized) return
      setPublishState({ ok: false, message: error instanceof Error ? error.message : String(error) })
    }
  }

  if (source === undefined) {
    if (!shown) return null
    if (problem === undefined) return <p className="wb-loading">Loading…</p>
    return (
      <div className="wb-empty-state">
        <div role="alert">
          <p className="wb-empty-title">{`“${path}” could not be loaded`}</p>
          <p>{problem}</p>
        </div>
        <button type="button" className="wb-button" onClick={load}>
          Try again
        </button>
      </div>
    )
  }

  const editing = { source, onChange: write, publishState, onPublish: () => void publishSource() }

  return (
    <div className="wb-main" hidden={!shown}>
      <div className="wb-titlebar">
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <code className="wb-path" dir="ltr">{`/f/${path}`}</code>
        <nav className="wb-places" aria-label={title}>
          {PLACES.map((candidate) => (
            <button key={candidate} onClick={() => setPlace(candidate)} aria-current={place === candidate ? 'page' : undefined}>
              {candidate}
            </button>
          ))}
        </nav>
        <span className="wb-published" data-published={published !== undefined}>
          {published === undefined ? 'Not published yet' : `Version ${String(published.version)}`}
        </span>
      </div>
      {place === 'Form' && begun !== undefined ? <BegunNote form={begun} titleAt={titleAt} onMove={(to) => onMove(to, source)} onDiscard={onDiscard} /> : null}
      {place === 'Form' ? (
        <div className="wb-tabs" role="group" aria-label="Views of the form">
          {VIEWS.map((candidate) => (
            <button key={candidate} onClick={() => setView(candidate)} aria-pressed={view === candidate}>
              {candidate}
            </button>
          ))}
        </div>
      ) : null}
      {place === 'Responses' ? (
        shown && <ResponsesPane path={path} />
      ) : place === 'History' ? (
        shown && <HistoryPane path={path} />
      ) : view === 'Build' ? (
        <BuildPane {...editing} formPath={path} model={model} kept={kept} published={published !== undefined} />
      ) : view === 'Languages' ? (
        <TranslationsTab source={source} onChange={write} model={model} />
      ) : view === 'Try it' ? (
        // The published form, filled in against the server, with a draft behind
        // it. Here because this is where the server already is: the playground
        // has no backend and the marketing site must not depend on one.
        <FillPane path={path} />
      ) : (
        <JsonPane {...editing} />
      )}
    </div>
  )
}

/** What the form is called, in the document as it stands, which may not be a document at all while somebody types. */
function titleOf(source: string): string | undefined {
  try {
    const { title } = JSON.parse(source) as { title?: unknown }
    return typeof title === 'string' && title.trim() !== '' ? title : undefined
  } catch {
    return undefined
  }
}
