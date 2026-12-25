import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { canonicalize } from '@formancy/spec'
import { Unauthorized, fetchForm, publish } from './api.js'
import type { PublishResult, ServerModel } from './api.js'
import { BuildPane } from './build-pane.js'
import { useKeptExamples } from './examples-pane.js'
import { FillPane } from './fill-pane.js'
import { problemsOf } from './form-sheet.js'
import { BegunNote } from './begun-note.js'
import type { BegunForm } from './new-form.js'
import { HistoryPane } from './history-pane.js'
import { JsonPane } from './json-pane.js'
import { PublishNote } from './publish-note.js'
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
  // With the document it is, as anybody would write it down: the builder has an order and a spacing of its own.
  const [published, setPublished] = useState<{ version: number; schemaHash: string; document: string } | undefined>(undefined)
  const [publishState, setPublishState] = useState<PublishResult | undefined>(undefined)
  const [publishing, setPublishing] = useState(false)
  const write = useCallback((next: string) => {
    setSource(next)
    setTitle((was) => titleOf(next) ?? was)
  }, [])
  const document = useMemo(() => (source === undefined ? undefined : documentOf(source)), [source])
  const changed = published !== undefined && document !== published.document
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
        write(JSON.stringify(form.schema, null, 2))
        setPublished({ version: form.version, schemaHash: form.schemaHash, document: canonicalize(form.schema) })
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
    setPublishState(undefined)
  }

  // One publish path for every view. Two copies is how the builder starts
  // publishing something subtly different from the editor.
  const publishSource = async (): Promise<void> => {
    if (source === undefined || publishing) return
    // Off first, so that the same refusal is a new one, and is read out again.
    setPublishState(undefined)
    const problems = problemsOf(source)
    if (problems.length > 0) {
      setPublishState({ ok: false, message: `It cannot be published as it is. ${problems.join(' ')}` })
      return
    }
    setPublishing(true)
    try {
      const sent = JSON.parse(source) as unknown
      // The hash of the version this workspace OPENED, which is what the
      // server compares against — not the hash of what is being sent. Holding it
      // and not sending it is how the second of two editors used to win in
      // silence.
      const outcome = await publish(path, sent, published?.schemaHash)
      if (outcome.ok) {
        setPublishState(outcome)
        // As it was sent: somebody may have gone on writing meanwhile.
        setPublished({ version: outcome.version, schemaHash: outcome.schemaHash, document: canonicalize(sent) })
        await onPublished()
      } else if (begun !== undefined && 'conflict' in outcome) {
        // Not that somebody published *this* form: theirs is another, which came to the address first.
        setPublishState({
          ok: false,
          message: `There is a form at this address now, “${outcome.conflict.schema.title}”. Yours was not published, and nothing you wrote was lost: change its address, below, and publish it there.`,
        })
        // The list is a help here, and what they have to do is said without it.
        await onOvertaken().catch(() => undefined)
      } else setPublishState(outcome)
    } catch (error) {
      // The sign-in says that the session is over. What it was in the way of is said once that is done.
      setPublishState({
        ok: false,
        message:
          error instanceof Unauthorized
            ? 'It was not published, because your session had run out. Press Publish again.'
            : `It was not published. ${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setPublishing(false)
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

  // Not over a form that is another by now. With something to check it stays, to be worked through.
  const said = publishState?.ok === true && changed && publishState.warnings.length === 0 ? undefined : publishState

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
            {published === undefined ? 'Not published yet' : `Version ${String(published.version)}${changed ? ', with changes not published' : ''}`}
          </span>
          {/* Never grey: one that cannot be published is told why. Filled where there is something to publish. */}
          <button
            ref={publishButton}
            type="button"
            className={published === undefined || changed ? 'wb-button wb-primary' : 'wb-button'}
            onClick={() => void publishSource()}
            aria-disabled={publishing}
          >
            Publish
          </button>
        </div>
      </div>
      <PublishNote
        state={said}
        onTry={() => goTo('Try it')}
        onResponses={() => goTo('Responses')}
        onClose={() => {
          setPublishState(undefined)
          publishButton.current?.focus()
        }}
      />
      {place === 'Form' && begun !== undefined ? <BegunNote form={begun} titleAt={titleAt} onMove={(to) => onMove(to, source)} onDiscard={onDiscard} /> : null}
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
          shown && <HistoryPane path={path} />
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
        <FillPane path={path} behind={changed ? published.version : undefined} onSeeResponses={() => goTo('Responses')} />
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

/** The document in the one way of writing it down, and nothing for what is none. */
function documentOf(source: string): string | undefined {
  try {
    return canonicalize(JSON.parse(source))
  } catch {
    return undefined
  }
}
