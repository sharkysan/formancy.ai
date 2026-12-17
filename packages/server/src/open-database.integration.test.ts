import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { openDatabase } from './open-database.js'

/**
 * The server's start, against a real PostgreSQL whose connections do not start at the level the
 * server asks for (0267).
 *
 * `main.ts` opens the database through `openDatabase` and nothing else, so this is the start path
 * the image runs. The parameter the server sends outranks every default a deployment can set
 * (`isolation.integration.test.ts`); what still sets the level after it, per connection, is
 * something acting on each one as it starts — a connection pooler that drops the parameter, which
 * nothing here can stand up, or a login event trigger, which PostgreSQL 17 can: a session's own
 * setting outranks one sent at connect. So a trigger stands in for whatever does it, and the
 * server must refuse to start, before it has made anything in the database.
 */
let container: StartedPostgreSqlContainer
let admin: postgres.Sql

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:17-alpine').start()
  admin = postgres(container.getConnectionUri(), { max: 1, onnotice: () => {} })
}, 180_000)

afterAll(async () => {
  await admin?.end({ timeout: 1 })
  await container?.stop()
})

/** The address of `database` on the container, as the container's own role. */
function addressOf(database: string): string {
  const address = new URL(container.getConnectionUri())
  address.pathname = `/${database}`
  return address.toString()
}

/** Whether `database` has the server's tables, asked on a connection of its own. */
async function hasSchema(database: string): Promise<boolean> {
  const own = postgres(addressOf(database), { max: 1, onnotice: () => {} })
  try {
    const [row] = await own<{ found: string | null }[]>`SELECT to_regclass('public.forms')::text AS found`
    return row?.found !== null && row?.found !== undefined
  } finally {
    await own.end({ timeout: 1 })
  }
}

describe("the server's start", () => {
  test('is refused, saying why and with nothing made, where the connections start at another level though the server asked', async () => {
    // A start without the check, or with it after the schema, would run every write at
    // `SERIALIZABLE` — two requests meeting on a row answered 500 — or change the database first.
    await admin.unsafe('CREATE DATABASE level_set_on_login')
    const inside = postgres(addressOf('level_set_on_login'), { max: 1, onnotice: () => {} })
    try {
      await inside.unsafe(`
        CREATE FUNCTION serializable_on_login() RETURNS event_trigger LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM set_config('default_transaction_isolation', 'serializable', false);
        END $$`)
      await inside.unsafe('CREATE EVENT TRIGGER serializable_on_login ON login EXECUTE FUNCTION serializable_on_login()')
    } finally {
      await inside.end({ timeout: 1 })
    }

    await expect(openDatabase(addressOf('level_set_on_login'))).rejects.toThrow(
      /connections start at serializable, not read committed, though the server asks for read committed/,
    )
    expect(await hasSchema('level_set_on_login')).toBe(false)
  })

  test('opens the database, with its schema, where they start at the level it asked for', async () => {
    // Guards the refusal above against a start refused everywhere: the same path on a database with
    // no trigger, at PostgreSQL's own default.
    await admin.unsafe('CREATE DATABASE level_as_asked')
    const opened = await openDatabase(addressOf('level_as_asked'))
    try {
      expect(await opened.storage.listForms()).toEqual([])
      expect(await hasSchema('level_as_asked')).toBe(true)
    } finally {
      await opened.end()
    }
  })
})
