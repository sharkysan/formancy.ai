import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormSchema } from '@formancy/spec'
import { fetchSubmissionPage, fetchSummary, fetchVersion } from './api.js'
import { WhenThere, useAsked } from './asked.js'
import { CsvDownload } from './csv-download.js'
import { focusOnArrival } from './focus.js'
import { ResponsesSummary } from './responses-summary.js'
import { SubmissionAnswers } from './submission-answers.js'

/** The ways to read what people answered. The first is what somebody has come for. */
const WAYS = ['One by one', 'Together'] as const

type Page = Awaited<ReturnType<typeof fetchSubmissionPage>>

/** What people answered. */
export function ResponsesPane({ path }: { path: string }) {
  // A page at a time, the next when the person asks for more (0222): the listing was every
  // submission of the form.
  const [first, again] = useAsked(useCallback(() => fetchSubmissionPage(path), [path]))
  return (
    <div className="wb-page">
      <WhenThere asked={first} failed="The responses could not be loaded." onAgain={again}>
        {(page) =>
          page.submissions.length === 0 ? (
            <p className="wb-empty-note">No responses yet. Each one is here as soon as it is sent.</p>
          ) : (
            <Responses path={path} first={page} />
          )
        }
      </WhenThere>
    </div>
  )
}

/** One by one, and counted together. */
function Responses({ path, first }: { path: string; first: Page }) {
  const [way, setWay] = useState<(typeof WAYS)[number]>('One by one')
  // What the responses say together, counted by the server per version (0223), where the pane
  // counted the submissions it had listed.
  const [summaries, countAgain] = useAsked(useCallback(() => fetchSummary(path), [path]))
  const all = summaries.state === 'there' ? summaries.value.reduce((sum, { responses }) => sum + responses, 0) : undefined
  return (
    <>
      <div className="wb-responses-bar">
        <div className="wb-tabs" role="group" aria-label="Ways to read them">
          {WAYS.map((candidate) => (
            <button key={candidate} type="button" onClick={() => setWay(candidate)} aria-pressed={way === candidate}>
              {candidate}
            </button>
          ))}
        </div>
        {all === undefined ? null : <p>{all === 1 ? '1 response' : `${String(all)} responses`}</p>}
        <CsvDownload path={path} />
      </div>
      {/* Kept while the counts are looked at: with it the pages somebody had asked for would go. */}
      <div hidden={way !== 'One by one'}>
        <OneByOne path={path} first={first} />
      </div>
      {way === 'Together' ? (
        <WhenThere asked={summaries} failed="The responses could not be counted." onAgain={countAgain}>
          {(counted) => counted.map((summary) => <ResponsesSummary key={summary.version} summary={summary} alone={counted.length === 1} />)}
        </WhenThere>
      ) : null}
    </>
  )
}

/** When a response was sent, in the reader's own time. The admin is English, and puts the day first. */
const WHEN = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short' })

/** The responses themselves, from the first page on. */
function OneByOne({ path, first }: { path: string; first: Page }) {
  const [submissions, setSubmissions] = useState(first.submissions)
  // Asks for the page after the last one shown, `null` at the end.
  const [next, setNext] = useState(first.next)
  const [failed, setFailed] = useState(false)
  // The first of the page that was asked for last, where the reading goes on.
  const [arrived, setArrived] = useState<string | undefined>(undefined)
  // Each version's document that has submissions, to read them back through (0193): a submission
  // answered its own version's questions, which may not be the current one's (0207). A version
  // whose document could not be fetched leaves its submissions as stored.
  const [documents, setDocuments] = useState<ReadonlyMap<number, FormSchema>>(new Map())
  const asked = useRef(new Set<number>())
  useEffect(() => {
    // Each version's document once, as its first submission arrives.
    const numbers = [...new Set(submissions.map(({ version }) => version))].filter((version) => !asked.current.has(version))
    for (const version of numbers) {
      asked.current.add(version)
      fetchVersion(path, version).then(
        (read) => setDocuments((held) => new Map([...held, [read.version, read.schema]])),
        () => undefined,
      )
    }
  }, [path, submissions])

  const more = (after: string): void => {
    setFailed(false)
    fetchSubmissionPage(path, after).then(
      (page) => {
        setSubmissions((held) => [...held, ...page.submissions])
        setNext(page.next)
        setArrived(page.submissions[0]?.id)
      },
      () => setFailed(true),
    )
  }
  return (
    <>
      <ol className="wb-responses" aria-label="Responses, the newest first">
        {submissions.map(({ id, submittedAt, version, data }) => {
          const schema = documents.get(version)
          return (
            <li key={id}>
              <header>
                <h3 ref={arrived === id ? focusOnArrival : undefined} tabIndex={-1}>
                  <time dateTime={submittedAt}>{WHEN.format(new Date(submittedAt))}</time>
                </h3>
                <span className="wb-version">Version {version}</span>
              </header>
              {schema === undefined ? <code className="wb-data">{JSON.stringify(data)}</code> : <SubmissionAnswers schema={schema} data={data} />}
            </li>
          )
        })}
      </ol>
      {next === null ? null : (
        <div className="wb-page-actions">
          <button type="button" className="wb-button" onClick={() => more(next)}>
            Show more responses
          </button>
          <p role="alert">{failed ? 'The next responses could not be loaded.' : null}</p>
        </div>
      )}
    </>
  )
}
