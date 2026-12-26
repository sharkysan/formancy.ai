import { focusControl } from './focus-control.js'
import { hasSummary } from './own-summary.js'
import { useCallback } from 'react'
import { parsePath } from '@formancy/core'
import { useFormEngine } from './context.js'

/**
 * Submit the form: touch everything, validate everything, and on failure go to
 * the page of the first problem and move focus to its control — the WCAG-required behaviour that every
 * consumer would otherwise have to hand-roll, and most would forget.
 *
 * Focus lives in the binding, not the engine, because it needs the DOM after
 * the commit; the engine only names the field (firstInvalid) and mints the id.
 */
export function useSubmit(): () => { ok: boolean; errors: Record<string, string[]> } {
  const engine = useFormEngine()

  return useCallback(() => {
    const outcome = engine.submit()
    const first = outcome.ok ? null : engine.firstInvalid()
    if (first === null) return outcome
    // The page somebody is on may be right, and a refusal there explains nothing.
    const at = parsePath(first)
    const wizard = engine.wizard()
    const page = engine.pageOf(at)
    const elsewhere = wizard !== undefined && wizard.page() !== page
    if (elsewhere) wizard.goTo(page)
    // An ErrorSummary of this form takes precedence: it lists every problem, and focusing
    // it announces the situation once. It focuses ITSELF when the form is refused,
    // so nothing to do here. Without one, fall back to the first control.
    if (typeof document === 'undefined' || hasSummary(engine)) return outcome
    const focus = (): void => void focusControl(document.getElementById(engine.getFieldSnapshot(at).ids.control))
    // Another page's control is drawn once React has the wizard's new position, which it takes before anything queued after it. Not in an effect: the
    // button that was pressed may have gone with its page, as ours does, and with it every effect it had.
    if (elsewhere) queueMicrotask(focus)
    else focus()
    return outcome
  }, [engine])
}
