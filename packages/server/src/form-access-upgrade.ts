import type postgres from 'postgres'
import { described } from './server-log.js'

/** The check on `forms.access_submit`, by the name a new database's `CREATE` gives it. */
const CHECK = 'forms_access_submit_check'

/** The section of `MIGRATIONS.md` that says what to do when a start is refused here, by its title. */
export const FORM_ACCESS_MIGRATION = "A database first made by 0.1.0 checks a form's access on start"

/**
 * Where an operator reads that section, since neither the package nor the image ships
 * `MIGRATIONS.md`. By an anchor the file sets above the heading rather than by the heading's own,
 * which changes when a release writes its version in place of `(Unreleased)` and would leave every
 * image built before that pointing at nothing. `form-access-upgrade.test.ts` holds the anchor to the
 * heading and the address to the package's repository.
 */
export const FORM_ACCESS_MIGRATION_URL = 'https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md#form-access-on-start'

/**
 * How many forms the message names. A database with thousands of such rows would otherwise make the
 * message, which is what a stopped process prints, thousands of paths long; `paths` holds every one.
 */
export const PATHS_NAMED = 10

/** What reading the forms after the refusal found: their paths, or what failed reading them. */
export type FormsFound = { readonly paths: readonly string[] } | { readonly unread: unknown }

/**
 * A start refused because forms hold an access the check refuses, naming them by path, so that an
 * operator can correct each without first finding them. PostgreSQL's refusal is the `cause`, whatever
 * reading the forms after it found. A host catches it and reads `paths`, `unread` and `cause`.
 */
export class UnknownFormAccessError extends Error {
  override readonly name = 'UnknownFormAccessError'
  /**
   * The forms whose `access_submit` is neither `authenticated` nor `public`, by path, every one. Empty
   * where none held one by the time they were read, changed or removed since the check refused it;
   * `undefined` where reading them failed, and `unread` is what failed.
   */
  readonly paths: readonly string[] | undefined
  /**
   * What failed reading the forms after the refusal, where that failed, as it was thrown. The message
   * names it by its code alone: a driver's words name the database's address, which the log never
   * writes either ([0168](../../../docs/decisions/0168-the-log-is-built-from-a-list-of-fields.md)).
   */
  readonly unread: unknown

  /**
   * @internal The start makes this error, not a host, and what it is given may change in any release:
   * `FormsFound` is not exported from the package.
   */
  constructor(found: FormsFound, cause: unknown) {
    super(`The check on forms.access_submit refused a value a form held, so the schema was not made. ${nextStep(found)}`, { cause })
    this.paths = 'paths' in found ? found.paths : undefined
    this.unread = 'unread' in found ? found.unread : undefined
  }
}

/** What the message tells the operator to do, by what reading the forms found. */
function nextStep(found: FormsFound): string {
  if (!('paths' in found)) {
    const { kind, code } = described(found.unread)
    return `Which forms hold one could not be read (${code ?? kind ?? 'not an Error'}); ${FORM_ACCESS_MIGRATION_URL} has the query that finds them.`
  }
  const { paths } = found
  if (paths.length === 0) {
    return `No form holds one any longer, each changed or removed since, so start again: ${FORM_ACCESS_MIGRATION_URL}`
  }
  const more = paths.length - PATHS_NAMED
  const named = `${JSON.stringify(paths.slice(0, PATHS_NAMED))}${more > 0 ? ` and ${more} more` : ''}`
  return `Forms holding one, by path: ${named}. Correct each to 'authenticated' or 'public' and start again: ${FORM_ACCESS_MIGRATION_URL}`
}

/**
 * Whether `error` is PostgreSQL refusing to add the check for a row that holds a value it refuses:
 * `check_violation` on this check and no other. Read by its fields, as the driver sets them, rather
 * than by the driver's class, so that a test can stand in for it.
 */
const refusedByTheCheck = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === '23514' && 'constraint_name' in error && error.constraint_name === CHECK

/**
 * Give a database first made by `0.1.0` the check on `forms.access_submit` that a new database's
 * `CREATE` makes, by the name it has there, so that both end alike
 * ([0274](../../../docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).
 * Such a database has the column from the `ADD COLUMN IF NOT EXISTS` in `makeSchema`, which carries no
 * check, and every release from `0.2.0` through `0.15.0` left it so: a value written there by hand was
 * kept, and read as private, where a new database refuses it.
 *
 * One statement, which adds the check and reads every row to validate it under the `ACCESS EXCLUSIVE`
 * lock the `ADD` takes, holding back every read and every write of `forms` meanwhile — every request
 * that opens, submits to or publishes a form; 0274 has how long that was measured to take. One rather
 * than an `ADD … NOT VALID` and a `VALIDATE` after it, so that a start that meets a value the check
 * refuses leaves the database as it found it: a check added `NOT VALID` would outlive the refused start
 * and refuse every later write that keeps that row's value — its form's next publish among them — on
 * whichever release runs next, the one before included, if the operator goes back to it. The start does
 * not correct the value either: what a hand meant by it is the operator's to say. It throws
 * `UnknownFormAccessError` instead, naming the forms, read after the refusal, once the `ADD`'s lock is
 * gone. Where the check is there, the step reads the catalogue and takes no lock on `forms`.
 *
 * Unlike `widenFileStates`, it catches no `duplicate_object`. That catch was written for two starts at
 * once, and since 0272 they take turns: this runs only under `bootstrapSchema`'s lock, so a second
 * start finds the check made and adds none.
 *
 * Its own module because it changes for its own reason — how a database from `0.1.0` is given the
 * check, and what a start refused by it says — as `draft-files-upgrade.ts` does for 0271.
 */
export async function constrainFormAccess(sql: postgres.ISql): Promise<void> {
  try {
    await sql`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'forms'::regclass AND conname = 'forms_access_submit_check') THEN
          ALTER TABLE forms ADD CONSTRAINT forms_access_submit_check CHECK (access_submit IN ('authenticated', 'public'));
        END IF;
      END
      $$`
  } catch (error) {
    if (!refusedByTheCheck(error)) throw error
    throw new UnknownFormAccessError(await formsHoldingOne(sql), error)
  }
}

/**
 * The forms holding an access the check refuses, by path; or, where reading them fails as well, what
 * failed. Whatever that is, it is not what refused the start: caught whole so that the refusal stays
 * the error's `cause`, rather than a lost connection's taking its place and the start reading as
 * though only the connection had failed.
 */
async function formsHoldingOne(sql: postgres.ISql): Promise<FormsFound> {
  try {
    const rows = await sql<{ path: string }[]>`
      SELECT path FROM forms WHERE access_submit NOT IN ('authenticated', 'public') ORDER BY path`
    return { paths: rows.map((row) => row.path) }
  } catch (unread) {
    return { unread }
  }
}
