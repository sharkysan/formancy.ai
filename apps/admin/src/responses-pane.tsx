import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormSchema } from '@formancy/spec'
import { fetchSubmissionPage, fetchSummary, fetchVersion } from './api.js'
import type { SubmissionEntry } from './api.js'
import { Awaited, useAsked } from './asked.js'
import { CsvDownload } from './csv-download.js'
import { ResponsesSummary } from './responses-summary.js'
import { SubmissionAnswers } from './submission-answers.js'

/** What people answered: counted together, and one by one. */
export function ResponsesPane({ path }: { path: string }) {
  // A page at a time, the next when the person asks for more (0222): the listing was every
  // submission of the form.
  const [first, again] = useAsked(useCallback(() => fetchSubmissionPage(path), [path]))
  // What the responses say together, counted by the server per version (0223), where the pane
  // counted the submissions it had listed.
  const [summaries, countAgain] = useAsked(useCallback(() => fetchSummary(path), [path]))
  return (
    <div className="wb-page">
      <p className="wb-page-actions">
        <CsvDownload path={path} />
      </p>
      {summaries.state === 'there' ? summaries.value.map((summary) => <ResponsesSummary key={summary.version} summary={summary} />) : null}
      {/* Said for itself where the responses are there, and otherwise asked for again with them. */}
      {summaries.state === 'failed' && first.state === 'there' ? (
        <Awaited asked={summaries} failed="The responses could not be counted." onAgain={countAgain}>
          {() => null}
        </Awaited>
      ) : null}
      <Awaited
        asked={first}
        failed="The responses could not be loaded."
        onAgain={() => {
          again()
          if (summaries.state === 'failed') countAgain()
        }}
      >
        {(page) => (page.submissions.length === 0 ? <p className="wb-empty-note">No responses yet.</p> : <Responses path={path} first={page} />)}
      </Awaited>
    </div>
  )
}

/** The responses themselves, from the first page on. */
function Responses({ path, first }: { path: string; first: { submissions: SubmissionEntry[]; next: string | null } }) {
  const [submissions, setSubmissions] = useState(first.submissions)
  // Asks for the page after the last one shown, `null` at the end.
  const [next, setNext] = useState(first.next)
  const [failed, setFailed] = useState(false)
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
      },
      () => setFailed(true),
    )
  }
  return (
    <>
      <table className="wb-table">
        <thead>
          <tr>
            <th>Submitted</th>
            <th>Version</th>
            <th>Answers</th>
          </tr>
        </thead>
        <tbody>
          {submissions.map((submission) => (
            <tr key={submission.id}>
              <td className="wb-nowrap">{submission.submittedAt}</td>
              <td>
                <span className="wb-version">v{submission.version}</span>
              </td>
              <td>
                {documents.has(submission.version) ? (
                  <SubmissionAnswers schema={documents.get(submission.version)!} data={submission.data} />
                ) : (
                  <code className="wb-data">{JSON.stringify(submission.data)}</code>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
