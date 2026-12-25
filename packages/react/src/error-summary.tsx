import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { parsePath } from '@formancy/core'
import { errorSentence } from '@formancy/core/words'
import { useFormEngine, useFormText } from './context.js'
import { useGoToField } from './go-to-field.js'
import { summaryDrawn } from './own-summary.js'

export interface ErrorSummaryProps {
  labels?: Record<string, string>
}

/**
 * The error summary a failed submit focuses.
 *
 * The semantics are deliberate and easy to get wrong: the container takes
 * focus via tabindex="-1" — focusing it already makes screen readers announce
 * it, so role="alert" would announce it TWICE. Each entry is a real in-page
 * link to the offending control, because links are what "take me to the
 * problem" already means to assistive tech.
 */
export function ErrorSummary({ labels }: ErrorSummaryProps) {
  const engine = useFormEngine()
  const text = useFormText()
  const subscribe = useCallback((onChange: () => void) => engine.subscribe(onChange), [engine])
  const getErrors = useCallback(() => engine.visibleErrors(), [engine])
  const errors = useSyncExternalStore(subscribe, getErrors, getErrors)
  const getRefusals = useCallback(() => engine.refusals(), [engine])
  const refusals = useSyncExternalStore(subscribe, getRefusals, getRefusals)
  const region = useRef<HTMLDivElement | null>(null)
  const goToField = useGoToField()

  useEffect(() => summaryDrawn(engine), [engine])
  // Each time the form is refused, and never because the list has changed: it does so while
  // somebody types, and as they leave a field with a mistake in it for the next.
  useEffect(() => {
    if (refusals > 0) region.current?.focus()
  }, [engine, refusals])

  if (errors.length === 0) return null

  // The host's words first, then the field's own label in the form's language, and the
  // path only for a field with neither — never "email: required" for a field called Email.
  const labelFor = (path: string): string => labels?.[path] ?? labels?.[path.replace(/\[\d+\]/, '[]')] ?? engine.getFieldSnapshot(parsePath(path)).label ?? path

  return (
    <div data-formancy-part="error-summary" tabIndex={-1} ref={region}>
      <h2 data-formancy-part="error-summary-heading">
        {/* Counted by the form's language, never by `=== 1` (0171). */}
        {text('errors.heading', { count: errors.length })}
      </h2>
      <ul>
        {errors.map(({ path, codes }) => {
          const snapshot = engine.getFieldSnapshot(parsePath(path))
          const controlId = snapshot.ids.control
          return (
            <li key={path}>
              <a
                href={`#${controlId}`}
                onClick={(event) => {
                  // The hash alone scrolls but does not focus; do both — on the question's own
                  // page, which a paged form may not be showing: a problem the summary lists on
                  // another page had no element to focus, and the link did nothing (0205).
                  event.preventDefault()
                  goToField(path)
                }}
              >
                {/* Each code said as the field says it (0191); `codes` stays given for a
                    host whose own wording of the entry used it. */}
                {text('errors.entry', {
                  label: labelFor(path),
                  problems: codes.map((code) => errorSentence(text, snapshot.def, code, snapshot.messages)).join(' '),
                  codes: codes.join(', '),
                })}
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
