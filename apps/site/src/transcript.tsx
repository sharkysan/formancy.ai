import type { ReactElement } from 'react'

/**
 * An agent session, as it actually goes.
 *
 * The error in the middle is the real message the MCP server returns for the
 * mistake a model makes most — `seats * 4` against a number field — and the
 * point of the section is that the agent is told before the form exists, not
 * a customer after.
 */
export function Transcript(): ReactElement {
  return (
    <div className="window transcript">
      <header>
        <span className="lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        claude — formancy
      </header>
      <ol aria-label="An agent writing a form">
        <li className="t-you">
          <b>you</b> A signup form with a seat count and a monthly total at CHF 4 a seat.
        </li>
        <li className="t-tool">
          <b>validate_form</b>
        </li>
        <li className="t-err">
          <b>✕ monthly (computed)</b> no such overload: double * int. A number field holds a double — write 4 as 4.0.
        </li>
        <li className="t-tool">
          <b>validate_form</b>
        </li>
        <li className="t-ok">
          <b>✓</b> Valid, and every expression type-checks.
        </li>
        <li className="t-tool">
          <b>publish_form</b>
        </li>
        <li className="t-ok">
          <b>✓</b> Published · version 1
        </li>
      </ol>
    </div>
  )
}
