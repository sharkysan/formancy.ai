import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'

/**
 * The level every write the server makes names, rather than inherits from the session (0266, 0267).
 *
 * Each guarded write is argued from what PostgreSQL does at `read committed` once the other
 * request's transaction ends: an UPDATE or a DELETE that waited for a row tests its condition again
 * against the row as the other committed it, and an `INSERT … ON CONFLICT` that waited for a key
 * finds the row the other inserted. That is what makes a row count the answer — a file leased to
 * one request, a response stored once, a count incremented twice. At `repeatable read` and
 * `serializable` PostgreSQL does neither: it refuses the write that waited with 40001, which a
 * request answers as a 500 and a background pass as a failure. A database, a role or a connection
 * string can make either the sessions' default without anybody reading this adapter; named, the
 * answer does not depend on it.
 *
 * Named on every write, not only on those whose answer depends on the level, because no type can
 * tell them apart: an upsert is an INSERT, and a plain INSERT can wait too, on another request's
 * uncommitted row with the same unique key — an email two accounts are made for at once, which the
 * second then fails on with 23505 at every level. Not on reads, which never wait. And with every
 * write here at `read committed`, `serializable` has nothing of the server's to refuse: it watches
 * only serializable transactions, and refuses one only where serializable transactions have read
 * what other serializable transactions wrote — and none of the server's write.
 */
export const RETESTED_AFTER_A_WAIT = { isolationLevel: 'read committed' } as const

type Database = PostgresJsDatabase

/** The transaction a write is made in. */
export type WriteTransaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/**
 * The tables as the storage adapters are given them: a read, or a write at the level above.
 *
 * Narrowed, because fourteen writes once inherited the session's level, each a `db.update`, a
 * `db.delete` or an upsert written without naming one: now a write that does not go through
 * `write` does not compile.
 */
export interface Tables {
  /** The database, for `select` and nothing else: a read never waits. */
  readonly read: Pick<Database, 'select'>
  /** `work` in a transaction that names {@link RETESTED_AFTER_A_WAIT}, and what it answered. */
  readonly write: <T>(work: (tx: WriteTransaction) => Promise<T>) => Promise<T>
}

export function tablesOver(db: Database): Tables {
  // `read` is the database itself, narrowed by its type alone: `select` is a method, and handed
  // over unbound it would lose the database it reads from.
  return { read: db, write: (work) => db.transaction(work, RETESTED_AFTER_A_WAIT) }
}
