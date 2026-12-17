import { describe, expect, test } from 'vitest'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { tablesOver } from './isolation.js'
import type { Tables } from './isolation.js'

/**
 * The one way the storage adapters write (0267).
 *
 * Fourteen writes inherited the session's isolation level, each a `db.update`, a `db.delete` or an
 * upsert somebody wrote without naming one, and at `REPEATABLE READ` or `SERIALIZABLE` each was a
 * `500` when two requests met on its row. What the adapters are handed now has no write on it but
 * `write`, which names the level, so that miss is a compile error rather than a race nobody tried.
 * Races against real PostgreSQL are `racing-writes.integration.test.ts`; this holds the shape.
 */
describe('the tables the storage adapters are given', () => {
  test('write in a transaction that names READ COMMITTED, and answer what the work answered', async () => {
    // A write that inherited the session's level would be refused 40001 at a stricter default
    // whenever it waited on another request's row.
    const named: unknown[] = []
    const database = {
      select: () => undefined,
      transaction: (work: (tx: unknown) => Promise<unknown>, config: unknown) => {
        named.push(config)
        return work({})
      },
    }

    const tables = tablesOver(database as unknown as PostgresJsDatabase)

    await expect(tables.write(() => Promise.resolve('written'))).resolves.toBe('written')
    expect(named).toEqual([{ isolationLevel: 'read committed' }])
  })

  test('read on the database itself, so a read is no transaction and no round trip more', () => {
    // A read never waits, so it is left at the session's level; and `select` is a method, which
    // loses the database it reads from if it is handed over unbound.
    const database = {} as PostgresJsDatabase
    expect(tablesOver(database).read).toBe(database)
  })

  test('offer no write but `write`', () => {
    // Checked by the type checker, not when this runs: each line fails `pnpm typecheck` once the
    // directive below it is unused, which it is the moment `read` offers that write again.
    const shape = (tables: Tables): unknown[] => [
      // @ts-expect-error -- an UPDATE that inherits the session's level
      tables.read.update,
      // @ts-expect-error -- a DELETE that inherits it
      tables.read.delete,
      // @ts-expect-error -- an INSERT, and through it an upsert, that inherits it
      tables.read.insert,
      // @ts-expect-error -- a transaction that names no level
      tables.read.transaction,
      // @ts-expect-error -- a statement written out, which can be any of the above
      tables.read.execute,
    ]
    expect(typeof shape).toBe('function')
  })
})
