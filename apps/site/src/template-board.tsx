import type { ReactElement } from 'react'
import { PLAYGROUND } from './chrome.js'
import { AREAS } from './template-areas.js'

/** Every template under what it is for, each a link that opens it in the playground. */
export function TemplateBoard(): ReactElement {
  return (
    <div className="board">
      {AREAS.map(({ id, label }) => (
        <section key={id} aria-label={label}>
          <h3>{label}</h3>
          <ul>
            {__TEMPLATE_ROWS__
              .filter(({ area }) => area === id)
              .map((row) => (
                <li key={row.id}>
                  <a href={`${PLAYGROUND}?template=${row.id}`}>{row.title}</a> <span>{`${String(row.questions)} questions`}</span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
