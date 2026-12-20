import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { bootstrapSchema } from './db.js'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'

/**
 * A form's access is one of the two values the server knows in every database a start has made, not
 * only in one it made new ([0044](../../../docs/decisions/0044-access-outside-the-document.md),
 * [0274](../../../docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).
 *
 * `forms.access_submit` arrived in `0.2.0`. A new database has it from the `CREATE`, with a check
 * that refuses any other value. A database first made by `0.1.0` gained it from an `ADD COLUMN IF NOT
 * EXISTS`, which carries no check, and every release through `0.15.0` left it so: a value typed by
 * hand there was kept. The server reads anything but `public` as private, so no such row opened a
 * form; but the database kept what a new one refuses, and "private by default in the database" was
 * not a guarantee of that database.
 *
 * Each case takes `forms` to the shape a release left it in, by that release's own statements, read
 * from its tag, and starts this one on it.
 */
let container: StartedPostgreSqlContainer
let admin: postgres.Sql

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  admin = postgres(container.getConnectionUri(), { onnotice: () => {} })
}, 180_000)

afterAll(async () => {
  await admin?.end()
  await container?.stop()
})

/** A database of its own, empty, and a pool on it as the server opens one. */
async function aDatabase(): Promise<postgres.Sql> {
  const name = `access_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  await admin.unsafe(`CREATE DATABASE ${name}`)
  const address = new URL(container.getConnectionUri())
  address.pathname = `/${name}`
  return postgres(address.toString(), { connection: SESSIONS_AT_READ_COMMITTED, onnotice: () => {} })
}

/** `forms` as `0.1.0`'s start made it: no access, no origins. */
async function formsAsMadeBy010(own: postgres.Sql): Promise<void> {
  await own`
    CREATE TABLE forms (
      id uuid PRIMARY KEY,
      path text NOT NULL UNIQUE,
      current_version_id uuid,
      created_at timestamptz NOT NULL DEFAULT now()
    )`
}

/** And as every start from `0.2.0` through `0.15.0` left it after: both columns added, with no check. */
async function formsAsUpgradedThrough0150(own: postgres.Sql): Promise<void> {
  await formsAsMadeBy010(own)
  await own`ALTER TABLE forms ADD COLUMN IF NOT EXISTS access_submit text NOT NULL DEFAULT 'authenticated'`
  await own`ALTER TABLE forms ADD COLUMN IF NOT EXISTS allowed_origins text[]`
}

interface Check {
  oid: string
  name: string
  definition: string
  validated: boolean
}

/** The checks on `forms`, as the catalogue holds them. */
function checksOnForms(own: postgres.Sql): Promise<Check[]> {
  return own<Check[]>`
    SELECT oid::text AS oid, conname AS name, pg_get_constraintdef(oid) AS definition, convalidated AS validated
    FROM pg_constraint WHERE conrelid = 'forms'::regclass AND contype = 'c' ORDER BY conname`
}

/** A check as two databases can share it: everything but its identity in one of them. */
const asShared = ({ name, definition, validated }: Check) => ({ name, definition, validated })

/** The checks on `forms` in a database this release's start made new. */
async function checksOfANewDatabase(): Promise<ReturnType<typeof asShared>[]> {
  const fresh = await aDatabase()
  try {
    await bootstrapSchema(fresh)
    return (await checksOnForms(fresh)).map(asShared)
  } finally {
    await fresh.end()
  }
}

/** Each form's path and access, in path order. */
async function accessOf(own: postgres.Sql): Promise<{ path: string; access: string }[]> {
  return own<{ path: string; access: string }[]>`SELECT path, access_submit AS access FROM forms ORDER BY path`
}

/**
 * That `own`'s `forms` refuses an access it does not know, written either way, and by the checks a new
 * database has: asked by a write first, as the guarantee is met, then of the catalogue, so that a check
 * that refuses for another reason, or is left unvalidated, does not pass for the one a new database has.
 */
async function expectAccessChecked(own: postgres.Sql): Promise<void> {
  await expect(own`INSERT INTO forms (id, path, access_submit) VALUES (${randomUUID()}, 'typed', 'Public')`).rejects.toMatchObject({
    code: '23514',
  })
  await expect(own`UPDATE forms SET access_submit = 'everyone'`).rejects.toMatchObject({ code: '23514' })
  expect((await checksOnForms(own)).map(asShared)).toEqual(await checksOfANewDatabase())
}

describe("a form's access, on a database first made by 0.1.0", () => {
  test('upgraded through 0.15.0: the first start of this release checks it as a new database does, and keeps every value it had', async () => {
    // The defect. Every release through 0.15.0 kept `'Public'`, typed by hand, on such a database, where
    // a new one refuses it: read as private, so it opened nothing, but the database held a value that
    // means nothing, under a comment saying the database keeps the access safe.
    const own = await aDatabase()
    try {
      await formsAsUpgradedThrough0150(own)
      await own`INSERT INTO forms (id, path, access_submit) VALUES (${randomUUID()}, 'closed', 'authenticated'), (${randomUUID()}, 'opened', 'public')`
      // The shape the defect lives in: on a database with the check already, this case would pass with no fix.
      expect(await checksOnForms(own)).toEqual([])

      await bootstrapSchema(own)

      await expectAccessChecked(own)
      expect(await accessOf(own)).toEqual([
        { path: 'closed', access: 'authenticated' },
        { path: 'opened', access: 'public' },
      ])
    } finally {
      await own.end()
    }
  })

  test("still in 0.1.0's shape: its first start adds the column and checks it", async () => {
    // A database nobody started between 0.1.0 and this release gains the column from the same `ADD
    // COLUMN IF NOT EXISTS`, which carries no check: a fix reaching only databases that already had
    // the column would leave this one as every upgraded one was.
    const own = await aDatabase()
    try {
      await formsAsMadeBy010(own)
      await own`INSERT INTO forms (id, path) VALUES (${randomUUID()}, 'older')`

      await bootstrapSchema(own)

      await expectAccessChecked(own)
      expect(await accessOf(own)).toEqual([{ path: 'older', access: 'authenticated' }])
    } finally {
      await own.end()
    }
  })

  test('a second start finds the check and leaves it as it is', async () => {
    // Every restart after the upgrade. A start that adds the check whether or not it is there is
    // refused `42710` the second time, so no replica starts twice; one that drops it and adds it again
    // leaves `forms` unchecked between the two, as the triggers were (SAFETY-ANALYSIS B3).
    const own = await aDatabase()
    try {
      await formsAsUpgradedThrough0150(own)
      await bootstrapSchema(own)
      const afterTheFirst = await checksOnForms(own)

      await bootstrapSchema(own)

      expect(await checksOnForms(own)).toEqual(afterTheFirst)
      expect(afterTheFirst.map(asShared)).toEqual(await checksOfANewDatabase())
    } finally {
      await own.end()
    }
  })

  test('a start on one holding an access it does not know fails, naming the check, and starts once the value is corrected', async () => {
    // Validated by the start, not left unvalidated: a row an unvalidated check refuses is refused every
    // write to it, of any column, so its form's next publish — which writes `current_version_id` —
    // would fail instead, later and naming nothing an operator can act on. And the start does not
    // correct the value itself: what a hand meant by `'Public'` is the operator's to decide.
    const own = await aDatabase()
    try {
      await formsAsUpgradedThrough0150(own)
      const typed = randomUUID()
      await own`INSERT INTO forms (id, path, access_submit) VALUES (${typed}, 'by-hand', 'Public')`

      await expect(bootstrapSchema(own)).rejects.toMatchObject({ code: '23514', constraint_name: 'forms_access_submit_check' })

      expect(await accessOf(own)).toEqual([{ path: 'by-hand', access: 'Public' }])
      // In force meanwhile, for every write: a new value it does not know, and any write to the row that holds one.
      await expect(own`INSERT INTO forms (id, path, access_submit) VALUES (${randomUUID()}, 'another', 'anyone')`).rejects.toMatchObject({
        code: '23514',
      })
      await expect(own`UPDATE forms SET current_version_id = ${randomUUID()} WHERE id = ${typed}`).rejects.toMatchObject({ code: '23514' })

      await own`UPDATE forms SET access_submit = 'authenticated' WHERE access_submit NOT IN ('authenticated', 'public')`
      await bootstrapSchema(own)

      await expectAccessChecked(own)
    } finally {
      await own.end()
    }
  })
})

describe("a form's access, on a database this release made new", () => {
  test('has the one check its CREATE made, and every start leaves it as it is', async () => {
    // The step for older databases finds the check by its name. Were a new database's named otherwise,
    // the first start would add a second check beside it, and a step that replaced the check would
    // leave `forms` unchecked for a moment on every start.
    const own = await aDatabase()
    try {
      await bootstrapSchema(own)
      const made = await checksOnForms(own)

      await bootstrapSchema(own)

      expect(await checksOnForms(own)).toEqual(made)
      expect(made.map(({ name, validated }) => ({ name, validated }))).toEqual([{ name: 'forms_access_submit_check', validated: true }])
    } finally {
      await own.end()
    }
  })
})
