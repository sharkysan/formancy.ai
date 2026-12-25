import type { ReactElement } from 'react'
import { publishProblem } from './api.js'
import type { PublishResult } from './api.js'

/**
 * What a publish came to, in a line of its own right under the bar the button stands in.
 *
 * It stood at the end of a column that is longer than the window, in the two views that could publish, so somebody
 * pressed Publish, saw nothing happen and pressed again (0301).
 *
 * Two regions, there before there is anything in them, since one that comes with its words in it is often not read
 * out. A publish that worked is a `status`, read after the current sentence, with what the server thought worth
 * checking: it is no error (0097). A refusal is an `alert`.
 */
export function PublishNote({
  state,
  onTry,
  onResponses,
  onClose,
}: {
  state: PublishResult | undefined
  onTry: () => void
  onResponses: () => void
  onClose: () => void
}): ReactElement {
  const went = state?.ok === true ? state : undefined
  const refused = state?.ok === false ? state : undefined
  return (
    <section className="wb-said" data-state={went !== undefined ? 'ok' : refused !== undefined ? 'refused' : undefined}>
      <div role="status" aria-label="Publishing">
        {went === undefined ? null : (
          <>
            <p>Version {went.version} is published.</p>
            {went.warnings.length === 0 ? null : (
              <div className="wb-warnings">
                <p>{went.warnings.length === 1 ? 'One thing is' : 'Some things are'} worth checking:</p>
                <ul>
                  {went.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
      <div role="alert">{refused === undefined ? null : <p>{publishProblem(refused)}</p>}</div>
      {state === undefined ? null : (
        <div className="wb-said-do">
          {went === undefined ? null : (
            <>
              <button type="button" className="wb-button" onClick={onTry}>
                Try it
              </button>
              <button type="button" className="wb-button" onClick={onResponses}>
                See responses
              </button>
            </>
          )}
          <button type="button" className="wb-button" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </section>
  )
}
