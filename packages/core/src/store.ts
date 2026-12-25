import { formatPath } from './path.js'
import type { Path } from './path.js'
import { stripPaths } from './strip.js'
import { getAt, setAt } from './value.js'

/**
 * The transactional value store underneath the engine.
 *
 * Writes commit either singly or as one transaction; subscribers hear exactly
 * one notification per commit, carrying the set of written wire paths. Field
 * subscribers are checked by value identity instead — structural sharing makes
 * `getAt` identity comparison exactly "did my value change", which is how a
 * keystroke on a five-thousand-field form wakes only the fields it touched.
 *
 * A failed transaction body rolls the store back and notifies nobody: partial
 * form state is worse than no write, because downstream computed values would
 * observe a state the user never produced.
 */
export interface ValueStore {
  root(): unknown
  get(path: Path): unknown
  set(path: Path, value: unknown): void
  /** Delete the value outright — the submission carries no trace of the key. */
  remove(path: Path): void
  transact(body: () => void): void
  subscribe(listener: (changedPaths: ReadonlySet<string>) => void): () => void
  subscribeField(path: Path, listener: () => void): () => void
  /** Monotonic commit counter — the tearing guard for useSyncExternalStore. */
  version(): number
}

interface FieldSubscription {
  path: Path
  lastSeen: unknown
  listener: () => void
}

export function createValueStore(initial: unknown): ValueStore {
  let root: unknown = initial
  let commitCount = 0

  /** What the transaction that is open has written. */
  let written: Set<string> | undefined

  const listeners = new Set<(changedPaths: ReadonlySet<string>) => void>()
  const fieldSubscriptions = new Set<FieldSubscription>()

  function commit(changed: ReadonlySet<string>): void {
    commitCount++

    // Iterate over copies: a listener that subscribes or unsubscribes during
    // notification must not affect this commit's delivery.
    for (const listener of [...listeners]) listener(changed)
    for (const field of [...fieldSubscriptions]) {
      const current = getAt(root, field.path)
      if (!Object.is(current, field.lastSeen)) {
        field.lastSeen = current
        field.listener()
      }
    }
  }

  function transact(body: () => void): void {
    // A nested transact joins the outer transaction; its writes commit,
    // and its failures roll back, with the outermost one.
    if (written !== undefined) return body()

    const before = root
    const mine = (written = new Set<string>())
    try {
      body()
    } catch (error) {
      root = before
      throw error
    } finally {
      written = undefined
    }
    if (root !== before) commit(mine)
  }

  /** A write by itself is a transaction of one. */
  function applyWrite(path: Path, next: unknown): void {
    if (next === root) return
    transact(() => {
      root = next
      written!.add(formatPath(path))
    })
  }

  return {
    root: () => root,
    get: (path) => getAt(root, path),
    version: () => commitCount,

    set(path, value) {
      applyWrite(path, setAt(root, path, value))
    },

    remove(path) {
      applyWrite(path, stripPaths(root, [path]))
    },

    transact,

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    subscribeField(path, listener) {
      const subscription: FieldSubscription = { path, lastSeen: getAt(root, path), listener }
      fieldSubscriptions.add(subscription)
      return () => fieldSubscriptions.delete(subscription)
    },
  }
}
