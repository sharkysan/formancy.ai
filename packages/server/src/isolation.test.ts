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
 * the driver's own merge of the options and the address, without a database: postgres.js connects
 * lazily. What PostgreSQL does with the parameter is `isolation.integration.test.ts`'s.
 */
const address = 'postgres://formancy:a-database-password@127.0.0.1:1/formancy'
const pools: postgres.Sql[] = []

function pool(url: string, connection?: Record<string, string>): postgres.Sql {
  const made = postgres(url, connection === undefined ? { max: 1 } : { max: 1, connection })
  pools.push(made)
  return made
}

afterAll(async () => {
  for (const made of pools) await made.end({ timeout: 0 })
})

/** What the storage threw when it was made over `sql`, or nothing. */
function refusalOver(sql: postgres.Sql): string | undefined {
  try {
    createPostgresStorage(sql)
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe('the pool the storage is given', () => {
  test('is refused when its connections do not set the level, saying how to set it', () => {
    // A host handing over a pool of its own — `createPostgresStorage` is exported — would
    // otherwise run every write at its database's default and find out when two requests met.
    const refusal = refusalOver(pool(address))
    expect(refusal).toContain('default_transaction_isolation')
    expect(refusal).toContain('read committed')
  })

  test.each([
    ['as the pool names it', '?default_transaction_isolation=serializable'],
    ['in capitals, which PostgreSQL reads as the same name and takes the later of', '?DEFAULT_TRANSACTION_ISOLATION=repeatable%20read'],
  ])('is refused when its address replaces the level, named %s — by the name, never the address', (_, query) => {
    // postgres.js lays an address's own parameters over its caller's, so the server's pool would
    // start each connection at the level DATABASE_URL said, silently.
    const refusal = refusalOver(pool(`${address}${query}`, SESSIONS_AT_READ_COMMITTED))
    expect(refusal).toContain('default_transaction_isolation')
    expect(refusal).toContain('DATABASE_URL')
    expect(refusal).not.toContain('a-database-password')
  })

  test('is taken when it sets the level, and its address names the same or nothing', () => {
    // Guards the refusals above against refusing every pool: the level in another case, and a
    // parameter the pool does not set.
    for (const query of ['', '?default_transaction_isolation=READ%20COMMITTED', '?application_name=formancy&sslmode=disable']) {
      expect(refusalOver(pool(`${address}${query}`, SESSIONS_AT_READ_COMMITTED))).toBeUndefined()
    }
  })
})
