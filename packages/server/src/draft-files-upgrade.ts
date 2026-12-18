import type postgres from 'postgres'
import { namedFileIds } from '@formancy/server-core'
import type { FormSchema } from '@formancy/spec'
import { isUuid } from './column-values.js'

/** How many drafts the upgrade reads at a time. Exported, so that a test can seed one page more. */
export const BACKFILL_PAGE = 500

/** A draft as the upgrade reads it: its key, the version it is bound to, and its answers. */
type DraftRow = { form_id: string; id: string; form_version_id: string; data: unknown }

/**
 * Make `draft_files` and fill it from the answers every draft already saved names, once: a database
 * from before 0271 has drafts that name files and no holds, and its first pass after the upgrade would
 * otherwise collect every one of those files a day old — the defect, on the first day of the release
 * that fixes it
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * In one transaction with the table's creation, so the table exists if and only if it is filled: a
 * start that fails half-way leaves no table, and the next start makes it again. Two replicas making
 * their first start at once do not both make it: the second waits for the first's lock on the whole
 * schema (0272), then finds the table there and its holds made.
 *
 * `session` is that start's own connection, which a `BEGIN` here holds the transaction on, as
 * postgres.js allows on a reserved connection; `sql.begin` would take another of the pool's, outside
 * the lock, and wait for ever on a pool of one.
 *
 * Its own module because it changes for its own reason — how a database from before 0271 is brought
 * to it — and runs once for a database, where the rest of the schema's start runs on every start.
 */
export async function holdDraftsFiles(session: postgres.ISql): Promise<void> {
  const [existing] = await session<{ name: string | null }[]>`SELECT to_regclass('draft_files')::text AS name`
  if (existing?.name != null) return

  await session`BEGIN`
  try {
    await makeTheTable(session)
    await holdWhatDraftsName(session)
    await keyTheTable(session)
    await session`COMMIT`
  } catch (error) {
    // Back to no table, so the next start makes it again; and the session out of its failed
    // transaction before the start lets it go. A rollback fails only on a connection that is gone,
    // and says only that: what failed the upgrade is what is thrown.
    await session`ROLLBACK`.catch(() => undefined)
    throw error
  }
}

/** The table, without its foreign keys: those come after the reading (`keyTheTable`). */
async function makeTheTable(tx: postgres.ISql): Promise<void> {
  await tx`
    CREATE TABLE draft_files (
      form_id uuid NOT NULL,
      draft_id text NOT NULL,
      file_id uuid NOT NULL,
      PRIMARY KEY (form_id, draft_id, file_id)
    )`
}

/**
 * Every draft, a page at a time in the order of its key, each page's holds written in one statement.
 * The cursor is the whole key, form and id: a draft's id is unique only within its form.
 */
async function holdWhatDraftsName(tx: postgres.ISql): Promise<void> {
  const schemas = new Map<string, FormSchema>()
  let after: DraftRow | undefined
  for (;;) {
    const page = await tx<DraftRow[]>`
      SELECT form_id, id, form_version_id, data FROM drafts
      ${after === undefined ? tx`` : tx`WHERE (form_id, id) > (${after.form_id}, ${after.id})`}
      ORDER BY form_id, id
      LIMIT ${BACKFILL_PAGE}`
    const last = page.at(-1)
    if (last === undefined) return
    await holdWhatPageNames(tx, page, schemas)
    after = last
  }
}

/**
 * What a page of drafts holds, by the rule a save holds by: the files `namedFileIds` reads in its
 * answers against the version it is bound to, each a stored file of the draft's own form. Its day is
 * not restarted: it counts from its offer once the draft holds it no longer. `schemas` keeps each
 * version read, since a form's drafts are mostly bound to one.
 */
async function holdWhatPageNames(tx: postgres.ISql, page: readonly DraftRow[], schemas: Map<string, FormSchema>): Promise<void> {
  const forms: string[] = []
  const ids: string[] = []
  const named: string[] = []
  for (const draft of page) {
    let schema = schemas.get(draft.form_version_id)
    if (schema === undefined) {
      const [version] = await tx<{ schema: FormSchema }[]>`SELECT schema FROM form_versions WHERE id = ${draft.form_version_id}`
      if (version === undefined) continue
      schema = version.schema
      schemas.set(draft.form_version_id, schema)
    }
    // An id a file's column cannot hold is no file's, as a save finds.
    for (const file of namedFileIds(schema, draft.data).filter(isUuid)) {
      forms.push(draft.form_id)
      ids.push(draft.id)
      named.push(file)
    }
  }
  if (named.length === 0) return
  await tx`
    INSERT INTO draft_files (form_id, draft_id, file_id)
    SELECT held.form_id, held.draft_id, files.id
    FROM unnest(${forms}::uuid[], ${ids}::text[], ${named}::uuid[]) AS held (form_id, draft_id, file_id)
    JOIN files ON files.id = held.file_id AND files.form_id = held.form_id AND files.state = 'stored'
    ON CONFLICT DO NOTHING`
}

/**
 * The foreign keys, `NOT VALID`, and the index the collector reads, last, so that the reading holds
 * back no write: a key made with the table would lock `files` and `drafts` against every upload, claim
 * and save for as long as the reading takes, which grows with the drafts there are. A replica of the
 * release before, collecting meanwhile, can remove a file the reading has just held; `NOT VALID`
 * leaves that hold in place, a row naming no file, which nothing reads, where checking it would refuse
 * the start.
 */
async function keyTheTable(tx: postgres.ISql): Promise<void> {
  // A file the collector removes takes its holds with it; none can be held, but a row that outlived
  // its file would refuse the collector's delete. A draft that goes, by the sweep or by an operator's
  // DELETE, takes its holds with it.
  await tx`ALTER TABLE draft_files ADD CONSTRAINT draft_files_file FOREIGN KEY (file_id) REFERENCES files (id) ON DELETE CASCADE NOT VALID`
  await tx`
    ALTER TABLE draft_files ADD CONSTRAINT draft_files_draft
      FOREIGN KEY (form_id, draft_id) REFERENCES drafts (form_id, id) ON DELETE CASCADE NOT VALID`
  // What the collector asks of every file it considers: whether a draft holds it.
  await tx`CREATE INDEX draft_files_by_file ON draft_files (file_id)`
}
