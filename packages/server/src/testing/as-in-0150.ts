import type postgres from 'postgres'

/**
 * A database made by this release's start, taken back to `0.15.0`'s shape in the tables 0271
 * changes: `drafts` without `expires_at`, `files` without `last_held_at` and with the check on its
 * state every release through `0.15.0` made, and no `draft_files`. The rows in them stay as they
 * were. What a replica of this release meets on its first start after an upgrade, for the cases
 * of that start alone and of two at once.
 */
export async function asIn0150(own: postgres.Sql): Promise<void> {
  await own`DROP TABLE IF EXISTS draft_files`
  await own`ALTER TABLE drafts DROP COLUMN IF EXISTS expires_at`
  await own`ALTER TABLE files DROP COLUMN IF EXISTS last_held_at`
  await own`ALTER TABLE files DROP CONSTRAINT files_state_known`
  await own`ALTER TABLE files ADD CONSTRAINT files_state_check CHECK (state IN ('offered', 'stored', 'claimed'))`
}
