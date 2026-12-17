import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { FastifyRateLimitStore } from '@fastify/rate-limit'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import type { DeliveryRecord, Storage, WebhookRecord } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import { bootstrapSchema } from './db.js'
import { createPostgresRateLimitStore } from './postgres-rate-limits.js'
import { createPostgresStorage } from './postgres-storage.js'
import { createServerLog } from './server-log.js'
import { inFlightOn, LEVELS } from './testing/in-flight.js'
import type { InFlight } from './testing/in-flight.js'

/**
 * Two requests writing one row at once, whatever isolation level the deployment's sessions start at
 * ([0267](../../../docs/decisions/0267-every-write-names-read-committed.md)).
 *
 * Every write here whose answer depends on the level is argued from what `READ COMMITTED` does
 * once the wait is over: PostgreSQL tests the write's condition again against the row the other
 * committed, and an `ON CONFLICT` finds the row the other inserted. At `REPEATABLE READ` and
 * `SERIALIZABLE` it does neither: it refuses the write that waited with `40001`, so the request
 * answers `500`, a limit refuses or admits uncounted, and a background pass fails. A database, a
 * role or a connection string can make either level the default without anybody reading this
 * adapter, and 0266 named the level on a publish for that reason; these are the other writes.
 *
 * Each case holds another request's write open on the row, on a connection of its own; starts the
 * write under test on a pool whose sessions start at the level; waits until the database shows it
 * waiting for that lock; ends the other, and asserts what the default answers. The cases at
 * `READ COMMITTED` are the answers; the two stricter levels are the cases.
 */
const SECRET = 'integration-test-secret-with-length'

let container: StartedPostgreSqlContainer
let sql: postgres.Sql
/** The storage on the database's own default, for what a case sets up before the race. */
let base: Storage
let racing: InFlight

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  sql = postgres(container.getConnectionUri())
  await bootstrapSchema(sql)
  base = createPostgresStorage(sql)
  racing = inFlightOn(container.getConnectionUri())
}, 180_000)

afterAll(async () => {
  await racing?.end()
  await sql?.end()
  await container?.stop()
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

const later = (ms: number): string => new Date(Date.now() + ms).toISOString()

/** A public form of the case's own, at version 1: the database is shared by every case in the file. */
async function aForm(): Promise<{ formId: string; versionId: string; path: string }> {
  const formId = randomUUID()
  const versionId = randomUUID()
  const path = `race-${randomUUID().slice(0, 8)}`
  const published = await base.publishVersion({
    form: { id: formId, path, accessSubmit: 'public', allowedOrigins: null },
    version: { id: versionId, formId, version: 1, schema: contact, schemaHash: schemaHash(contact) },
  })
  expect(published).toBe(true)
  return { formId, versionId, path }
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
  expect(stored).toBe(true)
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

describe.each(LEVELS)('two requests writing one row at once, sessions at %s', (level) => {
  const storage = (): Storage => createPostgresStorage(racing.sessionsAt(level))

  test('the sessions are at that level, so the cases below are run at it', async () => {
    // The guard on the level: a startup parameter the driver dropped would run every case below
    // at the default and pass them for that reason.
    const [shown] = await racing.sessionsAt(level)<{ default_transaction_isolation: string }[]>`SHOW default_transaction_isolation`
    expect(shown?.default_transaction_isolation).toBe(level)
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
      // The port's half of the case above: `insertSubmission` answers false and writes nothing else
      // (0169), so no webhook goes out about a response stored once. At the stricter levels it threw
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

      expect(await stored).toBe(false)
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

  test('a draft saved twice at once keeps the save that came last, and neither fails', async () => {
    // Two saves of one draft — two tabs, or a retry behind a slow answer. Whichever writes last is
    // kept, as when they come one after the other. At the stricter levels the upsert that waited on
    // the other's row was refused 40001, and the save answered 500.
    const { formId, versionId } = await aForm()
    const draft = { id: randomUUID(), formId, formVersionId: versionId, updatedAt: new Date().toISOString() }
    await base.upsertDraft({ ...draft, data: { email: 'first@b.ch' } })
    const ending = await racing.inFlight(
      (tx) => tx`UPDATE drafts SET data = ${tx.json({ email: 'theirs@b.ch' })} WHERE form_id = ${formId} AND id = ${draft.id}`,
    )

    const saved = storage().upsertDraft({ ...draft, data: { email: 'mine@b.ch' } })
    await racing.waitingForALock('insert into "drafts"')
    await ending('commit')

    await expect(saved).resolves.toBeUndefined()
    const [row] = await sql<{ email: string }[]>`SELECT data->>'email' AS email FROM drafts WHERE form_id = ${formId} AND id = ${draft.id}`
    expect(row?.email).toBe('mine@b.ch')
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

    await expect(changed).resolves.toBeUndefined()
    const [row] = await sql<{ current_version_id: string; access_submit: string; allowed_origins: string[] }[]>`
      SELECT current_version_id, access_submit, allowed_origins FROM forms WHERE id = ${formId}`
    expect(row).toEqual({ current_version_id: v2, access_submit: 'authenticated', allowed_origins: ['https://example.org'] })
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

  test('a file two collectors delete at once is deleted, and neither pass fails', async () => {
    // Deleting a file twice is deleting it once, the collector says of two replicas. At the
    // stricter levels the delete that waited on the other's was refused 40001, and its pass ended
    // as `collector.failed` with the file's bytes already gone and its row still there.
    const id = await anOfferedFile(null)
    const ending = await racing.inFlight((tx) => tx`DELETE FROM files WHERE id = ${id}`)

    const deleted = storage().deleteFiles([id])
    await racing.waitingForALock('delete from "files"')
    await ending('commit')

    await expect(deleted).resolves.toBeUndefined()
    expect(await sql`SELECT 1 FROM files WHERE id = ${id}`).toHaveLength(0)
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
    // Nothing in the server revokes a key yet; the port is public, and a host revoking one through it
    // twice at once — a double press — met 40001 at the stricter levels.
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
    // every write named the level, too: this is the exception's description, not a fix's test.
    const anAccount = (email: string) => ({ id: randomUUID(), email, passwordHash: 'hash', role: 'editor' as const, createdAt: new Date().toISOString() })

    test('is refused on the email once the other commits, the same refusal at every level', async () => {
      const email = `${randomUUID()}@b.ch`
      const ending = await racing.inFlight(
        (tx) => tx`INSERT INTO users (id, email, password_hash, role, created_at) VALUES (${randomUUID()}, ${email}, 'hash', 'editor', now())`,
      )

      const made = storage().insertUser(anAccount(email))
      await racing.waitingForALock('insert into "users"')
      await ending('commit')

      expect(await refusal(made)).toBe('23505')
    })

    test('and is made when the other rolls back', async () => {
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

  describe("the rate limits' counter, connected as a role whose sessions start at that level", () => {
    // The counter opens its own connections from the database's address (0170), so a pool's
    // startup parameter cannot set its level; a role's setting does, as a deployment's would.
    const role = `counter_${level.replace(' ', '_')}`
    let address = ''

    beforeAll(async () => {
      await sql.unsafe(`CREATE ROLE ${role} LOGIN PASSWORD 'counter-password'`)
      await sql.unsafe(`ALTER ROLE ${role} SET default_transaction_isolation = '${level}'`)
      await sql.unsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON rate_limit_counters TO ${role}`)
      address = `postgres://${role}:counter-password@${container.getHost()}:${String(container.getPort())}/${container.getDatabase()}`
    })

    test("the role's sessions start at that level, so the case below is run at it", async () => {
      // The guard on the level, as above: the role's setting is what a connection that names
      // nothing gets.
      const own = postgres(address, { max: 1 })
      try {
        const [shown] = await own<{ default_transaction_isolation: string }[]>`SHOW default_transaction_isolation`
        expect(shown?.default_transaction_isolation).toBe(level)
      } finally {
        await own.end({ timeout: 1 })
      }
    })

    test('two requests counted at once on one key are both counted, and neither is refused', async () => {
      // One client's two requests to one route at once — a page loading, a double press. The upsert
      // takes the row's lock, so the second waits for the first. At the stricter levels it was
      // refused 40001 after the wait, and its limit decided without a count: a sign-in refused 503,
      // a submission let through uncounted.
      const counting = createPostgresRateLimitStore(address, { timeoutMs: 10_000 })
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
      const counting = createPostgresRateLimitStore(address, { timeoutMs: 10_000, sweepEveryMs: 0, log })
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

describe('the harness', () => {
  test("says at once that the other request's write failed, rather than timing the case out", async () => {
    // A case whose setup is wrong would otherwise wait for a write that never comes and report the
    // file's timeout, minutes on, instead of the statement that failed.
    await expect(racing.inFlight((tx) => tx`SELECT 1 / 0`)).rejects.toThrow(/division by zero/)
  }, 5_000)
})

describe('two writes to one row this file does not settle', () => {
  test("a file the collector listed and a submission then claimed is deleted under its claim: B10's residual, asserted so that closing it is deliberate", async () => {
    // The collector reads the files nobody claimed, removes their bytes one at a time, then deletes
    // their rows by id. A stored file older than its day can still be claimed — the claim asks only
    // that it be `stored` — and a submission that claims it between the read and the delete is
    // accepted and loses it. Not a matter of the level: the delete names the file, which is there.
    const { formId, versionId } = await aForm()
    const id = randomUUID()
    await base.insertFile({
      id,
      formId,
      name: 'report.pdf',
      size: 3,
      contentType: 'application/pdf',
      storageKey: `${formId}/${id}`,
      state: 'stored',
      createdAt: new Date(Date.now() - 25 * 3_600_000).toISOString(),
      submissionId: null,
      receivingUntil: null,
    })
    const listed = await base.abandonedFiles(new Date(Date.now() - 24 * 3_600_000).toISOString())
    expect(listed.map((file) => file.id)).toContain(id)

    const submissionId = randomUUID()
    const submission = { id: submissionId, formId, formVersionId: versionId, data: {}, submittedAt: new Date().toISOString() }
    expect(await base.insertSubmission(submission, [], [id])).toBe(true)
    await base.deleteFiles([id])

    expect(await base.hasSubmission(submissionId)).toBe(true)
    expect(await base.getFile(id)).toBeUndefined()
  })
})
