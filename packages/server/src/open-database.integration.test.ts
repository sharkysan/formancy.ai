import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { openDatabase } from './open-database.js'

/**
 * The server's start, against a real PostgreSQL whose connections do not start at the level the
 * server asks for (0267).
 *
 * `openDatabase` is the start; the last case runs `main.ts` itself on the same kind of database, so
 * that a `main.ts` opening it some other way fails here too. The parameter the server sends outranks
 * every default a deployment can set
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

/** Makes `database`, with a login trigger setting each connection's level to `SERIALIZABLE`. */
async function createSettingSerializableOnLogin(database: string): Promise<void> {
  await admin.unsafe(`CREATE DATABASE ${database}`)
  const inside = postgres(addressOf(database), { max: 1, onnotice: () => {} })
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
}

const REFUSED = /connections start at serializable, not read committed, though the server asks for read committed/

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
    await createSettingSerializableOnLogin('level_set_on_login')

    const refusal = await openDatabase(addressOf('level_set_on_login')).then(
      () => undefined,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    )

    expect(refusal).toMatch(REFUSED)
    // And what to do about it, which holds whatever a pooler does: a refusal naming only a cause
    // left an operator configuring a pooler nobody has shown passes the parameter on.
    expect(refusal).toContain("Keep the database's or the role's default at read committed")
    expect(refusal).toContain('take away a login trigger that sets the level')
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

  test("says what the database says in the log it is given, by the server's rule", async () => {
    // A host composing `createApp` gives the start the same log settings as the app; dropped, the
    // database's notices, and the counter's word that it stopped answering, would go nowhere. A
    // second start on a database with its tables draws a notice for each one that exists.
    await admin.unsafe('CREATE DATABASE level_logged')
    const first = await openDatabase(addressOf('level_logged'))
    await first.end()
    const lines: string[] = []
    const again = await openDatabase(addressOf('level_logged'), { log: { sink: { write: (line) => lines.push(line) }, level: 'debug' } })
    await again.end()

    expect(lines.map((line) => JSON.parse(line) as unknown)).toContainEqual({
      time: expect.any(String),
      level: 'debug',
      event: 'database.notice',
      code: '42P07',
    })
  })
})

describe("the server's own start, `main.ts`", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('goes through the same start, and is refused there with nothing made', async () => {
    // Nothing else holds `main.ts` to `openDatabase`: one that went back to its own pool, storage
    // and schema would pass every test of `openDatabase` and start the image at `SERIALIZABLE`.
    // Imported rather than spawned from `dist`, which runs the source as it is now rather than as
    // it was last built; it stops at the refusal, before it listens or starts any work.
    await createSettingSerializableOnLogin('main_on_login')
    vi.stubEnv('DATABASE_URL', addressOf('main_on_login'))
    vi.stubEnv('FORMANCY_AUTH_SECRET', '0123456789012345678901234567890123')
    vi.stubEnv('FORMANCY_LOG_LEVEL', 'off')
    // Were it to start, on a port of its own and not where anything else can reach it.
    vi.stubEnv('PORT', '0')
    vi.stubEnv('HOST', '127.0.0.1')

    await expect(import('./main.js')).rejects.toThrow(REFUSED)
    expect(await hasSchema('main_on_login')).toBe(false)
  })
})
