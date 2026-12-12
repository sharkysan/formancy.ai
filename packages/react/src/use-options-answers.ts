import { useMemo, useSyncExternalStore } from 'react'
import { getAt, parsePath } from '@formancy/core'
import { optionsAnswers, optionsReadPath, sameOptionsAnswers } from '@formancy/spec'
import type { OptionsAnswers } from '@formancy/spec'
import { useFormEngine } from './context.js'

export interface OptionsAnswersBinding {
  /**
   * The answers a sourced field's `optionsReads` names, as `OptionsRequest.answers` carries them.
   * The same object until one of them changes, so a search that depends on it asks again
   * exactly then.
   */
  answers: OptionsAnswers
  /**
   * The answers as they are now, read without being tracked: what a `labels` request carries.
   * A function rather than a method, so it is taken out of the binding and called alone.
   */
  now: () => OptionsAnswers
}

/**
 * The answers a sourced field is told, bound to exactly the fields it reads.
 *
 * `useSyncExternalStore`, one subscription per field read, because the engine wakes a field's
 * listeners only when that field changed: a keystroke elsewhere never reaches the search. The
 * snapshot is worked out by `optionsAnswers` from `engine.value()`, the value the server's replay
 * reads them from too, and it keeps its identity while the values are the same, so a read field
 * that was only touched or validated asks the source nothing (0252).
 *
 * Built again when the field's path changes: a row moved keeps its component and takes a new
 * index, and its answers are then its new row's.
 */
export function useOptionsAnswers(reads: readonly string[] | undefined, path: string): OptionsAnswersBinding {
  const engine = useFormEngine()

  const store = useMemo(() => {
    const paths = new Map<string, ReturnType<typeof parsePath>>()
    for (const entry of reads ?? []) {
      const at = optionsReadPath(entry, path)
      if (at !== undefined) paths.set(at, parsePath(at))
    }
    const read = (at: string): unknown => getAt(engine.value(), paths.get(at) ?? parsePath(at))
    let last: OptionsAnswers | undefined
    const getSnapshot = (): OptionsAnswers => {
      const next = optionsAnswers(reads, path, read)
      if (last === undefined || !sameOptionsAnswers(last, next)) last = next
      return last
    }
    const subscribe = (onChange: () => void): (() => void) => {
      const stops = [...paths.values()].map((parsed) => engine.subscribeField(parsed, onChange))
      return () => {
        for (const stop of stops) stop()
      }
    }
    return { getSnapshot, subscribe }
  }, [engine, reads, path])

  const answers = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  return { answers, now: store.getSnapshot }
}
