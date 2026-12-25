import { computed, shallowRef, watch } from 'vue'
import type { ComputedRef } from 'vue'

/**
 * What the engine says of something, as a ref: asked once now, and again after the engine has called.
 *
 * The engine's call only leaves word that something is new. What it is, is asked where it is read, which is right after
 * `setValue` as well. Asked in the call, an answer that throws — a row that has just gone — would throw into the engine, in
 * the middle of telling the others.
 *
 * `of` is what is asked about, such as a field's path, and may change. The first is let go and the next is asked in one step,
 * so there is no moment that shows one path's answer under another's name.
 *
 * `same` keeps an answer that says what the one before it said, where the engine makes a new object each time. Its field
 * snapshots need none: another state is another object, and the same state the same one.
 */
export function fromEngine<Of, Said>(
  of: () => Of,
  subscribe: (of: Of, onChange: () => void) => () => void,
  read: (of: Of) => Said,
  same: (before: Said, now: Said) => boolean = Object.is,
): ComputedRef<Said> {
  // A question the engine cannot answer, such as a path no field has, is the caller's mistake and is thrown to the caller.
  read(of())

  const news = shallowRef(0)
  watch(
    of,
    (now, _before, onCleanup) =>
      onCleanup(
        subscribe(now, () => {
          news.value += 1
        }),
      ),
    { immediate: true, flush: 'sync' },
  )
  return computed<Said>((before) => {
    void news.value
    const now = read(of())
    return before !== undefined && same(before, now) ? before : now
  })
}
