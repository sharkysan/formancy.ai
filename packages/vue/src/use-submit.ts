import { nextTick } from 'vue'
import { parsePath } from '@formancy/core'
import { useFormEngine } from './context.js'
import { focusControl } from './focus-control.js'
import { hasSummary } from './own-summary.js'

/**
 * Submit the form: touch everything, validate everything, and on failure move focus to the first invalid control — the
 * behaviour WCAG asks for, that every consumer would otherwise have to write by hand, and most would forget.
 *
 * Focus lives in the binding, not the engine, because it needs the DOM; the engine only names the field
 * (`firstInvalid`) and mints the id.
 */
export function useSubmit(): () => { ok: boolean; errors: Record<string, string[]> } {
  const engine = useFormEngine()

  return () => {
    const outcome = engine.submit()
    // An error summary of this form takes the focus by itself, lists every problem and is announced once. Without one, the first control.
    // Once what the refusal brings is drawn, and a tick later than what this call changes: a paged form goes to the problem's page once it
    // has been told, and where the form had been sent before nothing else is drawn again by then.
    if (!outcome.ok && !hasSummary(engine)) {
      void Promise.resolve()
        .then(nextTick)
        .then(() => {
          const firstInvalid = engine.firstInvalid()
          if (firstInvalid !== null) void focusControl(document.getElementById(engine.getFieldSnapshot(parsePath(firstInvalid)).ids.control))
        })
    }
    return outcome
  }
}
