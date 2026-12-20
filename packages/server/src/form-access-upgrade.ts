import type postgres from 'postgres'

/** The check on `forms.access_submit`, by the name a new database's `CREATE` gives it. */
const CHECK = 'forms_access_submit_check'

/** The section of `MIGRATIONS.md` that says what to do when a start is refused here. */
export const FORM_ACCESS_MIGRATION = "A database first made by 0.1.0 checks a form's access on start"

/**
 * A start refused because forms hold an access the check refuses, naming them by path, so that an
 * operator can correct each without first finding them. What PostgreSQL refused with is the `cause`.
 */
export class UnknownFormAccessError extends Error {
  override readonly name = 'UnknownFormAccessError'
  /** The forms whose `access_submit` is neither `authenticated` nor `public`, by path. */
  readonly paths: readonly string[]

  constructor(paths: readonly string[], cause: unknown) {
    super(
      `The check on forms.access_submit refuses a value forms hold, so the schema was not made. Forms by path: ${JSON.stringify(paths)}. ` +
        `Correct each to 'authenticated' or 'public' and start again: MIGRATIONS.md, "${FORM_ACCESS_MIGRATION}".`,
      { cause },
    )
    this.paths = paths
  }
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
 * lock the `ADD` takes, holding back every request that reads a form meanwhile; 0274 has how long
 * that was measured to take. One rather than an `ADD … NOT VALID` and a `VALIDATE` after it, so that
 * a start that meets a value the check refuses leaves the database as it found it: a check added
 * `NOT VALID` would outlive the refused start and refuse every later write that keeps that row's
 * value — its form's next publish among them — on whichever release runs next, the one before
 * included, if the operator goes back to it. The start does not correct the value either: what a hand
 * meant by it is the operator's to say. It throws `UnknownFormAccessError` instead, naming the forms.
 * Where the check is there, the step reads the catalogue and takes no lock on `forms`.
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
    const rows = await sql<{ path: string }[]>`
      SELECT path FROM forms WHERE access_submit NOT IN ('authenticated', 'public') ORDER BY path`
    throw new UnknownFormAccessError(
      rows.map((row) => row.path),
      error,
    )
  }
}
