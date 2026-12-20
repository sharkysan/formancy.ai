// What the level the server's writes are made at costs them (0267). Runs against the BUILT package
// (dist/) and a real PostgreSQL in Docker: `pnpm build` first, then `pnpm bench:isolation` in
// packages/server. To compare with another way of setting the level, build the adapters of the
// commit that had it and run it again; 0267 names the commits it compared.
//
// Each write is one a request makes on a hot path: a challenge spent, a draft saved over its last
// save, a file's lease taken, an audit row. Warm: every variant runs untimed first. Each figure is
// the median of RUNS runs, each of N writes one after another, then of N sent at once on the
// server's own pool of ten, the way a busy replica sends them — N rows, so no write waits on
// another's lock. No budget, so it exits 0 whatever it measures: decision record 0267 dates what
// it printed.
import { randomUUID } from 'node:crypto'
import { cpus, totalmem } from 'node:os'
import { PostgreSqlContainer } from '@testcontainers/postgresql'
import postgres from 'postgres'
// Whole, since a commit before 0267 has no level to import by name.
import * as server from '../dist/index.mjs'

const { bootstrapSchema, createPostgresStorage, SESSIONS_AT_READ_COMMITTED } = server

const N = 200
const RUNS = 9
const WARM = 1

const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]

/** The median over RUNS runs of the time `write` took, per write, sent one after another and all at once. */
async function timed(write) {
  const after = []
  const together = []
  for (let r = 0; r < RUNS + WARM; r++) {
    let start = performance.now()
    for (let i = 0; i < N; i++) await write(i)
    const one = (performance.now() - start) / N
    start = performance.now()
    await Promise.all(Array.from({ length: N }, (_, i) => write(i)))
    const all = (performance.now() - start) / N
    if (r < WARM) continue
    after.push(one)
    together.push(all)
  }
  return { after: median(after), together: median(together) }
}

const container = await new PostgreSqlContainer('postgres:17-alpine').start()
// The server's own pool, as `main.ts` makes it: ten connections, the driver's default, each asking
// for the level as it starts. The commits before 0267 export no level, and their storage takes any
// pool, so it is asked for only where there is one to ask for.
const sql = postgres(container.getConnectionUri(), {
  onnotice: () => {},
  ...(SESSIONS_AT_READ_COMMITTED === undefined ? {} : { connection: SESSIONS_AT_READ_COMMITTED }),
})
try {
  await bootstrapSchema(sql)
  const storage = createPostgresStorage(sql)
  const [{ server_version: version }] = await sql`SHOW server_version`

  const formId = randomUUID()
  const versionId = randomUUID()
  const schema = { specVersion: '2', id: 'bench', title: 'Bench', model: { fields: [{ key: 'a', type: 'text' }] } }
  await storage.publishVersion({
    form: { id: formId, path: 'bench', accessSubmit: 'public', allowedOrigins: null },
    version: { id: versionId, formId, version: 1, schema, schemaHash: 'bench' },
  })
  const expires = new Date(Date.now() + 600_000).toISOString()
  const drafts = Array.from({ length: N }, () => randomUUID())
  const offered = Array.from({ length: N }, () => randomUUID())
  for (const id of offered) {
    await sql`INSERT INTO files (id, form_id, name, size, content_type, storage_key, state, created_at)
              VALUES (${id}, ${formId}, 'a.pdf', 1, 'application/pdf', ${id}, 'offered', now())`
  }

  const writes = {
    // Not a write: one round trip and nothing else, the unit the others are counted in.
    'SELECT 1, a round trip': () => sql`SELECT 1`,
    'spendChallenge, a new solution': () => storage.spendChallenge(randomUUID(), expires),
    // `upsertDraft` in 0267's table: since 0271 a save is a transaction that also makes the draft's holds,
    // here of no file.
    'keepDraft, over its last save': (i) =>
      storage.keepDraft(
        { id: drafts[i], formId, formVersionId: versionId, data: { a: randomUUID() }, updatedAt: new Date().toISOString(), expiresAt: expires },
        [],
      ),
    // A lease that ends as it is taken, so the next run takes it again: the conditional UPDATE that matches.
    'leaseFile, an upload taking its file': (i) => {
      const now = new Date().toISOString()
      return storage.leaseFile(offered[i], now, now)
    },
    'recordAudit, a plain insert': () => storage.recordAudit({ id: randomUUID(), at: new Date().toISOString(), action: 'form.published' }),
  }

  console.log(
    `${new Date().toISOString().slice(0, 10)}, Node ${process.version}, ${cpus()[0]?.model ?? 'an unknown CPU'} ` +
      `(${cpus().length} threads, ${Math.round(totalmem() / 2 ** 30)} GiB), PostgreSQL ${version} in Docker; ` +
      `median of ${RUNS} runs of ${N} writes, per write:`,
  )
  for (const [name, write] of Object.entries(writes)) {
    const { after, together } = await timed(write)
    console.log(`  ${name}: ${after.toFixed(3)} ms one after another, ${together.toFixed(3)} ms with ${N} sent at once`)
  }
} finally {
  await sql.end({ timeout: 1 })
  await container.stop()
}
