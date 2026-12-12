import { DestroyRef, inject, signal } from '@angular/core'
import type { Signal } from '@angular/core'
import { getAt, parsePath } from '@formancy/core'
import { optionsAnswers, optionsReadPath, sameOptionsAnswers } from '@formancy/spec'
import type { OptionsAnswers } from '@formancy/spec'
import { injectEngine } from './provide.js'

/**
 * The answers a sourced field is told, as a signal bound to exactly the fields it reads.
 *
 * One engine subscription per field read, because the engine wakes a field's listeners only
 * when that field changed: a keystroke elsewhere never reaches the search. The value is worked
 * out by `optionsAnswers` from `engine.value()`, the value the server's replay reads them from
 * too, and the signal compares by `sameOptionsAnswers`, by what the answers hold, so a read field
 * that was only touched or validated, or set again to what it held, is no change and asks the
 * source nothing (0252).
 *
 * The path is read once. A field component reads its path once when it is created, and a row
 * that moves recreates every control in it, since `formancy-repeater` tracks a row's fields by
 * their positional wire; so a reader's row never changes under it.
 *
 * Call from an injection context.
 */
export function injectOptionsAnswers(reads: readonly string[] | undefined, path: string): Signal<OptionsAnswers> {
  const engine = injectEngine()
  const paths = new Map<string, ReturnType<typeof parsePath>>()
  for (const entry of reads ?? []) {
    const at = optionsReadPath(entry, path)
    if (at !== undefined) paths.set(at, parsePath(at))
  }
  const now = (): OptionsAnswers => optionsAnswers(reads, path, (at) => getAt(engine.value(), paths.get(at) ?? parsePath(at)))

  const answers = signal(now(), { equal: sameOptionsAnswers })
  const stops = [...paths.values()].map((parsed) => engine.subscribeField(parsed, () => answers.set(now())))
  inject(DestroyRef).onDestroy(() => {
    for (const stop of stops) stop()
  })
  return answers.asReadonly()
}
