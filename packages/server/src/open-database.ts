import postgres from 'postgres'
import type { Storage } from '@formancy/server-core'
import { bootstrapSchema } from './db.js'
import { confirmReadCommitted, refuseAnAddressOverriding, SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { createPostgresRateLimitStore } from './postgres-rate-limits.js'
import type { PostgresRateLimits } from './postgres-rate-limits.js'
import { createPostgresStorage } from './postgres-storage.js'
import { createServerLog, databaseNotices } from './server-log.js'
import type { ServerLogSettings } from './server-log.js'

/** What `openDatabase` is told. */
export interface OpenDatabaseOptions {
  /**
   * Where the database's notices and the rate limits' counter say what happened — that it stopped
   * answering, that it answers again — as lines by the server's rule (0168): the same settings
   * `createApp` is given as `log`, so both write to one place. Without them, both say nothing.
   */
  readonly log?: ServerLogSettings
}

/** What `createApp` needs of the database, and how to let it go. */
export interface OpenedDatabase {
  /** The storage, on a pool whose connections start at `read committed` (0267). */
  readonly storage: Storage
  /** The rate limits' counter, on connections of its own (0170), which `createApp` takes as `rateLimitStore`. */
  readonly rateLimits: PostgresRateLimits
  /** Closes the counter's connections, then the storage's, once the app that uses them is closed. */
  readonly end: () => Promise<void>
}

/**
 * The database as the server starts on it: the storage's pool and the rate limits' counter, each
 * refused if its address would replace what its connections ask for, then the level confirmed,
 * then the schema made (0170, 0267).
 *
 * A function of its own, rather than lines of `main.ts`, because the order is what it guarantees
 * and a test has to be able to run it: both refusals before anything connects, so an address that
 * would change a connection's parameters stops the server before it touches the database; the
 * level confirmed before the schema is made, so a deployment whose connections would answer two
 * requests on one row with a `500` is told so before the server changes anything. And a
 * deployment composing `createApp` itself starts the same way by calling it. Settings rather than a
 * logger, so that what is written is the server's fields and nothing else whatever log a host uses:
 * the driver's own message names the database's address.
 *
 * The database only: the work the server runs beside its routes is `startBackgroundWork`'s.
 */
export async function openDatabase(databaseUrl: string, options: OpenDatabaseOptions = {}): Promise<OpenedDatabase> {
  const log = options.log === undefined ? undefined : createServerLog(options.log.sink, options.log.level)
  const sql = postgres(databaseUrl, { connection: SESSIONS_AT_READ_COMMITTED, onnotice: databaseNotices(log) })
  // Before anything connects: postgres.js connects lazily, and neither of these needs it to.
  refuseAnAddressOverriding(sql, SESSIONS_AT_READ_COMMITTED, 'the storage', databaseUrl)
  const storage = createPostgresStorage(sql, databaseUrl)
  // Every limit counts in the database, so behind any number of replicas it is the limit it says
  // rather than that many times it; on connections of its own, so a counter that cannot answer
  // holds none of the ones storage queries on. No setting turns it off (0170). It says in the log
  // when it stops answering and when it answers again, and nothing when the log is off.
  const rateLimits = createPostgresRateLimitStore(databaseUrl, log === undefined ? {} : { log })
  const end = async (): Promise<void> => {
    await rateLimits.end()
    await sql.end()
  }
  try {
    // What the database says, not what the pool asked for, and before the schema: no table is
    // needed to ask, and nothing is changed for a deployment that is not started (0267).
    await confirmReadCommitted(sql)
    await bootstrapSchema(sql)
  } catch (error) {
    await end()
    throw error
  }
  return { storage, rateLimits, end }
}
