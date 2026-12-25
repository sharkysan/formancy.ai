import { useCallback, useEffect, useRef, useState } from 'react'
import { CURRENT_SPEC_VERSION } from '@formancy/spec'
import { Unauthorized, fetchForm, publish } from './api.js'
import type { PublishResult, ServerModel } from './api.js'
import { BuildPane } from './build-pane.js'
import { useKeptExamples } from './examples-pane.js'
import { FillPane } from './fill-pane.js'
import { HistoryPane } from './history-pane.js'
import { JsonPane } from './json-pane.js'
import { ResponsesPane } from './responses-pane.js'
import { TranslationsTab } from './translations-tab.js'

/**
 * What a brand new form starts as.
 *
 * Version 2, not 1. A version 1 document may not contain a version 2
 * construct, so a form started at version 1 cannot be given tick boxes, a file
 * field or formatted text — the builder refuses them by name and offers to
 * move the document, which is correct and is also a dead end nobody asked to
 * be in. A form created today should start at the version this package speaks.
 */
const NEW_FORM_TEMPLATE = (path: string) =>
  JSON.stringify(
    {
      specVersion: CURRENT_SPEC_VERSION,
      id: path,
      title: path,
      model: { fields: [{ key: 'email', type: 'text', label: 'Email', required: true }] },
    },
    null,
    2,
  )

/** Where somebody is with a form: at the form itself, at what came back, or at what it was. */
const PLACES = ['Form', 'Responses', 'History'] as const

/** The ways to look at the form. The last is for whoever wants the document as it is written. */
const VIEWS = ['Build', 'Languages', 'Try it', 'JSON'] as const

/** One open form. Not `shown`, it keeps what is being written in it and asks the server for nothing. */
export function FormWorkspace({
  path,
  session,
  shown,
  onPublished,
  model,
}: {
  path: string
  /** Whether somebody is signed in. The form stays while nobody is. */
  session: boolean
  shown: boolean
  onPublished: () => Promise<void>
  model: ServerModel | undefined
}) {
  const [place, setPlace] = useState<(typeof PLACES)[number]>('Form')
  // Beside the place and not in it, so that somebody who looks at an answer comes back to the view they left.
  const [view, setView] = useState<(typeof VIEWS)[number]>('Build')
  const [source, setSource] = useState<string | undefined>(undefined)
  // The last title that could be read. In the middle of a word the JSON is no document, and the bar
  // over it changed its height with every other letter.
  const [title, setTitle] = useState(path)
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
        write(form === undefined ? NEW_FORM_TEMPLATE(path) : JSON.stringify(form.schema, null, 2))
        if (form !== undefined) setPublished({ version: form.version, schemaHash: form.schemaHash })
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
      setPublishState(outcome)
      if (outcome.ok) {
        setPublished(outcome)
        await onPublished()
      }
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
        <h2>{title}</h2>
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
