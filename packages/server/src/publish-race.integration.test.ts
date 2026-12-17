import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import type { Storage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER } from './app.js'
import { bootstrapSchema } from './db.js'
import { createPostgresStorage } from './postgres-storage.js'

/**
 * Two publishes of one form at once, against real PostgreSQL
 * ([0266](../../../docs/decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).
 *
 * A publish reads the form's current version, decides, lists the form's versions, takes the next
 * number and runs the form's examples, and only then writes. Until the write was made conditional
 * it moved `current_version_id` whatever had happened since, so another publish landing in that
 * span was replaced although the replacing one declared its base, and one landing after the
 * number was taken failed `UNIQUE (form_id, version)` as a `500`.
 *
 * Two halves. Through the route, the other author's request is placed inside the span by the
 * storage the app reads through: it lands, whole, just after the publish under test reads one
 * thing — the reviewer's interleaving, at every point of it. And at the storage, two writes are in
 * flight in the database at once: another publish's transaction holds the form's row, uncommitted,
 * while `publishVersion` waits on it — which only the database can decide, and which a read
 * followed by a write inside the transaction would get wrong.
 */
type Read = 'getFormByPath' | 'listVersionsByForm' | 'latestVersionNumber' | 'getExamples'

/** Every read between a publish's read of the current version and its write, in the order made. */
const SPAN: readonly Read[] = ['getFormByPath', 'listVersionsByForm', 'latestVersionNumber', 'getExamples']

const ADMIN = { email: 'root@test.ch', password: 'root-password-1' }

let container: StartedPostgreSqlContainer
let sql: postgres.Sql
let storage: Storage
let app: FastifyInstance
let adminToken = ''
const opened: Array<{ close: () => Promise<unknown> }> = []

/** Armed by a case: the next time `at` is read, `other` lands before the answer is handed back. */
let placed: { at: Read; other: () => Promise<unknown> } | undefined

/** `inner`, with an armed publish landing just after the read it names. */
function placing(inner: Storage): Storage {
  const after = (at: Read) => {
    const read = inner[at] as unknown as (...args: unknown[]) => Promise<unknown>
    return async (...args: unknown[]): Promise<unknown> => {
      const answer = await read(...args)
      const armed = placed
      if (armed?.at === at) {
        placed = undefined
        await armed.other()
      }
      return answer
    }
  }
  return {
    ...inner,
    getFormByPath: after('getFormByPath'),
    listVersionsByForm: after('listVersionsByForm'),
    latestVersionNumber: after('latestVersionNumber'),
    getExamples: after('getExamples'),
  } as Storage
}

type Isolation = 'read committed' | 'repeatable read' | 'serializable'

/**
 * The storage over a pool whose sessions start at `level`, as a deployment's
 * `default_transaction_isolation` would have them. PostgreSQL ships `read committed`; nothing stops
 * a database, a role or a connection string from saying otherwise.
 */
const pools = new Map<Isolation, { sql: postgres.Sql; storage: Storage }>()
function sessionsAt(level: Isolation): { sql: postgres.Sql; storage: Storage } {
  const found = pools.get(level)
  if (found !== undefined) return found
  const own = postgres(container.getConnectionUri(), { connection: { default_transaction_isolation: level } })
  const made = { sql: own, storage: createPostgresStorage(own) }
  pools.set(level, made)
  return made
}

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  sql = postgres(container.getConnectionUri())
  await bootstrapSchema(sql)
  storage = createPostgresStorage(sql)
  app = await createApp(placing(storage), { authSecret: 'integration-test-secret-with-length', bootstrapAdmin: ADMIN })
  adminToken = (await app.inject({ method: 'POST', url: '/auth/login', payload: ADMIN })).json<{ token: string }>().token
}, 180_000)

afterAll(async () => {
  await app?.close()
  for (const { sql: own } of pools.values()) await own.end({ timeout: 1 })
  await sql?.end()
  await container?.stop()
})

afterEach(async () => {
  placed = undefined
  for (const thing of opened.splice(0).reverse()) await thing.close()
})

const titled = (title: string): FormSchema => ({
  specVersion: '2',
  id: 'contact',
  title,
  model: { fields: [{ key: 'email', type: 'text', label: 'Email', required: true }] },
})

const first = titled('Contact')
const theirs = titled('Contact, as the other author published it')
const mine = titled('Contact, as this author publishes it')

/** A path of the case's own: the database is shared by every case in the file. */
const aPath = (): string => `race-${randomUUID().slice(0, 8)}`

function publish(path: string, schema: FormSchema, basedOn?: string): Promise<LightMyRequestResponse> {
  return app.inject({
    method: 'POST',
    url: '/forms',
    headers: { authorization: `Bearer ${adminToken}`, ...(basedOn === undefined ? {} : { [SCHEMA_HASH_HEADER]: basedOn }) },
    payload: { path, schema },
  })
}

/** The other author's publish, landing just after the publish under test reads `at`. */
function theOther(at: Read, path: string, schema: FormSchema): void {
  placed = {
    at,
    other: async () => {
      const landed = await publish(path, schema)
      expect(landed.statusCode).toBe(201)
    },
  }
}

/** The form's versions, newest first, and which one is current, as the database holds them. */
async function stored(path: string): Promise<{ versions: { version: number; schemaHash: string }[]; current: number | undefined }> {
  const versions = await sql<{ version: number; schema_hash: string; current: boolean }[]>`
    SELECT v.version, v.schema_hash, f.current_version_id = v.id AS current
    FROM forms f JOIN form_versions v ON v.form_id = f.id
    WHERE f.path = ${path}
    ORDER BY v.version DESC`
  return {
    versions: versions.map((row) => ({ version: row.version, schemaHash: row.schema_hash })),
    current: versions.find((row) => row.current)?.version,
  }
}

describe('a publish another one overtakes while the server works on it', () => {
  test.each(SPAN)('declaring its base, it is refused 409 when the other lands after %s, and the other stays current', async (at) => {
    // The lost update 0092 refuses, inside the span it did not reach: before, the other
    // author's version 2 was replaced and this answered 201 — as version 3 when the other landed
    // before the number was taken, and with a 500 from the unique number after.
    const path = aPath()
    expect((await publish(path, first)).statusCode).toBe(201)
    theOther(at, path, theirs)

    const refused = await publish(path, mine, schemaHash(first))

    expect(refused.statusCode).toBe(409)
    expect(refused.json()).toMatchObject({ error: 'FORM_VERSION_CHANGED', current: { version: 2, schemaHash: schemaHash(theirs), schema: theirs } })
    expect(await stored(path)).toEqual({
      versions: [
        { version: 2, schemaHash: schemaHash(theirs) },
        { version: 1, schemaHash: schemaHash(first) },
      ],
      current: 2,
    })
    // Nothing written says it was published: the audit row goes with the write that did not happen.
    const audited = await sql`SELECT detail->>'schemaHash' AS hash FROM audit_log WHERE action = 'form.published' AND subject = ${path}`
    expect(audited.map((row) => row['hash'])).not.toContain(schemaHash(mine))
  })

  test.each(SPAN)('declaring nothing, it lands as version 3 when the other lands after %s, with no number taken twice and no 500', async (at) => {
    // 0092 lets a publish that declares nothing replace what is current, and it still does. What
    // it must not do is take the number the other took: the unique index refused that as a 500.
    const path = aPath()
    expect((await publish(path, first)).statusCode).toBe(201)
    theOther(at, path, theirs)

    const landed = await publish(path, mine)

    expect(landed.statusCode).toBe(201)
    expect(landed.json()).toMatchObject({ version: 3, schemaHash: schemaHash(mine) })
    expect(await stored(path)).toEqual({
      versions: [
        { version: 3, schemaHash: schemaHash(mine) },
        { version: 2, schemaHash: schemaHash(theirs) },
        { version: 1, schemaHash: schemaHash(first) },
      ],
      current: 3,
    })
  })

  test.each(SPAN)('publishing the document the other lands after %s is one version, answered 201 with it', async (at) => {
    // Two deploys of one document at once: the second is the idempotent republish. Before, it
    // was a 500 from the unique number or the unique hash, or — landing right after the read —
    // `409 already_published` naming the version that is current.
    const path = aPath()
    expect((await publish(path, first)).statusCode).toBe(201)
    theOther(at, path, theirs)

    const again = await publish(path, theirs)

    expect(again.statusCode).toBe(201)
    expect(again.json()).toMatchObject({ version: 2, schemaHash: schemaHash(theirs) })
    expect((await stored(path)).versions).toHaveLength(2)
  })

  test('two first publishes of one path make one form, and the later is its version 2, not a 500', async () => {
    // Both found no form at the path, and the unique path refused the second's insert.
    const path = aPath()
    theOther('getFormByPath', path, theirs)

    const landed = await publish(path, mine)

    expect(landed.statusCode).toBe(201)
    expect(landed.json()).toMatchObject({ version: 2, schemaHash: schemaHash(mine) })
    expect(await stored(path)).toEqual({
      versions: [
        { version: 2, schemaHash: schemaHash(mine) },
        { version: 1, schemaHash: schemaHash(theirs) },
      ],
      current: 2,
    })
  })
})

/** A connection of its own, as another request's transaction has. */
function connection(): postgres.Sql {
  const own = postgres(container.getConnectionUri(), { max: 1 })
  opened.push({ close: () => own.end({ timeout: 1 }) })
  return own
}

/**
 * Another publish's transaction, open: `write` is run in it, and it stays uncommitted until the
 * returned function ends it, committing or rolling back.
 */
async function inFlight(write: (tx: postgres.TransactionSql) => Promise<unknown>): Promise<(end: 'commit' | 'rollback') => Promise<void>> {
  let ending: (end: 'commit' | 'rollback') => void = () => {}
  const ended = new Promise<'commit' | 'rollback'>((resolve) => (ending = resolve))
  let written: () => void = () => {}
  const isWritten = new Promise<void>((resolve) => (written = resolve))
  const open = connection()
    .begin(async (tx) => {
      await write(tx)
      written()
      if ((await ended) === 'rollback') throw new Error('rolled back on purpose')
    })
    .catch((error: unknown) => {
      if (!(error instanceof Error && error.message === 'rolled back on purpose')) throw error
    })
  await isWritten
  return async (end) => {
    ending(end)
    await open
  }
}

/**
 * Until `statement` — the write under test, as Drizzle spells it — is waiting on the database for a
 * lock, behind the other publish's. Only that statement: any other wait in the database is not it.
 */
async function waitingForALock(statement: 'update "forms"' | 'insert into "forms"'): Promise<void> {
  for (let tries = 0; tries < 200; tries += 1) {
    const [row] = await sql<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE wait_event_type = 'Lock' AND datname = current_database() AND query LIKE ${statement + '%'}`
    if ((row?.waiting ?? 0) > 0) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error(`no ${statement} waited for a lock: the publish under test did not meet the other one`)
}

const version = (formId: string, number: number, schema: FormSchema) => ({
  id: randomUUID(),
  formId,
  version: number,
  schema,
  schemaHash: schemaHash(schema),
})

describe.each<Isolation>(['read committed', 'repeatable read', 'serializable'])('two publishes in flight in the database at once, sessions at %s', (level) => {
  /** A form at version 1, written as a publish writes it. */
  async function atVersionOne(): Promise<{ formId: string; v1: string }> {
    const formId = randomUUID()
    const v1 = version(formId, 1, first)
    const form = { id: formId, path: aPath(), accessSubmit: 'authenticated' as const, allowedOrigins: null }
    await sessionsAt(level).storage.publishVersion({ form, version: v1 })
    return { formId, v1: v1.id }
  }

  /** The other publish of version 2, written as the adapter writes it, with its transaction left open. */
  async function theirVersionTwo(formId: string, v1: string): Promise<{ v2: string; end: (end: 'commit' | 'rollback') => Promise<void> }> {
    const v2 = version(formId, 2, theirs)
    const end = await inFlight(async (tx) => {
      await tx`UPDATE forms SET current_version_id = ${v2.id} WHERE id = ${formId} AND current_version_id = ${v1}`
      await tx`
        INSERT INTO form_versions (id, form_id, version, schema, schema_hash)
        VALUES (${v2.id}, ${formId}, 2, ${JSON.stringify(theirs)}::jsonb, ${v2.schemaHash})`
    })
    return { v2: v2.id, end }
  }

  test('the sessions are at that level, so the cases below are run at it', async () => {
    // The guard on the level: a startup parameter the driver dropped would run every case below
    // at the default and pass them for that reason.
    const [shown] = await sessionsAt(level).sql<{ default_transaction_isolation: string }[]>`SHOW default_transaction_isolation`
    expect(shown?.default_transaction_isolation).toBe(level)
  })

  test('one that waited on the other is not written once the other commits, and is not a 500', async () => {
    // Both read version 1 and took number 2. A write that inserts its version first waits on the
    // other's number in the unique index and then fails there, a 500. So does one that reads the
    // pointer and then updates it: the read sees version 1, past the other's uncommitted row, and
    // the update waits and then moves the form anyway — measured, with the UPDATE made that way.
    // At `repeatable read` and `serializable`, PostgreSQL refuses the waiting UPDATE with 40001
    // rather than testing its condition again, also a 500, unless the transaction names its level.
    const { formId, v1 } = await atVersionOne()
    const { v2: theirs2, end } = await theirVersionTwo(formId, v1)

    const mineWritten = sessionsAt(level).storage.publishVersion({ replacing: v1, version: version(formId, 2, mine) })
    await waitingForALock('update "forms"')
    await end('commit')

    expect(await mineWritten).toBe(false)
    const [form] = await sql<{ current_version_id: string }[]>`SELECT current_version_id FROM forms WHERE id = ${formId}`
    expect(form?.current_version_id).toBe(theirs2)
    expect(await sql`SELECT version FROM form_versions WHERE form_id = ${formId}`).toHaveLength(2)
  })

  test('and is written when the other rolls back, from the version both read', async () => {
    // The guard on the case above: waiting is not refusing. The condition is tested again
    // against the row as it stands once the other is done, which is still version 1.
    const { formId, v1 } = await atVersionOne()
    const { end } = await theirVersionTwo(formId, v1)
    const v2 = version(formId, 2, mine)

    const mineWritten = sessionsAt(level).storage.publishVersion({ replacing: v1, version: v2 })
    await waitingForALock('update "forms"')
    await end('rollback')

    expect(await mineWritten).toBe(true)
    const [form] = await sql<{ current_version_id: string }[]>`SELECT current_version_id FROM forms WHERE id = ${formId}`
    expect(form?.current_version_id).toBe(v2.id)
  })

  test('a first publish of a path another first publish is writing is not written once that commits', async () => {
    // Both found no form at the path. The unique path decides, and the second leaves without
    // a form, a version or a 500 — at the stricter levels too, where the insert waiting on the
    // index is refused 40001 unless the transaction names its level.
    const path = aPath()
    const theirForm = randomUUID()
    const end = await inFlight(async (tx) => {
      await tx`INSERT INTO forms (id, path) VALUES (${theirForm}, ${path})`
    })
    const formId = randomUUID()
    const form = { id: formId, path, accessSubmit: 'authenticated' as const, allowedOrigins: null }

    const mineWritten = sessionsAt(level).storage.publishVersion({ form, version: version(formId, 1, mine) })
    await waitingForALock('insert into "forms"')
    await end('commit')

    expect(await mineWritten).toBe(false)
    expect((await sql`SELECT id FROM forms WHERE path = ${path}`).map((row) => row['id'])).toEqual([theirForm])
    expect(await sql`SELECT id FROM form_versions WHERE form_id = ${formId}`).toHaveLength(0)
  })

  test('and is written when that rolls back', async () => {
    // The guard on the case above: a path somebody was only about to take is free. A storage that
    // answered false whenever it had waited would refuse a first publish nothing else made.
    const path = aPath()
    const end = await inFlight(async (tx) => {
      await tx`INSERT INTO forms (id, path) VALUES (${randomUUID()}, ${path})`
    })
    const formId = randomUUID()
    const form = { id: formId, path, accessSubmit: 'authenticated' as const, allowedOrigins: null }

    const mineWritten = sessionsAt(level).storage.publishVersion({ form, version: version(formId, 1, mine) })
    await waitingForALock('insert into "forms"')
    await end('rollback')

    expect(await mineWritten).toBe(true)
    expect((await sql`SELECT id FROM forms WHERE path = ${path}`).map((row) => row['id'])).toEqual([formId])
  })
})

test('a version for a form that is not there is not written, and leaves no version behind', async () => {
  // A form that is gone is not the form that was read. The UPDATE matching no row is the answer,
  // and nothing is inserted after it: a version pointing at no form is an orphan the foreign key
  // would refuse only by failing the publish with a 500.
  const formId = randomUUID()

  expect(await storage.publishVersion({ replacing: null, version: version(formId, 1, mine) })).toBe(false)
  expect(await sql`SELECT id FROM form_versions WHERE form_id = ${formId}`).toHaveLength(0)
})
