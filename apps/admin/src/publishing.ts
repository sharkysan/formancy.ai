import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { canonicalize } from '@formancy/spec'
import { Unauthorized, publish } from './api.js'
import type { PublishResult } from './api.js'
import { problemsOf } from './form-sheet.js'

/** The version of a form that is out, and the document it is. */
export interface PublishedVersion {
  readonly version: number
  readonly schemaHash: string
  /** As `documentOf` writes it. */
  readonly document: string | undefined
}

/** What a publish came to. Counted, so that the same thing said again is said again, to whoever listens as well. */
export interface Said {
  readonly result: PublishResult
  readonly nth: number
}

/** The document in the one way of writing it down, whatever order and spacing it has, and nothing for what is none. */
export function documentOf(source: string): string | undefined {
  try {
    return canonicalize(JSON.parse(source))
  } catch {
    return undefined
  }
}

/**
 * Publishing one open form: the version it was opened at, whether it has changed since, and what a publish came to.
 *
 * One path for every view and place. Two copies is how the builder starts publishing something subtly different from the
 * editor.
 */
export function usePublishing({
  path,
  source,
  begun,
  onPublished,
  onOvertaken,
}: {
  path: string
  source: string | undefined
  /** Whether it was begun here, so that whoever is at its address already has published another form. */
  begun: boolean
  onPublished: () => Promise<void>
  onOvertaken: () => Promise<void>
}) {
  const [published, setPublished] = useState<PublishedVersion | undefined>(undefined)
  const [publishing, setPublishing] = useState(false)
  const [said, setSaid] = useState<Said | undefined>(undefined)
  const nth = useRef(0)
  const say = (result: PublishResult): void => {
    nth.current += 1
    setSaid({ result, nth: nth.current })
  }
  const putAway = useCallback(() => setSaid(undefined), [])

  const document = useMemo(() => (source === undefined ? undefined : documentOf(source)), [source])
  // "Version 3 is published." goes with the next change, since the form is another then. Not where it was changed while
  // the publish was under way: whoever pressed the button has not been told yet. With something to check it stays.
  useEffect(() => setSaid((was) => (was?.result.ok === true && was.result.warnings.length === 0 ? undefined : was)), [document])

  const publishNow = async (): Promise<void> => {
    if (source === undefined || publishing) return
    const problems = problemsOf(source)
    if (problems.length > 0) {
      say({ ok: false, message: 'It cannot be published as it is.', problems })
      return
    }
    setSaid(undefined)
    setPublishing(true)
    let outcome: PublishResult
    try {
      // The hash of the version this workspace OPENED, which is what the
      // server compares against — not the hash of what is being sent. Holding it
      // and not sending it is how the second of two editors used to win in
      // silence.
      outcome = await publish(path, JSON.parse(source), published?.schemaHash)
    } catch (error) {
      say({
        ok: false,
        message:
          error instanceof Unauthorized
            ? // The sign-in says that the session is over. What it was in the way of is said once that is done.
              'It was not published, because your session had run out. Press Publish again.'
            : // The answer can be lost on its way when the form has been stored already.
              'No answer came, so it is not known whether it was published. Press Publish again: if it was, it stays the version it is.',
      })
      return
    } finally {
      setPublishing(false)
    }
    if (outcome.ok) {
      say(outcome)
      // As it was sent: somebody may have gone on writing meanwhile.
      setPublished({ version: outcome.version, schemaHash: outcome.schemaHash, document })
      // The list is a help. That it could not be had takes nothing back of what was published.
      await onPublished().catch(() => undefined)
    } else if (begun && 'conflict' in outcome) {
      // Not that somebody published *this* form: theirs is another, which came to the address first.
      say({
        ok: false,
        addressTaken: true,
        message: `There is a form at this address now, “${outcome.conflict.schema.title}”. Yours was not published, and nothing you wrote was lost: give it another address, and publish it there.`,
      })
      await onOvertaken().catch(() => undefined)
    } else say(outcome)
  }

  return { published, setPublished, changed: published !== undefined && document !== published.document, publishing, said, putAway, publishNow }
}
