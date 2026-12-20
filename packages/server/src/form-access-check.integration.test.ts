import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { bootstrapSchema } from './db.js'
import { FORM_ACCESS_MIGRATION_URL, UnknownFormAccessError } from './form-access-upgrade.js'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { createPostgresStorage } from './postgres-storage.js'

/**
 * A form's access is one of the two values the server knows in every database a start has made, not
 * only in one it made new ([0044](../../../docs/decisions/0044-access-outside-the-document.md),
 * [0274](../../../docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).
 *
 * `forms.access_submit` arrived in `0.2.0`. A new database has it from the `CREATE`, with a check
 * that refuses any other value. A database first made by `0.1.0` gained it from an `ADD COLUMN IF NOT
 * EXISTS`, which carries no check, and every release from `0.2.0` through `0.15.0` left it so: a value
 * typed by hand there was kept. The server reads anything but `public` as private, so no such row opened a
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

/**
 * `forms` as every release from `0.2.0` through `0.15.0` made it new, by their `CREATE`, the same in
 * each tag: the check inline and unnamed, so named by PostgreSQL.
 */
async function formsAsMadeBy020To0150(own: postgres.Sql): Promise<void> {
  await own`
    CREATE TABLE forms (
      id uuid PRIMARY KEY,
      path text NOT NULL UNIQUE,
      current_version_id uuid,
      access_submit text NOT NULL DEFAULT 'authenticated'
        CHECK (access_submit IN ('authenticated', 'public')),
      allowed_origins text[],
      created_at timestamptz NOT NULL DEFAULT now()
    )`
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
    // holds back every read and write of `forms` on every start, while the `ADD` reads the whole table.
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

  test('a start on one holding an access it does not know is refused, naming those forms and no other, and leaves the database as it found it', async () => {
    // Refused rather than started: a start that went on would leave a value the database refuses
    // everywhere else. Named by path, so the operator need not find the rows first, and with
    // PostgreSQL's refusal as the cause. Those forms and no other: a form open to the public sits
    // among them, and a read that named every form would send the operator to correct one that is
    // fine. In the message as in `paths`, since the message is what a stopped process prints. As it
    // found it: a check left behind, unvalidated, would refuse every later write keeping that value —
    // the form's next publish — on whatever release runs next, the one before included. And no value
    // corrected: what a hand meant by `'Public'` is the operator's to say.
    const own = await aDatabase()
    try {
      await formsAsUpgradedThrough0150(own)
      const typed = randomUUID()
      await own`
        INSERT INTO forms (id, path, access_submit, allowed_origins)
        VALUES (${typed}, 'by-hand', 'Public', ${['https://clinic.example']}), (${randomUUID()}, 'opened', 'public', NULL),
               (${randomUUID()}, 'scripted', 'everyone', NULL)`

      const refused = await bootstrapSchema(own).then(
        () => undefined,
        (error: unknown) => error,
      )

      expect(refused).toBeInstanceOf(UnknownFormAccessError)
      expect(refused).toMatchObject({ paths: ['by-hand', 'scripted'], cause: { code: '23514', constraint_name: 'forms_access_submit_check' } })
      const { message } = refused as UnknownFormAccessError
      expect(message).toContain('"by-hand"')
      expect(message).toContain('"scripted"')
      expect(message).not.toContain('"opened"')
      expect(message).toContain(FORM_ACCESS_MIGRATION_URL)
      expect(await checksOnForms(own)).toEqual([])
      expect(await accessOf(own)).toEqual([
        { path: 'by-hand', access: 'Public' },
        { path: 'opened', access: 'public' },
        { path: 'scripted', access: 'everyone' },
      ])
      // A publish of the form, as a replica of the release before still running makes it, is not refused.
      await expect(own`UPDATE forms SET current_version_id = ${randomUUID()} WHERE id = ${typed}`).resolves.toBeDefined()
    } finally {
      await own.end()
    }
  })

  test('a start after the values are corrected, through the access route or by hand, makes the check', async () => {
    // The two remedies MIGRATIONS.md gives, each as the write it makes: the write `PUT /f/:path/access`
    // makes, with the form's allowlist sent again since the route sets what it is not sent to none,
    // and the `UPDATE` an operator runs. Neither must leave the start refused, nor the allowlist gone.
    const own = await aDatabase()
    try {
      await formsAsUpgradedThrough0150(own)
      const typed = randomUUID()
      await own`
        INSERT INTO forms (id, path, access_submit, allowed_origins)
        VALUES (${typed}, 'by-hand', 'Public', ${['https://clinic.example']}), (${randomUUID()}, 'scripted', 'everyone', NULL)`
      await expect(bootstrapSchema(own)).rejects.toBeInstanceOf(UnknownFormAccessError)

      await createPostgresStorage(own).updateFormAccess(typed, { accessSubmit: 'public', allowedOrigins: ['https://clinic.example'] })
      await own`UPDATE forms SET access_submit = 'authenticated' WHERE access_submit NOT IN ('authenticated', 'public')`
      await bootstrapSchema(own)

      await expectAccessChecked(own)
      expect(await own`SELECT path, access_submit AS access, allowed_origins AS origins FROM forms ORDER BY path`).toEqual([
        { path: 'by-hand', access: 'public', origins: ['https://clinic.example'] },
        { path: 'scripted', access: 'authenticated', origins: null },
      ])
    } finally {
      await own.end()
    }
  })
})

describe("a form's access, on a database made by 0.2.0 through 0.15.0", () => {
  test('keeps the check its CREATE made: a start adds none, and leaves it as it is', async () => {
    // Nearly every deployment's database. The step finds the check by the name PostgreSQL gave the
    // inline check of those releases' `CREATE`; were the name it looks for another, every such
    // database would gain a second check beside the first.
    const own = await aDatabase()
    try {
      await formsAsMadeBy020To0150(own)
      await own`INSERT INTO forms (id, path, access_submit) VALUES (${randomUUID()}, 'opened', 'public')`
      const made = await checksOnForms(own)

      await bootstrapSchema(own)

      expect(await checksOnForms(own)).toEqual(made)
      expect(made.map(asShared)).toEqual(await checksOfANewDatabase())
      expect(await accessOf(own)).toEqual([{ path: 'opened', access: 'public' }])
    } finally {
      await own.end()
    }
  })
})

describe("a form's access, on a database this release made new", () => {
  test('has the one check its CREATE made, and every start leaves it as it is', async () => {
    // The step for older databases finds the check by its name. Were a new database's named otherwise,
    // the first start would add a second check beside it; and a step that replaced the check would
    // hold back every read and write of `forms` on every start, while the `ADD` reads the whole table.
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
