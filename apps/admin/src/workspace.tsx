import { useCallback, useEffect, useRef, useState } from 'react'
import { Unauthorized, fetchForm } from './api.js'
import type { ServerModel } from './api.js'
import { BuildPane } from './build-pane.js'
import { useKeptExamples } from './examples-pane.js'
import { FillPane } from './fill-pane.js'
import { BegunNote } from './begun-note.js'
import type { BegunForm } from './new-form.js'
import { HistoryPane } from './history-pane.js'
import { JsonPane } from './json-pane.js'
import { PublishNote } from './publish-note.js'
import { documentOf, usePublishing } from './publishing.js'
import { ResponsesPane } from './responses-pane.js'
import { TranslationsTab } from './translations-tab.js'
import { TryDraft } from './try-draft.js'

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
  onChanged,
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
  /** Whether it is another than the version that is published, each time that changes. */
  onChanged: (changed: boolean) => void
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
  const { published, setPublished, changed, publishing, said, putAway, publishNow } = usePublishing({
    path,
    source,
    begun: begun !== undefined,
    onPublished,
    onOvertaken,
  })
  const tell = useRef(onChanged)
  useEffect(() => {
    tell.current = onChanged
  })
  useEffect(() => tell.current(changed), [changed])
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
        const written = JSON.stringify(form.schema, null, 2)
        write(written)
        setPublished({ version: form.version, schemaHash: form.schemaHash, document: documentOf(written) })
      })
      // Not the template: the server may well have the form, and publishing over it would name no version
      // it was made from, which is what the server goes by to say that somebody else has been here.
      .catch((error: unknown) => {
        if (!(error instanceof Unauthorized)) setProblem(error instanceof Error ? error.message : String(error))
      })
      .finally(() => (asking.current = false))
  }, [path, write, setPublished])

  // Once it is in sight, and again after a sign-in where the session had run out by then.
  useEffect(() => {
    if (shown && !loaded) load()
  }, [shown, loaded, load])

  const heading = useRef<HTMLHeadingElement>(null)
  // Pressed "Try again", which takes itself away, whatever comes of it.
  const [tried, setTried] = useState(0)
  useEffect(() => {
    if (arrived + tried > 0 && loaded) heading.current?.focus()
  }, [arrived, tried, loaded])

  // Somebody taken to a view or a place by what they pressed elsewhere, which is gone.
  const taken = useRef<HTMLButtonElement>(null)
  const publishButton = useRef<HTMLButtonElement>(null)
  const [takenTo, setTakenTo] = useState<{ where: string } | undefined>(undefined)
  useEffect(() => {
    if (takenTo !== undefined) taken.current?.focus()
  }, [takenTo])
  const goTo = (where: 'Try it' | 'Responses'): void => {
    setPlace(where === 'Responses' ? where : 'Form')
    if (where === 'Try it') setView(where)
    setTakenTo({ where })
    putAway()
  }

  // How often somebody was sent to the box for the address by what a publish came to.
  const [movings, setMovings] = useState(0)

  if (source === undefined) {
    if (!shown) return null
    if (problem === undefined) return <p className="wb-loading">Loading…</p>
    return (
      <div className="wb-empty-state">
        <div role="alert">
          <p className="wb-empty-title">{`“${path}” could not be loaded`}</p>
          <p>{problem}</p>
        </div>
        <button
          type="button"
          className="wb-button"
          onClick={() => {
            setTried((n) => n + 1)
            load()
          }}
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="wb-main" hidden={!shown}>
      <div className="wb-titlebar wb-formbar">
        <div className="wb-formbar-name">
          <h2 ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <code className="wb-path" dir="ltr">{`/f/${path}`}</code>
        </div>
        <nav className="wb-places" aria-label={title}>
          {PLACES.map((candidate) => (
            <button
              key={candidate}
              ref={takenTo?.where === candidate ? taken : undefined}
              onClick={() => setPlace(candidate)}
              aria-current={place === candidate ? 'page' : undefined}
            >
              {candidate}
            </button>
          ))}
        </nav>
        <div className="wb-formbar-publish">
          <span className="wb-published" data-published={published !== undefined && !changed}>
            {publishing
              ? 'Publishing…'
              : published === undefined
                ? 'Not published yet'
                : `Version ${String(published.version)}${changed ? ', with changes not published' : ''}`}
          </span>
          {/* Never grey: one that cannot be published is told why. Filled where there is something to publish. */}
          <button
            ref={publishButton}
            type="button"
            className={published === undefined || changed ? 'wb-button wb-primary' : 'wb-button'}
            onClick={() => void publishNow()}
            aria-disabled={publishing}
          >
            Publish
          </button>
        </div>
      </div>
      <PublishNote
        said={said}
        onTry={() => goTo('Try it')}
        onResponses={() => goTo('Responses')}
        onMove={() => {
          setPlace('Form')
          setMovings((n) => n + 1)
        }}
        onClose={() => {
          putAway()
          publishButton.current?.focus()
        }}
      />
      {place === 'Form' && begun !== undefined ? (
        <BegunNote key={movings} moving={movings > 0} form={begun} titleAt={titleAt} onMove={(to) => onMove(to, source)} onDiscard={onDiscard} />
      ) : null}
      {place === 'Form' ? (
        <div className="wb-tabs" role="group" aria-label="Views of the form">
          {VIEWS.map((candidate) => (
            <button key={candidate} ref={takenTo?.where === candidate ? taken : undefined} onClick={() => setView(candidate)} aria-pressed={view === candidate}>
              {candidate}
            </button>
          ))}
        </div>
      ) : null}
      {place === 'Responses' ? (
        published === undefined ? (
          <NoneBeforePublishing said="No responses yet. The form can be answered once it is published." />
        ) : (
          shown && <ResponsesPane path={path} />
        )
      ) : place === 'History' ? (
        published === undefined ? (
          <NoneBeforePublishing said="Nothing published yet. The first publish is version 1." />
        ) : (
          // Anew with every version: Publish stands over it too.
          shown && <HistoryPane key={published.version} path={path} />
        )
      ) : view === 'Build' ? (
        <BuildPane
          source={source}
          onChange={write}
          // Nowhere to put a file for a form the server has not heard of.
          {...(published === undefined ? {} : { formPath: path })}
          model={model}
          kept={kept}
          published={published !== undefined}
        />
      ) : view === 'Languages' ? (
        <TranslationsTab source={source} onChange={write} model={model} />
      ) : view !== 'Try it' ? (
        <JsonPane source={source} onChange={write} />
      ) : published === undefined ? (
        <TryDraft source={source} />
      ) : (
        // The published form, filled in against the server, with a draft behind
        // it. Here because this is where the server already is: the playground
        // has no backend and the marketing site must not depend on one.
        // Anew with every version, which is then the one to try. What was being filled in is a draft on the server, and
        // comes back.
        <FillPane key={published.version} path={path} changed={changed} onSeeResponses={() => goTo('Responses')} />
      )}
    </div>
  )
}

/** What the server would have of the form, which knows of none: asked for it, it answers that there is no such form. */
function NoneBeforePublishing({ said }: { said: string }) {
  return (
    <div className="wb-page">
      <p className="wb-empty-note">{said}</p>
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
