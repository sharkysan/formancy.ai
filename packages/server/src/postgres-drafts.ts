import { and, eq, inArray, notInArray, or, sql as fragment } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { Storage } from '@formancy/server-core'
import { fitsText, isUuid } from './column-values.js'
import { draftFiles, drafts, files } from './db.js'

/** How many expired drafts one statement of a sweep deletes; a sweep runs them until fewer go. */
const SWEEP_BATCH = 500

/**
 * Saved drafts over PostgreSQL: the draft, the files it holds, and its expiry
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * Its own file because it changes for its own reason — what a draft keeps and for how long — and
 * because `postgres-storage.ts` would otherwise have crossed the size budget with it.
 *
 * What each write locks, in order, is the argument: a save takes the draft's row, then the rows of
 * the files it keeps, `FOR KEY SHARE`, then those it takes hold of anew and lets go of, in one
 * statement, then the draft's holds; a response's claim takes the files' rows, then the holds of the
 * draft it was sent from. Both take files before holds, so neither can hold what the other waits
 * for, except two files taken in opposite orders — a claim's write changes `submission_id`, which a
 * unique index reads, so it waits even for a file a save only keeps. That is the cost 0270 accepted
 * for two claims, and accepted again here.
 */
export function draftsStorage(db: PostgresJsDatabase): Pick<Storage, 'keepDraft' | 'getDraft' | 'deleteExpiredDrafts'> {
  return {
    async keepDraft(record, named) {
      const at = new Date(record.updatedAt)
      // An id a file's column cannot hold is no file's, and asking would be a 22P02 (0172).
      const ids = [...new Set(named)].filter(isUuid)

      return db.transaction(async (tx) => {
        // First, and the lock two saves of one draft meet on: the later waits for the earlier, then
        // writes over it, at the level the connection starts at (0267).
        await tx
          .insert(drafts)
          .values({
            id: record.id,
            formId: record.formId,
            formVersionId: record.formVersionId,
            data: record.data,
            updatedAt: at,
            expiresAt: new Date(record.expiresAt),
          })
          .onConflictDoUpdate({
            target: [drafts.formId, drafts.id],
            set: { formVersionId: record.formVersionId, data: record.data, updatedAt: at, expiresAt: new Date(record.expiresAt) },
          })

        // Only a file of the draft's own form that is `stored` is held, as only such a file is claimed.
        const holding = tx
          .select({ fileId: draftFiles.fileId })
          .from(draftFiles)
          .where(and(eq(draftFiles.formId, record.formId), eq(draftFiles.draftId, record.id)))
        const holdable = and(eq(files.formId, record.formId), eq(files.state, 'stored'))

        // The files it held and still names: locked, and not written. Its hold keeps such a file from
        // a take only while the hold's row is there, and the draft's response deletes it without
        // waiting for this save; a pass could then take the file before this commits, and this would
        // answer that it holds a file the collector has. `FOR KEY SHARE`, the weakest lock a take's
        // `FOR UPDATE SKIP LOCKED` skips, and one that neither another draft's save of the file nor
        // its stamp waits for. Not stamped: stamped by every autosave, each would be a new version of
        // its row every few seconds, for nothing. A file a take or a claim is writing is waited for,
        // and is no longer `stored` once it commits, so it is not kept.
        const kept =
          ids.length === 0
            ? []
            : await tx
                .select({ id: files.id })
                .from(files)
                .where(and(holdable, inArray(files.id, ids), inArray(files.id, holding)))
                .for('key share')

        // The files it takes hold of anew, and those it lets go of, stamped in ONE statement: the
        // stamp is what a pass meets. A take that reaches a file after this commits tests the file's
        // own row again and finds it held a moment ago; one that reached it first is waited for, and
        // leaves the file `collecting`, which this then does not match.
        const taking = ids.length === 0 ? undefined : and(inArray(files.id, ids), notInArray(files.id, holding))
        const releasing = ids.length === 0 ? inArray(files.id, holding) : and(inArray(files.id, holding), notInArray(files.id, ids))
        const stamped = await tx
          .update(files)
          .set({ lastHeldAt: at })
          .where(and(holdable, or(taking, releasing)))
          .returning({ id: files.id })
        const holds = new Set([...kept, ...stamped].map((row) => row.id))
        const held = ids.filter((id) => holds.has(id))

        // Then the holds, made exactly the files it holds now.
        await tx
          .delete(draftFiles)
          .where(
            and(eq(draftFiles.formId, record.formId), eq(draftFiles.draftId, record.id), held.length === 0 ? undefined : notInArray(draftFiles.fileId, held)),
          )
        if (held.length > 0) {
          await tx
            .insert(draftFiles)
            .values(held.map((fileId) => ({ formId: record.formId, draftId: record.id, fileId })))
            .onConflictDoNothing()
        }
        return { held }
      })
    },

    async getDraft(formId, draftId) {
      if (!fitsText(draftId)) return undefined
      const rows = await db
        .select()
        .from(drafts)
        .where(and(eq(drafts.formId, formId), eq(drafts.id, draftId)))
        .limit(1)
      const row = rows[0]
      if (row === undefined) return undefined
      return {
        id: row.id,
        formId: row.formId,
        formVersionId: row.formVersionId,
        data: row.data,
        updatedAt: row.updatedAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
      }
    },

    async deleteExpiredDrafts(nowIso) {
      // ONE statement a batch: the drafts that expired, their holds, and the stamp on the files they
      // held, so the files are released from now and not from their offer. SKIP LOCKED twice, because
      // the sweep yields as the collector does: a draft a save is writing is left to the next sweep,
      // and a file a claim is writing is released without its stamp rather than waited for. The holds
      // go by name here, before the foreign key's cascade, so that what they held is known to stamp.
      // A string, cast where it is read: the driver drizzle is given hands a Date over unserialized.
      const now = fragment`${nowIso}::timestamptz`
      let gone = 0
      for (;;) {
        const [row] = await db.execute<{ gone: number }>(fragment`
          WITH expired AS (
            SELECT form_id, id FROM drafts
            WHERE expires_at <= ${now}
            ORDER BY expires_at
            LIMIT ${SWEEP_BATCH}
            FOR UPDATE SKIP LOCKED
          ), deleted AS (
            DELETE FROM drafts USING expired
            WHERE drafts.form_id = expired.form_id AND drafts.id = expired.id
            RETURNING drafts.form_id, drafts.id
          ), released AS (
            DELETE FROM draft_files USING deleted
            WHERE draft_files.form_id = deleted.form_id AND draft_files.draft_id = deleted.id
            RETURNING draft_files.file_id
          ), stamped AS (
            -- Run whether or not anything reads it, as every data-modifying WITH is.
            UPDATE files SET last_held_at = ${now}
            WHERE id IN (
              SELECT id FROM files
              WHERE id IN (SELECT file_id FROM released) AND state = 'stored'
              FOR UPDATE SKIP LOCKED
            )
            RETURNING id
          )
          SELECT count(*)::int AS gone FROM deleted`)
        const batch = row?.gone ?? 0
        gone += batch
        if (batch < SWEEP_BATCH) return gone
      }
    },
  }
}
