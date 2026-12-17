import postgres from 'postgres'

/**
 * The levels a deployment can make its sessions start at, PostgreSQL's own default first. A
 * database, a role or a connection string can set `default_transaction_isolation` to any of them
 * without anybody reading the adapter, so a write that must answer the same at each is run at each.
 */
export const LEVELS = ['read committed', 'repeatable read', 'serializable'] as const
export type Isolation = (typeof LEVELS)[number]

/** Ends another request's open transaction, committing it or rolling it back. */
export type Ending = (end: 'commit' | 'rollback') => Promise<void>

/**
 * Two requests' writes in flight in one real database at once (0266, 0267).
 *
 * Another request's transaction holds a row, uncommitted, on a connection of its own, while the
 * write under test waits on it from a pool whose sessions start at a level; the case then ends the
 * other and asserts what the waiting write answered. Only the database can decide that, and only
 * with the two really in flight: a test double has no lock to wait on.
 */
export interface InFlight {
  /**
   * A pool whose sessions start at `level`, as a deployment's `default_transaction_isolation` would
   * have them, through the startup parameter the driver sends. The same pool for every call.
   */
  sessionsAt(level: Isolation): postgres.Sql
  /**
   * Another request's transaction, open: `write` is run in it, and it stays uncommitted until the
   * returned function ends it. A `write` that fails rejects this at once, with what it threw.
   */
  inFlight(write: (tx: postgres.TransactionSql) => Promise<unknown>): Promise<Ending>
  /**
   * Until a statement starting `statement`, as the database shows it, is waiting for a lock that a
   * transaction from `inFlight` holds. Only that statement, and only on those: any other wait in the
   * database is not the write under test meeting the other.
   */
  waitingForALock(statement: string): Promise<void>
  /** Ends the transactions' connections, after each case. */
  closeTransactions(): Promise<void>
  /** Ends every connection this opened, after the file. */
  end(): Promise<void>
}

export function inFlightOn(url: string): InFlight {
  const pools = new Map<Isolation, postgres.Sql>()
  const transactions: postgres.Sql[] = []
  // The backends the open transactions run on, which the write under test must be waiting for.
  const holders: number[] = []
  const observer = postgres(url, { max: 1 })

  return {
    sessionsAt(level) {
      const found = pools.get(level)
      if (found !== undefined) return found
      const made = postgres(url, { connection: { default_transaction_isolation: level } })
      pools.set(level, made)
      return made
    },

    async inFlight(write) {
      let ending: (end: 'commit' | 'rollback') => void = () => {}
      const ended = new Promise<'commit' | 'rollback'>((resolve) => (ending = resolve))
      let written: () => void = () => {}
      const isWritten = new Promise<void>((resolve) => (written = resolve))
      const own = postgres(url, { max: 1 })
      transactions.push(own)
      const open = own
        .begin(async (tx) => {
          const [backend] = await tx<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`
          if (backend !== undefined) holders.push(backend.pid)
          await write(tx)
          written()
          if ((await ended) === 'rollback') throw new Error('rolled back on purpose')
        })
        .catch((error: unknown) => {
          if (!(error instanceof Error && error.message === 'rolled back on purpose')) throw error
        })
      // A write that fails ends the transaction before it is written: said now, not as the case's
      // timeout two minutes later.
      await Promise.race([isWritten, new Promise<never>((_, reject) => void open.catch(reject))])
      return async (end) => {
        ending(end)
        await open
      }
    },

    async waitingForALock(statement) {
      // Literally: `_` and `%` mean any character to LIKE, and table names here are full of `_`.
      const prefix = `${statement.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
      for (let tries = 0; tries < 200; tries += 1) {
        // Trimmed, since a statement written as a template literal starts with its indentation.
        const [row] = await observer<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database()
            AND pg_blocking_pids(pid) && ${holders}::int[]
            AND ltrim(query, E' \t\r\n') LIKE ${prefix}`
        if ((row?.waiting ?? 0) > 0) return
        await new Promise((resolve) => setTimeout(resolve, 25))
      }
      throw new Error(`no ${statement} waited for a lock: the write under test did not meet the other one`)
    },

    async closeTransactions() {
      holders.splice(0)
      for (const own of transactions.splice(0).reverse()) await own.end({ timeout: 1 })
    },

    async end() {
      for (const pool of pools.values()) await pool.end({ timeout: 1 })
      await observer.end({ timeout: 1 })
    },
  }
}
