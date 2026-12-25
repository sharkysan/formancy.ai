import type { FormEngine } from '@formancy/core'

/**
 * The forms with an error summary in the page, by how many. It takes the focus by itself when its form is refused, so nothing else is to
 * take it. Known by the form and not looked for in the page, where the summary may be another form's.
 */
const summaries = new WeakMap<FormEngine, number>()

/** Says that a summary of this form is in the page, and gives how to say that it has gone. */
export function summaryDrawn(engine: FormEngine): () => void {
  summaries.set(engine, (summaries.get(engine) ?? 0) + 1)
  return () => void summaries.set(engine, (summaries.get(engine) ?? 0) - 1)
}

export const hasSummary = (engine: FormEngine): boolean => (summaries.get(engine) ?? 0) > 0
