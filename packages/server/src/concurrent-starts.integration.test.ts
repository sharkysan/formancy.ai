import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { bootstrapSchema } from './db.js'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { openDatabase } from './open-database.js'
import { createPostgresStorage } from './postgres-storage.js'
import { asIn0150 } from './testing/as-in-0150.js'

/**
 * Replicas that start at once make the schema one after the other
 * ([0272](../../../docs/decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).
 *
 * Every start runs `bootstrapSchema`, whose statements are written to be run again on a database that
 * has what they make — `IF NOT EXISTS`, `CREATE OR REPLACE`, and through 0.15.0 a trigger dropped and
 * made again — and were never safe to run beside themselves: two `CREATE TABLE IF NOT EXISTS` that
 * both find no table both make it, and the second is refused on PostgreSQL's catalogue; two
 * `CREATE OR REPLACE FUNCTION` that both replace one, the second `tuple concurrently updated`. So two
 * replicas started together — a first deployment, an upgrade of every replica at once, two restarts —
 * lost one start. Here two starts at once on each database a start meets: a new one, one in
 * `0.15.0`'s shape, and one this release has already made; several times each, since which statement
 * two starts meet on is timing.
 */
const ROUNDS = 3

let container: StartedPostgreSqlContainer
let admin: postgres.Sql

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  admin = postgres(container.getConnectionUri(), { onnotice: () => {} })
}, 180_000)

afterAll(async () => {
  await admin?.end()
  await container?.stop()
})

/** A database of its own, empty, and its address. */
async function aDatabase(): Promise<string> {
  const name = `starts_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  await admin.unsafe(`CREATE DATABASE ${name}`)
  const address = new URL(container.getConnectionUri())
  address.pathname = `/${name}`
  return address.toString()
}

/** A replica's pool on `url`, as the server opens one. */
const aPool = (url: string): postgres.Sql => postgres(url, { connection: SESSIONS_AT_READ_COMMITTED, onnotice: () => {} })

/** What a promise came to, read as it is started: a rejection nobody listens for yet fails the whole run. */
function outcome<T>(pending: Promise<T>): Promise<{ value: T } | { error: string }> {
  return pending.then(
    (value) => ({ value }),
    (error: unknown) => ({ error: String(error) }),
  )
}

/** The advisory locks held on the database `on` is connected to: none, once every start has ended. */
async function advisoryLocksOn(on: postgres.Sql): Promise<number> {
  const [row] = await on<{ held: number }[]>`
    SELECT count(*)::int AS held FROM pg_locks
    WHERE locktype = 'advisory' AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`
  return row?.held ?? 0
}

/** Two replicas' starts on `url` at once, each on a pool of its own: what each came to, and the locks left behind. */
async function twoStartsAt(url: string): Promise<{ starts: unknown[]; locksLeft: number }> {
  const pools = [aPool(url), aPool(url)]
  try {
    const starts = await Promise.all(pools.map((pool) => outcome(bootstrapSchema(pool))))
    // Asked while both pools are still open: a lock a start took and did not let go of stays with its
    // connection, which the pool keeps, and every later start would wait for it.
    return { starts, locksLeft: await advisoryLocksOn(pools[0] as postgres.Sql) }
  } finally {
    await Promise.all(pools.map((pool) => pool.end()))
  }
}

const both = [{ value: undefined }, { value: undefined }]

describe('two replicas starting at once', () => {
  test('on a new database: both start, and neither holds a lock afterwards', async () => {
    // A first deployment of two replicas, or a host's tests starting two apps on one fresh database. Both
    // found no table and made it, and one was refused `duplicate key value violates unique constraint
    // "pg_type_typname_nsp_index"`.
    for (let round = 0; round < ROUNDS; round += 1) {
      expect(await twoStartsAt(await aDatabase())).toEqual({ starts: both, locksLeft: 0 })
    }
  })

  test('on a database already made: both start, as every restart of two replicas does', async () => {
    // Every deployment that restarts its replicas together, and every upgrade that changes nothing in the
    // schema. Both replaced the trigger's function, or dropped the trigger and made it again, and one was
    // refused `tuple concurrently updated` or `trigger … already exists`.
    const url = await aDatabase()
    const first = aPool(url)
    await bootstrapSchema(first)
    await first.end()

    for (let round = 0; round < ROUNDS; round += 1) {
      expect(await twoStartsAt(url)).toEqual({ starts: both, locksLeft: 0 })
    }
  })

  test("on a database in 0.15.0's shape, both through `openDatabase`: both start, and the draft's file is held once", async () => {
    // The upgrade this release documents as "upgrade every replica together". Both added `expires_at` and
    // made its index, and one was refused on the index; past it, both would have set out to make
    // `draft_files` and fill it from every draft.
    const claim: FormSchema = {
      specVersion: '2',
      id: 'claim',
      title: 'Claim',
      model: { fields: [{ key: 'evidence', type: 'file', label: 'Evidence' }] },
    }
    for (let round = 0; round < ROUNDS; round += 1) {
      const url = await aDatabase()
      const own = aPool(url)
      try {
        await bootstrapSchema(own)
        const formId = randomUUID()
        const versionId = randomUUID()
        const published = await createPostgresStorage(own).publishVersion({
          form: { id: formId, path: 'claim', accessSubmit: 'public', allowedOrigins: null },
          version: { id: versionId, formId, version: 1, schema: claim, schemaHash: schemaHash(claim) },
        })
        expect(published).toBe(true)
        await asIn0150(own)
        const fileId = randomUUID()
        await own`
          INSERT INTO files (id, form_id, name, size, content_type, storage_key, state, created_at)
          VALUES (${fileId}, ${formId}, 'report.pdf', 3, 'application/pdf', 'seeded', 'stored', now() - interval '2 days')`
        await own`
          INSERT INTO drafts (id, form_id, form_version_id, data, updated_at)
          VALUES (${randomUUID()}, ${formId}, ${versionId}, ${JSON.stringify({ evidence: [{ id: fileId }] })}::jsonb, now())`

        const starts = await Promise.all([outcome(openDatabase(url)), outcome(openDatabase(url))])
        for (const start of starts) if ('value' in start) await start.value.end()

        expect(starts.map((start) => ('value' in start ? 'started' : start.error))).toEqual(['started', 'started'])
        const holds = await own<{ file: string }[]>`SELECT file_id::text AS file FROM draft_files`
        expect(holds.map((row) => row.file)).toEqual([fileId])
      } finally {
        await own.end()
      }
    }
  })
})
