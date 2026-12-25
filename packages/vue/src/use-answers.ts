import type { Ref } from 'vue'
import { useFormEngine } from './context.js'
import { fromEngine } from './from-engine.js'

/**
 * All the answers as they are now, by the document's keys: for a total beside the form, or a draft that saves itself.
 *
 * A ref, since `engine.value()` in a template is asked once and nothing tells Vue that it is another. The engine's own answers: read them, and
 * write one with `setValue`.
 */
export function useAnswers(): Readonly<Ref<unknown>> {
  const engine = useFormEngine()
  return fromEngine(
    () => engine,
    (now, onChange) => now.subscribe(onChange),
    (now) => now.value(),
  )
}
