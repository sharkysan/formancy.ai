import { jsonb, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import type postgres from 'postgres'
import { DRAFT_LIFETIME_DAYS, namedFileIds } from '@formancy/server-core'
import type { AuditEntry } from '@formancy/server-core'
import type { FormSchema } from '@formancy/spec'

/**
 * The thin slice's tables. Three rules from the design spec are enforced HERE,
 * in the database, because application code can be bypassed and these must not
 * be:
 *
 *  - published versions are immutable (a trigger refuses UPDATE),
 *  - a submission binds to its exact version by real foreign key,
 *  - that key is ON DELETE RESTRICT, so orphaning a submission from the schema
 *    that produced it is structurally impossible.
 */
export const forms = pgTable('forms', {
  id: uuid('id').primaryKey(),
  path: text('path').notNull().unique(),
  currentVersionId: uuid('current_version_id'),
  // Defaults to the safe value in the DATABASE as well as in the code, so a
  // row inserted by a migration or a fixture is private unless it says
  // otherwise. A default of 'public' one refactor away from being forgotten is
  // how a private form becomes a public one.
  accessSubmit: text('access_submit').notNull().default('authenticated'),
  // NULL means no allowlist is in force. An empty array means nothing is
  // allowed — a different thing, and the reason this is nullable.
  allowedOrigins: text('allowed_origins').array(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const formVersions = pgTable('form_versions', {
  id: uuid('id').primaryKey(),
  formId: uuid('form_id')
    .notNull()
    .references(() => forms.id),
  version: integer('version').notNull(),
  schema: jsonb('schema').notNull(),
  schemaHash: text('schema_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
})

export const apiKeys = pgTable('api_keys', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  prefix: text('prefix').notNull(),
  secretHash: text('secret_hash').notNull(),
  role: text('role').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
})

export const drafts = pgTable('drafts', {
  id: text('id').notNull(),
  formId: uuid('form_id')
    .notNull()
    .references(() => forms.id),
  formVersionId: uuid('form_version_id')
    .notNull()
    .references(() => formVersions.id),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

/**
 * The files each saved draft holds (0271): one row per draft and file, replaced by each save. A
 * table rather than a reading of the drafts' answers, so that what a draft holds is decided once, by
 * the save, under the lock that decides it against the collector — and a draft's release is exact.
 */
export const draftFiles = pgTable('draft_files', {
  formId: uuid('form_id').notNull(),
  draftId: text('draft_id').notNull(),
  fileId: uuid('file_id').notNull(),
})

export const webhooks = pgTable('webhooks', {
  id: uuid('id').primaryKey(),
  formId: uuid('form_id')
    .notNull()
    .references(() => forms.id),
  url: text('url').notNull(),
  secret: text('secret').notNull(),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0),
  openedAt: timestamp('opened_at', { withTimezone: true }),
})

/**
 * The outbox. A row here and the submission that caused it are written by the
 * same transaction, which is what makes "accepted" and "will be delivered" one
 * decision rather than two.
 */
export const deliveries = pgTable('deliveries', {
  id: uuid('id').primaryKey(),
  webhookId: uuid('webhook_id').notNull(),
  submissionId: uuid('submission_id').notNull(),
  eventId: uuid('event_id').notNull(),
  body: text('body').notNull(),
  attempt: integer('attempt').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull(),
  state: text('state').notNull().default('pending'),
  lastError: text('last_error'),
})

export const spentChallenges = pgTable('spent_challenges', {
  challenge: text('challenge').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  action: text('action').notNull(),
  actorKind: text('actor_kind'),
  actorId: text('actor_id'),
  subject: text('subject'),
  requestId: text('request_id'),
  detail: jsonb('detail'),
})

/**
 * A form's examples and the sample they start from, one row per form, beside it and never in
 * a version (0166). The examples change while the form does not, and a version cannot.
 */
export const formExamples = pgTable('form_examples', {
  formId: uuid('form_id')
    .primaryKey()
    .references(() => forms.id),
  scenarios: jsonb('scenarios').notNull(),
  sample: jsonb('sample'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
})

/**
 * An audit entry as the table holds it.
 *
 * Absent and null are the same thing here, and the conversion is in one place, beside the
 * table, so the storage's call sites — a publish, a submission, a form's examples — cannot
 * disagree about which they write.
 */
export function auditRow(entry: AuditEntry): typeof auditLog.$inferInsert {
  return {
    id: entry.id,
    at: new Date(entry.at),
    action: entry.action,
    actorKind: entry.actorKind ?? null,
    actorId: entry.actorId ?? null,
    subject: entry.subject ?? null,
    requestId: entry.requestId ?? null,
    detail: entry.detail ?? null,
  }
}

export const files = pgTable('files', {
  id: uuid('id').primaryKey(),
  formId: uuid('form_id').notNull(),
  name: text('name').notNull(),
  size: integer('size').notNull(),
  contentType: text('content_type').notNull(),
  storageKey: text('storage_key').notNull(),
  state: text('state').notNull().default('offered'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  submissionId: uuid('submission_id'),
  receivingUntil: timestamp('receiving_until', { withTimezone: true }),
  // When a draft last held or released the file, from which the collector counts its day as well as
  // from its offer (0271). Written by the save, so that a pass and a save meet on the file's row.
  lastHeldAt: timestamp('last_held_at', { withTimezone: true }),
})

export const submissions = pgTable('submissions', {
  id: uuid('id').primaryKey(),
  formId: uuid('form_id')
    .notNull()
    .references(() => forms.id),
  formVersionId: uuid('form_version_id')
    .notNull()
    .references(() => formVersions.id, { onDelete: 'restrict' }),
  data: jsonb('data').notNull(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull(),
})

/**
 * Whether `id` can be compared with a `uuid` column: the hyphenated form every id this server
 * mints has. PostgreSQL refuses anything it cannot read as a uuid with an error, `22P02`, where
 * a `text` column — or the in-memory storage — finds no row; so a lookup by an id from a URL
 * that is not one answers no row without asking (0172). A spelling PostgreSQL would also read,
 * braced or without hyphens, names no row either: no id was handed out in one.
 */
export function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
}

/**
 * Whether `value` can be compared with a `text` column: PostgreSQL holds no NUL character in
 * text and refuses one with an error, `22021`, where the in-memory storage finds no row. So a
 * lookup by a value with one — a form's path from a URL, an API key's prefix from a header —
 * answers no row without asking, as `isUuid` does for its column (0173). No row was ever
 * written with one, since no write of one ever succeeded.
 */
export function fitsText(value: string): boolean {
  return !value.includes('\u0000')
}

/**
 * A database from before `collecting` (0270) has the check every release through 0.15.0 made on
 * `files.state`: three states, under the name PostgreSQL gives a column's check. Replaced here,
 * once, so that it gains the state on start. NOT VALID, so the replacement reads no row under the
 * lock it takes, which holds back every upload and every claim meanwhile — every row there already
 * satisfies the narrower check it replaces.
 *
 * Two replicas making their first start at once both find the check missing; the second waits for
 * the first's lock and then finds the check it was about to add already there. That is the work
 * done, not a failure: `duplicate_object` is caught, and the start goes on rather than being
 * refused once.
 */
export async function widenFileStates(sql: postgres.Sql): Promise<void> {
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'files'::regclass AND conname = 'files_state_known') THEN
        ALTER TABLE files DROP CONSTRAINT IF EXISTS files_state_check;
        ALTER TABLE files ADD CONSTRAINT files_state_known
          CHECK (state IN ('offered', 'stored', 'claimed', 'collecting')) NOT VALID;
      END IF;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END
    $$`
}

/**
 * Any number nothing else in the database takes an advisory lock by: the first start of 0271 holds it
 * while it makes `draft_files` and fills it. Exported for the test of two first starts at once.
 */
export const DRAFTS_FILES_UPGRADE_LOCK = 2_710_271

/** How many drafts the upgrade reads at a time. */
const BACKFILL_PAGE = 500

/**
 * Make `draft_files` and fill it from the answers every draft already saved names, once: a database
 * from before 0271 has drafts that name files and no holds, and its first pass after the upgrade would
 * otherwise collect every one of those files a day old — the defect, on the first day of the release
 * that fixes it. Read by `namedFileIds`, the walk a save and a response read answers by, against the
 * version each draft is bound to. Only a stored file of the draft's own form is held, as a save holds;
 * its day is not restarted, and counts from its offer once the draft holds it no longer.
 *
 * In one transaction with the table's creation, so the table exists if and only if it is filled: a
 * start that fails half-way leaves no table, and the next start makes it again. Two replicas making
 * their first start at once both find no table; the second waits on the advisory lock for the first,
 * then finds the table there and its holds made.
 *
 * The foreign keys come last, `NOT VALID`, so that the reading holds back no write: a key made with
 * the table would lock `files` and `drafts` against every upload, claim and save for as long as the
 * reading takes, which grows with the drafts there are. A replica of the release before, collecting
 * meanwhile, can remove a file the reading has just held; `NOT VALID` leaves that hold in place, a
 * row naming no file, which nothing reads, where checking it would refuse the start.
 */
export async function holdDraftsFiles(sql: postgres.Sql): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(${DRAFTS_FILES_UPGRADE_LOCK}::bigint)`
    const [existing] = await tx<{ name: string | null }[]>`SELECT to_regclass('draft_files')::text AS name`
    if (existing?.name != null) return

    await tx`
      CREATE TABLE draft_files (
        form_id uuid NOT NULL,
        draft_id text NOT NULL,
        file_id uuid NOT NULL,
        PRIMARY KEY (form_id, draft_id, file_id)
      )`

    const schemas = new Map<string, FormSchema>()
    let after: { form_id: string; id: string } | undefined
    for (;;) {
      const page = await tx<{ form_id: string; id: string; form_version_id: string; data: unknown }[]>`
        SELECT form_id, id, form_version_id, data FROM drafts
        ${after === undefined ? tx`` : tx`WHERE (form_id, id) > (${after.form_id}, ${after.id})`}
        ORDER BY form_id, id
        LIMIT ${BACKFILL_PAGE}`
      const last = page.at(-1)
      if (last === undefined) break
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
      if (named.length > 0) {
        await tx`
          INSERT INTO draft_files (form_id, draft_id, file_id)
          SELECT held.form_id, held.draft_id, files.id
          FROM unnest(${forms}::uuid[], ${ids}::text[], ${named}::uuid[]) AS held (form_id, draft_id, file_id)
          JOIN files ON files.id = held.file_id AND files.form_id = held.form_id AND files.state = 'stored'
          ON CONFLICT DO NOTHING`
      }
      after = last
    }

    // A file the collector removes takes its holds with it; none can be held, but a row that outlived
    // its file would refuse the collector's delete. A draft that goes, by the sweep or by an
    // operator's DELETE, takes its holds with it.
    await tx`ALTER TABLE draft_files ADD CONSTRAINT draft_files_file FOREIGN KEY (file_id) REFERENCES files (id) ON DELETE CASCADE NOT VALID`
    await tx`
      ALTER TABLE draft_files ADD CONSTRAINT draft_files_draft
        FOREIGN KEY (form_id, draft_id) REFERENCES drafts (form_id, id) ON DELETE CASCADE NOT VALID`
    // What the collector asks of every file it considers: whether a draft holds it.
    await tx`CREATE INDEX draft_files_by_file ON draft_files (file_id)`
  })
}

/**
 * Bootstrap DDL for the thin slice — drizzle-kit migrations arrive with the
 * lifecycle work; a self-hosted skeleton that creates its own tables on first
 * start is worth more right now than a migration pipeline.
 */
export async function bootstrapSchema(sql: postgres.Sql): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS forms (
      id uuid PRIMARY KEY,
      path text NOT NULL UNIQUE,
      current_version_id uuid,
      -- Private by default in the DATABASE, not only in the code, so a row
      -- inserted by a migration or a fixture is not accidentally open.
      access_submit text NOT NULL DEFAULT 'authenticated'
        CHECK (access_submit IN ('authenticated', 'public')),
      -- NULL: no allowlist in force. Empty array: nothing allowed. Different
      -- things, which is why this is nullable rather than defaulting to '{}'.
      allowed_origins text[],
      created_at timestamptz NOT NULL DEFAULT now()
    )`
  // Existing databases predate the two columns above. Adding them here rather
  // than in a separate migration keeps bootstrap idempotent for both a fresh
  // database and one created before access control existed.
  await sql`
    ALTER TABLE forms
      ADD COLUMN IF NOT EXISTS access_submit text NOT NULL DEFAULT 'authenticated'`
  await sql`ALTER TABLE forms ADD COLUMN IF NOT EXISTS allowed_origins text[]`
  await sql`
    CREATE TABLE IF NOT EXISTS form_versions (
      id uuid PRIMARY KEY,
      form_id uuid NOT NULL REFERENCES forms(id),
      version integer NOT NULL,
      schema jsonb NOT NULL,
      schema_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (form_id, version),
      UNIQUE (form_id, schema_hash)
    )`
  await sql`
    CREATE TABLE IF NOT EXISTS submissions (
      id uuid PRIMARY KEY,
      form_id uuid NOT NULL REFERENCES forms(id),
      form_version_id uuid NOT NULL REFERENCES form_versions(id) ON DELETE RESTRICT,
      data jsonb NOT NULL,
      submitted_at timestamptz NOT NULL
    )`
  // A form's submissions in the order they are listed and paged, so a page is read from where the
  // last one ended rather than by counting the rows before it (0222).
  await sql`CREATE INDEX IF NOT EXISTS submissions_by_form ON submissions (form_id, submitted_at DESC, id DESC)`
  await sql`
    CREATE TABLE IF NOT EXISTS webhooks (
      id uuid PRIMARY KEY,
      form_id uuid NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
      url text NOT NULL,
      secret text NOT NULL
    )`
  await sql`
    ALTER TABLE webhooks
      ADD COLUMN IF NOT EXISTS consecutive_failures integer NOT NULL DEFAULT 0,
      -- When the breaker opened, null while the destination is answering. On
      -- the row rather than in the worker's memory: memory does not survive a
      -- restart, and a self-hoster with no operations team needs a failing
      -- webhook to be visible on a screen rather than in a log nobody tails.
      ADD COLUMN IF NOT EXISTS opened_at timestamptz`
  await sql`
    CREATE TABLE IF NOT EXISTS deliveries (
      id uuid PRIMARY KEY,
      webhook_id uuid NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
      -- RESTRICT, not CASCADE: a delivery is the record that something was
      -- sent about this submission, and deleting the submission must not
      -- quietly erase it.
      submission_id uuid NOT NULL REFERENCES submissions(id) ON DELETE RESTRICT,
      event_id uuid NOT NULL,
      body text NOT NULL,
      attempt integer NOT NULL DEFAULT 0,
      next_attempt_at timestamptz NOT NULL,
      state text NOT NULL DEFAULT 'pending'
        CHECK (state IN ('pending', 'delivered', 'dead')),
      last_error text
    )`
  await sql`
    CREATE INDEX IF NOT EXISTS deliveries_due
      ON deliveries (next_attempt_at) WHERE state = 'pending'`
  await sql`
    CREATE TABLE IF NOT EXISTS files (
      id uuid PRIMARY KEY,
      form_id uuid NOT NULL REFERENCES forms(id) ON DELETE RESTRICT,
      -- What the reader called it. Display only: the storage key is minted by
      -- the server, because a key built from a submitted filename is a path
      -- traversal waiting for somebody to try it.
      name text NOT NULL,
      size integer NOT NULL,
      content_type text NOT NULL,
      storage_key text NOT NULL,
      -- 'collecting': taken by the collector, so that no submission can claim
      -- it while its bytes are removed (0270).
      state text NOT NULL DEFAULT 'offered'
        CONSTRAINT files_state_known CHECK (state IN ('offered', 'stored', 'claimed', 'collecting')),
      created_at timestamptz NOT NULL,
      -- RESTRICT for the same reason a delivery uses it: the row is the record
      -- that something was attached, and deleting the submission must not
      -- quietly erase what it carried.
      submission_id uuid REFERENCES submissions(id) ON DELETE RESTRICT,
      -- One file, one submission. Enforced here rather than in application
      -- code, because two concurrent submissions claiming the same file is
      -- exactly the race application code loses — and the loser would be a
      -- submission referencing bytes another submission owns.
      CONSTRAINT files_one_submission UNIQUE (id, submission_id)
    )`
  // One request receives a file's bytes at a time (0153): until this instant, or nobody
  // while it is null. A lease rather than a state of its own, so a request that died
  // holding it holds it only until it runs out. Added here rather than
  // in the CREATE so a database from before it gains the column on start.
  await sql`ALTER TABLE files ADD COLUMN IF NOT EXISTS receiving_until timestamptz`
  await widenFileStates(sql)
  await sql`
    CREATE INDEX IF NOT EXISTS files_abandoned
      ON files (created_at) WHERE state <> 'claimed'`
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id uuid PRIMARY KEY,
      email text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      role text NOT NULL,
      created_at timestamptz NOT NULL
    )`
  await sql`
    CREATE TABLE IF NOT EXISTS api_keys (
      id uuid PRIMARY KEY,
      name text NOT NULL,
      prefix text NOT NULL,
      secret_hash text NOT NULL,
      role text NOT NULL,
      created_at timestamptz NOT NULL,
      revoked_at timestamptz
    )`
  await sql`CREATE INDEX IF NOT EXISTS api_keys_prefix ON api_keys (prefix)`
  await sql`
    CREATE TABLE IF NOT EXISTS spent_challenges (
      -- The primary key IS the mechanism. Two requests arriving with one
      -- solution both pass every stateless check — the signature is ours
      -- and the hash is right — and only the database can decide which of
      -- them spends it. A read-then-write would race exactly where somebody
      -- is looking.
      challenge text PRIMARY KEY,
      expires_at timestamptz NOT NULL
    )`
  await sql`CREATE INDEX IF NOT EXISTS spent_challenges_expiry ON spent_challenges (expires_at)`
  // Every rate limit's count, shared by every replica (0170): one row per route and client,
  // written by every limited request. UNLOGGED, because a count is worth less than the
  // write-ahead log entry: a crash empties the table, which costs one window of budget, and
  // nothing waits for the log to reach the disk or a standby. No index on `resets_at`: the
  // sweep reads the table once in ten minutes, and every write would keep the index.
  await sql`
    CREATE UNLOGGED TABLE IF NOT EXISTS rate_limit_counters (
      key text PRIMARY KEY,
      hits integer NOT NULL,
      resets_at timestamptz NOT NULL
    )`

  await sql`
    CREATE TABLE IF NOT EXISTS audit_log (
      id uuid PRIMARY KEY,
      at timestamptz NOT NULL,
      action text NOT NULL,
      -- Null for an anonymous public submission, which is an answer rather
      -- than a gap: the form was open and nobody was signed in.
      actor_kind text CHECK (actor_kind IN ('user', 'apiKey')),
      actor_id text,
      subject text,
      request_id text,
      -- Identifiers and counts. NEVER a submission's answers: an audit log is
      -- read by more people and kept longer than the data it describes, so
      -- data inside it is a second copy of the thing being protected.
      detail jsonb
    )`
  // Reading the log is the common query and it is always "recently, and
  // usually about one thing".
  await sql`CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log (at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS audit_log_subject ON audit_log (subject, at DESC)`

  await sql`
    CREATE TABLE IF NOT EXISTS drafts (
      id text NOT NULL,
      form_id uuid NOT NULL REFERENCES forms(id),
      form_version_id uuid NOT NULL REFERENCES form_versions(id),
      data jsonb NOT NULL,
      updated_at timestamptz NOT NULL,
      PRIMARY KEY (form_id, id)
    )`
  // When a draft stops being kept (0271), set by each save. A database from before it gains the
  // column on start with the default as its value for every draft it has: `now()` is read once, by
  // the ALTER, so a draft saved a year ago is kept a lifetime from the upgrade rather than swept at
  // the first sweep after it. The default stays, for a replica of the release before still saving
  // drafts during a rolling upgrade; this release always writes the column.
  await sql.unsafe(
    `ALTER TABLE drafts ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + make_interval(days => ${String(DRAFT_LIFETIME_DAYS)}))`,
  )
  await sql`CREATE INDEX IF NOT EXISTS drafts_expiry ON drafts (expires_at)`
  await sql`ALTER TABLE files ADD COLUMN IF NOT EXISTS last_held_at timestamptz`
  await holdDraftsFiles(sql)
  // A form's examples, beside it (0166). Added on start like every table here, so a
  // database from before them gains the table and has none kept: every form starts with
  // no examples, which is what it had. The primary key is the form, so there is one list
  // per form and a write replaces it; the foreign key refuses a list for no form.
  await sql`
    CREATE TABLE IF NOT EXISTS form_examples (
      form_id uuid PRIMARY KEY REFERENCES forms(id),
      scenarios jsonb NOT NULL,
      sample jsonb,
      updated_at timestamptz NOT NULL
    )`
  // Immutability lives in the database, not in application discipline: a
  // published version row can never change, because every submission's audit
  // story depends on it staying exactly what the user saw.
  await sql`
    CREATE OR REPLACE FUNCTION refuse_version_update() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'form_versions rows are immutable; publish a new version instead';
    END
    $$ LANGUAGE plpgsql`
  await sql`DROP TRIGGER IF EXISTS form_versions_immutable ON form_versions`
  await sql`
    CREATE TRIGGER form_versions_immutable
    BEFORE UPDATE ON form_versions
    FOR EACH ROW EXECUTE FUNCTION refuse_version_update()`

  // Append-only, in the database rather than by application discipline — for
  // the same reason the version rows are immutable there. An audit log the
  // application can rewrite is a log that says whatever the person who got
  // into the application wants it to say, and the one moment it matters is
  // exactly the moment somebody has a reason to edit it.
  //
  // A deployment should ALSO give the application's role INSERT and SELECT and
  // nothing else. This trigger is the belt: the grant is the braces, and it is
  // the one a self-hoster has to do themselves.
  await sql`
    CREATE OR REPLACE FUNCTION refuse_audit_change() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'audit_log is append-only';
    END
    $$ LANGUAGE plpgsql`
  await sql`DROP TRIGGER IF EXISTS audit_log_append_only ON audit_log`
  await sql`
    CREATE TRIGGER audit_log_append_only
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION refuse_audit_change()`
}
