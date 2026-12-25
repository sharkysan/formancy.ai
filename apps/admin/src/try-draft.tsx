import { useEffect, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { FormSheet, formOf } from './form-sheet.js'

/**
 * A form that is not published yet, to be tried out by whoever is making it.
 *
 * "Try it" asked the server for the form, which has none before the first publish, so it said "could not be loaded
 * (404)" to everybody who looked at their form before they let others have it (0301). Nothing of it goes anywhere: there
 * is no form it could belong to.
 */
export function TryDraft({ source }: { source: string }): ReactElement {
  const form = useMemo(() => formOf(source), [source])
  const [accepted, setAccepted] = useState(false)
  // Of the answers as they were then, and no longer once one is another.
  useEffect(() => ('engine' in form ? form.engine.subscribe(() => setAccepted(false)) : undefined), [form])
  if ('problems' in form) {
    return (
      <div className="wb-fill">
        <ul className="wb-problems">
          {form.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <div className="wb-fill">
      <p className="wb-hint">This form is not published yet. Fill it in as others will: nothing is sent or kept.</p>
      <FormSheet engine={form.engine} onSubmit={({ ok }) => setAccepted(ok)} />
      <p className="wb-fill-said" role="status">
        {accepted ? 'Everything it asks for is filled in. Publish the form to send real answers.' : null}
      </p>
    </div>
  )
}
