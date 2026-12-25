import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { canonicalize, diffSchemas } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { Unauthorized, previewPublish, publish } from './api.js'
import type { PublishPreview, PublishResult } from './api.js'
import { changesInWords } from './change-words.js'
import { problemsOf } from './form-sheet.js'
import type { SetAside, ToPublish } from './publish-preview.js'
import { publishProblem } from './refusals.js'

/** The sign-in says that the session is over. What it was in the way of is said once that is done. */
const SIGNED_OUT = 'It was not published, because your session had run out. Press Publish again.'

/** How long somebody has had what would change before them until the button over the form publishes it. */
const READ_MS = 1_000

/** How often it is looked at anew where one publish after the other comes in between. After that it is said, and somebody presses again. */
const LOOKS = 3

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
  onReplace,
  onPublished,
  onOvertaken,
}: {
  path: string
  source: string | undefined
  /** Whether it was begun here, so that whoever is at its address already has published another form. */
  begun: boolean
  /** Puts another document in the place of the one that is open. */
  onReplace: (source: string) => void
  onPublished: () => Promise<void>
  onOvertaken: () => Promise<void>
}) {
  const [published, setPublished] = useState<PublishedVersion | undefined>(undefined)
  const [busy, setBusy] = useState<'looking' | 'publishing' | undefined>(undefined)
  /** What somebody is shown before it is done, and the version it would be compared with. */
  const [asked, setAsked] = useState<(ToPublish & { readonly basedOn: PublishedVersion; readonly since: number }) | undefined>(undefined)
  const [said, setSaid] = useState<Said | undefined>(undefined)
  const nth = useRef(0)
  const say = (result: PublishResult): void => {
    nth.current += 1
    setSaid({ result, nth: nth.current })
  }
  const putAway = useCallback(() => setSaid(undefined), [])
  const notYet = useCallback(() => setAsked(undefined), [])

  const document = useMemo(() => (source === undefined ? undefined : documentOf(source)), [source])
  // "Version 3 is published." goes with the next change, since the form is another then. Not where it was changed while
  // the publish was under way: whoever pressed the button has not been told yet. With something to check it stays.
  useEffect(() => setSaid((was) => (was?.result.ok === true && was.result.warnings.length === 0 ? undefined : was)), [document])
  // For an answer that comes back, whether the form is still the one that was asked about.
  const now = useRef(document)
  now.current = document
  // What was asked about is another form with the next change as well, and pressing the button would publish what was not shown.
  useEffect(() => setAsked(undefined), [document])

  /**
   * The button over the form. What is published already is changed for everybody who opens it next, and for good, so what would change is
   * shown first. A form's first version changes nothing, and one that is what is out already stays that.
   */
  const askToPublish = async (): Promise<void> => {
    if (source === undefined || busy !== undefined) return
    if (asked !== undefined) {
      // The same button again, by whoever publishes ten times a day: it does what the one beside the sentences does. Not at once, or a
      // double click would publish what nobody has read, and not over the work of somebody else, which is a choice of three.
      if (asked.theirs === undefined && Date.now() - asked.since > READ_MS) await publishNow(asked.basedOn)
      else setAsked({ ...asked })
      return
    }
    const problems = problemsOf(source)
    if (problems.length > 0) {
      say({ ok: false, message: 'It cannot be published as it is.', problems })
      return
    }
    setSaid(undefined)
    if (published === undefined || document === published.document) return publishNow(published)
    await look(JSON.parse(source) as FormSchema, published)
  }

  /** What the publish would come to, against the version this was made from, or against the one somebody else has published since. */
  const look = async (
    mine: FormSchema,
    opened: PublishedVersion,
    theirs?: { readonly out: PublishedVersion; readonly schema: FormSchema },
    again = 0,
  ): Promise<void> => {
    const from = theirs?.out ?? opened
    const start = JSON.parse(opened.document ?? '{}') as FormSchema
    const before = theirs?.schema ?? start
    setBusy('looking')
    let preview: PublishPreview | Exclude<PublishResult, { ok: true }> | undefined
    try {
      preview = await previewPublish(path, mine, from.schemaHash)
    } catch (error) {
      if (error instanceof Unauthorized) return say({ ok: false, message: SIGNED_OUT })
      // No server, or none that answers. What would change is known here all the same, and the publish will say if it cannot be done.
    } finally {
      setBusy(undefined)
    }
    // Somebody has gone on writing. What came back is about the form as it was, and they are not waiting for it, unless they had pressed
    // the button that publishes and it was not done.
    if (now.current !== canonicalize(mine)) return theirs === undefined ? undefined : say({ ok: false, conflict: { ...theirs.out, schema: theirs.schema } })
    if (preview?.ok === true && preview.alreadyOut === true)
      return isOut({ ok: true, version: preview.version, schemaHash: preview.schemaHash, warnings: preview.warnings }, now.current)
    if (preview?.ok === false) {
      if ('conflict' in preview) {
        return preview.conflict.schemaHash !== from.schemaHash && again < LOOKS ? look(mine, opened, overtakenBy(preview.conflict), again + 1) : say(preview)
      }
      if (theirs === undefined) return say(preview)
    }
    const seen = preview?.ok === true ? preview : undefined
    setAsked({
      version: seen?.version ?? from.version + 1,
      from: from.version,
      changes: changesInWords(seen?.changes ?? diffSchemas(before, mine), before, mine),
      answers: seen === undefined ? 'unknown' : seen.answers,
      warnings: seen?.warnings ?? [],
      document: mine,
      theirs: theirs === undefined ? undefined : changesInWords(diffSchemas(start, theirs.schema), start, theirs.schema),
      // Theirs is shown for what it is, whether this can be put over it or not.
      cannot: preview?.ok === false ? publishProblem(preview) : undefined,
      basedOn: from,
      since: Date.now(),
    })
  }

  /** The form as it was sent is the version that is out, by this publish or by one before it whose answer was lost. */
  const isOut = async (outcome: Extract<PublishResult, { ok: true }>, sent: string | undefined): Promise<void> => {
    say(outcome)
    setPublished({ version: outcome.version, schemaHash: outcome.schemaHash, document: sent })
    // The list is a help. That it could not be had takes nothing back of what was published.
    await onPublished().catch(() => undefined)
  }

  /** Publishes the form as it stands, as the next version after `basedOn`. */
  const publishNow = async (basedOn: PublishedVersion | undefined): Promise<void> => {
    if (source === undefined || busy === 'publishing') return
    const mine = JSON.parse(source) as FormSchema
    setAsked(undefined)
    setBusy('publishing')
    let outcome: PublishResult
    try {
      // The hash of the version this workspace OPENED, or of the one it was shown since, which is what the
      // server compares against — not the hash of what is being sent. Holding it
      // and not sending it is how the second of two editors used to win in
      // silence.
      outcome = await publish(path, mine, basedOn?.schemaHash)
    } catch (error) {
      say({
        ok: false,
        message:
          error instanceof Unauthorized
            ? SIGNED_OUT
            : // The answer can be lost on its way when the form has been stored already.
              'No answer came, so it is not known whether it was published. Press Publish again: if it was, it stays the version it is.',
      })
      return
    } finally {
      setBusy(undefined)
    }
    if (outcome.ok) {
      // As it was sent: somebody may have gone on writing meanwhile.
      await isOut(outcome, document)
    } else if (begun && 'conflict' in outcome) {
      // Not that somebody published *this* form: theirs is another, which came to the address first.
      say({
        ok: false,
        addressTaken: true,
        message: `There is a form at this address now, “${outcome.conflict.schema.title}”. Yours was not published, and nothing you wrote was lost: give it another address, and publish it there.`,
      })
      await onOvertaken().catch(() => undefined)
    } else if ('conflict' in outcome && published !== undefined) {
      // Between the look and the button. What it would come to is another now, so it is shown again.
      await look(mine, published, overtakenBy(outcome.conflict))
    } else say(outcome)
  }

  /** What somebody had here before they went on with something else, each until it is brought back or dropped. */
  const [asides, setAsides] = useState<readonly SetAside[]>([])
  const nextAside = useRef(0)
  /** The form as it is, to be had back: nothing where it is what is out, which cannot be lost. */
  const asItIs = (): SetAside[] => {
    if (source === undefined || source.trim() === '' || published?.document === undefined || document === published.document) return []
    nextAside.current += 1
    const aside = { id: nextAside.current, source }
    // Half written in the JSON view it is no form to compare, and is somebody's work all the same.
    if (problemsOf(source).length > 0) return [{ ...aside, had: [{ said: 'What you had in the JSON view, which is not a form yet.', matters: true }] }]
    const [out, mine] = [JSON.parse(published.document), JSON.parse(source)] as [FormSchema, FormSchema]
    return [{ ...aside, had: changesInWords(diffSchemas(out, mine), out, mine) }]
  }
  const goOnWithTheirs = (): void => {
    if (asked?.theirs === undefined) return
    setAsides([...asides, ...asItIs()])
    setPublished(asked.basedOn)
    onReplace(JSON.stringify(JSON.parse(asked.basedOn.document ?? '{}'), null, 2))
    // The list has the version and the title that were out when it was fetched.
    void onPublished().catch(() => undefined)
  }
  /** Changes places with what is here, which somebody may have written in since. The next Publish compares it with the version they have seen. */
  const bringBack = (id: number): void => {
    const back = asides.find((one) => one.id === id)
    if (back === undefined) return
    setAsides([...asides.filter((one) => one !== back), ...asItIs()])
    onReplace(back.source)
  }

  return {
    published,
    setPublished,
    changed: published !== undefined && document !== published.document,
    asides,
    busy,
    asked,
    said,
    putAway,
    notYet,
    goOnWithTheirs,
    bringBack,
    drop: (id: number) => setAsides(asides.filter((one) => one.id !== id)),
    askToPublish,
    publishAsked: () => publishNow(asked?.basedOn),
  }
}

const overtakenBy = ({ version, schemaHash, schema }: { version: number; schemaHash: string; schema: FormSchema }) => ({
  out: { version, schemaHash, document: canonicalize(schema) },
  schema,
})
