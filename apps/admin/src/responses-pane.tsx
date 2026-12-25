import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormSchema } from '@formancy/spec'
import { fetchSubmissionPage, fetchSummary, fetchVersion } from './api.js'
import type { SubmissionEntry, VersionSummary } from './api.js'
import { CsvDownload } from './csv-download.js'
import { ResponsesSummary } from './responses-summary.js'
import { SubmissionAnswers } from './submission-answers.js'

/** What people answered: counted together, and one by one. */
export function ResponsesPane({ path }: { path: string }) {
  const [submissions, setSubmissions] = useState<SubmissionEntry[]>([])
  // What the responses say together, counted by the server per version (0223), where the pane
  // counted the submissions it had listed.
  const [summaries, setSummaries] = useState<readonly VersionSummary[]>([])
  useEffect(() => {
    let live = true
    fetchSummary(path)
      .then((counted) => {
        if (live) setSummaries(counted)
      })
      .catch(() => setSummaries([]))
    return () => {
      live = false
    }
  }, [path])
  // Each version's document that has submissions, to read them back through (0193): a submission
  // answered its own version's questions, which may not be the current one's (0207). A version
  // whose document could not be fetched leaves its submissions as stored.
  const [documents, setDocuments] = useState<ReadonlyMap<number, FormSchema>>(new Map())
  // A page at a time, the next when the person asks for more (0222): the listing was every
  // submission of the form. `next` asks for the page after the last one shown, `null` at the end.
  const [next, setNext] = useState<string | null>(null)
  const asked = useRef(new Set<number>())
  const take = useCallback(
    async (page: { submissions: SubmissionEntry[]; next: string | null }, first: boolean, live: () => boolean) => {
      if (first) asked.current = new Set()
      setSubmissions((held) => (first ? page.submissions : [...held, ...page.submissions]))
      setNext(page.next)
      // Each version's document once, as its first submission arrives.
      const numbers = [...new Set(page.submissions.map((submission) => submission.version))].filter((version) => !asked.current.has(version))
      for (const version of numbers) asked.current.add(version)
      const fetched = await Promise.allSettled(numbers.map((version) => fetchVersion(path, version)))
      const read = fetched.flatMap((outcome) => (outcome.status === 'fulfilled' ? [[outcome.value.version, outcome.value.schema] as const] : []))
      if (live()) setDocuments((held) => new Map([...(first ? [] : held), ...read]))
    },
    [path],
  )
  useEffect(() => {
    let live = true
    fetchSubmissionPage(path)
      .then((page) => (live ? take(page, true, () => live) : undefined))
      .catch(() => setSubmissions([]))
    return () => {
      live = false
    }
  }, [path, take])
  const more = (): void => {
    if (next === null) return
    void fetchSubmissionPage(path, next)
      .then((page) => take(page, false, () => true))
      .catch(() => undefined)
  }
  return (
    <div className="wb-page">
      <p className="wb-page-actions">
        <CsvDownload path={path} />
      </p>
      {summaries.map((summary) => (
        <ResponsesSummary key={summary.version} summary={summary} />
      ))}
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
      {submissions.length === 0 ? <p className="wb-empty-note">No responses yet.</p> : null}
      {next === null ? null : (
        <p className="wb-page-actions">
          <button type="button" className="wb-button" onClick={more}>
            Show more responses
          </button>
        </p>
      )}
    </div>
  )
}
