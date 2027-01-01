import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { adminDirectoryFrom } from './admin-settings.js'
import { createApp } from './app.js'
import { challengeSecretFrom } from './challenge-settings.js'
import { openDatabase } from './open-database.js'
import { startBackgroundWork } from './background-work.js'
import { createLocalFileStore } from './file-store.js'
import type { FileStore } from './file-store.js'
import { createS3FileStore } from './s3-file-store.js'
import { fileStoreSettings } from './file-store-settings.js'
import { CLAMD_DEFAULT_MAX_BYTES, createClamdScanner } from './clamd-scanner.js'
import { maxFileBytesFrom } from './upload-settings.js'
import { draftLifetimeDaysFrom } from './draft-settings.js'
import { trustProxyFrom } from './trust-proxy.js'
import { modelSettings } from './model-settings.js'
import { createCompleter } from './completers.js'
import { logLevelFrom } from './log-settings.js'

// recheck ships a 23 MB JVM jar and a native binary per platform as OPTIONAL
// dependencies and falls back to a pure-JavaScript engine without them. For
// one static analysis at publish time, the jar is a large thing to carry in a
// self-hosted container and the per-platform binaries are an awkward thing to
// pin in an SBOM. Choosing the pure engine explicitly also makes the verdict
// deterministic rather than dependent on what happened to install.
process.env['RECHECK_BACKEND'] ??= 'pure'

/**
 * The runnable server: `node dist/main.mjs` with DATABASE_URL set, or
 * `docker compose up` from the repo root, which supplies both.
 *
 * Bootstraps its own tables on start — a self-hosted skeleton that works five
 * minutes after `git clone` is the adoption funnel; migrations arrive with the
 * lifecycle work.
 */
const databaseUrl = process.env['DATABASE_URL']
if (databaseUrl === undefined || databaseUrl === '') {
  console.error('DATABASE_URL is required, e.g. postgres://formancy:formancy@localhost:5432/formancy')
  process.exit(1)
}

const port = Number(process.env['PORT'] ?? 4380)

/**
 * The server's log, on standard output: a JSON line per request and per error, each built
 * from a list of fields, so no body, header, query string, answer or credential has anywhere
 * to go (0168). `info` unless `FORMANCY_LOG_LEVEL` says otherwise; `off` keeps none, and a
 * level the server does not have stops it here. Read first, so the database's notices on the
 * first connection go through it too rather than being printed whole by the driver, and so
 * does the rate limits' counter, which is made before the app whose log it would otherwise use.
 */
const logLevel = logLevelFrom(process.env)
const log = logLevel === 'off' ? undefined : { sink: process.stdout, level: logLevel }

let authSecret = process.env['FORMANCY_AUTH_SECRET']
if (authSecret === undefined || authSecret === '') {
  // A generated secret keeps `docker compose up` working, at the cost of every
  // session, every draft's key and every token a form was handed out with dying
  // on restart (0062, 0169). Say so loudly rather than failing dev cold.
  authSecret = randomBytes(33).toString('base64url')
  console.warn(
    // "sessions will not survive a restart" is the phrase CI's container job looks for:
    // the warning is the contract an operator who never reads the docs still meets.
    'FORMANCY_AUTH_SECRET is not set: generated an ephemeral one, so sessions will not survive a restart, nor will drafts or forms being filled in.',
  )
}

const adminEmail = process.env['FORMANCY_ADMIN_EMAIL']
const adminPassword = process.env['FORMANCY_ADMIN_PASSWORD']

/** Where uploaded bytes go: the rules are in `fileStoreSettings`, which throws. */
const storeSettings = fileStoreSettings(process.env)
const fileStore: FileStore | undefined =
  storeSettings.kind === 's3'
    ? createS3FileStore(storeSettings.config)
    : storeSettings.kind === 'local'
      ? createLocalFileStore(storeSettings.directory)
      : undefined

// A whole number of bytes no larger than `files.size` holds, or the server does not start.
const maxFileBytes = maxFileBytesFrom(process.env)

// The admin the image carries beside `dist`, unless FORMANCY_ADMIN is off (0291).
const adminDirectory = adminDirectoryFrom(process.env, fileURLToPath(new URL('../admin', import.meta.url)))

// A whole number of days, thirty unless set, or the server does not start: a wrong value here
// deletes people's answers (0271).
const draftLifetimeDays = draftLifetimeDaysFrom(process.env)

/**
 * A ClamAV daemon to ask about every upload before its bytes are kept.
 *
 * Unset is a supported state: no file is scanned, which the documentation says. Set, a
 * file is kept only once clamd has called it clean, and refused when clamd cannot be
 * reached — the point of configuring a scanner is that nothing unscanned gets in
 * ([0131](../../../docs/decisions/0131-an-upload-is-scanned-before-it-is-kept.md)).
 * Not checked at startup: clamd takes minutes to load its signatures, and a server that
 * refused to start until then would turn a slow scanner into an outage of everything.
 */
const clamdHost = process.env['FORMANCY_CLAMD_HOST']
const clamdPort = Number(process.env['FORMANCY_CLAMD_PORT'] ?? 3310)
const clamdMaxBytes = Number(process.env['FORMANCY_CLAMD_MAX_BYTES'] ?? CLAMD_DEFAULT_MAX_BYTES)
if (!Number.isInteger(clamdPort) || clamdPort <= 0 || clamdPort > 65_535) {
  throw new Error('FORMANCY_CLAMD_PORT must be a port number.')
}
if (!Number.isFinite(clamdMaxBytes) || clamdMaxBytes <= 0) {
  throw new Error("FORMANCY_CLAMD_MAX_BYTES must be a positive number of bytes: clamd's StreamMaxLength.")
}
const scanner = clamdHost === undefined || clamdHost === '' ? undefined : createClamdScanner({ host: clamdHost, port: clamdPort, maxBytes: clamdMaxBytes })

/**
 * Signs the proof-of-work challenge, which is on for every start of this image.
 *
 * Unset, an ephemeral secret is generated, as `FORMANCY_AUTH_SECRET` is: a
 * checkout tried with `pnpm --filter @formancy/server dev` still starts, and
 * the challenge is on. Compose refuses to start without the variable, so a
 * deployment's secret survives a restart. A secret shorter than 32 characters
 * is refused.
 *
 * Separate from FORMANCY_AUTH_SECRET so that rotating one does not invalidate
 * the other: rotating this one costs an unsolved puzzle, rotating that one
 * costs everybody their session.
 */
const challenge = challengeSecretFrom(process.env, () => randomBytes(33).toString('base64url'))
if (challenge.ephemeral) {
  console.warn(
    'FORMANCY_CHALLENGE_SECRET is not set: generated an ephemeral one, so the proof-of-work challenge is on, and a restart asks everybody filling in a form to solve a new puzzle.',
  )
}
const challengeSecret = challenge.secret

/**
 * The reverse proxies whose X-Forwarded-For names the client. Unset trusts none,
 * which is right with nothing in front and wrong behind a proxy: every
 * respondent would share its one rate-limit budget. Refused at startup when it
 * is not addresses and ranges, since a server that started anyway would count
 * the wrong client and nothing would say so.
 */
const trustProxy = trustProxyFrom(process.env['FORMANCY_TRUST_PROXY'])

/**
 * The model the builders ask through this server, with its key kept here rather than in a
 * browser (0165). Unset is a supported state and the default: no model, no prompt pane in
 * the admin, and no form sent anywhere. Half a configuration — a key with no provider, a
 * provider with no model — is refused here, because a server that started anyway would
 * have no model while the operator believed it had one. The key is never logged.
 */
const modelChoice = modelSettings(process.env)
const model = modelChoice.kind === 'none' ? undefined : { provider: modelChoice.provider, model: modelChoice.model, completer: createCompleter(modelChoice) }

// The storage and the rate limits' counter, refused before anything connects if the address would
// change what their connections ask for, then the level confirmed, then the schema (0170, 0267).
const { storage, rateLimits, end } = await openDatabase(databaseUrl, log === undefined ? {} : { log })
const app = await createApp(storage, {
  authSecret,
  rateLimitStore: rateLimits.store,
  ...(adminEmail !== undefined && adminPassword !== undefined ? { bootstrapAdmin: { email: adminEmail, password: adminPassword } } : {}),
  ...(fileStore === undefined ? {} : { fileStore }),
  challengeSecret,
  ...(scanner === undefined ? {} : { scanner }),
  ...(trustProxy === undefined ? {} : { trustProxy }),
  ...(model === undefined ? {} : { model }),
  ...(log === undefined ? {} : { log }),
  ...(adminDirectory === undefined ? {} : { adminDirectory }),
  maxFileBytes,
  draftLifetimeDays,
})

// The outbox worker, the file collector, the challenge sweeper and the draft sweeper, which
// `createApp` does not start: queued deliveries are useless until something sends them. Each says a failed pass in the
// app's log, by the same rule, and says nothing when it is off.
const work = startBackgroundWork(storage, {
  log: app.log,
  ...(fileStore === undefined ? {} : { fileStore }),
  ...(process.env['FORMANCY_WEBHOOK_ALLOW_HTTP'] === 'true' ? { allowHttp: true } : {}),
  ...(process.env['FORMANCY_WEBHOOK_ALLOW_PRIVATE'] === 'true' ? { allowPrivateAddresses: true } : {}),
})

// The workers first, so that no pass starts on a pool being ended; then the app, which answers what
// it has; then the database.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    work.stop()
    void app
      .close()
      .then(() => end())
      .then(() => process.exit(0))
  })
}

await app.listen({ port, host: process.env['HOST'] ?? '0.0.0.0' })
console.log(`formancy server listening on :${port}`)
console.log(adminDirectory === undefined ? 'No admin is served.' : 'The admin is at /admin/.')
// Said once, at startup, so an operator reading the log knows where forms are sent.
console.log(model === undefined ? 'No model configured.' : `Builders ask ${model.provider}'s ${model.model}.`)
