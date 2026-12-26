import { injectGoToField } from './go-to-field.js'
import { hasSummary } from './own-summary.js'
import { parsePath } from '@formancy/core'
import { injectEngine } from './provide.js'

/**
 * Submit the form: touch everything, validate everything, and on failure go to
 * the page of the first problem and move focus to its control — the WCAG-required behaviour that every
 * consumer would otherwise have to hand-roll, and most would forget.
 *
 * Focus lives in the binding, not the engine, because it needs the DOM after
 * the commit; the engine only names the field (firstInvalid) and mints the id.
 * Same policy, word for word, as React's useSubmit — the fixtures hold both
 * renderers to it.
 */
export function injectSubmit(): () => { ok: boolean; errors: Record<string, string[]> } {
  const engine = injectEngine()
  const goToField = injectGoToField()

  return () => {
    const outcome = engine.submit()
    const first = outcome.ok ? null : engine.firstInvalid()
    if (first === null) return outcome
    // The page somebody is on may be right, and a refusal there explains nothing.
    // An ErrorSummary of this form takes precedence over the first control: it lists every problem, and
    // focusing it announces the situation once. It focuses ITSELF when the form is refused, so there only
    // the page is changed.
    if (typeof document === 'undefined' || hasSummary(engine)) engine.wizard()?.goTo(engine.pageOf(parsePath(first)))
    else goToField(first)
    return outcome
  }
}
