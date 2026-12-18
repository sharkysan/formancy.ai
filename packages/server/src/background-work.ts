import type { Storage } from '@formancy/server-core'
import { startChallengeSweeper } from './challenge-sweeper.js'
import { startDraftSweeper } from './draft-sweeper.js'
import { startFileCollector } from './file-collector.js'
import type { FileStore } from './file-store.js'
import { startOutboxWorker } from './outbox-worker.js'
import type { WorkerLog } from './server-log.js'

/** What the server runs beside its routes is given. */
export interface BackgroundWorkOptions {
  /**
   * Where a failed pass is said: the app's own log, `app.log`, which writes by the server's rule
   * (0168). Without one, each worker writes its failures to standard error by the same rule.
   */
  readonly log?: WorkerLog
  /** The store `createApp` was given. Without one there are no bytes to collect, and no collector. */
  readonly fileStore?: FileStore
  /** Delivers to webhooks over plain HTTP, `FORMANCY_WEBHOOK_ALLOW_HTTP` in the image. */
  readonly allowHttp?: boolean
  /**
   * Delivers to webhooks at private addresses, `FORMANCY_WEBHOOK_ALLOW_PRIVATE` in the image. Gives
   * up the SSRF guard: for a sidecar receiver on a trusted network, and for nothing else.
   */
  readonly allowPrivateAddresses?: boolean
}

/** The work running, and how to stop all of it. */
export interface BackgroundWork {
  /** Stops every worker; a pass already running finishes. Call it before the database is ended. */
  readonly stop: () => void
}

/**
 * Starts what the server runs beside its routes, which `createApp` does not: the outbox worker,
 * which sends queued webhook deliveries; the file collector, which deletes the bytes nobody
 * claimed; the challenge sweeper, which forgets spent challenges past their expiry; and the draft
 * sweeper, which deletes drafts past their lifetime and releases the files they held (0271).
 *
 * One function that `main.ts` and a deployment composing `createApp` itself both call, because
 * if the two lists ever differed nothing would say so: a deployment without the outbox worker
 * queues every delivery for ever and answers every request as though nothing were wrong. A
 * worker added here is started by both.
 *
 * The sweepers are started whether or not the deployment hands out challenges or keeps drafts.
 * Without them each deletes nothing, once an hour, and a condition here would be one more thing a
 * host could tell `createApp` and not this. The draft sweeper takes no lifetime: each draft carries
 * its expiry, set by the save from what `createApp` was told.
 */
export function startBackgroundWork(storage: Storage, options: BackgroundWorkOptions = {}): BackgroundWork {
  const { log, fileStore } = options
  const outbox = startOutboxWorker(storage, {
    ...(log === undefined ? {} : { log }),
    ...(options.allowHttp === true ? { allowHttp: true } : {}),
    ...(options.allowPrivateAddresses === true ? { allowPrivateAddresses: true } : {}),
  })
  // Somebody who attaches a file and closes the tab leaves bytes behind. A disk that fills up for a
  // reason nobody is watching is the most tedious outage there is.
  const collector = fileStore === undefined ? undefined : startFileCollector(storage, fileStore, log === undefined ? {} : { log })
  // Independent of the collector: a deployment can have public forms and no uploads, and that
  // deployment still accumulates spent challenges.
  const sweeper = startChallengeSweeper(storage, log === undefined ? {} : { log })
  // Whether or not there is a file store: a draft expires whether or not it names a file.
  const drafts = startDraftSweeper(storage, log === undefined ? {} : { log })
  return {
    stop: () => {
      outbox.stop()
      collector?.stop()
      sweeper.stop()
      drafts.stop()
    },
  }
}
