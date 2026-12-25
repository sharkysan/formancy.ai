import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { FormSchema } from '@formancy/spec'
import type { ResponsesTried } from './api.js'
import { refusalInWords } from './change-words.js'
import type { ChangeSaid } from './change-words.js'

/** What somebody is shown before a form is published, in the words it is shown in. */
export interface ToPublish {
  /** The version it would be. */
  readonly version: number
  /** The one it would take the place of. */
  readonly from: number
  readonly changes: readonly ChangeSaid[]
  /** How the responses there are would fare: not known where the server could not be asked. */
  readonly answers: ResponsesTried | 'unknown' | undefined
  readonly warnings: readonly string[]
  readonly document: FormSchema
  /** What somebody else has published since this form was opened here: `from` is theirs then, and `changes` undo it as far as they differ. */
  readonly theirs: readonly ChangeSaid[] | undefined
  /** Why it cannot be published over theirs, where it cannot. */
  readonly cannot: { readonly message: string; readonly problems?: readonly string[] | undefined } | undefined
}

/** How many changes are said before those that matter to nobody's answer are folded away. */
const AT_ONCE = 6

/**
 * What a publish would come to, between the button and the version that is there for good (0306).
 *
 * In the place where what it came to is said afterwards, and not in a dialog: the form stays in sight and can be gone on with, which puts
 * this away, since it is about the form as it was.
 */
export function PublishPreview({
  asked,
  onPublish,
  onTheirs,
  onNotYet,
}: {
  asked: ToPublish
  onPublish: () => void
  /** Goes on with what somebody else has published, in place of this. */
  onTheirs: () => void
  onNotYet: () => void
}): ReactElement {
  // Several forms are open at a time, and each may be here.
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    heading.current?.scrollIntoView?.({ block: 'nearest' })
  }, [asked])
  const { version, from, changes, answers, warnings, document, theirs, cannot } = asked
  const stops = answers !== undefined && answers !== 'unknown' && answers.refused > 0
  const fare = answers === undefined ? null : <Answers id={`${id}answers`} tried={answers} document={document} />
  return (
    <section
      className="wb-said wb-before"
      data-state={theirs !== undefined ? 'overtaken' : stops ? 'stops' : 'before'}
      aria-labelledby={`${id}title`}
      onKeyDown={({ key }) => {
        if (key === 'Escape') onNotYet()
      }}
    >
      <div className="wb-before-what">
        <h3 id={`${id}title`} ref={heading} tabIndex={-1}>
          {theirs === undefined ? `Publish version ${String(version)}?` : `Somebody else has published version ${String(from)} since you opened this form`}
        </h3>
        {/* Before the changes where it is the news, and after them where it is not. */}
        {stops && theirs === undefined ? fare : null}
        {theirs === undefined ? null : (
          <>
            <p>
              <strong>What they changed:</strong>
            </p>
            <Changes what={theirs} />
          </>
        )}
        {cannot !== undefined ? (
          <>
            <p>{cannot.message}</p>
            <Listed what={cannot.problems ?? []} />
          </>
        ) : (
          <div id={`${id}changes`}>
            <p>
              <strong>
                {theirs === undefined
                  ? `What changes against version ${String(from)}:`
                  : `What yours would change against theirs, if you publish it as version ${String(version)}:`}
              </strong>
            </p>
            <Changes what={changes} />
          </div>
        )}
        {(stops && theirs === undefined) || cannot !== undefined ? null : fare}
        {warnings.length === 0 ? null : (
          <>
            <p>
              <strong>Worth checking:</strong>
            </p>
            <Listed what={warnings} />
          </>
        )}
      </div>
      <div className="wb-said-do">
        {cannot !== undefined ? null : (
          // Filled where it is what somebody came for. Over the work of another it is one of three, and no button says so by its dress.
          // Described by what it does, since whoever hears the page comes from the heading straight to the button.
          <button
            type="button"
            className={theirs === undefined ? 'wb-button wb-primary' : 'wb-button'}
            onClick={onPublish}
            aria-describedby={`${id}answers ${id}changes`}
          >
            {theirs === undefined ? `Publish version ${String(version)}` : `Publish mine as version ${String(version)}`}
          </button>
        )}
        {theirs === undefined ? null : (
          <button type="button" className="wb-button" onClick={onTheirs}>
            Go on with theirs
          </button>
        )}
        <button type="button" className="wb-button" onClick={onNotYet}>
          Not yet
        </button>
      </div>
    </section>
  )
}

/** Something somebody had here, and has gone on without. */
export interface SetAside {
  readonly id: number
  readonly source: string
  /** What it changes against the version it stood beside. */
  readonly had: readonly ChangeSaid[]
}

/** How many of its changes it is told by. Enough to know it again, and to do it anew in the other's. */
const TOLD = 3

/** What somebody had is not lost, after they have gone on with what another published: it says what that was, and gives it back. */
export function SetAsideNote({ aside, onBringBack, onDrop }: { aside: SetAside; onBringBack: () => void; onDrop: () => void }): ReactElement {
  const [sure, setSure] = useState(false)
  const rest = aside.had.length - TOLD
  return (
    <section className="wb-said wb-before" data-state="aside" aria-label="Set aside">
      <div className="wb-before-what" role="status">
        <p>
          <strong>What you had is set aside:</strong>
        </p>
        <Listed what={aside.had.slice(0, TOLD).map(({ said }) => said)} />
        {rest > 0 ? <p>{`And ${String(rest)} more.`}</p> : null}
      </div>
      <div className="wb-said-do">
        <button type="button" className="wb-button" onClick={onBringBack}>
          Bring it back
        </button>
        {/* Asked in its own place, since it is gone then. */}
        <button type="button" className="wb-button" onClick={() => (sure ? onDrop() : setSure(true))} onBlur={() => setSure(false)}>
          {sure ? 'Drop it for good' : 'Drop it'}
        </button>
      </div>
    </section>
  )
}

function Listed({ what }: { what: readonly string[] }): ReactElement | null {
  if (what.length === 0) return null
  return (
    <ul>
      {what.map((said, index) => (
        // Two fields may have one name, and then one sentence.
        <li key={`${String(index)} ${said}`}>{said}</li>
      ))}
    </ul>
  )
}

function Changes({ what }: { what: readonly ChangeSaid[] }): ReactElement {
  // All of those that may matter to an answer, which come first, and of the others as many as there is room for.
  const open = Math.max(AT_ONCE, what.filter(({ matters }) => matters).length)
  const rest = what.slice(open)
  return (
    <>
      <Listed what={what.slice(0, open).map(({ said }) => said)} />
      {rest.length === 0 ? null : (
        <details>
          <summary>{`${String(rest.length)} more, which matter to no answer`}</summary>
          <Listed what={rest.map(({ said }) => said)} />
        </details>
      )}
    </>
  )
}

/** How the responses there are would fare. They are not checked again by a publish, and that is said, or somebody fears for them. */
function Answers({ id, tried, document }: { id: string; tried: ResponsesTried | 'unknown'; document: FormSchema }): ReactElement {
  if (tried === 'unknown') return <p id={id}>How the responses there are would fare could not be found out.</p>
  const { tried: count, more, refused, refusedEitherWay, because } = tried
  if (count === 0)
    return <p id={id}>{more ? 'How the responses there are would fare could not be found out.' : 'Nobody has answered yet, so no response is affected.'}</p>
  const newest = more ? `the newest ${String(count)}` : `the ${String(count)}`
  if (refused === 0) {
    if (refusedEitherWay > 0) return <p id={id}>{`None of ${newest} responses would be refused for what changes.`}</p>
    return (
      <p id={id}>
        {count === 1 && !more
          ? 'The one response there is would still be accepted.'
          : `${more ? `The newest ${String(count)}` : `All ${String(count)}`} responses would still be accepted.`}
      </p>
    )
  }
  const one = count === 1 && !more
  const who = one ? 'The one response there is' : refused === count ? `None of ${newest} responses` : `${String(refused)} of ${newest} responses`
  const several = because.reduce((sum, { responses }) => sum + responses, 0) > refused
  return (
    <div id={id}>
      <p>
        <strong>{refused === count && !one ? `${who} would be accepted any more.` : `${who} would no longer be accepted.`}</strong>
        {one
          ? ' It stays as it is, but whoever answers like that from now on is stopped:'
          : ' They stay as they are, but whoever answers like that from now on is stopped:'}
      </p>
      <Listed
        what={because.map(
          ({ path, code, responses }) =>
            `${refusalInWords(document, path, code)}${one ? '' : ` ${responses === 1 ? '1 response' : `${String(responses)} responses`}.`}`,
        )}
      />
      {several ? <p>Some of them for more than one reason.</p> : null}
    </div>
  )
}
