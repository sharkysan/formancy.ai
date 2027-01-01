import postgres from 'postgres'
import { afterAll, describe, expect, test } from 'vitest'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { createPostgresStorage } from './postgres-storage.js'

/**
 * The pool the storage writes on, refused unless its connections start at `READ COMMITTED` (0267).
 *
 * Every write the storage makes is argued from what PostgreSQL does at that level once a write it
 * waited on commits, and the level is set as each connection starts — so a pool that does not set
 * it, or whose address replaces it, runs every write at whatever the database or the role says,
 * and at `REPEATABLE READ` or `SERIALIZABLE` two requests meeting on a row are a `500`. Checked on
 * the driver's merge of the options and the address, and on the address itself, without a database:
 * postgres.js connects lazily. 4.4.0 keeps a connection option over the same key in the query, so
 * the merge alone would take a pool whose address still names another level. What PostgreSQL does
 * with the parameter is `isolation.integration.test.ts`'s.
 */
const address = 'postgres://formancy:a-database-password@127.0.0.1:1/formancy'
const pools: postgres.Sql[] = []

function pool(url: string, connection?: Record<string, string>): { sql: postgres.Sql; url: string } {
  const made = postgres(url, connection === undefined ? { max: 1 } : { max: 1, connection })
  pools.push(made)
  return { sql: made, url }
}

afterAll(async () => {
  for (const made of pools) await made.end({ timeout: 0 })
})

/** What the storage threw when it was made over `sql`, or nothing. */
function refusalOver(made: { sql: postgres.Sql; url: string }): string | undefined {
  try {
    createPostgresStorage(made.sql, made.url)
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe('the pool the storage is given', () => {
  test('is refused when its connections do not ask for the level, saying how to merge it into theirs', () => {
    // A host handing over a pool of its own — `createPostgresStorage` is exported — would
    // otherwise run every write at its database's default and find out when two requests met; and
    // told to set `connection` to the level alone, it would drop the parameters it had.
    const refusal = refusalOver(pool(address))
    expect(refusal).toContain('does not ask for default_transaction_isolation')
    expect(refusal).toContain('SESSIONS_AT_READ_COMMITTED')
    expect(refusal).toContain('{ ...yours, ...SESSIONS_AT_READ_COMMITTED }')
  })

  test('is refused when its own parameters ask for another level, and the address is not blamed for it', () => {
    // A pool made with another level and an address with no query string: a message naming
    // DATABASE_URL sent its reader to a string that says nothing of the kind.
    const refusal = refusalOver(pool(address, { default_transaction_isolation: 'repeatable read' }))
    expect(refusal).toContain("default_transaction_isolation 'repeatable read'")
    expect(refusal).toContain('the connection parameters the pool was made with')
    expect(refusal).not.toContain('DATABASE_URL')
  })

  test.each([
    ['as the pool names it', '?default_transaction_isolation=serializable', 'serializable'],
    ['in capitals, which PostgreSQL reads as the same name and takes the later of', '?DEFAULT_TRANSACTION_ISOLATION=repeatable%20read', 'repeatable read'],
  ])('is refused when its address replaces the level, named %s — by the name, never the address', (_, query, level) => {
    // 4.3.0 lays an address's own parameters over its caller's, so the pool would start each
    // connection at the level the address said. 4.4.0 keeps the caller's option when the query
    // names the same key, and still lays a name in other capitals beside it. The merge keeps no
    // query string, so the refusal names both places the level can come from.
    const refusal = refusalOver(pool(`${address}${query}`, SESSIONS_AT_READ_COMMITTED))
    expect(refusal).toContain(`default_transaction_isolation '${level}'`)
    expect(refusal).toContain("its address's query string")
    expect(refusal).not.toContain('a-database-password')
  })

  test('is taken when it asks for the level, and its address names the same or nothing', () => {
    // Guards the refusals above against refusing every pool: the level in another case, and a
    // parameter the pool does not set.
    for (const query of ['', '?default_transaction_isolation=READ%20COMMITTED', '?application_name=formancy&sslmode=disable']) {
      expect(refusalOver(pool(`${address}${query}`, SESSIONS_AT_READ_COMMITTED))).toBeUndefined()
    }
  })
})
