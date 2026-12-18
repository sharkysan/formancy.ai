import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import type { Storage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import { bootstrapSchema } from './db.js'
import { BACKFILL_PAGE } from './draft-files-upgrade.js'
import { collectFiles } from './file-collector.js'
import { createLocalFileStore } from './file-store.js'
import type { FileStore } from './file-store.js'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { openDatabase } from './open-database.js'
import { createPostgresStorage } from './postgres-storage.js'
import { asIn0150 } from './testing/as-in-0150.js'
import { inFlightOn, LEVELS } from './testing/in-flight.js'
import type { InFlight } from './testing/in-flight.js'

/**
 * A saved draft holds the files it names, and a draft expires, on real PostgreSQL
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * In every release from `0.2.0` through `0.15.0` the collector took a file a day after it was
 * offered, whether or not a saved draft named it: the draft was resumed with the file in it, and
 * sending it was refused `422 unknown_file`. And no draft ever went. Here the routes a respondent
 * uses, the collector's pass as its timer runs it, the start of this release on a database in
 * `0.15.0`'s shape, and the races between a save, a pass, an expiry and a claim, at each level a
 * deployment's sessions can start at, with the harness `racing-writes` uses.
 */
const SECRET = 'integration-test-secret-with-length'
const HOUR = 3_600_000

let container: StartedPostgreSqlContainer
let sql: postgres.Sql
let racing: InFlight
let root: string
let store: FileStore

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  sql = postgres(container.getConnectionUri(), { connection: SESSIONS_AT_READ_COMMITTED })
  await bootstrapSchema(sql)
  racing = await inFlightOn(container.getConnectionUri())
  root = await mkdtemp(join(tmpdir(), 'formancy-drafts-'))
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

/** A form a file is attached to, as a claim's evidence. */
const claim: FormSchema = {
  specVersion: '2',
  id: 'claim',
  title: 'Claim',
  model: {
    fields: [
      { key: 'reference', type: 'text', label: 'Reference' },
      { key: 'evidence', type: 'file', label: 'Evidence', accept: ['application/pdf'] },
    ],
  },
}

/** What an answer names an attachment by: the offer's answer, without where to send the bytes. */
type FileValue = { id: string; name: string; size: number; contentType: string; storageKey: string }

/** The key to a draft and the token its response is sent with, as starting it hands them out. */
type Draft = { draftId: string; token: string; submissionToken: string }

/** An app on `storage` that takes files into `store`, with limits no case reaches. */
function anApp(storage: Storage): Promise<FastifyInstance> {
  return createApp(storage, { authSecret: SECRET, fileStore: store, submissionRateLimit: { max: 10_000, timeWindowMs: 60_000 } })
}

/** A public form of the case's own: the database is shared by every case in the file. */
async function aForm(storage: Storage): Promise<{ formId: string; versionId: string; path: string }> {
  const formId = randomUUID()
  const versionId = randomUUID()
  const path = `drafts-${randomUUID().slice(0, 8)}`
  const published = await storage.publishVersion({
    form: { id: formId, path, accessSubmit: 'public', allowedOrigins: null },
    version: { id: versionId, formId, version: 1, schema: claim, schemaHash: schemaHash(claim) },
  })
  expect(published).toBe(true)
  return { formId, versionId, path }
}

/** A file offered and uploaded through the routes, its bytes in `store`, offered `daysAgo` days ago in the database `on`. */
async function anUpload(app: FastifyInstance, path: string, daysAgo = 2, on: postgres.Sql = sql): Promise<FileValue> {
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
  await on`UPDATE files SET created_at = now() - make_interval(days => ${daysAgo}) WHERE id = ${file.id}`
  return file
}

async function aDraft(app: FastifyInstance, path: string): Promise<Draft> {
  const started = await app.inject({ method: 'POST', url: `/f/${path}/drafts` })
  expect(started.statusCode).toBe(201)
  return started.json<Draft>()
}

/** The draft saved through its route, as an autosave sends it. */
function save(app: FastifyInstance, path: string, draft: Draft, data: unknown): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'PUT', url: `/f/${path}/drafts/${draft.draftId}`, headers: { 'x-formancy-draft-token': draft.token }, payload: data as object })
}

function resume(app: FastifyInstance, path: string, draft: Draft): Promise<LightMyRequestResponse> {
  return app.inject({ method: 'GET', url: `/f/${path}/drafts/${draft.draftId}`, headers: { 'x-formancy-draft-token': draft.token } })
}

/** The draft's response, sent with the draft's token, as the documentation says to. */
function send(app: FastifyInstance, path: string, draft: Draft, data: unknown): Promise<LightMyRequestResponse> {
  return app.inject({
    method: 'POST',
    url: `/f/${path}/submissions`,
    headers: { [SCHEMA_HASH_HEADER]: schemaHash(claim), [SUBMISSION_TOKEN_HEADER]: draft.submissionToken },
    payload: data as object,
  })
}

/** One pass of the collector `hoursOn` from now, with its default day, as its timer runs one. */
const aPass = (storage: Storage, hoursOn = 0) => outcome(collectFiles(storage, store, new Date(Date.now() + hoursOn * HOUR), 24))

/** Where a file stands: its row's state and owner, or none, and whether its bytes are in the store. */
async function whereIs(file: FileValue, on: postgres.Sql = sql): Promise<{ row: { state: string; submission_id: string | null } | undefined; bytes: boolean }> {
  const [row] = await on<{ state: string; submission_id: string | null }[]>`SELECT state, submission_id FROM files WHERE id = ${file.id}`
  return {
    row: row === undefined ? undefined : { state: row.state, submission_id: row.submission_id },
    bytes: (await store.sizeOf(file.storageKey)) !== undefined,
  }
}

/**
 * When a draft expires, in milliseconds: read as a number, since the storage's drizzle reads
 * timestamps on the pool it is given as strings.
 */
async function expiryOf(on: postgres.Sql, formId: string, draftId: string): Promise<number | undefined> {
  const [row] = await on<
    { ms: number }[]
  >`SELECT (extract(epoch FROM expires_at) * 1000)::float8 AS ms FROM drafts WHERE form_id = ${formId} AND id = ${draftId}`
  return row?.ms
}

/** What a promise came to, read as it is started: a rejection nobody listens for yet fails the whole run. */
function outcome<T>(pending: Promise<T>): Promise<{ value: T } | { error: unknown }> {
  return pending.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  )
}

/** The refusal a response naming a file it cannot claim is given. */
const unknownFile = (file: FileValue) => ({ status: 422, body: { error: 'invalid', errors: { _files: [`unknown_file:${file.id}`] } } })

const stored = (file: FileValue) => ({ row: { state: 'stored', submission_id: null }, bytes: true, file: file.id })
const gone = (file: FileValue) => ({ row: undefined, bytes: false, file: file.id })
const at = async (file: FileValue) => ({ ...(await whereIs(file)), file: file.id })

describe('a saved draft holds its files, through the routes', () => {
  let storage: Storage
  let app: FastifyInstance

  beforeAll(async () => {
    storage = createPostgresStorage(sql)
    app = await anApp(storage)
  })

  afterAll(async () => {
    await app?.close()
  })

  test('a file a saved draft names, offered two days ago, survives a pass, and the resumed draft is sent 201 with it', async () => {
    // The defect: the pass took the file a day after its offer though the draft named it, the resumed
    // draft showed the file, and sending it was refused 422 unknown_file — the file to be uploaded again.
    const { path } = await aForm(storage)
    const file = await anUpload(app, path)
    const draft = await aDraft(app, path)
    expect((await save(app, path, draft, { reference: 'A-1', evidence: [file] })).json()).toEqual({ version: 1 })

    expect(await aPass(storage)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(stored(file))

    const resumed = await resume(app, path, draft)
    expect(resumed.statusCode).toBe(200)
    expect(resumed.json()).toMatchObject({ outcome: 'resumed', data: { evidence: [file] } })
    const sent = await send(app, path, draft, { reference: 'A-1', evidence: [file] })
    expect(sent.statusCode).toBe(201)
    expect(await whereIs(file)).toEqual({ row: { state: 'claimed', submission_id: draft.draftId }, bytes: true })
  })

  test('a save naming a file a pass already took is kept, and says the file is gone; the response is refused as before', async () => {
    // A draft saved after its file went — in a release that did not hold it, or released and left a
    // day — is saved all the same, with the answers it carries. The answer names the file, so a page
    // can ask for it again now, rather than at the response's 422, which is unchanged.
    const { path } = await aForm(storage)
    const file = await anUpload(app, path)
    expect(await aPass(storage)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(gone(file))
    const draft = await aDraft(app, path)

    const saved = await save(app, path, draft, { reference: 'A-1', evidence: [file] })

    expect({ status: saved.statusCode, body: saved.json() }).toEqual({ status: 200, body: { version: 1, unknownFiles: [file.id] } })
    expect((await resume(app, path, draft)).json()).toMatchObject({ data: { evidence: [file] } })
    const sent = await send(app, path, draft, { reference: 'A-1', evidence: [file] })
    expect({ status: sent.statusCode, body: sent.json() }).toEqual(unknownFile(file))
  })

  test('a re-save without a file it held for days releases it from the save: collected a day after the release, not at the next pass', async () => {
    // Counted from the offer, a file released three days after it was uploaded went at the next pass —
    // taken out of the draft and put back a minute later, it was already gone. The hold's own stamp is
    // two days old here, so only the release's can keep the file: a save that stamped what it held and
    // not what it let go of passed while both were seconds apart.
    const { path } = await aForm(storage)
    const file = await anUpload(app, path, 3)
    const draft = await aDraft(app, path)
    await save(app, path, draft, { evidence: [file] })
    await sql`UPDATE files SET last_held_at = now() - interval '2 days' WHERE id = ${file.id}`

    expect((await save(app, path, draft, { evidence: [] })).json()).toEqual({ version: 1 })

    expect(await aPass(storage, 23)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(stored(file))
    expect(await aPass(storage, 25)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(gone(file))
  })

  test('a re-save that keeps a file writes nothing to it: its stamp and its row stay as they were', async () => {
    // Every autosave stamped every file it already held: a new version of each file's row on every save,
    // every few seconds while somebody types, for nothing. The save locks a file it keeps against a
    // take until it commits, and its hold keeps it after, so only a new hold and a release need the
    // stamp. A lock is not a write: it leaves `xmin` as it was.
    const { path } = await aForm(storage)
    const file = await anUpload(app, path, 3)
    const draft = await aDraft(app, path)
    await save(app, path, draft, { evidence: [file] })
    await sql`UPDATE files SET last_held_at = now() - interval '5 hours' WHERE id = ${file.id}`
    const [before] = await sql`SELECT xmin::text AS version, last_held_at::text AS stamp FROM files WHERE id = ${file.id}`

    expect((await save(app, path, draft, { reference: 'edited', evidence: [file] })).json()).toEqual({ version: 1 })

    const [after] = await sql`SELECT xmin::text AS version, last_held_at::text AS stamp FROM files WHERE id = ${file.id}`
    expect(after).toEqual(before)
  })

  test('a file two drafts name stays while either holds it', async () => {
    // Two drafts of one person — a second tab, a draft started twice — can name one file, and one
    // letting go of it is not the other doing so. A release that took every draft's hold on the file
    // let the collector take it from the draft still naming it.
    const { path } = await aForm(storage)
    const file = await anUpload(app, path, 3)
    const first = await aDraft(app, path)
    const second = await aDraft(app, path)
    await save(app, path, first, { evidence: [file] })
    await save(app, path, second, { evidence: [file] })

    expect((await save(app, path, first, { evidence: [] })).json()).toEqual({ version: 1 })
    await sql`UPDATE files SET last_held_at = now() - interval '2 days' WHERE id = ${file.id}`

    expect(await aPass(storage, 72)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(stored(file))
  })

  test('a file put back within the day is held again, and stays while the draft names it', async () => {
    // The day after a release is for exactly this: a respondent who removes a file and puts it back.
    // Held again, it is the draft's for as long as the draft names it, not for what is left of the day.
    const { path } = await aForm(storage)
    const file = await anUpload(app, path, 3)
    const draft = await aDraft(app, path)
    await save(app, path, draft, { evidence: [file] })
    await save(app, path, draft, { evidence: [] })

    expect((await save(app, path, draft, { evidence: [file] })).json()).toEqual({ version: 1 })
    await sql`UPDATE files SET last_held_at = now() - interval '2 days' WHERE id = ${file.id}`

    expect(await aPass(storage, 72)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(stored(file))
  })

  test('the save names every file it could not hold, which the response could not claim either', async () => {
    // A file the collector took, another form's, one another response claimed, one whose bytes never
    // came, an id no file has and one in no shape a file's id takes: the draft is saved with them, holds
    // none, and says which. Held, a file the response cannot claim would be kept a month for nothing,
    // and a page told nothing would learn it at the 422; asked as a uuid, the last would be a 500.
    const { path } = await aForm(storage)
    const elsewhere = await aForm(storage)
    const kept = await anUpload(app, path)
    const taken = await anUpload(app, path)
    await sql`UPDATE files SET state = 'collecting' WHERE id = ${taken.id}`
    const theirs = await anUpload(app, elsewhere.path)
    const claimed = await anUpload(app, path)
    expect((await send(app, path, await aDraft(app, path), { evidence: [claimed] })).statusCode).toBe(201)
    const offered = await app.inject({
      method: 'POST',
      url: `/f/${path}/files`,
      payload: { field: 'evidence', name: 'report.pdf', size: 3, contentType: 'application/pdf' },
    })
    expect(offered.statusCode).toBe(201)
    const { uploadUrl, ...unsent } = offered.json<FileValue & { uploadUrl: string }>()
    expect(uploadUrl).toBeTypeOf('string')
    const nobody = { ...kept, id: randomUUID() }
    const malformed = { ...kept, id: 'not-a-file-id' }
    const draft = await aDraft(app, path)

    const saved = await save(app, path, draft, { evidence: [kept, taken, theirs, claimed, unsent, nobody, malformed] })

    expect({ status: saved.statusCode, body: saved.json() }).toEqual({
      status: 200,
      body: { version: 1, unknownFiles: [taken.id, theirs.id, claimed.id, unsent.id, nobody.id, malformed.id] },
    })
    const holds = await sql<{ file: string }[]>`SELECT file_id::text AS file FROM draft_files WHERE draft_id = ${draft.draftId}`
    expect(holds.map((row) => row.file)).toEqual([kept.id])
  })

  test('a resume that moves the draft to a changed form keeps its expiry, and releases the file whose field went, from the move', async () => {
    // The lifetime counts from the person's last save, not from the server's rebind; and an answer whose
    // field the new version removed is set aside (0027), where no response claims its file. Through the
    // same write as a save, so a storage that renewed the expiry on every write would renew it here.
    const { formId, versionId, path } = await aForm(storage)
    const file = await anUpload(app, path, 3)
    const draft = await aDraft(app, path)
    await save(app, path, draft, { reference: 'A-1', evidence: [file] })
    await sql`UPDATE files SET last_held_at = now() - interval '2 days' WHERE id = ${file.id}`
    const expires = await expiryOf(sql, formId, draft.draftId)
    const changed: FormSchema = { ...claim, model: { fields: [{ key: 'reference', type: 'text', label: 'Reference' }] } }
    const republished = await storage.publishVersion({
      replacing: versionId,
      version: { id: randomUUID(), formId, version: 2, schema: changed, schemaHash: schemaHash(changed) },
    })
    expect(republished).toBe(true)

    expect((await resume(app, path, draft)).json()).toMatchObject({ outcome: 'resumed', version: 2, migration: { severity: 'lossy' } })

    expect(await expiryOf(sql, formId, draft.draftId)).toBe(expires)
    expect(await aPass(storage, 23)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(stored(file))
    expect(await aPass(storage, 25)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(gone(file))
  })

  test("the draft's response releases what it did not claim: that file is collected a day after the save that took hold of it", async () => {
    // A response sent with the draft's token is the draft finished. Left held, a file it left out
    // stayed until the draft expired, a month on; released and stamped afresh, its day would start
    // again at the send. Neither: it is rubbish from the save that took hold of it.
    const { path } = await aForm(storage)
    const sent = await anUpload(app, path)
    const left = await anUpload(app, path)
    const draft = await aDraft(app, path)
    expect((await save(app, path, draft, { evidence: [sent, left] })).json()).toEqual({ version: 1 })

    expect((await send(app, path, draft, { reference: 'A-1', evidence: [sent] })).statusCode).toBe(201)

    expect(await aPass(storage, 23)).toEqual({ value: undefined })
    expect(await at(left)).toEqual(stored(left))
    expect(await aPass(storage, 25)).toEqual({ value: undefined })
    expect(await at(left)).toEqual(gone(left))
    expect(await whereIs(sent)).toEqual({ row: { state: 'claimed', submission_id: draft.draftId }, bytes: true })
  })

  test('an expired draft is answered as one that is not there, the sweep deletes it, and its files are collected a day after the sweep', async () => {
    // No draft ever went. Expired, it is a 404 whether or not the sweep has reached it, and saving it
    // again is what saving a missing draft is: the answers it carries, under its key.
    const { formId, path } = await aForm(storage)
    const file = await anUpload(app, path, 40)
    const draft = await aDraft(app, path)
    await save(app, path, draft, { evidence: [file] })
    await sql`UPDATE drafts SET expires_at = now() - interval '1 minute' WHERE form_id = ${formId} AND id = ${draft.draftId}`

    expect({ status: (await resume(app, path, draft)).statusCode }).toEqual({ status: 404 })
    expect(await storage.deleteExpiredDrafts(new Date().toISOString())).toBeGreaterThanOrEqual(1)
    expect(await sql`SELECT 1 FROM drafts WHERE form_id = ${formId} AND id = ${draft.draftId}`).toHaveLength(0)
    expect((await resume(app, path, draft)).json()).toEqual({ error: 'unknown_draft' })

    expect(await aPass(storage, 23)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(stored(file))
    expect(await aPass(storage, 25)).toEqual({ value: undefined })
    expect(await at(file)).toEqual(gone(file))

    expect((await save(app, path, draft, { reference: 'again' })).statusCode).toBe(200)
    expect((await resume(app, path, draft)).json()).toMatchObject({ outcome: 'resumed', data: { reference: 'again' } })
  })

  test('a draft saved through the route expires thirty days after the save', async () => {
    // The default the documentation states, set by the save on the row the sweep reads.
    const { formId, path } = await aForm(storage)
    const draft = await aDraft(app, path)
    const before = Date.now()
    await save(app, path, draft, { reference: 'A-1' })
    const after = Date.now()

    const expires = await expiryOf(sql, formId, draft.draftId)
    expect(expires).toBeGreaterThanOrEqual(before + 30 * 24 * HOUR)
    expect(expires).toBeLessThanOrEqual(after + 30 * 24 * HOUR)
  })
})

/** A database of its own in the container, made by this release's start. */
async function aDatabase(): Promise<{ url: string; sql: postgres.Sql }> {
  const name = `from_0150_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  await sql.unsafe(`CREATE DATABASE ${name}`)
  const address = new URL(container.getConnectionUri())
  address.pathname = `/${name}`
  const url = address.toString()
  const own = postgres(url, { connection: SESSIONS_AT_READ_COMMITTED, onnotice: () => {} })
  await bootstrapSchema(own)
  return { url, sql: own }
}

describe('a database from 0.15.0, started by this release', () => {
  test('keeps the file a year-old draft names, offered two days ago, and keeps the draft for thirty days from the start', async () => {
    // Its drafts had no expiry and their files no hold. Counted from their last save, every draft a
    // month old would go at the first sweep after the upgrade; with no hold made from what they name,
    // their files would go at the first pass — the defect, on the first day of the release that fixes it.
    const old = await aDatabase()
    try {
      const storage = createPostgresStorage(old.sql)
      const app = await anApp(storage)
      try {
        // The form, the upload and the draft's key through this release's routes, none of which writes a
        // draft or a hold; then the tables taken back to 0.15.0's, and the draft written as 0.15.0 kept
        // it, last saved a year ago.
        const { formId, versionId, path } = await aForm(storage)
        const file = await anUpload(app, path, 2, old.sql)
        const draft = await aDraft(app, path)
        await asIn0150(old.sql)
        const answers = { reference: 'A-1', evidence: [file] }
        await old.sql`
          INSERT INTO drafts (id, form_id, form_version_id, data, updated_at)
          VALUES (${draft.draftId}, ${formId}, ${versionId}, ${JSON.stringify(answers)}::jsonb, now() - interval '1 year')`
        // Beside it, drafts whose answers name what no file is: an id in no shape a file's id takes,
        // and an answer where a list of files belongs. The start reads every draft, and these are
        // whatever a browser sent.
        await old.sql`
          INSERT INTO drafts (id, form_id, form_version_id, data, updated_at)
          VALUES (${randomUUID()}, ${formId}, ${versionId}, ${JSON.stringify({ evidence: [{ id: 'not-a-file-id' }] })}::jsonb, now() - interval '1 year'),
                 (${randomUUID()}, ${formId}, ${versionId}, ${JSON.stringify({ evidence: 'not a list' })}::jsonb, now() - interval '1 year')`

        const started = Date.now()
        const opened = await openDatabase(old.url)
        try {
          expect(await outcome(collectFiles(opened.storage, store, new Date(), 24))).toEqual({ value: undefined })
          expect(await whereIs(file, old.sql)).toEqual({ row: { state: 'stored', submission_id: null }, bytes: true })

          expect(await opened.storage.deleteExpiredDrafts(new Date().toISOString())).toBe(0)
          const expires = await expiryOf(old.sql, formId, draft.draftId)
          expect(expires).toBeGreaterThanOrEqual(started + 30 * 24 * HOUR - 60_000)
          expect(expires).toBeLessThanOrEqual(Date.now() + 30 * 24 * HOUR)

          expect((await resume(app, path, draft)).json()).toMatchObject({ outcome: 'resumed', data: answers })
          expect((await send(app, path, draft, answers)).statusCode).toBe(201)
          expect(await whereIs(file, old.sql)).toEqual({ row: { state: 'claimed', submission_id: draft.draftId }, bytes: true })
        } finally {
          await opened.end()
        }
      } finally {
        await app.close()
      }
    } finally {
      await old.sql.end()
    }
  })

  test('reads every draft, past its first page and across forms, and holds what each names', async () => {
    // The upgrade reads the drafts a page at a time, from where the last page ended. A reading that
    // stopped after one page, or that went on from the last id without its form — a draft's id is unique
    // only within its form — left the drafts past it holding nothing, and their files went at the first
    // pass. Here the first form's drafts fill the first page, with ids that sort after every id of the
    // second form's.
    const old = await aDatabase()
    try {
      const storage = createPostgresStorage(old.sql)
      const forms = ['00000000-0000-4000-8000-000000000001', 'ffffffff-ffff-4fff-bfff-ffffffffffff']
      const versions = [randomUUID(), randomUUID()]
      for (const [i, formId] of forms.entries()) {
        const published = await storage.publishVersion({
          form: { id: formId, path: `paged-${String(i)}`, accessSubmit: 'public', allowedOrigins: null },
          version: { id: versions[i] ?? '', formId, version: 1, schema: claim, schemaHash: schemaHash(claim) },
        })
        expect(published).toBe(true)
      }
      await asIn0150(old.sql)
      // Each draft as 0.15.0 kept it, naming a stored file of its own offered two days ago.
      const seed = (formId: string, versionId: string, prefix: string, count: number) => old.sql`
        WITH made AS (
          INSERT INTO files (id, form_id, name, size, content_type, storage_key, state, created_at)
          SELECT gen_random_uuid(), ${formId}, 'report.pdf', 3, 'application/pdf', 'seeded', 'stored', now() - interval '2 days'
          FROM generate_series(1, ${count})
          RETURNING id
        )
        INSERT INTO drafts (id, form_id, form_version_id, data, updated_at)
        SELECT ${prefix} || lpad((row_number() OVER ())::text, 4, '0'), ${formId}, ${versionId},
               jsonb_build_object('evidence', jsonb_build_array(jsonb_build_object('id', made.id))), now() - interval '1 year'
        FROM made`
      await seed(forms[0] ?? '', versions[0] ?? '', 'b-', BACKFILL_PAGE)
      await seed(forms[1] ?? '', versions[1] ?? '', 'a-', 10)

      const opened = await openDatabase(old.url)
      try {
        const held = await old.sql<{ form: string; holds: number }[]>`
          SELECT form_id::text AS form, count(*)::int AS holds FROM draft_files GROUP BY form_id ORDER BY form_id`
        expect(held.map((row) => ({ ...row }))).toEqual([
          { form: forms[0], holds: BACKFILL_PAGE },
          { form: forms[1], holds: 10 },
        ])
      } finally {
        await opened.end()
      }
    } finally {
      await old.sql.end()
    }
  })
})

describe.each(LEVELS)("a draft's save, its expiry, a pass and a claim at once, the deployment's sessions at %s", (level) => {
  const storage = (): Storage => createPostgresStorage(racing.serverAt(level))
  let app: FastifyInstance

  beforeAll(async () => {
    app = await anApp(storage())
  })

  afterAll(async () => {
    await app?.close()
  })

  /** `pending`, which must end while another request's write is still open; one that waits for it is said at once. */
  async function withoutWaiting<T>(pending: Promise<T>): Promise<T> {
    const waited = racing.waitingForALock('').then(
      () => true,
      () => false,
    )
    const first = await Promise.race([pending.then(() => 'ended' as const), waited.then((seen) => (seen ? ('waited' as const) : new Promise<never>(() => {})))])
    if (first === 'waited') throw new Error("it waited for the other request's write, which is still open")
    return pending
  }

  /** A form, a file offered two days ago and a draft of it with nothing saved yet. */
  async function aDraftAndAFile(): Promise<{ formId: string; versionId: string; path: string; file: FileValue; draft: Draft }> {
    const { formId, versionId, path } = await aForm(storage())
    const file = await anUpload(app, path)
    const draft = await aDraft(app, path)
    return { formId, versionId, path, file, draft }
  }

  describe("a save naming a file, and a collector's pass", () => {
    /** The save's write as `keepDraft` makes it, held open: the draft, the file stamped held, the hold. */
    const savedByAnother = (formId: string, versionId: string, draftId: string, file: FileValue) => async (tx: postgres.TransactionSql) => {
      await tx`
        INSERT INTO drafts (id, form_id, form_version_id, data, updated_at, expires_at)
        VALUES (${draftId}, ${formId}, ${versionId}, ${tx.json({ evidence: [file] })}, now(), now() + interval '30 days')`
      await tx`UPDATE files SET last_held_at = now() WHERE id = ${file.id} AND state = 'stored'`
      await tx`INSERT INTO draft_files (form_id, draft_id, file_id) VALUES (${formId}, ${draftId}, ${file.id})`
    }

    test('a save in flight as a pass runs keeps its file: the pass ends without waiting for it, and the draft then holds the file', async () => {
      // The save reached the row first, so the file is the draft's, and the pass does not wait to find
      // out: the collector yields to a respondent (0270). Once the save commits, its hold keeps the file
      // from every later pass.
      const { formId, versionId, file, draft } = await aDraftAndAFile()
      const ending = await racing.inFlight(savedByAnother(formId, versionId, draft.draftId, file))

      expect(await withoutWaiting(aPass(storage()))).toEqual({ value: undefined })
      expect(await at(file)).toEqual(stored(file))
      await ending('commit')

      expect(await aPass(storage(), 72)).toEqual({ value: undefined })
      expect(await at(file)).toEqual(stored(file))
    })

    test('and when the save rolls back, the next pass collects the file', async () => {
      // Leaving is not keeping: a file no draft holds and nobody claimed two days after its offer is
      // rubbish, and the pass that left it because a save was writing it leaves it to the next.
      const { formId, versionId, file, draft } = await aDraftAndAFile()
      const ending = await racing.inFlight(savedByAnother(formId, versionId, draft.draftId, file))

      expect(await withoutWaiting(aPass(storage()))).toEqual({ value: undefined })
      await ending('rollback')

      expect(await aPass(storage())).toEqual({ value: undefined })
      expect(await at(file)).toEqual(gone(file))
    })

    test("a pass's take in flight as a save names the file: the save waits for it, is kept, and says the file is gone", async () => {
      // The pass reached the row first, so the file is the collector's. The save's hold waits on the
      // take, finds the file no longer stored once it commits, and holds nothing; the draft is saved
      // with its answers, and the answer names the file. The response is refused as before.
      const { path, file, draft } = await aDraftAndAFile()
      const ending = await racing.inFlight((tx) => tx`UPDATE files SET state = 'collecting' WHERE id = ${file.id}`)

      const saved = save(app, path, draft, { reference: 'A-1', evidence: [file] })
      await racing.waitingForALock('update "files"')
      await ending('commit')

      const reply = await saved
      expect({ status: reply.statusCode, body: reply.json() }).toEqual({ status: 200, body: { version: 1, unknownFiles: [file.id] } })
      const sent = await send(app, path, draft, { reference: 'A-1', evidence: [file] })
      expect({ status: sent.statusCode, body: sent.json() }).toEqual(unknownFile(file))
    })

    test('and when the take rolls back, the save holds the file, and no later pass takes it', async () => {
      // Waiting is not refusing: a file the collector did not take is the draft's to hold.
      const { path, file, draft } = await aDraftAndAFile()
      const ending = await racing.inFlight((tx) => tx`UPDATE files SET state = 'collecting' WHERE id = ${file.id}`)

      const saved = save(app, path, draft, { reference: 'A-1', evidence: [file] })
      await racing.waitingForALock('update "files"')
      await ending('rollback')

      expect((await saved).json()).toEqual({ version: 1 })
      expect(await aPass(storage(), 72)).toEqual({ value: undefined })
      expect(await at(file)).toEqual(stored(file))
    })

    test("a re-save keeping a file, as the draft's response lets go of it and a pass runs: the pass leaves it, and the save holds it", async () => {
      // A save stamps only what it takes hold of anew or lets go of; a file it already held it reads.
      // Read without a lock, that file could be let go of by the draft's response and taken by a pass
      // between the read and the save's commit: the save answered that it held a file the collector
      // had, wrote a hold on a `collecting` file, and, once the pass had deleted the row, failed on
      // the hold's foreign key — a `500` for an autosave. Locked as it is read, the pass skips it.
      // The save is held between the two by a second file it takes hold of, which another request
      // has locked.
      const { path, file, draft } = await aDraftAndAFile()
      expect((await save(app, path, draft, { evidence: [file] })).json()).toEqual({ version: 1 })
      await sql`UPDATE files SET last_held_at = now() - interval '2 days' WHERE id = ${file.id}`
      const another = await anUpload(app, path, 0)
      const ending = await racing.inFlight((tx) => tx`SELECT 1 FROM files WHERE id = ${another.id} FOR UPDATE`)

      const saved = outcome(save(app, path, draft, { evidence: [file, another] }))
      await racing.waitingForALock('update "files"')
      expect((await send(app, path, draft, { reference: 'A-1' })).statusCode).toBe(201)
      expect(await aPass(storage())).toEqual({ value: undefined })
      await ending('commit')

      const reply = await saved
      expect('value' in reply ? { status: reply.value.statusCode, body: reply.value.json() } : reply).toEqual({ status: 200, body: { version: 1 } })
      expect(await at(file)).toEqual(stored(file))
      const holds = await sql<{ file_id: string }[]>`SELECT file_id FROM draft_files WHERE draft_id = ${draft.draftId}`
      expect(holds.map((hold) => hold.file_id).sort()).toEqual([file.id, another.id].sort())
    })
  })

  describe("a draft's expiry, and a response claiming its file", () => {
    /** A draft holding `file`, saved through its route, and past its expiry. */
    async function anExpiredDraftHolding(): Promise<{ formId: string; versionId: string; path: string; file: FileValue; draft: Draft }> {
      const made = await aDraftAndAFile()
      expect((await save(app, made.path, made.draft, { evidence: [made.file] })).json()).toEqual({ version: 1 })
      await sql`UPDATE drafts SET expires_at = now() - interval '1 minute' WHERE form_id = ${made.formId} AND id = ${made.draft.draftId}`
      return made
    }

    /** Another response's claim of `file`, as `insertSubmission` makes it: its submission, then the file. */
    const claimedByAnother = (formId: string, versionId: string, file: FileValue, submissionId: string) => async (tx: postgres.TransactionSql) => {
      await tx`
        INSERT INTO submissions (id, form_id, form_version_id, data, submitted_at)
        VALUES (${submissionId}, ${formId}, ${versionId}, ${tx.json({ evidence: [file] })}, now())`
      await tx`UPDATE files SET state = 'claimed', submission_id = ${submissionId} WHERE id = ${file.id} AND state = 'stored'`
    }

    test('a claim in flight as the sweep runs: the sweep does not wait for it, deletes the draft, and the response keeps the file', async () => {
      // Expiry never takes a file from a response. The sweep yields as the collector does: it releases the
      // files it can stamp and leaves a file a claim is writing, which the claim then has.
      const { formId, versionId, file, draft } = await anExpiredDraftHolding()
      const theirs = randomUUID()
      const ending = await racing.inFlight(claimedByAnother(formId, versionId, file, theirs))

      const swept = await withoutWaiting(outcome(storage().deleteExpiredDrafts(new Date().toISOString())))
      expect('value' in swept ? swept.value : swept).toBeGreaterThanOrEqual(1)
      expect(await sql`SELECT 1 FROM drafts WHERE form_id = ${formId} AND id = ${draft.draftId}`).toHaveLength(0)
      await ending('commit')

      expect(await whereIs(file)).toEqual({ row: { state: 'claimed', submission_id: theirs }, bytes: true })
    })

    test("and when the claim rolls back, the file's day counts from its last stamp, the sweep having left it unstamped", async () => {
      // The price of a sweep that never waits: the file the claim was writing is released without its
      // stamp, so its day counts from the save that took hold of it. Here that was two days ago, and
      // the next pass collects the file.
      const { formId, versionId, file } = await anExpiredDraftHolding()
      await sql`UPDATE files SET last_held_at = now() - interval '2 days' WHERE id = ${file.id}`
      const ending = await racing.inFlight(claimedByAnother(formId, versionId, file, randomUUID()))

      await withoutWaiting(outcome(storage().deleteExpiredDrafts(new Date().toISOString())))
      await ending('rollback')

      expect(await aPass(storage())).toEqual({ value: undefined })
      expect(await at(file)).toEqual(gone(file))
    })

    test("the sweep in flight as the draft's response claims its file: the claim waits for it, and the response is stored with the file", async () => {
      // A page still open on an expired draft can send it: the response's token is not the draft's
      // key, and needs no draft. The sweep's stamp holds the file's row; the claim waits, then finds it
      // stored and claims it.
      const { formId, path, file, draft } = await anExpiredDraftHolding()
      const ending = await racing.inFlight(async (tx) => {
        await tx`DELETE FROM draft_files WHERE form_id = ${formId} AND draft_id = ${draft.draftId}`
        await tx`DELETE FROM drafts WHERE form_id = ${formId} AND id = ${draft.draftId}`
        await tx`UPDATE files SET last_held_at = now() WHERE id = ${file.id} AND state = 'stored'`
      })

      const sent = send(app, path, draft, { evidence: [file] })
      await racing.waitingForALock('update "files"')
      await ending('commit')

      expect((await sent).statusCode).toBe(201)
      expect(await whereIs(file)).toEqual({ row: { state: 'claimed', submission_id: draft.draftId }, bytes: true })
    })

    test('and the response is stored with the file when the sweep rolls back', async () => {
      // Waiting is not refusing.
      const { formId, path, file, draft } = await anExpiredDraftHolding()
      const ending = await racing.inFlight(async (tx) => {
        await tx`DELETE FROM draft_files WHERE form_id = ${formId} AND draft_id = ${draft.draftId}`
        await tx`UPDATE files SET last_held_at = now() WHERE id = ${file.id} AND state = 'stored'`
      })

      const sent = send(app, path, draft, { evidence: [file] })
      await racing.waitingForALock('update "files"')
      await ending('rollback')

      expect((await sent).statusCode).toBe(201)
      expect((await whereIs(file)).row).toEqual({ state: 'claimed', submission_id: draft.draftId })
    })
  })
})
