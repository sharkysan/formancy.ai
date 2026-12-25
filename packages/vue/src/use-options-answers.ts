import type { ComputedRef } from 'vue'
import { getAt, parsePath } from '@formancy/core'
import { optionsAnswers, optionsReadPath, sameOptionsAnswers } from '@formancy/spec'
import type { OptionsAnswers } from '@formancy/spec'
import { useFormEngine } from './context.js'
import { fromEngine } from './from-engine.js'

/**
 * The answers a sourced field's `optionsReads` names, as a source is told them (0252): bound to exactly the fields it reads, so a key pressed
 * elsewhere never reaches the search, and the same object until one of them holds something else, so a field that was only touched, or set again to
 * what it held, asks the source nothing.
 *
 * Worked out from `engine.value()`, the value the server's replay reads them from too.
 */
export function useOptionsAnswers(asked: () => { reads: readonly string[] | undefined; path: string }): ComputedRef<OptionsAnswers> {
  const engine = useFormEngine()
  return fromEngine(
    asked,
    ({ reads, path }, onChange) => {
      const paths = new Set((reads ?? []).flatMap((entry) => optionsReadPath(entry, path) ?? []))
      const stops = [...paths].map((at) => engine.subscribeField(parsePath(at), onChange))
      return () => stops.forEach((stop) => stop())
    },
    ({ reads, path }) => optionsAnswers(reads, path, (at) => getAt(engine.value(), parsePath(at))),
    sameOptionsAnswers,
  )
}
