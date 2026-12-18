import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { confirmReadCommitted, SESSIONS_AT_READ_COMMITTED } from './isolation.js'

/**
 * What the level the server's connections start at rests on, against a real PostgreSQL (0267).
 *
 * The server sets `default_transaction_isolation` as each connection starts, and that is the whole
 * of what keeps a deployment's default from deciding how two requests meeting on a row are
 * answered. It holds only because PostgreSQL ranks a parameter sent at connect above every default
 * a deployment can set — `ALTER SYSTEM`, `ALTER DATABASE`, `ALTER ROLE`, `ALTER ROLE … IN DATABASE`
 * — and applies it to each connection as it starts, so a default changed after the server started
 * reaches none of its connections either. Measured here rather than read from the documentation,
 * because nothing else in the repository would notice if it stopped being so.
 */
let container: StartedPostgreSqlContainer
let admin: postgres.Sql
const pools: postgres.Sql[] = []

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  admin = postgres(container.getConnectionUri(), { max: 1, onnotice: () => {} })
  for (const role of ['before_start', 'after_start', 'dropped']) await admin.unsafe(`CREATE ROLE ${role} LOGIN PASSWORD 'pw'`)
}, 180_000)

afterAll(async () => {
  for (const pool of pools) await pool.end({ timeout: 1 })
  await admin?.end({ timeout: 1 })
  await container?.stop()
})

/** A pool connecting as `role`: as the server's are, or naming nothing, as a pooler that dropped the parameter leaves one. */
function poolAs(role: string, connection: 'as the server sets it' | 'naming nothing', max = 3): postgres.Sql {
  const address = `postgres://${role}:pw@${container.getHost()}:${container.getPort()}/${container.getDatabase()}`
  const made = postgres(
    address,
    connection === 'naming nothing' ? { max, onnotice: () => {} } : { max, connection: SESSIONS_AT_READ_COMMITTED, onnotice: () => {} },
  )
  pools.push(made)
  return made
}

/** Every default a deployment can set, for every connection `role` opens from now on. */
async function everyDefault(role: string, level: string): Promise<void> {
  const database = container.getDatabase()
  await admin.unsafe(`ALTER SYSTEM SET default_transaction_isolation = '${level}'`)
  await admin`SELECT pg_reload_conf()`
  await admin.unsafe(`ALTER DATABASE ${database} SET default_transaction_isolation = '${level}'`)
  await admin.unsafe(`ALTER ROLE ${role} SET default_transaction_isolation = '${level}'`)
  await admin.unsafe(`ALTER ROLE ${role} IN DATABASE ${database} SET default_transaction_isolation = '${level}'`)
}

/** The level each of `count` connections of `pool`, held at once so that each is its own, starts at. */
async function levelsOf(pool: postgres.Sql, count: number): Promise<string[]> {
  const held = await Promise.all(Array.from({ length: count }, () => pool.reserve()))
  try {
    return await Promise.all(
      held.map(async (connection) => {
        const [row] = await connection<{ level: string }[]>`SELECT current_setting('default_transaction_isolation') AS level`
        return row?.level ?? 'none'
      }),
    )
  } finally {
    for (const connection of held) connection.release()
  }
}

describe("the level the server's connections ask for as they start", () => {
  test('is the level they start at, though every default a deployment can set says another', async () => {
    // Were a default to outrank the parameter, the deployment's level would decide every race the
    // server's writes are argued for, as it did before 0267 — at `SERIALIZABLE`, a 500 each.
    await everyDefault('before_start', 'serializable')

    expect(await levelsOf(poolAs('before_start', 'naming nothing'), 1)).toEqual(['serializable'])
    expect(await levelsOf(poolAs('before_start', 'as the server sets it'), 3)).toEqual(['read committed', 'read committed', 'read committed'])
  })

  test('is the level the connections it opens later start at, after every default changed under it', async () => {
    // A pool opens connections for as long as the server runs, and `ALTER ROLE` or
    // `ALTER DATABASE` an hour after it started reaches each of them as it starts.
    await everyDefault('after_start', 'read committed')
    const pool = poolAs('after_start', 'as the server sets it', 4)
    expect(await levelsOf(pool, 1)).toEqual(['read committed'])

    await everyDefault('after_start', 'repeatable read')

    expect(await levelsOf(poolAs('after_start', 'naming nothing'), 1)).toEqual(['repeatable read'])
    expect(await levelsOf(pool, 4)).toEqual(['read committed', 'read committed', 'read committed', 'read committed'])
  })
})

describe("an address's `options`", () => {
  test('replaces neither parameter the server sends, since PostgreSQL applies it before them', async () => {
    // Why the refusal of an address that would replace a parameter does not refuse one naming it in
    // `options`: refused, an address that changes nothing would stop the server for no reason.
    const address = `${container.getConnectionUri()}?options=${encodeURIComponent('-c default_transaction_isolation=serializable --statement_timeout=0')}`
    const settings = async (pool: postgres.Sql): Promise<string> => {
      pools.push(pool)
      const [row] = await pool<{ level: string; timeout: string }[]>`
        SELECT current_setting('default_transaction_isolation') AS level, current_setting('statement_timeout') AS timeout`
      return `${row?.level ?? 'none'}, ${row?.timeout ?? 'none'}`
    }

    // The guard: alone, the address's `options` is sent and taken.
    expect(await settings(postgres(address, { max: 1, onnotice: () => {} }))).toBe('serializable, 0')
    expect(await settings(postgres(address, { max: 1, onnotice: () => {}, connection: { ...SESSIONS_AT_READ_COMMITTED, statement_timeout: 10_000 } }))).toBe(
      'read committed, 10s',
    )
  })
})

describe('the check the server makes at start', () => {
  test('refuses connections that start at another level, as they would behind a pooler that dropped the parameter', async () => {
    // A transaction-mode pooler may drop a startup parameter it does not know, and the server's
    // writes would then run at the database's default without anything saying so.
    await everyDefault('dropped', 'serializable')
    await expect(confirmReadCommitted(poolAs('dropped', 'naming nothing'))).rejects.toThrow(/serializable/)
  })

  test("passes the server's own connections at the same defaults", async () => {
    // Guards the refusal above against refusing every pool.
    await everyDefault('dropped', 'serializable')
    await expect(confirmReadCommitted(poolAs('dropped', 'as the server sets it'))).resolves.toBeUndefined()
  })
})
