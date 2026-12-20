import { PostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { bootstrapSchema } from './db.js'
import { SESSIONS_AT_READ_COMMITTED } from './isolation.js'
import { openDatabase } from './open-database.js'
import { createPostgresStorage } from './postgres-storage.js'
import { asIn0150 } from './testing/as-in-0150.js'

/**
 * A start leaves the database's two guards in force at every moment of it: the trigger that keeps a
 * published version from changing
 * ([0025](../../../docs/decisions/0025-immutability-in-the-database.md)), and the one that keeps the
 * audit log append-only.
 *
 * Every start makes the schema again, on a database other replicas are serving requests from, and
 * each of its statements commits on its own
 * ([0272](../../../docs/decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)). So what
 * holds between two of its statements is what every other connection meets meanwhile, and a guard
 * dropped by one statement and made again by the next is absent for that moment — a write reaching a
 * version row then is not refused.
 *
 * Asked as the guards are, by a write, not by reading the catalogue or the statements: a probe on the
 * database, an event trigger, runs at the start and at the end of each of the start's statements that
 * changes the schema, and fails the statement when a published version could be changed, or an audit
 * row rewritten or deleted, at that moment. It asks about those two triggers and nothing else. Not a
 * hook in the server's code: the probe is the database's own, and the start runs as it does in
 * production.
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

/** A replica's pool on `url`, as the server opens one. */
const aPool = (url: string): postgres.Sql => postgres(url, { connection: SESSIONS_AT_READ_COMMITTED, onnotice: () => {} })

const contact: FormSchema = {
  specVersion: '2',
  id: 'contact',
  title: 'Contact',
  model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] },
}

/**
 * A database of its own, made by a start, holding a published version and the audit row its publish
 * wrote: what a restart meets, with a row of each table for the guards to refuse a write to. Its
 * address, and a connection of the test's own to it.
 */
async function aDatabaseMade(): Promise<{ url: string; own: postgres.Sql }> {
  const name = `guards_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  await admin.unsafe(`CREATE DATABASE ${name}`)
  const address = new URL(container.getConnectionUri())
  address.pathname = `/${name}`
  const url = address.toString()
  const own = aPool(url)
  await bootstrapSchema(own)
  const formId = randomUUID()
  const published = await createPostgresStorage(own).publishVersion({
    form: { id: formId, path: 'contact', accessSubmit: 'public', allowedOrigins: null },
    version: { id: randomUUID(), formId, version: 1, schema: contact, schemaHash: schemaHash(contact) },
    audit: { id: randomUUID(), at: new Date().toISOString(), action: 'form.published', subject: 'contact' },
  })
  expect(published).toBe(true)
  return { url, own }
}

/**
 * The probe, on the database `own` is connected to: at the start and at the end of every statement
 * that changes the schema there, it tries the writes the guards refuse, and fails the statement with
 * the one that was not refused. What it tries is undone either way — a refused write by the
 * subtransaction it ran in, one that went through with the statement it fails. Each moment it ran at
 * is written to `guard_probes`, so that a case can tell a probe that found every guard from one that
 * never ran.
 *
 * A row trigger fires once for each row a statement reaches, so a write that reaches none says
 * nothing about the trigger and would pass with no guard at all: the probe fails on it instead.
 */
async function probeTheGuards(own: postgres.Sql): Promise<void> {
  await own`CREATE TABLE guard_probes (moment text NOT NULL)`
  await own.unsafe(`
    CREATE FUNCTION guard_refuses(statement text) RETURNS boolean LANGUAGE plpgsql AS $$
    DECLARE
      reached integer;
    BEGIN
      EXECUTE statement;
      GET DIAGNOSTICS reached = ROW_COUNT;
      IF reached = 0 THEN
        RAISE EXCEPTION USING ERRCODE = 'no_data_found', MESSAGE = 'the probe reached no row: ' || statement;
      END IF;
      RETURN false;
    EXCEPTION WHEN raise_exception THEN
      RETURN true;
    END $$`)
  await own.unsafe(`
    CREATE FUNCTION probe_guards() RETURNS event_trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO guard_probes (moment) VALUES (TG_EVENT || ' ' || TG_TAG);
      IF NOT guard_refuses('UPDATE form_versions SET schema_hash = schema_hash') THEN
        RAISE EXCEPTION 'a published version could be changed, at % of %', TG_EVENT, TG_TAG;
      END IF;
      IF NOT guard_refuses('UPDATE audit_log SET action = action') THEN
        RAISE EXCEPTION 'an audit row could be rewritten, at % of %', TG_EVENT, TG_TAG;
      END IF;
      IF NOT guard_refuses('DELETE FROM audit_log') THEN
        RAISE EXCEPTION 'an audit row could be deleted, at % of %', TG_EVENT, TG_TAG;
      END IF;
    END $$`)
  await own`CREATE EVENT TRIGGER probe_guards_before ON ddl_command_start EXECUTE FUNCTION probe_guards()`
  await own`CREATE EVENT TRIGGER probe_guards_after ON ddl_command_end EXECUTE FUNCTION probe_guards()`
}

/** The moments the probe ran at. */
async function probedMoments(own: postgres.Sql): Promise<string[]> {
  const rows = await own<{ moment: string }[]>`SELECT moment FROM guard_probes`
  return rows.map((row) => row.moment)
}

/** That the guards refuse, asked over a connection of the test's own as an operator's console would. */
async function expectTheGuardsRefuse(own: postgres.Sql): Promise<void> {
  await expect(own`UPDATE form_versions SET schema_hash = 'tampered'`).rejects.toThrow(/immutable/)
  await expect(own`UPDATE audit_log SET action = 'auth.login'`).rejects.toThrow(/append-only/)
  await expect(own`DELETE FROM audit_log`).rejects.toThrow(/append-only/)
}

describe('a start keeps the guards in force', () => {
  test('on a database already made, at every statement of a restart, a published version and an audit row are refused a write', async () => {
    // Every restart, while other replicas serve requests. The start dropped each trigger and made it
    // again, each statement committing alone, so between the two an UPDATE of a published version, or
    // an UPDATE or DELETE of an audit row, from any connection, was not refused.
    const { url, own } = await aDatabaseMade()
    const restart = aPool(url)
    try {
      await probeTheGuards(own)

      await expect(bootstrapSchema(restart)).resolves.toBeUndefined()

      // The probe ran where the triggers are made, so it passed by finding them, not by never running.
      expect(await probedMoments(own)).toContain('ddl_command_end CREATE TRIGGER')
    } finally {
      await restart.end()
      await own.end()
    }
  })

  test('after a restart, the guards still refuse, and an audit row is still appended', async () => {
    // A start that replaces a trigger with one that refuses less — on another event, or not at all —
    // leaves every database it restarts on unguarded from then on: asked here as an operator meets
    // it, with no probe on the database. And one that refuses more refuses the audit log's own
    // appends, so every publish and every response would fail.
    const { url, own } = await aDatabaseMade()
    const restart = aPool(url)
    try {
      await bootstrapSchema(restart)

      await expectTheGuardsRefuse(own)
      await expect(own`INSERT INTO audit_log (id, at, action) VALUES (${randomUUID()}, now(), 'auth.login')`).resolves.toHaveLength(0)
    } finally {
      await restart.end()
      await own.end()
    }
  })

  test("on a database in 0.15.0's shape, through `openDatabase`: the upgrade keeps the guards in force at every statement, and they refuse after it", async () => {
    // The first start of this release after an upgrade, which makes 0271's table and widens the check
    // on `files.state` before it comes to the triggers: the probe runs through all of it.
    const { url, own } = await aDatabaseMade()
    try {
      await asIn0150(own)
      await probeTheGuards(own)

      const opened = await openDatabase(url)
      await opened.end()

      expect(await probedMoments(own)).toContain('ddl_command_end CREATE TRIGGER')
      await expectTheGuardsRefuse(own)
    } finally {
      await own.end()
    }
  })
})
