import { randomUUID } from 'node:crypto'
import { fileRoutes } from './routes/files.js'
import { publishRoutes } from './routes/publish.js'
import { accessRoutes } from './routes/access.js'
import { adminRoutes } from './routes/admin.js'
import { exampleRoutes } from './routes/examples.js'
import { deliveryRoutes } from './routes/deliveries.js'
import { draftRoutes } from './routes/drafts.js'
import { modelRoutes } from './routes/model.js'
import type { DeploymentModel } from './routes/model.js'
import { submissionRoutes } from './routes/submissions.js'
import Fastify from 'fastify'
import type { FileStore } from './file-store.js'
import rateLimit, { type FastifyRateLimitStoreCtor } from '@fastify/rate-limit'
import { limited } from './rate-limits.js'
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify'
import {
  authenticateApiKey,
  authenticateLocal,
  can,
  createApiKey,
  createLocalUser,
  exportCsv,
  listForms,
  listSubmissions,
  listSubmissionPage,
  summariseResponses,
  formVersion,
  listVersions,
} from '@formancy/server-core'
import type { Action, Actor, AuthDeps, Scanner, ServerDeps, ServerOptionsSources, Storage } from '@formancy/server-core'
import { askedInTime, checkedChecksPerResponse } from './deployment-checks.js'
import type { DeploymentChecks } from './deployment-checks.js'
import { createSessionTokens, realRandomToken, realSecretHashing } from './auth-runtime.js'
import { checkedMaxFileBytes, DEFAULT_MAX_FILE_BYTES } from './upload-settings.js'
import { checkedDraftLifetimeDays } from './draft-settings.js'
import { serverLogOptions } from './server-log.js'
import type { ServerLogSettings } from './server-log.js'
import { withholdServerErrors } from './error-replies.js'
import { refuseNulCharacters } from './nul-characters.js'
import { auditTrail } from './audit-trail.js'
import { attachment } from './header-values.js'
import { judgedAs, NOBODY } from './sender-roles.js'
import type { SenderRoles } from './sender-roles.js'

export { CHALLENGE_HEADER, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './headers.js'

export const API_KEY_HEADER = 'x-formancy-api-key'

export interface AppOptions {
  /** Signs the short-lived session tokens. At least 32 characters. */
  authSecret: string
  /**
   * Created at startup if no user has this email — the docker-compose path to a
   * first login. A user who has it is left as they are, password and role; another
   * email makes another admin. Whoever sets this sets `authSecret` too, and could
   * sign themselves a session, so it opens nothing that was closed.
   */
  bootstrapAdmin?: { email: string; password: string }
  /**
   * Turns the proof-of-work challenge on, and signs the challenges it mints.
   *
   * Absent means anonymous submissions are defended by the rate limits, the
   * origin allowlist and the body cap alone. That is a supported state rather
   * than a broken one — a deployment whose forms all require a session has
   * no anonymous surface to protect — and the challenge route says so with a
   * 404 rather than failing.
   */
  challengeSecret?: string
  /**
   * The lists a form document may name with `optionsSource`, and how to check a value
   * against one.
   *
   * Without this the membership check in `server-core` is unreachable, which is how it
   * shipped: the port existed, the use-case called it, and the HTTP server never passed
   * anything — so `SAFETY-ANALYSIS.md`'s A7 stated a constraint that could not run.
   * Found by review before the beta.
   *
   * Absent is still a supported state, and it means what A7 says it means: the server
   * has no vocabulary, so it cannot refuse a publish for naming an unknown list and
   * cannot check a submitted value. A deployment with no sourced field never needs one.
   * A source's `members` is asked with the answers a field reads, too, which an adapter
   * narrowing its list by them reads, and one ignoring them checks its whole list (0252).
   */
  optionsSources?: ServerOptionsSources
  /**
   * The validators a form document may name with a `check` rule, by that name: each is asked about an answer and says an error code,
   * or nothing where the answer is fine (0086).
   *
   * Without one of a name a form has the server ask for, every response with an answer there is refused, and a publish says so. Each is
   * waited for five seconds, and one that fails or stalls refuses the answer and is named in the log.
   */
  checks?: DeploymentChecks
  /**
   * How many answers of one response the checks are asked about at the most, 500 unless given: they are asked all at once, and a list may
   * have as many rows as its form allows. A response that would ask more is refused with 413, and none of them is asked.
   */
  checksPerResponse?: number
  /**
   * Anonymous submissions allowed per IP per minute. Off in tests by setting
   * it high; a real deployment should leave the default.
   */
  submissionRateLimit?: { max: number; timeWindowMs: number }
  /** Where every limit counts; absent, each process counts its own. `main.ts` passes the
   *  database every replica shares, through `createPostgresRateLimitStore` (0170). */
  rateLimitStore?: FastifyRateLimitStoreCtor
  /** Login attempts per IP per minute. Defaults to 10. */
  loginRateLimit?: { max: number; timeWindowMs: number }
  /**
   * The reverse proxies, as addresses and CIDR ranges, whose X-Forwarded-For
   * names the client every limit above counts. Absent trusts none, so behind a
   * proxy all respondents share its one budget; `trust-proxy.ts` says why there
   * is no hop count and no `true`.
   */
  trustProxy?: string[]
  /**
   * Largest accepted request body, in bytes. A structural cap BEFORE parsing:
   * the JSON parser should never be handed something enormous in the first
   * place, whatever the schema says afterwards.
   */
  bodyLimitBytes?: number
  /**
   * Where uploaded bytes go. Absent means this deployment accepts no files:
   * a form with a file field still renders and still submits, and the field
   * says plainly that there is nowhere to put one
   * ([0055](../../../docs/decisions/0055-files-are-claimed.md)).
   */
  fileStore?: FileStore
  /**
   * Largest file this deployment will accept, whatever a form says. A form
   * author sets the per-field limit; this is the operator's ceiling over all
   * of them, because the disk is theirs. Defaults to 10 MB; a whole number no
   * larger than `files.size` holds, or `createApp` throws (`upload-settings.ts`).
   */
  maxFileBytes?: number
  /**
   * How many days a saved draft is kept after its last save, and holds the files it names; the draft
   * sweeper `startBackgroundWork` starts deletes it after that (0271). Defaults to thirty; a whole
   * number from one to about a hundred years, or `createApp` throws (`draft-settings.ts`).
   */
  draftLifetimeDays?: number
  /** Asked about every upload's bytes before they are kept; absent, none is asked (0131). */
  scanner?: Scanner
  /**
   * The deployment's model, which the builders ask through `/model/complete` under the
   * briefing this server writes. Absent, there is none: `/model` names no provider and no
   * model, and the admin draws no prompt pane (0165, 0183).
   */
  model?: DeploymentModel
  /** Model requests per session per minute. Defaults to 10: a run of three turns, three times. */
  modelRateLimit?: { max: number; timeWindowMs: number }
  /**
   * Where the server's log goes and from which level: a line per request and per error, each
   * built from a list of fields (`server-log.ts`, 0168). Absent, there is none — `main.ts`
   * passes one unless `FORMANCY_LOG_LEVEL` is `off`; a host embedding the app chooses (0115).
   */
  log?: ServerLogSettings
  /**
   * The roles whoever sends a request holds, which a form's `hasRole` reads (0261): the
   * deployment's answer, asked once a request and only about a form whose rules ask who is filling
   * it in — when it is read, when a draft of it is resumed, and when a response to it reaches the
   * replay — and handed to the browser with the form so its engine judges the same person
   * ([0263](../../../docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
   * A form that does not ask is served as if this were absent.
   *
   * Given the principal the server verified, or `undefined`, and the request. Waited for five
   * seconds at most (`SENDER_ROLES_BOUND_MS`): an answer that is not a list of strings, a throw, a
   * rejection or no answer in time fails the request with a `500` that says nothing, never read as
   * no role. The whole list goes to the browser, so answer the roles forms ask about.
   *
   * Absent, the server says nobody's roles, and refuses to publish a document calling `hasRole`,
   * which it could replay no response to. There is no setting for the image: the management roles
   * are permissions over this server, not who somebody is when they fill a form in. **Never answer
   * from what the browser sends** unless something the deployment controls set it, and remember
   * that `request.ip` is only as good as `trustProxy` (A18).
   */
  senderRoles?: SenderRoles
  /**
   * The admin's build, served at `/admin/` for a browser to open (0291). Absent, there is none. The
   * container image carries one and `main.ts` finds it; this package does not.
   */
  adminDirectory?: string
}

/**
 * The HTTP surface, split into two planes.
 *
 * PUBLIC — what a person filling a form needs: resolve, submit, drafts. These
 * stay unauthenticated by design; anonymous-submission hardening is its own
 * upcoming step and is opt-in per form.
 *
 * MANAGEMENT — everything an operator does: publish, catalog, submissions,
 * export, users, keys. Authenticated via a session token (login) or an API
 * key header, authorized through server-core's one-table can().
 *
 * This file is the composition root, so THIS is where ambient reality enters:
 * randomUUID, the real clock, argon2 and the CSPRNG. Everything below stays
 * injected and replayable.
 */
export async function createApp(storage: Storage, options: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    ...serverLogOptions(options.log),
    // 256 kB by default. Large enough for a long form with a repeater, small
    // enough that a request cannot cost meaningful memory before it is rejected.
    bodyLimit: options.bodyLimitBytes ?? 256 * 1024,
    // Which hop's word request.ip takes, and so whose budget a rate limit spends.
    trustProxy: options.trustProxy ?? false,
  })
  // Before any route: a 5xx says its status and nothing of what was thrown (0172), and a body
  // with a NUL character in it, which nothing here can keep, is refused as malformed (0173).
  withholdServerErrors(app)
  refuseNulCharacters(app)
  // What the type of an answer says is what it is. The admin's page may run scripts of this server
  // (0291), and nothing it answers beside them may be taken for one.
  app.addHook('onRequest', async (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff')
  })

  const maxFileBytes = checkedMaxFileBytes(options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES, 'maxFileBytes')
  const checksPerResponse = checkedChecksPerResponse(options.checksPerResponse)
  const draftLifetimeDays = options.draftLifetimeDays === undefined ? undefined : checkedDraftLifetimeDays(options.draftLifetimeDays, 'draftLifetimeDays')
  const fileStore = options.fileStore

  const submissionLimit = options.submissionRateLimit ?? { max: 30, timeWindowMs: 60_000 }
  const loginLimit = options.loginRateLimit ?? { max: 10, timeWindowMs: 60_000 }
  const challengeSecret = options.challengeSecret
  await app.register(rateLimit, {
    global: false, // opted into per route: the management plane is authenticated
    max: submissionLimit.max,
    timeWindow: submissionLimit.timeWindowMs,
    ...(options.rateLimitStore === undefined ? {} : { store: options.rateLimitStore }),
  })

  const deps: ServerDeps = {
    storage,
    newId: () => randomUUID(),
    nowIso: () => new Date().toISOString(),
    // The host's own signing key. A draft token is a server-signed bearer
    // token, which is what that key is already for, and a separate optional
    // secret would mean drafts are unprotected whenever nobody set one.
    draftSecret: options.authSecret,
    othersFirst: () => new Promise((resolve) => setImmediate(resolve)),
    ...(options.optionsSources === undefined ? {} : { optionsSources: options.optionsSources }),
    ...(options.checks === undefined ? {} : { checks: askedInTime(options.checks, app.log) }),
    ...(checksPerResponse === undefined ? {} : { checksPerResponse }),
    ...(options.scanner === undefined ? {} : { scanner: options.scanner }),
    ...(draftLifetimeDays === undefined ? {} : { draftLifetimeDays }),
    capabilities: {
      now: () => Date.now(),
      today: () => new Date().toISOString().slice(0, 10),
      random: () => Math.random(),
    },
  }

  const authDeps: AuthDeps = {
    storage,
    newId: deps.newId,
    nowIso: deps.nowIso,
    randomToken: realRandomToken,
    ...realSecretHashing(),
  }

  const sessions = createSessionTokens(options.authSecret)

  if (options.bootstrapAdmin !== undefined) {
    const alreadyThere = await storage.getUserByEmail(options.bootstrapAdmin.email)
    if (alreadyThere === undefined) {
      const outcome = await createLocalUser(authDeps, { ...options.bootstrapAdmin, role: 'admin' })
      if (!outcome.ok) throw new Error(`Bootstrap admin rejected: ${outcome.message}`)
    }
  }

  async function actorOf(request: FastifyRequest): Promise<Actor | undefined> {
    const bearer = request.headers.authorization
    if (typeof bearer === 'string' && bearer.startsWith('Bearer ')) {
      return sessions.verify(bearer.slice('Bearer '.length))
    }
    const apiKey = request.headers[API_KEY_HEADER]
    if (typeof apiKey === 'string' && apiKey !== '') {
      const outcome = await authenticateApiKey(authDeps, apiKey)
      return outcome.ok ? outcome.actor : undefined
    }
    return undefined
  }

  /** 401 without an identity, 403 with one that lacks the permission — the
   *  difference tells a client whether to log in or to give up. */
  function requires(action: Action): preHandlerAsyncHookHandler {
    return async (request, reply) => {
      const actor = await actorOf(request)
      if (actor === undefined) {
        return reply.code(401).send({ error: 'unauthenticated' })
      }
      if (!can(actor, action)) {
        return reply.code(403).send({ error: 'forbidden', action })
      }
      ;(request as FastifyRequest & { actor: Actor }).actor = actor
    }
  }

  // Never throws: a row that cannot be written is said in the log, and the request stands.
  const audit = auditTrail(deps)

  // -------------------------------------------------------------------- auth

  app.post(
    '/auth/login',
    {
      // Enumeration resistance makes a wrong guess cost a full argon2 verification, which is
      // deliberate — but it also means an unlimited login endpoint is an unlimited invitation
      // to spend the server's CPU. Tighter than submission: nobody logs in ten times a minute
      // honestly. Refused when it cannot be counted, since guessing is what it is for (0170).
      config: { rateLimit: limited(loginLimit, 'refuse') },
    },
    async (request, reply) => {
      const body = request.body as { email?: unknown; password?: unknown } | null
      if (body === null || typeof body.email !== 'string' || typeof body.password !== 'string') {
        return reply.code(400).send({ error: 'bad_request', message: 'Body needs { email, password }.' })
      }
      const outcome = await authenticateLocal(authDeps, {
        email: body.email,
        password: body.password,
      })
      if (!outcome.ok) {
        // Failures too, and this is the pair that matters: a hundred failures
        // then one success is the shape of an attack, and recording only the
        // success hides it. The email is the subject because that is what was
        // tried — there may be no such user.
        await audit(request, { action: 'auth.login.failed', subject: body.email })
        return reply.code(401).send({ error: 'invalid_credentials' })
      }
      await audit(request, {
        action: 'auth.login',
        subject: body.email,
        actorKind: 'user',
        actorId: outcome.actor.id,
      })
      return reply.send({ token: await sessions.issue(outcome.actor), role: outcome.actor.role })
    },
  )

  app.post('/users', { preHandler: requires('user.create') }, async (request, reply) => {
    const body = request.body as { email?: unknown; password?: unknown; role?: unknown } | null
    if (
      body === null ||
      typeof body.email !== 'string' ||
      typeof body.password !== 'string' ||
      (body.role !== 'admin' && body.role !== 'editor' && body.role !== 'viewer')
    ) {
      return reply.code(400).send({ error: 'bad_request', message: 'Body needs { email, password, role }.' })
    }
    const outcome = await createLocalUser(authDeps, {
      email: body.email,
      password: body.password,
      role: body.role,
    })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    return reply.code(201).send({ id: outcome.id })
  })

  app.post('/api-keys', { preHandler: requires('apiKey.create') }, async (request, reply) => {
    const body = request.body as { name?: unknown; role?: unknown } | null
    if (body === null || typeof body.name !== 'string' || (body.role !== 'admin' && body.role !== 'editor' && body.role !== 'viewer')) {
      return reply.code(400).send({ error: 'bad_request', message: 'Body needs { name, role }.' })
    }
    const outcome = await createApiKey(authDeps, { name: body.name, role: body.role })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    // The one and only time the secret exists in full outside a hash.
    return reply.code(201).send({ id: outcome.id, secret: outcome.secret })
  })

  // -------------------------------------------------------------- management

  // Publishing is its own plugin: one route family per plugin, which is
  // Fastify's own unit and what this file's size budget named as the seam. With the senders'
  // roles to give, its gate judges a document with nobody viewing, as every check of one does;
  // without them it keeps refusing one that asks, which nothing here could replay (0263).
  await app.register(publishRoutes, { deps: options.senderRoles === undefined ? deps : judgedAs(deps, NOBODY), requires, audit })

  // Who may submit a form, and what it is checked against: kept beside it rather than in
  // a version, each a route family of its own (0044, 0166).
  await app.register(accessRoutes, { deps, requires })
  await app.register(exampleRoutes, { deps, actorOf })

  /**
   * The log itself.
   *
   * Admin only, and reading it is NOT audited. A log that records its own
   * reads grows without bound from a dashboard that polls it, and the entry
   * would say nothing an access log does not — the events worth recording
   * are the ones that touch somebody else's data.
   */
  app.get('/audit', { preHandler: requires('user.create') }, async (request, reply) => {
    const raw = (request.query as { limit?: unknown } | undefined)?.limit
    const asked = typeof raw === 'string' ? Number.parseInt(raw, 10) : 100
    const limit = Number.isFinite(asked) ? Math.min(Math.max(asked, 1), 500) : 100
    return reply.send({ entries: await deps.storage.listAudit(limit) })
  })

  // Webhook health, dead deliveries and replay: a route family of their own.
  await app.register(deliveryRoutes, { deps, requires, audit })

  // The deployment's model, asked on a builder's behalf with the key kept here.
  const modelLimit = options.modelRateLimit ?? { max: 10, timeWindowMs: 60_000 }
  await app.register(modelRoutes, { model: options.model, requires, audit, limit: modelLimit })

  app.get('/forms', { preHandler: requires('form.read') }, async (_request, reply) => {
    return reply.send({ forms: await listForms(deps) })
  })

  app.get('/f/:path/versions', { preHandler: requires('form.read') }, async (request, reply) => {
    const { path } = request.params as { path: string }
    const versions = await listVersions(deps, path)
    if (versions === undefined) return reply.code(404).send({ error: 'unknown_form' })
    return reply.send({ versions })
  })

  // One version's document, which the history leaves out, for reading that version's submissions
  // against the questions they answered (0207).
  app.get('/f/:path/versions/:version', { preHandler: requires('form.read') }, async (request, reply) => {
    const { path, version } = request.params as { path: string; version: string }
    const found = await formVersion(deps, path, version)
    if (!found.ok) return reply.code(404).send({ error: found.kind })
    return reply.send({ version: found.version, schemaHash: found.schemaHash, schema: found.schema })
  })

  app.get('/f/:path/submissions', { preHandler: requires('submission.read') }, async (request, reply) => {
    const { path } = request.params as { path: string }
    const query = (request.query ?? {}) as { limit?: unknown; after?: unknown }
    // A page when either is asked for (0222); every submission when neither is, as before, since
    // a client that ignored `next` would otherwise take the first page for all there is.
    if (query.limit !== undefined || query.after !== undefined) {
      const asked = typeof query.limit === 'string' ? Number.parseInt(query.limit, 10) : 100
      const after = query.after === undefined ? undefined : typeof query.after === 'string' ? query.after : ''
      const page = await listSubmissionPage(deps, path, { limit: Number.isFinite(asked) ? asked : 100, after })
      if (page === undefined) return reply.code(404).send({ error: 'unknown_form' })
      if (page.kind === 'bad_cursor') return reply.code(400).send({ error: 'bad_cursor' })
      await audit(request, { action: 'submission.read', subject: path, detail: { count: page.submissions.length } })
      return reply.send({ submissions: page.submissions, next: page.next })
    }
    const listed = await listSubmissions(deps, path)
    if (listed === undefined) return reply.code(404).send({ error: 'unknown_form' })
    // The event a data protection officer asks about, and the one an audit
    // log that covers only mutations cannot answer: who read other people's
    // answers. The count, never the answers.
    await audit(request, {
      action: 'submission.read',
      subject: path,
      detail: { count: listed.length },
    })
    return reply.send({ submissions: listed })
  })

  // What a form's responses say together, counted here rather than by a client handed every answer
  // to count (0223). Audited as a read of them: the counts are drawn from people's answers.
  app.get('/f/:path/summary', { preHandler: requires('submission.read') }, async (request, reply) => {
    const { path } = request.params as { path: string }
    const versions = await summariseResponses(deps, path)
    if (versions === undefined) return reply.code(404).send({ error: 'unknown_form' })
    const count = versions.reduce((total, version) => total + version.responses, 0)
    await audit(request, { action: 'submission.read', subject: path, detail: { count, summary: true } })
    return reply.send({ versions })
  })

  app.get('/f/:path/submissions/export.csv', { preHandler: requires('submission.export') }, async (request, reply) => {
    const { path } = request.params as { path: string }
    const csv = await exportCsv(deps, path)
    if (csv === undefined) return reply.code(404).send({ error: 'unknown_form' })
    // An export leaves the building. Bytes rather than rows, because that is
    // what was actually handed over.
    await audit(request, {
      action: 'submission.exported',
      subject: path,
      detail: { bytes: Buffer.byteLength(csv, 'utf8') },
    })
    return (
      reply
        .header('content-type', 'text/csv; charset=utf-8')
        // The path is the author's, and a path can hold what a header cannot (0175).
        .header('content-disposition', attachment(`${path}-submissions.csv`))
        .send(csv)
    )
  })

  // ------------------------------------------------------------------ public

  // Reading a form, its challenge and submitting it: what a respondent's browser does.
  const senderRoles = options.senderRoles
  await app.register(submissionRoutes, { deps, challengeSecret, limit: submissionLimit, actorOf, senderRoles })

  // A respondent's drafts, each behind the key only its starter holds: a family of their own.
  await app.register(draftRoutes, { deps, limit: submissionLimit, actorOf, senderRoles })

  // Offering a file, receiving its bytes and serving it back: a route family of
  // their own, which is the seam this file's size budget names.
  await app.register(fileRoutes, { deps, fileStore, maxFileBytes, limit: submissionLimit, actorOf })

  if (options.adminDirectory !== undefined) await app.register(adminRoutes, { directory: options.adminDirectory })

  return app
}
