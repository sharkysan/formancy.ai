import { and, desc, eq, inArray, isNull, lt, lte, max, ne, notExists, or, sql as fragment } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import type postgres from 'postgres'
import type { FormSchema } from '@formancy/spec'
import type { AuditEntry, FileRecord, InsertOutcome, Storage } from '@formancy/server-core'
import { fitsText, isUuid } from './column-values.js'
import { auditLog, auditRow, spentChallenges, deliveries, draftFiles, files, forms, formVersions, submissions, webhooks } from './db.js'
import { draftsStorage } from './postgres-drafts.js'
import { examplesStorage } from './postgres-examples.js'
import { identitiesStorage } from './postgres-identities.js'
import { refuseAPoolNotAtReadCommitted } from './isolation.js'

/** Over 65,536 rows as quick as 60,000, in far shorter statements; 1,000 took twice as long (measured 2026-12-23). */
const ROWS_DELETED_AT_ONCE = 5_000

/**
 * The Storage port over Postgres — the mirror of server-core's in-memory one.
 *
 * Every write here is argued from what PostgreSQL does at `read committed`, and is made at the
 * level the pool's connections start at, so it throws as it is made, before it connects, when
 * they do not ask for that one (0267).
 */
export function createPostgresStorage(sql: postgres.Sql, address?: string): Storage {
  refuseAPoolNotAtReadCommitted(sql, address)
  const db = drizzle(sql)

  return {
    // A form's examples, beside it: their own file, by the reason they change (0166).
    ...examplesStorage(db),
    // Who may sign in, and with what: users and API keys, their own file by theirs.
    ...identitiesStorage(db),
    // Saved drafts, the files they hold and their expiry, their own file by theirs (0271).
    ...draftsStorage(db),

    async getFormByPath(path) {
      // A path from a URL: one a text column cannot hold is no form, not a 22021 (0173).
      if (!fitsText(path)) return undefined
      const rows = await db.select().from(forms).where(eq(forms.path, path)).limit(1)
      const row = rows[0]
      if (row === undefined) return undefined
      return {
        id: row.id,
        path: row.path,
        currentVersionId: row.currentVersionId,
        accessSubmit: row.accessSubmit === 'public' ? 'public' : 'authenticated',
        allowedOrigins: row.allowedOrigins,
      }
    },

    async listForms() {
      const rows = await db.select().from(forms)
      return rows.map((row) => ({
        id: row.id,
        path: row.path,
        currentVersionId: row.currentVersionId,
        accessSubmit: row.accessSubmit === 'public' ? ('public' as const) : ('authenticated' as const),
        allowedOrigins: row.allowedOrigins,
      }))
    },

    async createForm(record) {
      await db.insert(forms).values({
        id: record.id,
        path: record.path,
        currentVersionId: record.currentVersionId,
        accessSubmit: record.accessSubmit,
        allowedOrigins: record.allowedOrigins,
      })
    },

    async updateFormAccess(formId, access, audit) {
      // ONE transaction, as a publish's: the change and the audit row built from the access it
      // replaced commit together, so a row that cannot be written takes the change with it (0279).
      // The UPDATE answers the access as it found it. PostgreSQL 17 has no `RETURNING old`, so the
      // old row is the subquery's, which locks it as the UPDATE would: another change of access in
      // flight is waited for, and at `read committed` the row it committed is the one read and
      // replaced. A SELECT before the UPDATE, or a subquery that did not lock, would answer the row
      // from before that change. `NO KEY UPDATE` is the lock the UPDATE itself takes, so a
      // submission's foreign key check on the form and this write still do not wait for each other.
      // Once the server no longer supports 17, PostgreSQL 18's `RETURNING old.*` says this alone.
      return db.transaction(async (tx) => {
        const was = tx
          .select({ id: forms.id, accessSubmit: forms.accessSubmit, allowedOrigins: forms.allowedOrigins })
          .from(forms)
          .where(eq(forms.id, formId))
          .for('no key update')
          .as('was')
        const [row] = await tx
          .update(forms)
          .set({ accessSubmit: access.accessSubmit, allowedOrigins: access.allowedOrigins })
          .from(was)
          .where(eq(forms.id, was.id))
          .returning({ accessSubmit: was.accessSubmit, allowedOrigins: was.allowedOrigins })
        if (row === undefined) return null
        const before = { accessSubmit: row.accessSubmit === 'public' ? ('public' as const) : ('authenticated' as const), allowedOrigins: row.allowedOrigins }
        if (audit !== undefined) await tx.insert(auditLog).values(auditRow(audit(before)))
        return before
      })
    },

    async setCurrentVersion(formId, versionId) {
      await db.update(forms).set({ currentVersionId: versionId }).where(eq(forms.id, formId))
    },

    async insertVersion(record) {
      await db.insert(formVersions).values({
        id: record.id,
        formId: record.formId,
        version: record.version,
        schema: record.schema,
        schemaHash: record.schemaHash,
      })
    },

    async publishVersion(publication) {
      const { form, version, audit } = publication
      // ONE transaction. Three calls left a window where the form row existed
      // with a null pointer, which is a form that answers its URL and has no
      // schema to render — present in the list, 404 when opened.
      return db.transaction(async (tx) => {
        // The form's row first, and the condition with it, so a publish that is no longer as read
        // leaves before it writes a version: a version inserted first would meet the other
        // publish's on the unique number or hash and fail there, as a 500 (0266). The answer is a
        // row count, of a conditional UPDATE or of an INSERT that does nothing on conflict, as
        // `spendChallenge`'s is.
        if (form === undefined) {
          // Moved only from the version the publisher read. The UPDATE takes the row's lock, so a
          // second publish of the form waits here for the first to commit, and PostgreSQL then
          // tests the condition again against the row the first wrote, which it no longer meets.
          // A form that is gone matches nothing too; neither writes anything.
          const replacing = publication.replacing
          const moved = await tx
            .update(forms)
            .set({ currentVersionId: version.id })
            .where(and(eq(forms.id, version.formId), replacing === null ? isNull(forms.currentVersionId) : eq(forms.currentVersionId, replacing)))
            .returning({ id: forms.id })
          if (moved.length === 0) return false
        } else {
          // Created pointing at the version about to be inserted, which no foreign key forbids:
          // the pointer has none. On the unique path, two first publishes of it both found no
          // form, and the second waits on the index for the first to commit and then finds it taken.
          const created = await tx
            .insert(forms)
            .values({
              id: form.id,
              path: form.path,
              currentVersionId: version.id,
              accessSubmit: form.accessSubmit,
              allowedOrigins: form.allowedOrigins,
            })
            .onConflictDoNothing({ target: forms.path })
            .returning({ id: forms.id })
          if (created.length === 0) return false
        }

        await tx.insert(formVersions).values({
          id: version.id,
          formId: version.formId,
          version: version.version,
          schema: version.schema,
          schemaHash: version.schemaHash,
        })

        if (audit !== undefined) await tx.insert(auditLog).values(auditRow(audit))
        return true
      })
    },

    async getVersionById(id) {
      const rows = await db.select().from(formVersions).where(eq(formVersions.id, id)).limit(1)
      const row = rows[0]
      if (row === undefined) return undefined
      return {
        id: row.id,
        formId: row.formId,
        version: row.version,
        schema: row.schema as FormSchema,
        schemaHash: row.schemaHash,
      }
    },

    async findVersionByHash(formId, schemaHash) {
      const rows = await db.select().from(formVersions).where(eq(formVersions.formId, formId))
      const row = rows.find((candidate) => candidate.schemaHash === schemaHash)
      if (row === undefined) return undefined
      return {
        id: row.id,
        formId: row.formId,
        version: row.version,
        schema: row.schema as FormSchema,
        schemaHash: row.schemaHash,
      }
    },

    async latestVersionNumber(formId) {
      const rows = await db
        .select({ latest: max(formVersions.version) })
        .from(formVersions)
        .where(eq(formVersions.formId, formId))
      return rows[0]?.latest ?? 0
    },

    async insertSubmission(record, queued, claimFileIds, audit) {
      // ONE transaction. The submission and the deliveries it triggers commit
      // together or not at all — the requirement that chose this database
      // (docs/decisions/0024-postgres-over-mongodb.md).
      try {
        return await db.transaction(async (tx): Promise<InsertOutcome> => {
          // First, and the answer to whether anything else is written. The id is the one the
          // response's token names, so a conflict on the primary key is that response sent
          // again (0169). `ON CONFLICT DO NOTHING` and look at what came back, as
          // `spendChallenge` does: a second send that arrives while the first is uncommitted
          // waits on the key, then finds it taken, at the level the connection starts at (0267).
          const stored = await tx
            .insert(submissions)
            .values({
              id: record.id,
              formId: record.formId,
              formVersionId: record.formVersionId,
              data: record.data,
              submittedAt: new Date(record.submittedAt),
            })
            .onConflictDoNothing({ target: submissions.id })
            .returning({ id: submissions.id })
          if (stored.length === 0) return { stored: false, reason: 'id_taken' }

          if (queued !== undefined && queued.length > 0) {
            await tx.insert(deliveries).values(
              queued.map((delivery) => ({
                id: delivery.id,
                webhookId: delivery.webhookId,
                submissionId: delivery.submissionId,
                eventId: delivery.eventId,
                body: delivery.body,
                attempt: delivery.attempt,
                nextAttemptAt: new Date(delivery.nextAttemptAt),
                state: delivery.state,
                lastError: delivery.lastError,
              })),
            )
          }

          // Each file once, however often the response names it: the UPDATE matches a row once.
          const named = [...new Set(claimFileIds ?? [])]
          if (named.length > 0) {
            // In the same transaction, and only from `stored`: two concurrent submissions naming
            // the same file both pass the check made outside the transaction, and so does one
            // naming a file the collector takes meanwhile (0270). This is where they lose. The
            // UPDATE that waited on the other's tests its condition again once that commits, finds
            // the file `claimed` or `collecting`, and matches nothing — an UPDATE that matched
            // nothing is not an error in SQL, so what came back has to be looked at.
            const claimed = await tx
              .update(files)
              .set({ state: 'claimed', submissionId: record.id })
              .where(and(inArray(files.id, named), eq(files.state, 'stored')))
              .returning({ id: files.id })

            if (claimed.length !== named.length) {
              const got = new Set(claimed.map((row) => row.id))
              throw new FilesTaken(named.filter((id) => !got.has(id)))
            }
          }

          // The draft it was sent from lets go of its files: its id is the submission's (0169), and
          // what the response did not claim is no longer the draft's to keep. Unstamped, so a file
          // it left out is rubbish from its last stamp, the save that took hold of it, and its day
          // does not start again at the send; and after the claim, so that this takes the files
          // before the holds, in the order a save does (0271).
          await tx.delete(draftFiles).where(and(eq(draftFiles.formId, record.formId), eq(draftFiles.draftId, record.id)))

          // Last, and inside: a submission that rolled back must leave nothing
          // behind saying it happened.
          if (audit !== undefined) await tx.insert(auditLog).values(auditRow(audit))
          return { stored: true }
        })
      } catch (error) {
        // Thrown above to roll the submission and its deliveries back, and the answer.
        if (error instanceof FilesTaken) return { stored: false, reason: 'files_taken', files: error.files }
        throw error
      }
    },

    async hasSubmission(id) {
      const found = await db.select({ id: submissions.id }).from(submissions).where(eq(submissions.id, id)).limit(1)
      return found.length === 1
    },

    async spendChallenge(challenge, expiresAtIso) {
      // `ON CONFLICT DO NOTHING` and look at what came back: the insert is the
      // claim, and the row count is the answer. Checking first and inserting
      // second would leave a window between the two.
      const claimed = await db
        .insert(spentChallenges)
        .values({ challenge, expiresAt: new Date(expiresAtIso) })
        .onConflictDoNothing()
        .returning({ challenge: spentChallenges.challenge })
      return claimed.length === 1
    },

    async forgetExpiredChallenges(beforeIso) {
      const gone = await db
        .delete(spentChallenges)
        .where(lt(spentChallenges.expiresAt, new Date(beforeIso)))
        .returning({ challenge: spentChallenges.challenge })
      return gone.length
    },

    async recordAudit(entry) {
      await db.insert(auditLog).values(auditRow(entry))
    },

    async listAudit(limit) {
      const rows = await db.select().from(auditLog).orderBy(desc(auditLog.at)).limit(limit)
      return rows.map((row) => ({
        id: row.id,
        at: row.at.toISOString(),
        action: row.action as AuditEntry['action'],
        ...(row.actorKind === null ? {} : { actorKind: row.actorKind as 'user' | 'apiKey' }),
        ...(row.actorId === null ? {} : { actorId: row.actorId }),
        ...(row.subject === null ? {} : { subject: row.subject }),
        ...(row.requestId === null ? {} : { requestId: row.requestId }),
        ...(row.detail === null ? {} : { detail: row.detail as NonNullable<AuditEntry['detail']> }),
      }))
    },

    async insertFile(record) {
      await db.insert(files).values({
        ...record,
        createdAt: new Date(record.createdAt),
        receivingUntil: record.receivingUntil === null ? null : new Date(record.receivingUntil),
      })
    },

    async getFile(id) {
      // An id from a URL or a response: one the column cannot hold is no file, not a 22P02 (0172).
      if (!isUuid(id)) return undefined
      const [row] = await db.select().from(files).where(eq(files.id, id)).limit(1)
      return row === undefined ? undefined : toFileRecord(row)
    },

    async leaseFile(id, nowIso, untilIso) {
      // One conditional UPDATE, and the row count is the answer, as in `spendChallenge`.
      // Two requests for one file both match it; the second waits on the row lock the
      // first holds, re-reads the row once that commits, finds it held and matches nothing.
      const free = or(isNull(files.receivingUntil), lte(files.receivingUntil, new Date(nowIso)))
      const leased = await db
        .update(files)
        .set({ receivingUntil: new Date(untilIso) })
        .where(and(eq(files.id, id), eq(files.state, 'offered'), free))
        .returning({ id: files.id })
      return leased.length === 1
    },

    async settleFile(id, untilIso) {
      // The state and the lease, never the submission: this is the write that used to put
      // a claimed file back to `stored`. Both conditions are in the UPDATE itself, so a
      // claim committed a moment ago is seen, not overwritten.
      const held = eq(files.receivingUntil, new Date(untilIso))
      const settled = await db
        .update(files)
        .set({ state: 'stored', receivingUntil: null })
        .where(and(eq(files.id, id), eq(files.state, 'offered'), held))
        .returning({ id: files.id })
      return settled.length === 1
    },

    async releaseFile(id, untilIso) {
      const released = await db
        .update(files)
        .set({ receivingUntil: null })
        .where(and(eq(files.id, id), eq(files.receivingUntil, new Date(untilIso))))
        .returning({ id: files.id })
      return released.length === 1
    },

    async takeAbandonedFiles(beforeIso) {
      // ONE statement that chooses the files and takes them, so that nothing comes between the
      // two (0270). A claimed file belongs to a submission and is never rubbish, however old; one
      // already `collecting` is taken again whatever its age, since a pass took it and did not
      // finish.
      //
      // SKIP LOCKED, because the collector yields to a respondent. A row a claim has written and
      // not yet committed is left, not waited for: it is claimed once that commits, or taken by the
      // next pass if it rolls back. Waiting would let a deadlock form — this locks rows in the
      // order of its plan, by age on a large table, and a claim of two files in the order of its
      // own, by id — and PostgreSQL ends one of the two: a claim ended there is a respondent's
      // `500`. A claim that comes second waits for this, finds the file no longer `stored` and
      // matches nothing, at the level the connection starts at (0267).
      //
      // Never a file a saved draft holds, and a day from the later of its offer and its last stamp,
      // when a draft took hold of it or let go of it (0271). The stamp is on the file's own row
      // because that is what PostgreSQL tests again when a save that held the file commits while
      // this waits to lock it; the hold, in another table, it reads only as this statement began. A
      // file a save is keeping is locked `FOR KEY SHARE` by it, which `FOR UPDATE` skips.
      const before = new Date(beforeIso)
      const held = db
        .select({ one: fragment`1` })
        .from(draftFiles)
        .where(eq(draftFiles.fileId, files.id))
      const abandoned = db
        .select({ id: files.id })
        .from(files)
        .where(
          and(
            ne(files.state, 'claimed'),
            or(eq(files.state, 'collecting'), and(lt(files.createdAt, before), or(isNull(files.lastHeldAt), lt(files.lastHeldAt, before)), notExists(held))),
          ),
        )
        .for('update', { skipLocked: true })
      const rows = await db.update(files).set({ state: 'collecting' }).where(inArray(files.id, abandoned)).returning()
      return rows.map(toFileRecord)
    },

    async deleteFiles(ids) {
      // Each id is a parameter, and the driver sends fewer than 65,534 in a query. A batch commits
      // alone: what a pass cut off here leaves is still `collecting`, for the next. Only a file a
      // pass took: one claimed, named here by mistake, keeps its row.
      for (let from = 0; from < ids.length; from += ROWS_DELETED_AT_ONCE) {
        await db.delete(files).where(and(inArray(files.id, ids.slice(from, from + ROWS_DELETED_AT_ONCE)), eq(files.state, 'collecting')))
      }
    },

    async webhooksForForm(formId) {
      const rows = await db.select().from(webhooks).where(eq(webhooks.formId, formId))
      return rows.map(toWebhookRecord)
    },

    async insertWebhook(record) {
      // Spelled out rather than spread: `openedAt` is an ISO string on the
      // record and a timestamp in the column, and a spread would have passed
      // the string straight through.
      await db.insert(webhooks).values({
        id: record.id,
        formId: record.formId,
        url: record.url,
        secret: record.secret,
        consecutiveFailures: record.consecutiveFailures,
        openedAt: record.openedAt === null ? null : new Date(record.openedAt),
      })
    },

    async updateWebhook(record) {
      // Health only. The url and the secret are not the worker's to change,
      // and a full row update here would let a failed delivery quietly
      // rewrite where the next one goes.
      await db
        .update(webhooks)
        .set({
          consecutiveFailures: record.consecutiveFailures,
          openedAt: record.openedAt === null ? null : new Date(record.openedAt),
        })
        .where(eq(webhooks.id, record.id))
    },

    async listWebhooks() {
      const rows = await db.select().from(webhooks)
      return rows.map(toWebhookRecord)
    },

    async deadDeliveries(limit) {
      const rows = await db.select().from(deliveries).where(eq(deliveries.state, 'dead')).orderBy(desc(deliveries.nextAttemptAt)).limit(limit)
      return rows.map(toDeliveryRecord)
    },

    async getDelivery(id) {
      if (!isUuid(id)) return undefined
      const [row] = await db.select().from(deliveries).where(eq(deliveries.id, id)).limit(1)
      return row === undefined ? undefined : toDeliveryRecord(row)
    },

    async claimDueDeliveries(nowIso, limit) {
      const rows = await db
        .select()
        .from(deliveries)
        .where(and(eq(deliveries.state, 'pending'), lte(deliveries.nextAttemptAt, new Date(nowIso))))
        .orderBy(deliveries.nextAttemptAt)
        .limit(limit)
      return rows.map(toDeliveryRecord)
    },

    async updateDelivery(record) {
      await db
        .update(deliveries)
        .set({
          attempt: record.attempt,
          nextAttemptAt: new Date(record.nextAttemptAt),
          state: record.state,
          lastError: record.lastError,
        })
        .where(eq(deliveries.id, record.id))
    },

    async listSubmissions() {
      const rows = await db.select().from(submissions)
      return rows.map(toSubmissionRecord)
    },

    async listSubmissionsByForm(formId) {
      const rows = await db.select().from(submissions).where(eq(submissions.formId, formId)).orderBy(desc(submissions.submittedAt), desc(submissions.id))
      return rows.map(toSubmissionRecord)
    },

    // A row comparison, which reads the index `submissions_by_form` from where the last page ended.
    async pageSubmissionsByForm(formId, limit, before) {
      const rows = await db
        .select()
        .from(submissions)
        .where(
          and(
            eq(submissions.formId, formId),
            before === undefined
              ? undefined
              : fragment`(${submissions.submittedAt}, ${submissions.id}) < (${before.submittedAt}::timestamptz, ${before.id}::uuid)`,
          ),
        )
        .orderBy(desc(submissions.submittedAt), desc(submissions.id))
        .limit(limit)
      return rows.map(toSubmissionRecord)
    },

    async listVersionsByForm(formId) {
      const rows = await db.select().from(formVersions).where(eq(formVersions.formId, formId)).orderBy(desc(formVersions.version))
      return rows.map((row) => ({
        id: row.id,
        formId: row.formId,
        version: row.version,
        schema: row.schema as FormSchema,
        schemaHash: row.schemaHash,
      }))
    },
  }
}

function toSubmissionRecord(row: { id: string; formId: string; formVersionId: string; data: unknown; submittedAt: Date }) {
  return {
    id: row.id,
    formId: row.formId,
    formVersionId: row.formVersionId,
    data: row.data,
    submittedAt: row.submittedAt.toISOString(),
  }
}

/** A delivery row as the port describes it. */
function toDeliveryRecord(row: typeof deliveries.$inferSelect) {
  return {
    id: row.id,
    webhookId: row.webhookId,
    submissionId: row.submissionId,
    eventId: row.eventId,
    body: row.body,
    attempt: row.attempt,
    nextAttemptAt: row.nextAttemptAt.toISOString(),
    state: row.state as 'pending' | 'delivered' | 'dead',
    lastError: row.lastError,
  }
}

/**
 * Thrown inside `insertSubmission`'s transaction when a file it names could not be claimed, and
 * caught outside it: drizzle rolls a transaction back only on a throw, and this one carries which
 * files, for the answer.
 */
class FilesTaken extends Error {
  readonly files: readonly string[]

  constructor(files: readonly string[]) {
    super('A file this submission names is no longer stored: another submission claimed it, or the collector took it.')
    this.files = files
  }
}

/** A files row as the port describes it: timestamps as ISO strings. */
function toFileRecord(row: typeof files.$inferSelect): FileRecord {
  return {
    id: row.id,
    formId: row.formId,
    name: row.name,
    size: row.size,
    contentType: row.contentType,
    storageKey: row.storageKey,
    state: row.state as FileRecord['state'],
    createdAt: row.createdAt.toISOString(),
    submissionId: row.submissionId,
    receivingUntil: row.receivingUntil === null ? null : row.receivingUntil.toISOString(),
  }
}

/** A webhook row as the port describes it, health included. */
function toWebhookRecord(row: typeof webhooks.$inferSelect) {
  return {
    id: row.id,
    formId: row.formId,
    url: row.url,
    secret: row.secret,
    consecutiveFailures: row.consecutiveFailures,
    openedAt: row.openedAt === null ? null : row.openedAt.toISOString(),
  }
}
