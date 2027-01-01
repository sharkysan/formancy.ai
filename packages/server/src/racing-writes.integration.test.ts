import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import type { FastifyRateLimitStore } from '@fastify/rate-limit'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { setFormAccess } from '@formancy/server-core'
import type { DeliveryRecord, ServerDeps, Storage, WebhookRecord } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import { bootstrapSchema, widenFileStates } from './db.js'
import { collectFiles } from './file-collector.js'
import { createLocalFileStore } from './file-store.js'
import type { FileStore } from './file-store.js'
import { createPostgresRateLimitStore } from './postgres-rate-limits.js'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { createPostgresStorage } from './postgres-storage.js'
import { createServerLog } from './server-log.js'
import { inFlightOn, LEVELS } from './testing/in-flight.js'
import type { InFlight } from './testing/in-flight.js'

/**
 * Two requests writing one row at once, whatever isolation level the deployment's sessions start at
 * ([0267](../../../docs/decisions/0267-the-servers-connections-start-at-read-committed.md)).
 *
 * Every write here whose answer depends on the level is argued from what `READ COMMITTED` does
 * once the wait is over: PostgreSQL tests the write's condition again against the row the other
 * committed, and an `ON CONFLICT` finds the row the other inserted. At `REPEATABLE READ` and
 * `SERIALIZABLE` it does neither: it refuses the write that waited with `40001`, so the request
 * answers `500`, a limit refuses or falls back to this process, and a background pass fails. A database or
 * a role can make either level the default without anybody reading the adapters; the server's
 * connections ask for `READ COMMITTED` as they start, and these cases are what that is for.
 *
 * Each case holds another request's write open on the row, on a connection of its own; starts the
 * write under test on the server's pool, connected as a role whose sessions start at the level;
 * waits until the database shows it waiting for that lock; ends the other, and asserts what the
 * server answers. The cases at `READ COMMITTED` are the answers; the two stricter levels are the
 * cases.
 */
const SECRET = 'integration-test-secret-with-length'

let container: StartedPostgreSqlContainer
let sql: postgres.Sql
/** The storage as the server makes it, on the database's own role, for what a case sets up before the race. */
let base: Storage
let racing: InFlight
/** Where the uploads' bytes go: the server's own disk store, so removing a missing file is its answer. */
let root: string
let store: FileStore

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  sql = postgres(container.getConnectionUri(), { connection: SESSIONS_AT_READ_COMMITTED })
  await bootstrapSchema(sql)
  base = createPostgresStorage(sql)
  racing = await inFlightOn(container.getConnectionUri())
  root = await mkdtemp(join(tmpdir(), 'formancy-racing-'))
  store = createLocalFileStore(root)
}, 180_000)

afterAll(async () => {
  await racing?.end()
  await sql?.end()
  await container?.stop()
  if (root !== undefined) await rm(root, { recursive: true, force: true })
})

afterEach(async () => {
  await racing.closeTransactions()
})

const contact: FormSchema = {
  specVersion: '2',
  id: 'contact',
  title: 'Contact',
  model: { fields: [{ key: 'email', type: 'text', label: 'Email', required: true }] },
}

/** A form a file is attached to, as a claim's evidence. */
const claim: FormSchema = {
  specVersion: '2',
  id: 'claim',
  title: 'Claim',
  model: {
    fields: [
      { key: 'reference', type: 'text', label: 'Reference', required: true },
      { key: 'evidence', type: 'file', label: 'Evidence', accept: ['application/pdf'] },
    ],
  },
}

const later = (ms: number): string => new Date(Date.now() + ms).toISOString()

/** A public form of the case's own, at version 1: the database is shared by every case in the file. */
async function aForm(schema: FormSchema = contact): Promise<{ formId: string; versionId: string; path: string }> {
  const formId = randomUUID()
  const versionId = randomUUID()
  const path = `race-${randomUUID().slice(0, 8)}`
  const published = await base.publishVersion({
    form: { id: formId, path, accessSubmit: 'public', allowedOrigins: null },
    version: { id: versionId, formId, version: 1, schema, schemaHash: schemaHash(schema) },
  })
  expect(published).toBe(true)
  return { formId, versionId, path }
}

/** What a response names an attachment by: the offer's answer, without where to send the bytes. */
type FileValue = { id: string; name: string; size: number; contentType: string; storageKey: string }

/** A file of a form of its own, offered and uploaded through the routes, its bytes in `store`. */
interface Uploaded {
  formId: string
  versionId: string
  path: string
  file: FileValue
}

/**
 * A file uploaded a day and an hour ago, stored and claimed by nothing — what a draft resumed the
 * next day names. `young` leaves it as it was uploaded, now.
 */
async function anUpload(app: FastifyInstance, age: 'a day old' | 'young' = 'a day old'): Promise<Uploaded> {
  const { formId, versionId, path } = await aForm(claim)
  const bytes = Buffer.from('%PDF-1.4 pretend')
  const offered = await app.inject({
    method: 'POST',
    url: `/f/${path}/files`,
    payload: { field: 'evidence', name: 'report.pdf', size: bytes.byteLength, contentType: 'application/pdf' },
  })
  expect(offered.statusCode).toBe(201)
  const { uploadUrl, ...file } = offered.json<FileValue & { uploadUrl: string }>()
  const sent = await app.inject({ method: 'PUT', url: uploadUrl, headers: { 'content-type': 'application/pdf' }, payload: bytes })
  expect(sent.statusCode).toBe(204)
  if (age === 'a day old') await sql`UPDATE files SET created_at = now() - interval '25 hours' WHERE id = ${file.id}`
  return { formId, versionId, path, file }
}

/** Another response's claim of `uploaded`, as `insertSubmission` makes it: its submission, then the file. */
function claimedByAnother(uploaded: Uploaded, submissionId: string) {
  return async (tx: postgres.TransactionSql): Promise<void> => {
    await tx`
      INSERT INTO submissions (id, form_id, form_version_id, data, submitted_at)
      VALUES (${submissionId}, ${uploaded.formId}, ${uploaded.versionId}, ${tx.json({ reference: 'theirs', evidence: [uploaded.file] })}, now())`
    await tx`UPDATE files SET state = 'claimed', submission_id = ${submissionId} WHERE id = ${uploaded.file.id} AND state = 'stored'`
  }
}

/** A response naming `uploaded` sent through the route, with the token its form hands out; `id` is the one it would be stored under. */
async function aResponse(app: FastifyInstance, uploaded: Uploaded): Promise<{ id: string; send: () => Promise<LightMyRequestResponse> }> {
  const token = (await app.inject({ method: 'GET', url: `/f/${uploaded.path}` })).json<{ submissionToken: string }>().submissionToken
  return {
    id: token.slice(0, token.indexOf('.')),
    send: () =>
      app.inject({
        method: 'POST',
        url: `/f/${uploaded.path}/submissions`,
        headers: { [SCHEMA_HASH_HEADER]: schemaHash(claim), [SUBMISSION_TOKEN_HEADER]: token },
        payload: { reference: 'mine', evidence: [uploaded.file] },
      }),
  }
}

/** Where `uploaded` stands: its row's state and owner, or none, and whether its bytes are in the store. */
async function whereIs(uploaded: Uploaded): Promise<{ row: { state: string; submission_id: string | null } | undefined; bytes: boolean }> {
  const [row] = await sql<{ state: string; submission_id: string | null }[]>`SELECT state, submission_id FROM files WHERE id = ${uploaded.file.id}`
  return {
    row: row === undefined ? undefined : { state: row.state, submission_id: row.submission_id },
    bytes: (await store.sizeOf(uploaded.file.storageKey)) !== undefined,
  }
}

/** What a promise came to, read as it is started: a rejection nobody listens for yet fails the whole run. */
function outcome<T>(pending: Promise<T>): Promise<{ value: T } | { error: unknown }> {
  return pending.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  )
}

/**
 * `pending`, which must end while another request's write is still open. One that waits for that
 * write instead is reported as soon as the database shows any statement waiting on it, rather than
 * as the case's timeout: it would never end, since the other ends only after this returns. The
 * watch goes on in the background for its few seconds once `pending` has ended, and is not read.
 */
async function withoutWaiting<T>(pending: Promise<T>): Promise<T> {
  const waited = racing.waitingForALock('').then(
    () => true,
    () => false,
  )
  const first = await Promise.race([pending.then(() => 'ended' as const), waited.then((seen) => (seen ? ('waited' as const) : new Promise<never>(() => {})))])
  if (first === 'waited') throw new Error("it waited for the other request's write, which is still open")
  return pending
}

/** An offered file of a form of its own, held by the lease `receivingUntil` names, or by nobody. */
async function anOfferedFile(receivingUntil: string | null): Promise<string> {
  const { formId } = await aForm()
  const id = randomUUID()
  await base.insertFile({
    id,
    formId,
    name: 'report.pdf',
    size: 3,
    contentType: 'application/pdf',
    storageKey: `${formId}/${id}`,
    state: 'offered',
    createdAt: new Date().toISOString(),
    submissionId: null,
    receivingUntil,
  })
  return id
}

/** A stored submission with a webhook and the delivery queued for it, as `insertSubmission` stores one. */
async function aQueuedDelivery(): Promise<{ webhook: WebhookRecord; delivery: DeliveryRecord }> {
  const { formId, versionId } = await aForm()
  const webhook: WebhookRecord = { id: randomUUID(), formId, url: 'https://example.org/hook', secret: 'secret', consecutiveFailures: 0, openedAt: null }
  await base.insertWebhook(webhook)
  const submissionId = randomUUID()
  const delivery: DeliveryRecord = {
    id: randomUUID(),
    webhookId: webhook.id,
    submissionId,
    eventId: randomUUID(),
    body: '{}',
    attempt: 0,
    nextAttemptAt: new Date().toISOString(),
    state: 'pending',
    lastError: null,
  }
  const stored = await base.insertSubmission({ id: submissionId, formId, formVersionId: versionId, data: {}, submittedAt: new Date().toISOString() }, [
    delivery,
  ])
  expect(stored).toEqual({ stored: true })
  return { webhook, delivery }
}

/** The SQLSTATE a write was refused with, whether the driver's error came through as it is or as a cause. */
async function refusal(write: Promise<unknown>): Promise<string | undefined> {
  try {
    await write
  } catch (error) {
    const code = (candidate: unknown): unknown => (typeof candidate === 'object' && candidate !== null ? (candidate as { code?: unknown }).code : undefined)
    const found = code(error) ?? code((error as { cause?: unknown }).cause)
    return typeof found === 'string' ? found : 'no SQLSTATE'
  }
  return undefined
}

/** A count through `@fastify/rate-limit`'s callback, as a promise. */
function countOn(store: FastifyRateLimitStore, key: string): Promise<{ current: number; ttl: number }> {
  return new Promise((resolve, reject) => {
    store.incr(
      key,
      (error, result) =>
        error === null && result !== undefined ? resolve(result) : reject(error ?? new Error('The store answered with neither a count nor an error')),
      60_000,
      1_000,
    )
  })
}

describe.each(LEVELS)("two requests writing one row at once, the deployment's sessions at %s", (level) => {
  const storage = (): Storage => createPostgresStorage(racing.serverAt(level))

  test("the deployment's sessions start at that level, so the cases below are run against it", async () => {
    // The guard on the level: a role whose setting did not take would leave every case below at
    // PostgreSQL's own default, where they pass without the server asking for anything.
    const own = postgres(racing.addressAt(level), { max: 1 })
    try {
      const [shown] = await own<{ default_transaction_isolation: string }[]>`SHOW default_transaction_isolation`
      expect(shown?.default_transaction_isolation).toBe(level)
    } finally {
      await own.end({ timeout: 1 })
    }
  })

  describe('a response sent again while its first send is being stored', () => {
    let app: FastifyInstance

    beforeAll(async () => {
      app = await createApp(storage(), { authSecret: SECRET })
    })

    afterAll(async () => {
      await app?.close()
    })

    /** The response's first send, held uncommitted at its insert while the second is sent. */
    async function sentAgain(end: 'commit' | 'rollback'): Promise<{ status: number; body: Record<string, unknown>; id: string }> {
      const { formId, versionId, path } = await aForm()
      const token = (await app.inject({ method: 'GET', url: `/f/${path}` })).json<{ submissionToken: string }>().submissionToken
      const id = token.slice(0, token.indexOf('.'))
      const ending = await racing.inFlight(async (tx) => {
        await tx`
          INSERT INTO submissions (id, form_id, form_version_id, data, submitted_at)
          VALUES (${id}, ${formId}, ${versionId}, ${tx.json({ email: 'first@b.ch' })}, now())`
      })

      const again = app.inject({
        method: 'POST',
        url: `/f/${path}/submissions`,
        headers: { [SCHEMA_HASH_HEADER]: schemaHash(contact), [SUBMISSION_TOKEN_HEADER]: token },
        payload: { email: 'again@b.ch' },
      })
      await racing.waitingForALock('insert into "submissions"')
      await ending(end)
      const reply = await again
      return { status: reply.statusCode, body: reply.json(), id }
    }

    test('it is told the response was sent, 409 submission_token_spent, and is not a 500', async () => {
      // Both sends found nothing stored when they looked, since the first had not committed, so the
      // insert decides (0169). At the stricter levels the insert that waited on the first's key was
      // refused 40001 rather than finding it taken, and the respondent was answered 500.
      const { status, body, id } = await sentAgain('commit')

      expect(status).toBe(409)
      expect(body).toMatchObject({ error: 'submission_token_spent', id })
      const [kept] = await sql<{ email: string }[]>`SELECT data->>'email' AS email FROM submissions WHERE id = ${id}`
      expect(kept?.email).toBe('first@b.ch')
      // Nothing written says it was stored twice: its audit row goes with the insert that did not happen.
      expect(await sql`SELECT 1 FROM audit_log WHERE action = 'submission.created' AND detail->>'submissionId' = ${id}`).toHaveLength(0)
    })

    test('the storage writes nothing for it, no delivery and no audit row, and answers that it did not', async () => {
      // The port's half of the case above: `insertSubmission` answers that the id is taken and
      // writes nothing else (0169), so no webhook goes out about a response stored once. At the stricter levels it threw
      // 40001 instead, which is the 500 above.
      const { formId, versionId } = await aForm()
      const webhook: WebhookRecord = { id: randomUUID(), formId, url: 'https://example.org/hook', secret: 'secret', consecutiveFailures: 0, openedAt: null }
      await base.insertWebhook(webhook)
      const id = randomUUID()
      const ending = await racing.inFlight(async (tx) => {
        await tx`
          INSERT INTO submissions (id, form_id, form_version_id, data, submitted_at)
          VALUES (${id}, ${formId}, ${versionId}, ${tx.json({ email: 'first@b.ch' })}, now())`
      })
      const delivery: DeliveryRecord = {
        id: randomUUID(),
        webhookId: webhook.id,
        submissionId: id,
        eventId: randomUUID(),
        body: '{}',
        attempt: 0,
        nextAttemptAt: new Date().toISOString(),
        state: 'pending',
        lastError: null,
      }
      const audit = { id: randomUUID(), at: new Date().toISOString(), action: 'submission.created' as const, subject: id }

      const stored = storage().insertSubmission(
        { id, formId, formVersionId: versionId, data: { email: 'again@b.ch' }, submittedAt: new Date().toISOString() },
        [delivery],
        [],
        audit,
      )
      await racing.waitingForALock('insert into "submissions"')
      await ending('commit')

      expect(await stored).toEqual({ stored: false, reason: 'id_taken' })
      expect(await sql`SELECT 1 FROM deliveries WHERE id = ${delivery.id}`).toHaveLength(0)
      expect(await sql`SELECT 1 FROM audit_log WHERE id = ${audit.id}`).toHaveLength(0)
    })

    test('and is stored when the first send rolls back', async () => {
      // The guard on the case above: waiting is not refusing. A response whose first send never
      // committed has not been sent, and an adapter that answered "spent" after any wait would lose it.
      const { status, body, id } = await sentAgain('rollback')

      expect(status).toBe(201)
      expect(body).toMatchObject({ id })
    })
  })

  describe('a challenge spent by two requests at once', () => {
    async function spentWhileTheOtherSpends(end: 'commit' | 'rollback'): Promise<boolean> {
      const challenge = randomUUID()
      const expires = later(600_000)
      const ending = await racing.inFlight((tx) => tx`INSERT INTO spent_challenges (challenge, expires_at) VALUES (${challenge}, ${expires})`)
      const spent = storage().spendChallenge(challenge, expires)
      await racing.waitingForALock('insert into "spent_challenges"')
      await ending(end)
      return spent
    }

    test('is spent by the other, and the one that waited is told so rather than failing', async () => {
      // One solution sent twice at once: the primary key decides, and the loser is refused
      // `challenge_spent`. At the stricter levels the insert that waited was refused 40001, a 500.
      expect(await spentWhileTheOtherSpends('commit')).toBe(false)
    })

    test('and is spent by the one that waited when the other rolls back', async () => {
      // Waiting is not refusing: a challenge nobody spent is the waiting request's to spend.
      expect(await spentWhileTheOtherSpends('rollback')).toBe(true)
    })
  })

  describe("a file's bytes sent by two requests at once", () => {
    async function leasedWhileTheOtherLeases(end: 'commit' | 'rollback'): Promise<boolean> {
      const id = await anOfferedFile(null)
      const ending = await racing.inFlight((tx) => tx`UPDATE files SET receiving_until = ${later(120_000)} WHERE id = ${id}`)
      const leased = storage().leaseFile(id, new Date().toISOString(), later(120_001))
      await racing.waitingForALock('update "files"')
      await ending(end)
      return leased
    }

    test('are received by the other, and the one that waited is refused busy rather than failing', async () => {
      // The lease decides which request receives (0153), and the loser is told `409 busy`. At the
      // stricter levels the conditional UPDATE that waited was refused 40001, a 500.
      expect(await leasedWhileTheOtherLeases('commit')).toBe(false)
    })

    test('and are received by the one that waited when the other rolls back', async () => {
      // Waiting is not refusing: a file nobody holds is free.
      expect(await leasedWhileTheOtherLeases('rollback')).toBe(true)
    })
  })

  describe('a lease that ran out and was taken over while its holder settles or releases it', () => {
    /** The holder's lease, already run out, and another request taking the file over, uncommitted. */
    async function takenOver(): Promise<{ id: string; mine: string; ending: (end: 'commit' | 'rollback') => Promise<void> }> {
      const mine = later(-1_000)
      const id = await anOfferedFile(mine)
      const ending = await racing.inFlight((tx) => tx`UPDATE files SET receiving_until = ${later(120_000)} WHERE id = ${id}`)
      return { id, mine, ending }
    }

    test('is not settled by its old holder, which is told it outlasted its lease rather than failing', async () => {
      // The settle is conditional on the lease that names it (0153): once another request holds the
      // file, it matches nothing and the old holder answers 409. At the stricter levels it waited on
      // the takeover and was refused 40001, a 500.
      const { id, mine, ending } = await takenOver()
      const settled = storage().settleFile(id, mine)
      await racing.waitingForALock('update "files"')
      await ending('commit')

      expect(await settled).toBe(false)
      const [row] = await sql<{ state: string }[]>`SELECT state FROM files WHERE id = ${id}`
      expect(row?.state).toBe('offered')
    })

    test('and is settled when the takeover rolls back', async () => {
      // Waiting is not refusing: the lease is still the holder's.
      const { id, mine, ending } = await takenOver()
      const settled = storage().settleFile(id, mine)
      await racing.waitingForALock('update "files"')
      await ending('rollback')

      expect(await settled).toBe(true)
    })

    test('is not released by its old holder, which leaves the new holder its lease rather than failing', async () => {
      // A release is conditional on its lease too, so a request that outlasted its own cannot free
      // the one that took over. At the stricter levels it failed 40001 instead, logged as
      // `upload.unreleased`.
      const { id, mine, ending } = await takenOver()
      const released = storage().releaseFile(id, mine)
      await racing.waitingForALock('update "files"')
      await ending('commit')

      expect(await released).toBe(false)
      const [row] = await sql<{ held: boolean }[]>`SELECT receiving_until IS NOT NULL AS held FROM files WHERE id = ${id}`
      expect(row?.held).toBe(true)
    })

    test('and is released when the takeover rolls back', async () => {
      // Waiting is not refusing: the lease is still the holder's to give back.
      const { id, mine, ending } = await takenOver()
      const released = storage().releaseFile(id, mine)
      await racing.waitingForALock('update "files"')
      await ending('rollback')

      expect(await released).toBe(true)
    })
  })

  test('a draft saved twice at once keeps the save that came last, with the files it holds, and neither fails', async () => {
    // Two saves of one draft — two tabs, or a retry behind a slow answer. Whichever writes last is
    // kept, as when they come one after the other, and so is the set of files it holds: the other's
    // are released (0271). At the stricter levels the upsert that waited on the other's row was
    // refused 40001, and the save answered 500.
    const { formId, versionId } = await aForm(claim)
    const aStoredFile = async (): Promise<string> => {
      const id = randomUUID()
      await base.insertFile({
        id,
        formId,
        name: 'report.pdf',
        size: 3,
        contentType: 'application/pdf',
        storageKey: `${formId}/${id}`,
        state: 'stored',
        createdAt: new Date().toISOString(),
        submissionId: null,
        receivingUntil: null,
      })
      return id
    }
    const first = await aStoredFile()
    const theirs = await aStoredFile()
    const mine = await aStoredFile()
    const naming = (id: string) => ({ evidence: [{ id, name: 'report.pdf', size: 3, contentType: 'application/pdf', storageKey: `${formId}/${id}` }] })
    const draft = { id: randomUUID(), formId, formVersionId: versionId, updatedAt: new Date().toISOString(), expiresAt: later(30 * 24 * 3_600_000) }
    expect(await base.keepDraft({ ...draft, data: naming(first) }, [first])).toEqual({ held: [first] })
    // The other save's write as `keepDraft` makes it: the draft, then its holds replaced.
    const ending = await racing.inFlight(async (tx) => {
      await tx`UPDATE drafts SET data = ${tx.json(naming(theirs))} WHERE form_id = ${formId} AND id = ${draft.id}`
      await tx`DELETE FROM draft_files WHERE form_id = ${formId} AND draft_id = ${draft.id}`
      await tx`INSERT INTO draft_files (form_id, draft_id, file_id) VALUES (${formId}, ${draft.id}, ${theirs})`
    })

    const saved = outcome(storage().keepDraft({ ...draft, data: naming(mine) }, [mine]))
    await racing.waitingForALock('insert into "drafts"')
    await ending('commit')

    expect(await saved).toEqual({ value: { held: [mine] } })
    const [row] = await sql<{ id: string }[]>`SELECT data->'evidence'->0->>'id' AS id FROM drafts WHERE form_id = ${formId} AND id = ${draft.id}`
    expect(row?.id).toBe(mine)
    const holds = await sql<{ file_id: string }[]>`SELECT file_id FROM draft_files WHERE form_id = ${formId} AND draft_id = ${draft.id}`
    expect(holds.map(({ file_id }) => file_id)).toEqual([mine])
  })

  test("a form's examples kept twice at once keep the change that came last, with its audit row, and neither fails", async () => {
    // Two authors saving a form's examples: the last save wins (§11.2), as one after the other. At
    // the stricter levels the upsert that waited was refused 40001, and the save answered 500.
    const { formId } = await aForm()
    await base.keepExamples({ formId, scenarios: [], sample: { email: 'first@b.ch' }, updatedAt: new Date().toISOString() })
    const ending = await racing.inFlight((tx) => tx`UPDATE form_examples SET sample = ${tx.json({ email: 'theirs@b.ch' })} WHERE form_id = ${formId}`)
    const audit = { id: randomUUID(), at: new Date().toISOString(), action: 'form.examples.changed' as const, subject: formId }

    const kept = storage().keepExamples({ formId, scenarios: [], sample: { email: 'mine@b.ch' }, updatedAt: new Date().toISOString() }, audit)
    await racing.waitingForALock('insert into "form_examples"')
    await ending('commit')

    await expect(kept).resolves.toBeUndefined()
    const [row] = await sql<{ email: string }[]>`SELECT sample->>'email' AS email FROM form_examples WHERE form_id = ${formId}`
    expect(row?.email).toBe('mine@b.ch')
    expect(await sql`SELECT 1 FROM audit_log WHERE id = ${audit.id}`).toHaveLength(1)
  })

  test("a form's access changed while a publish moves it keeps both, and neither fails", async () => {
    // Access and the current version are separate columns of one row, so both writes stand. At the
    // stricter levels the access UPDATE that waited on the publish's was refused 40001, a 500.
    // The publish's write that holds the row; its version's insert takes no lock this one waits on.
    const { formId } = await aForm()
    const v2 = randomUUID()
    const ending = await racing.inFlight((tx) => tx`UPDATE forms SET current_version_id = ${v2} WHERE id = ${formId}`)

    const changed = storage().updateFormAccess(formId, { accessSubmit: 'authenticated', allowedOrigins: ['https://example.org'] })
    await racing.waitingForALock('update "forms"')
    await ending('commit')

    // The access it replaced, which the publish left as it was.
    await expect(changed).resolves.toEqual({ accessSubmit: 'public', allowedOrigins: null })
    const [row] = await sql<{ current_version_id: string; access_submit: string; allowed_origins: string[] }[]>`
      SELECT current_version_id, access_submit, allowed_origins FROM forms WHERE id = ${formId}`
    expect(row).toEqual({ current_version_id: v2, access_submit: 'authenticated', allowed_origins: ['https://example.org'] })
  })

  test("a form's access changed while another change of it is in flight records the access that change left as the one it replaced", async () => {
    // What the audit entry records as the access replaced. Read before the write — by the
    // use-case's own lookup of the form by its path, or by a subquery that does not lock the row —
    // it is the access as this request began, public with no list, and the log would record this
    // change as made from that, hiding that the other request had closed the form in between and
    // that this one opened it again. So the change is made as the route makes it, through
    // `setFormAccess`, and its entry read back from `audit_log`
    // ([0279](../../../docs/decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).
    const { formId, path } = await aForm()
    const ending = await racing.inFlight(
      (tx) => tx`UPDATE forms SET access_submit = 'authenticated', allowed_origins = ${['https://theirs.example']} WHERE id = ${formId}`,
    )
    const deps: ServerDeps = {
      storage: storage(),
      newId: randomUUID,
      nowIso: () => new Date().toISOString(),
      draftSecret: 'a-test-signing-key-of-adequate-length',
      capabilities: { now: () => 0, today: () => '2026-12-21', random: () => 0.5 },
    }

    const changed = setFormAccess(deps, { path, submit: 'public', allowedOrigins: ['https://mine.example'] })
    await racing.waitingForALock('update "forms"')
    await ending('commit')

    await expect(changed).resolves.toEqual({ ok: true })
    const [row] = await sql<{ access_submit: string; allowed_origins: string[] }[]>`SELECT access_submit, allowed_origins FROM forms WHERE id = ${formId}`
    expect(row).toEqual({ access_submit: 'public', allowed_origins: ['https://mine.example'] })
    const entries = await sql<{ detail: unknown }[]>`SELECT detail FROM audit_log WHERE subject = ${path} AND action = 'form.access.changed'`
    expect(entries).toEqual([
      {
        detail: {
          submit: 'public',
          allowedOrigins: 'allowlist: ["https://mine.example"]',
          submitBefore: 'authenticated',
          allowedOriginsBefore: 'allowlist: ["https://theirs.example"]',
        },
      },
    ])
  })

  test('a delivery two workers record at once is recorded, and neither pass fails', async () => {
    // Two replicas' workers pick up the same delivery (0049) and both record the attempt. At the
    // stricter levels the one that waited was refused 40001, its pass ended as `outbox.failed`,
    // and the rest of its batch waited for the next pass.
    const { delivery } = await aQueuedDelivery()
    const ending = await racing.inFlight((tx) => tx`UPDATE deliveries SET attempt = 1, state = 'delivered' WHERE id = ${delivery.id}`)

    const recorded = storage().updateDelivery({ ...delivery, attempt: 1, state: 'delivered' })
    await racing.waitingForALock('update "deliveries"')
    await ending('commit')

    await expect(recorded).resolves.toBeUndefined()
    const [row] = await sql<{ state: string }[]>`SELECT state FROM deliveries WHERE id = ${delivery.id}`
    expect(row?.state).toBe('delivered')
  })

  test("a webhook's health two workers record at once is recorded, and neither pass fails", async () => {
    // The breaker's count, written after every attempt. At the stricter levels the write that waited
    // on the other worker's was refused 40001, and its pass ended as `outbox.failed`.
    const { webhook } = await aQueuedDelivery()
    const ending = await racing.inFlight((tx) => tx`UPDATE webhooks SET consecutive_failures = 1 WHERE id = ${webhook.id}`)

    const recorded = storage().updateWebhook({ ...webhook, consecutiveFailures: 2 })
    await racing.waitingForALock('update "webhooks"')
    await ending('commit')

    await expect(recorded).resolves.toBeUndefined()
    const [row] = await sql<{ consecutive_failures: number }[]>`SELECT consecutive_failures FROM webhooks WHERE id = ${webhook.id}`
    expect(row?.consecutive_failures).toBe(2)
  })

  test('a file another pass is taking is left to it, not waited for, and the next pass takes it again', async () => {
    // Two replicas' passes over one table take what they find free: a take never waits, since a
    // take that waited could be one half of a deadlock with a claim (0270). The file the other
    // pass took is still to be finished by whichever pass comes next, if that one dies — a pass
    // takes again a file already taken, and removing it twice is removing it once.
    const id = await anOfferedFile(null)
    await sql`UPDATE files SET created_at = now() - interval '25 hours' WHERE id = ${id}`
    const ending = await racing.inFlight((tx) => tx`UPDATE files SET state = 'collecting' WHERE id = ${id}`)

    const meanwhile = await withoutWaiting(outcome(storage().takeAbandonedFiles(later(-24 * 3_600_000))))
    expect('value' in meanwhile ? meanwhile.value.map((file) => file.id) : meanwhile).not.toContain(id)
    await ending('commit')

    const next = await storage().takeAbandonedFiles(later(-24 * 3_600_000))
    expect(next.map((file) => [file.id, file.state])).toContainEqual([id, 'collecting'])
  })

  test('a file two collectors delete at once is deleted, and neither pass fails', async () => {
    // Deleting a file twice is deleting it once, the collector says of two replicas: both took it,
    // and both delete it. At the stricter levels the delete that waited on the other's was refused
    // 40001, and its pass ended as `collector.failed` with the file's bytes already gone and its
    // row still there.
    const id = await anOfferedFile(null)
    await sql`UPDATE files SET state = 'collecting' WHERE id = ${id}`
    const ending = await racing.inFlight((tx) => tx`DELETE FROM files WHERE id = ${id}`)

    const deleted = outcome(storage().deleteFiles([id]))
    await racing.waitingForALock('delete from "files"')
    await ending('commit')

    expect(await deleted).toEqual({ value: undefined })
    expect(await sql`SELECT 1 FROM files WHERE id = ${id}`).toHaveLength(0)
  })

  /**
   * The collector and a submission over one file (0270, SAFETY-ANALYSIS B10).
   *
   * A pass takes the files nobody claimed that are a day old — one conditional `UPDATE`, to
   * `collecting` — before it removes any bytes, and a claim takes only a file that is `stored`. The
   * pass yields: a file a claim is writing is left, not waited for, so the two never wait for each
   * other and no deadlock can end the claim. A claim that reaches a file the pass is taking waits,
   * tests its condition again once the take commits, and matches nothing. So a file is either the
   * submission's, with its bytes, or the collector's, and the submission is refused as naming an
   * unknown file. Before 0270 the pass read the files, removed their bytes and then deleted the rows
   * by id, and a claim committed anywhere in between was answered `201` with an attachment that was
   * gone.
   */
  describe("a collector's pass and a submission's claim of one file", () => {
    let app: FastifyInstance

    beforeAll(async () => {
      app = await createApp(storage(), { authSecret: SECRET, fileStore: store, submissionRateLimit: { max: 10_000, timeWindowMs: 60_000 } })
    })

    afterAll(async () => {
      await app?.close()
    })

    /** One pass of the collector, as its timer runs one, with its default day, on the server's pool. */
    const aPass = (through: FileStore = store) => outcome(collectFiles(storage(), through, new Date(), 24))

    /** The refusal a response naming a file it cannot claim is given, sent again or not. */
    const unknownFile = (uploaded: Uploaded) => ({
      status: 422,
      body: { error: 'invalid', errors: { _files: [`unknown_file:${uploaded.file.id}`] } },
    })

    /** Whether anything of the response stored under `id` was written: it, or its audit row. */
    async function written(id: string): Promise<{ submission: number; audit: number }> {
      const submission = await sql`SELECT 1 FROM submissions WHERE id = ${id}`
      const audit = await sql`SELECT 1 FROM audit_log WHERE action = 'submission.created' AND detail->>'submissionId' = ${id}`
      return { submission: submission.length, audit: audit.length }
    }

    test('a claim in flight as a pass runs keeps its file: the pass ends without waiting for it, and leaves the file and its bytes', async () => {
      // The claim reached the row first, so the file is its submission's, and the pass does not wait
      // to find out. A pass that waited could be half of a deadlock — it locks rows in the order of
      // its plan, a claim of two files in the order of its own — and a claim PostgreSQL ended there
      // was a respondent's `500`. Before 0270 the pass read the file as unclaimed past the claim's
      // uncommitted write, removed its bytes, and met the claim only at its DELETE, which then
      // deleted the claimed row by its id: a submission answered `201` with an attachment that was
      // gone, and nothing said so.
      const uploaded = await anUpload(app)
      const theirs = randomUUID()
      const ending = await racing.inFlight(claimedByAnother(uploaded, theirs))

      expect(await withoutWaiting(aPass())).toEqual({ value: undefined })
      expect(await whereIs(uploaded)).toEqual({ row: { state: 'stored', submission_id: null }, bytes: true })
      await ending('commit')

      expect(await whereIs(uploaded)).toEqual({ row: { state: 'claimed', submission_id: theirs }, bytes: true })
      expect(await written(theirs)).toMatchObject({ submission: 1 })
    })

    test('and when the claim rolls back, the next pass collects the file', async () => {
      // Leaving is not keeping: a file nobody claimed a day after it was uploaded is rubbish, and the
      // pass that left it because a claim was writing it leaves it to the next.
      const uploaded = await anUpload(app)
      const ending = await racing.inFlight(claimedByAnother(uploaded, randomUUID()))

      expect(await withoutWaiting(aPass())).toEqual({ value: undefined })
      await ending('rollback')
      expect(await whereIs(uploaded)).toEqual({ row: { state: 'stored', submission_id: null }, bytes: true })

      expect(await aPass()).toEqual({ value: undefined })
      expect(await whereIs(uploaded)).toEqual({ row: undefined, bytes: false })
    })

    test("a pass's take in flight as a response claims the file refuses the response as naming an unknown file, and writes nothing of it", async () => {
      // The pass reached the row first, so the file is the collector's. The claim's UPDATE waits on
      // the take, tests its condition again once the take commits, finds the file no longer `stored`
      // and matches nothing; the submission rolls back, and the respondent is told what a retry would
      // be. The take waits for nothing, so this wait ends. Before 0270 there was no state a pass took
      // a file into before removing its bytes.
      const uploaded = await anUpload(app)
      const ending = await racing.inFlight((tx) => tx`UPDATE files SET state = 'collecting' WHERE id = ${uploaded.file.id}`)

      const response = await aResponse(app, uploaded)
      const replied = response.send()
      await racing.waitingForALock('update "files"')
      await ending('commit')

      const reply = await replied
      expect({ status: reply.statusCode, body: reply.json() }).toEqual(unknownFile(uploaded))
      expect(await written(response.id)).toEqual({ submission: 0, audit: 0 })
      expect((await whereIs(uploaded)).row).toEqual({ state: 'collecting', submission_id: null })
    })

    test('and the response is stored with its file when the take rolls back', async () => {
      // Waiting is not refusing: a file the collector did not take is the response's to claim.
      const uploaded = await anUpload(app)
      const ending = await racing.inFlight((tx) => tx`UPDATE files SET state = 'collecting' WHERE id = ${uploaded.file.id}`)

      const response = await aResponse(app, uploaded)
      const replied = response.send()
      await racing.waitingForALock('update "files"')
      await ending('rollback')

      expect((await replied).statusCode).toBe(201)
      expect(await whereIs(uploaded)).toEqual({ row: { state: 'claimed', submission_id: response.id }, bytes: true })
    })

    test('a response sent while a pass is removing bytes is refused, and never answered 201 without its file', async () => {
      // The window was the whole pass, not only the moment two writes meet on the row: the pass held
      // here at this file's bytes. Before 0270 the response was answered `201`, and its file's bytes
      // and row were gone once the pass went on.
      const uploaded = await anUpload(app)
      let reached = (): void => undefined
      const atTheBytes = new Promise<void>((resolve) => (reached = resolve))
      let release = (): void => undefined
      const released = new Promise<void>((resolve) => (release = resolve))
      const held: FileStore = {
        ...store,
        remove: async (key) => {
          if (key === uploaded.file.storageKey) {
            reached()
            await released
          }
          await store.remove(key)
        },
      }

      const passed = aPass(held)
      // A pass that ended without reaching the file says so now, not as the case's timeout.
      await Promise.race([atTheBytes, passed.then((ended) => Promise.reject(new Error(`the pass ended before the file's bytes: ${JSON.stringify(ended)}`)))])
      const response = await aResponse(app, uploaded)
      const reply = await response.send()
      release()

      expect(await passed).toEqual({ value: undefined })
      expect({ status: reply.statusCode, written: await written(response.id), file: await whereIs(uploaded) }).toEqual({
        status: 422,
        written: { submission: 0, audit: 0 },
        file: { row: undefined, bytes: false },
      })
    })

    test('two responses naming one file: the one that waited is refused as naming an unknown file, not a 500', async () => {
      // Both checked the file before their transactions and found it stored; the claim decides. Before
      // 0270 the storage threw on the claim that matched nothing, and the respondent whose response
      // lost was answered `500` for a file another response had taken.
      const uploaded = await anUpload(app, 'young')
      const ending = await racing.inFlight(claimedByAnother(uploaded, randomUUID()))

      const response = await aResponse(app, uploaded)
      const replied = response.send()
      await racing.waitingForALock('update "files"')
      await ending('commit')

      const reply = await replied
      expect({ status: reply.statusCode, body: reply.json() }).toEqual(unknownFile(uploaded))
      expect(await written(response.id)).toEqual({ submission: 0, audit: 0 })
    })

    test('and the one that waited is stored with the file when the other rolls back', async () => {
      // Waiting is not refusing: a file whose other claim never committed is still free.
      const uploaded = await anUpload(app, 'young')
      const ending = await racing.inFlight(claimedByAnother(uploaded, randomUUID()))

      const response = await aResponse(app, uploaded)
      const replied = response.send()
      await racing.waitingForALock('update "files"')
      await ending('rollback')

      expect((await replied).statusCode).toBe(201)
      expect((await whereIs(uploaded)).row).toEqual({ state: 'claimed', submission_id: response.id })
    })

    test('the storage writes nothing for the one that waited, no delivery and no audit row, and names the file it could not claim', async () => {
      // The port's half of the case above: `insertSubmission` answers why it stored nothing, rather
      // than throwing, so the use-case can answer it as a refusal and not as a fault.
      const uploaded = await anUpload(app, 'young')
      const webhook: WebhookRecord = {
        id: randomUUID(),
        formId: uploaded.formId,
        url: 'https://example.org/hook',
        secret: 'secret',
        consecutiveFailures: 0,
        openedAt: null,
      }
      await base.insertWebhook(webhook)
      const ending = await racing.inFlight(claimedByAnother(uploaded, randomUUID()))
      const id = randomUUID()
      const delivery: DeliveryRecord = {
        id: randomUUID(),
        webhookId: webhook.id,
        submissionId: id,
        eventId: randomUUID(),
        body: '{}',
        attempt: 0,
        nextAttemptAt: new Date().toISOString(),
        state: 'pending',
        lastError: null,
      }
      const audit = { id: randomUUID(), at: new Date().toISOString(), action: 'submission.created' as const, subject: id }

      const stored = outcome(
        storage().insertSubmission(
          {
            id,
            formId: uploaded.formId,
            formVersionId: uploaded.versionId,
            data: { reference: 'mine', evidence: [uploaded.file] },
            submittedAt: new Date().toISOString(),
          },
          [delivery],
          [uploaded.file.id],
          audit,
        ),
      )
      await racing.waitingForALock('update "files"')
      await ending('commit')

      expect(await stored).toEqual({ value: { stored: false, reason: 'files_taken', files: [uploaded.file.id] } })
      expect(await sql`SELECT 1 FROM submissions WHERE id = ${id}`).toHaveLength(0)
      expect(await sql`SELECT 1 FROM deliveries WHERE id = ${delivery.id}`).toHaveLength(0)
      expect(await sql`SELECT 1 FROM audit_log WHERE id = ${audit.id}`).toHaveLength(0)
    })

    test('a pass that died after taking files leaves them to the next, which finishes them, and no response can claim one meanwhile', async () => {
      // What a pass leaves when it dies after its take — a restart, a store that refused — is files
      // taken and not deleted, some of their bytes already gone. None may become claimable again: a
      // claim would accept a file that may have no bytes. And the next pass finishes them whatever
      // its own day, since one taken by a pass with a shorter day is not old enough for this one's.
      const withBytes = await anUpload(app)
      const without = await anUpload(app, 'young')
      await sql`UPDATE files SET state = 'collecting' WHERE id IN (${withBytes.file.id}, ${without.file.id})`
      await store.remove(without.file.storageKey)

      const response = await aResponse(app, withBytes)
      const reply = await response.send()
      expect({ status: reply.statusCode, body: reply.json() }).toEqual(unknownFile(withBytes))
      const id = randomUUID()
      const record = { id, formId: withBytes.formId, formVersionId: withBytes.versionId, data: {}, submittedAt: new Date().toISOString() }
      expect(await outcome(storage().insertSubmission(record, [], [withBytes.file.id]))).toEqual({
        value: { stored: false, reason: 'files_taken', files: [withBytes.file.id] },
      })

      // Removing bytes that are not there is success in both of the server's stores.
      expect(await aPass()).toEqual({ value: undefined })
      expect(await whereIs(withBytes)).toEqual({ row: undefined, bytes: false })
      expect(await whereIs(without)).toEqual({ row: undefined, bytes: false })
    })
  })

  test('a spent challenge two sweepers forget at once is forgotten, and neither pass fails', async () => {
    // Deleting an expired row twice is deleting it once, the sweeper says of two replicas. At the
    // stricter levels the delete that waited was refused 40001, and its pass ended as `sweeper.failed`.
    const challenge = randomUUID()
    expect(await base.spendChallenge(challenge, later(-60_000))).toBe(true)
    const ending = await racing.inFlight((tx) => tx`DELETE FROM spent_challenges WHERE challenge = ${challenge}`)

    const forgotten = storage().forgetExpiredChallenges(new Date().toISOString())
    await racing.waitingForALock('delete from "spent_challenges"')
    await ending('commit')

    await expect(forgotten).resolves.toBeTypeOf('number')
    expect(await sql`SELECT 1 FROM spent_challenges WHERE challenge = ${challenge}`).toHaveLength(0)
  })

  test('a key two hosts revoke at once is revoked, and neither fails', async () => {
    // A host revoking one through the port twice at once — a double press, or
    // two replicas answering `DELETE /api-keys/:id` — met 40001 at the stricter levels.
    const id = randomUUID()
    await base.insertApiKey({
      id,
      name: 'ci',
      prefix: id.slice(0, 8),
      secretHash: 'hash',
      role: 'editor',
      createdAt: new Date().toISOString(),
      revokedAt: null,
    })
    const ending = await racing.inFlight((tx) => tx`UPDATE api_keys SET revoked_at = now() WHERE id = ${id}`)

    const at = later(1_000)
    const revoked = storage().revokeApiKey(id, at)
    await racing.waitingForALock('update "api_keys"')
    await ending('commit')

    await expect(revoked).resolves.toBeUndefined()
    const [row] = await sql<{ ours: boolean }[]>`SELECT revoked_at = ${at}::timestamptz AS ours FROM api_keys WHERE id = ${id}`
    expect(row?.ours).toBe(true)
  })

  test('a form moved by `setCurrentVersion` while a publish moves it is moved, and neither fails', async () => {
    // The port's unconditional move, which nothing in the server calls (0266). A host calling it
    // while a publish holds the form's row met 40001 at the stricter levels, a 500 in its own route.
    const { formId } = await aForm()
    const ending = await racing.inFlight((tx) => tx`UPDATE forms SET current_version_id = ${randomUUID()} WHERE id = ${formId}`)

    const mine = randomUUID()
    const moved = storage().setCurrentVersion(formId, mine)
    await racing.waitingForALock('update "forms"')
    await ending('commit')

    await expect(moved).resolves.toBeUndefined()
    const [row] = await sql<{ current_version_id: string }[]>`SELECT current_version_id FROM forms WHERE id = ${formId}`
    expect(row?.current_version_id).toBe(mine)
  })

  describe('an account made for an email another is being made for', () => {
    // A plain INSERT waits too, on another request's uncommitted row with its unique key. Two
    // accounts for one address at once is a refusal at any level, and the documents name it as the
    // race the level does not decide; what is held here is that it stays the same refusal at each,
    // a taken address rather than a database that refused. It answered 23505 at all three before
    // the server asked for the level, too: this is the exception's description, not a fix's test.
    const anAccount = (email: string) => ({
      id: randomUUID(),
      email,
      passwordHash: 'hash',
      role: 'editor' as const,
      createdAt: new Date().toISOString(),
      disabledAt: null,
      credentialsVersion: 0,
    })

    test('is refused on the email once the other commits, the same refusal at every level', async () => {
      // A level that turned the taken address into a 40001 would answer a second account for one
      // email as a database that refused rather than an address that is taken.
      const email = `${randomUUID()}@b.ch`
      const ending = await racing.inFlight(
        (tx) => tx`INSERT INTO users (id, email, password_hash, role, created_at) VALUES (${randomUUID()}, ${email}, 'hash', 'editor', now())`,
      )

      // Read as it is started rather than after the commit: the refusal arrives as the other commits,
      // and a rejection nobody is listening for yet fails the whole run as an unhandled one.
      const made = refusal(storage().insertUser(anAccount(email)))
      await racing.waitingForALock('insert into "users"')
      await ending('commit')

      expect(await made).toBe('23505')
    })

    test('and is made when the other rolls back', async () => {
      // Waiting is not refusing: an address whose other account was never made is free, and an
      // insert refused for having waited would turn a sign-up away for nothing.
      const email = `${randomUUID()}@b.ch`
      const ending = await racing.inFlight(
        (tx) => tx`INSERT INTO users (id, email, password_hash, role, created_at) VALUES (${randomUUID()}, ${email}, 'hash', 'editor', now())`,
      )

      const made = storage().insertUser(anAccount(email))
      await racing.waitingForALock('insert into "users"')
      await ending('rollback')

      await expect(made).resolves.toBeUndefined()
      expect(await sql`SELECT 1 FROM users WHERE email = ${email}`).toHaveLength(1)
    })
  })

  describe("the rate limits' counter, on connections of its own from the role's address", () => {
    // The counter opens its own connections from the database's address (0170), and asks for the
    // level on them as storage's pool does.
    const address = (): string => racing.addressAt(level)

    test('two requests counted at once on one key are both counted, and neither is refused', async () => {
      // One client's two requests to one route at once — a page loading, a double press. The upsert
      // takes the row's lock, so the second waits for the first. At the stricter levels it was
      // refused 40001 after the wait, and its limit decided without a count: a sign-in refused 503,
      // a submission let through uncounted, through 0.14.0.
      const counting = createPostgresRateLimitStore(address(), { timeoutMs: 10_000 })
      try {
        const store = new counting.store({})
        const key = `race-${randomUUID()}`
        expect(await countOn(store, key)).toMatchObject({ current: 1 })
        const ending = await racing.inFlight((tx) => tx`UPDATE rate_limit_counters SET hits = hits + 1 WHERE key = ${key}`)

        const counted = countOn(store, key)
        await racing.waitingForALock('INSERT INTO rate_limit_counters')
        await ending('commit')

        expect(await counted).toMatchObject({ current: 3 })
      } finally {
        await counting.end()
      }
    })

    test('a sweep that meets a count starting a new window leaves the counter, and does not fail', async () => {
      // A request whose window ran out starts a new one on the row the sweep is about to delete. Once
      // the count commits, the row's window has not ended, so the sweep leaves it. At the stricter
      // levels the sweep's DELETE that waited was refused 40001 instead: `ratelimit.sweep.failed`,
      // and none of the ended windows deleted until the next sweep.
      const written: string[] = []
      const log = createServerLog({ write: (line: string) => written.push(line) }, 'info')
      const counting = createPostgresRateLimitStore(address(), { timeoutMs: 10_000, sweepEveryMs: 0, log })
      const key = `race-${randomUUID()}`
      await sql`INSERT INTO rate_limit_counters (key, hits, resets_at) VALUES (${key}, 7, now() - interval '1 minute')`
      try {
        const ending = await racing.inFlight((tx) => tx`UPDATE rate_limit_counters SET hits = 1, resets_at = now() + interval '1 minute' WHERE key = ${key}`)

        // Any count sweeps on its way, at most once an interval, and this interval is none.
        await countOn(new counting.store({}), `race-${randomUUID()}`)
        await racing.waitingForALock('DELETE FROM rate_limit_counters')
        await ending('commit')
      } finally {
        // Ended once the sweep is answered, which is when it says whether it failed.
        await counting.end()
      }
      await new Promise((resolve) => setImmediate(resolve))

      expect(written.map((line) => (JSON.parse(line) as { event?: string }).event)).not.toContain('ratelimit.sweep.failed')
      const [row] = await sql<{ hits: number }[]>`SELECT hits FROM rate_limit_counters WHERE key = ${key}`
      expect(row?.hits).toBe(1)
    })
  })
})

describe('two replicas making their first start of 0270 on one database at once', () => {
  test('the one that waited finds the check already widened, and starts', async () => {
    // Both find the check every release through 0.15.0 made, and set out to replace it; the second
    // waits for the first's lock, then finds the check it was about to add already there. Refused
    // `42710` until the widening took that for the work done, so the replica started only on its
    // next try. Not a level's case: DDL, on the server's own connection.
    const checks = await sql<{ conname: string }[]>`SELECT conname FROM pg_constraint WHERE conrelid = 'files'::regclass AND contype = 'c'`
    for (const { conname } of checks) await sql`ALTER TABLE files DROP CONSTRAINT ${sql(conname)}`
    await sql`ALTER TABLE files ADD CONSTRAINT files_state_check CHECK (state IN ('offered', 'stored', 'claimed'))`
    // The first replica's widening, as it makes it, not yet committed.
    const first = await racing.inFlight(async (tx) => {
      await tx`ALTER TABLE files DROP CONSTRAINT files_state_check`
      await tx`ALTER TABLE files ADD CONSTRAINT files_state_known CHECK (state IN ('offered', 'stored', 'claimed', 'collecting')) NOT VALID`
    })

    const second = outcome(widenFileStates(sql))
    await racing.waitingForALock('DO $$')
    await first('commit')

    expect(await second).toEqual({ value: undefined })
    const after = await sql<{ conname: string }[]>`SELECT conname FROM pg_constraint WHERE conrelid = 'files'::regclass AND contype = 'c' ORDER BY conname`
    expect(after.map(({ conname }) => conname)).toEqual(['files_state_known'])
  })
})

describe('the harness', () => {
  test("says at once that the other request's write failed, rather than timing the case out", async () => {
    // A case whose setup is wrong would otherwise wait for a write that never comes and report the
    // file's timeout, minutes on, instead of the statement that failed.
    await expect(racing.inFlight((tx) => tx`SELECT 1 / 0`)).rejects.toThrow(/division by zero/)
  }, 5_000)
})
