import type { Storage } from '@formancy/server-core'
import { workerLog } from './server-log.js'
import type { WorkerLog } from './server-log.js'

/** A draft sweeper running, and how to stop it. */
export interface DraftSweeperHandle {
  stop: () => void
}

/**
 * Deleting the drafts past their lifetime, and releasing the files they held
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * A draft holds the files it names, so one nobody comes back to would keep its answers and its files
 * for ever; its lifetime is what bounds both, and its key with them (0062). An expired draft is
 * already answered as one that is not there; this is what removes it. Hourly, so a draft goes within
 * an hour of its expiry: the lifetime is counted in days, and a pass a minute would be work nobody
 * asked for.
 *
 * The same shape as the challenge sweeper and for its reasons: a timer in the process, one pass at a
 * time, a thrown pass complains and comes back, and not a distributed job — two replicas sweeping at
 * once each skip the drafts the other is deleting.
 */
export function startDraftSweeper(storage: Storage, options: { intervalMs?: number; log?: WorkerLog } = {}): DraftSweeperHandle {
  const log = workerLog(options.log)
  const interval = options.intervalMs ?? 60 * 60_000
  let stopped = false
  let running = false

  const tick = async (): Promise<void> => {
    if (running || stopped) return
    running = true
    try {
      await storage.deleteExpiredDrafts(new Date().toISOString())
    } catch (error) {
      // A sweeper that stops keeps answers past the lifetime the deployment states, for a reason
      // nobody is watching. Without what was thrown (C3): a query's parameters are a draft's.
      log.error({ event: 'drafts.sweep.failed', err: error })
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
