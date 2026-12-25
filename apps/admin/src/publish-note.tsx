import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import type { Said } from './publishing.js'
import { publishProblem } from './refusals.js'

/**
 * What a publish came to, in a line of its own right under the bar the button stands in.
 *
 * It stood at the end of a column that is longer than the window, in the two views that could publish, so somebody
 * pressed Publish, saw nothing happen and pressed again (0301).
 *
 * Two regions, there before there is anything in them, since one that comes with its words in it is often not read
 * out. A publish that worked is a `status`, read after the current sentence, with what the server thought worth
 * checking: it is no error (0097). A refusal is an `alert`. What is in them is drawn anew each time, so the same refusal
 * is read out a second time as well.
 */
export function PublishNote({
  said,
  onTry,
  onResponses,
  onMove,
  onClose,
}: {
  said: Said | undefined
  onTry: () => void
  onResponses: () => void
  onMove: () => void
  onClose: () => void
}): ReactElement {
  const result = said?.result
  const went = result?.ok === true ? result : undefined
  const refused = result?.ok === false ? result : undefined
  const refusal = refused === undefined ? undefined : publishProblem(refused)
  // Under a bar that is out of sight, where a page is enlarged so far that it scrolls.
  const line = useRef<HTMLElement>(null)
  useEffect(() => {
    if (said !== undefined) line.current?.scrollIntoView?.({ block: 'nearest' })
  }, [said])
  return (
    <section ref={line} className="wb-said" data-state={went !== undefined ? 'ok' : refused !== undefined ? 'refused' : undefined}>
      <div role="status" aria-label="Publishing">
        {went === undefined ? null : (
          <div key={said?.nth}>
            <p>Version {went.version} is published.</p>
            {went.warnings.length === 0 ? null : (
              <div className="wb-warnings">
                <p>{went.warnings.length === 1 ? 'One thing is' : 'Some things are'} worth checking:</p>
                <Listed what={went.warnings} />
              </div>
            )}
          </div>
        )}
      </div>
      <div role="alert">
        {refusal === undefined ? null : (
          <div key={said?.nth}>
            <p>{refusal.message}</p>
            <Listed what={refusal.problems ?? []} />
          </div>
        )}
      </div>
      {result === undefined ? null : (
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
          {refused !== undefined && 'addressTaken' in refused ? (
            <button type="button" className="wb-button" onClick={onMove}>
              Give it another address
            </button>
          ) : null}
          <button type="button" className="wb-button" onClick={onClose}>
            Close
          </button>
        </div>
      )}
    </section>
  )
}

function Listed({ what }: { what: readonly string[] }): ReactElement | null {
  if (what.length === 0) return null
  return (
    <ul>
      {what.map((one) => (
        <li key={one}>{one}</li>
      ))}
    </ul>
  )
}
