import { collectAbandonedFiles } from '@formancy/server-core'
import type { Storage } from '@formancy/server-core'
import type { FileStore } from './file-store.js'
import { workerLog } from './server-log.js'
import type { WorkerLog } from './server-log.js'

/**
 * Deleting files nobody claimed.
 *
 * Somebody who attaches a file and then closes the tab leaves bytes behind.
 * Without this they stay forever, and a disk that fills up for a reason nobody
 * is watching is the most tedious kind of outage.
 *
 * **Taken first, then the bytes, then the row.** A pass takes the files it will
 * collect before it removes anything — one conditional write, to `collecting` —
 * and a submission can claim only a file that is `stored`. A file a submission
 * could still claim while its bytes went was a submission answered `201` with an
 * attachment about to be gone, which nothing said (0270). The take yields: a
 * file a claim is writing is left for the next pass, never waited for, so a pass
 * is never half of a deadlock that ends a respondent's claim.
 *
 * **Bytes before the row.** A row with no bytes is a broken reference and
 * shows up the moment anybody tries to download it. Bytes with no row are
 * invisible: nothing will ever look for them again, and the disk fills up
 * silently. Of the two ways to be interrupted halfway, the first is the one
 * you find out about — and a row taken and not yet deleted is one the next
 * pass takes again, and finishes.
 *
 * **A file the store refuses is passed over.** Its row stays, and the next pass
 * asks again; every other file of the pass goes, bytes and row. A pass that
 * stopped there deleted no row and never reached the files after it, so one file
 * always refused kept them all for good (0287).
 *
 * The same shape as the outbox worker, for the same reasons: a timer in the
 * server process rather than a queue library, one pass at a time, and a
 * thrown pass complains and comes back rather than stopping the timer. It is
 * likewise not a distributed job: two passes at once take different files, but
 * one that starts after another's take committed takes those files again, and
 * both try to delete them. That is harmless here, unlike a
 * webhook sent twice, because deleting a file twice is deleting it once.
 */
export interface CollectorHandle {
  stop: () => void
}

export function startFileCollector(
  storage: Storage,
  store: FileStore,
  options: { intervalMs?: number; afterHours?: number; log?: WorkerLog } = {},
): CollectorHandle {
  const interval = options.intervalMs ?? 15 * 60_000
  const log = workerLog(options.log)
  const afterHours = options.afterHours ?? 24
  let stopped = false
  let running = false

  const tick = async (): Promise<void> => {
    if (running || stopped) return
    running = true
    try {
      await collectFiles(storage, store, new Date(), afterHours)
    } catch (error) {
      // A collector that throws is a collector that stops, and a disk that
      // fills up. Complain and come back, without what was thrown (C3).
      log.error({ event: 'collector.failed', err: error })
    } finally {
      running = false
    }
  }

  const timer = setInterval(() => void tick(), interval)
  timer.unref?.()

  return {
    stop: () => {
      stopped = true
      clearInterval(timer)
    },
  }
}

/**
 * How long a pass goes on being refused before it leaves the rest to the next. Time, and not how
 * many: files refused at once cost next to nothing, and PostgreSQL hands a pass its files in no
 * promised order, so one that gave up after some refusals could stop before every file it might
 * have removed. A store that takes a request and never answers costs its timeout for each, thirty
 * seconds for the object store, and a pass over a flood would say nothing for days (0287).
 */
const REFUSED_FOR_AT_MOST_MS = 60_000

/**
 * One pass, which the timer above runs every interval: its own function so that a test can
 * run exactly one, against a real database, while another request's write is in flight. It
 * throws what the store first refused with, once the rows of all it removed are deleted, or what
 * the database threw at that.
 */
export async function collectFiles(storage: Storage, store: FileStore, now: Date, afterHours: number): Promise<void> {
  // Taken before a byte goes, so that no submission can claim one of them from here on.
  const taken = await collectAbandonedFiles(storage, now, afterHours)
  if (taken.length === 0) return

  const removed: string[] = []
  let first: { readonly refusal: unknown } | undefined
  let refusedFor = 0
  for (const file of taken) {
    if (refusedFor >= REFUSED_FOR_AT_MOST_MS) break
    // One at a time, and the row only once its bytes are gone. What is refused, or not
    // reached, stays taken, for the next pass.
    const asked = performance.now()
    try {
      await store.remove(file.storageKey)
      removed.push(file.id)
    } catch (error) {
      first ??= { refusal: error }
      refusedFor += performance.now() - asked
    }
  }
  if (removed.length > 0) await storage.deleteFiles(removed)
  if (first !== undefined) throw first.refusal
}
