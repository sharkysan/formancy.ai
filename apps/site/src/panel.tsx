import { useState } from 'react'
import type { ReactElement } from 'react'
import type { Journey } from './use-journey.js'
import { useStepsAside } from './use-steps-aside.js'

/**
 * The running submission.
 *
 * The page's conceit: reading it fills a form in. The panel is a real
 * submission shape rather than something shaped like one, which is what makes
 * the ending land instead of feeling like a trick.
 *
 * It steps aside wherever a band under it has something it would cover, and is
 * inert while it does, so a hidden panel takes no pointer and no focus (0282).
 * It stays while focus is in it, which inert would otherwise drop to the body.
 * The element is held in state rather than a ref because it comes and goes: the
 * panel is absent until something has been read, and the hook has to start once
 * it is there.
 */
export function Panel({ journey }: { journey: Journey }): ReactElement | null {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const aside = useStepsAside(element)

  const count = Object.keys(journey.data).length
  if (count === 0 || (journey.seen.size === 1 && journey.seen.has('hero'))) return null

  return (
    <aside ref={setElement} className={aside ? 'panel aside' : 'panel'} inert={aside} aria-label="What you have told us by reading this far">
      <header>
        <span className="dot" />
        submission
        <span className="meter">
          <i style={{ width: `${String(Math.round(journey.progress * 100))}%` }} />
        </span>
      </header>
      <pre>{JSON.stringify(journey.data, null, 2)}</pre>
      {journey.seen.has('finale') ? <p className="sent">sent</p> : journey.complete ? <p className="sent">ready to send</p> : null}
    </aside>
  )
}
