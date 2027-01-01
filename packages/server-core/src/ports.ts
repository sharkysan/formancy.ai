import type { AuditEntry } from './audit.js'
import type { Scenario } from '@formancy/core/authoring'
import type { FormSchema } from '@formancy/spec'
import type { Role } from './auth.js'

/**
 * The storage port. Implemented over Postgres in @formancy/server and over a
 * Map in tests — the use-cases cannot tell the difference, which is what makes
 * them testable without a database and portable across ones.
 */
export interface FormRecord {
  id: string
  path: string
  currentVersionId: string | null
  /**
   * Who may submit. Deliberately NOT part of the form document: a document has
   * to mean the same thing wherever it is moved, and carrying "anyone may
   * submit this" across a deployment boundary is how a private form becomes a
   * public one by accident.
   *
   * Defaults to `authenticated`. The safe value is the default because the
   * unsafe one should require somebody to have said it.
   */
  accessSubmit: 'authenticated' | 'public'
  /**
   * Origins allowed to submit anonymously. `null` means no allowlist is in
   * force; an empty array means nothing is allowed, which is not the same
   * thing and is why this is not just an array.
   */
  allowedOrigins: string[] | null
}

/** Who may submit a form, and from where: the part of its record `PUT /f/:path/access` sets. */
export type FormAccess = Pick<FormRecord, 'accessSubmit' | 'allowedOrigins'>

export interface FormVersionRecord {
  id: string
  formId: string
  version: number
  schema: FormSchema
  schemaHash: string
}

export interface SubmissionRecord {
  id: string
  formId: string
  formVersionId: string
  data: unknown
  submittedAt: string
}

/** Where a page of submissions ended: the last one's time and id, the order they are listed in. */
export interface SubmissionPlace {
  submittedAt: string
  id: string
}

export interface UserRecord {
  id: string
  email: string
  passwordHash: string
  role: Role
  createdAt: string
  /** When an admin disabled the account, or null while it may sign in. */
  disabledAt: string | null
  /**
   * Bumped when the password changes or the account is disabled, so a session
   * issued under the previous value is refused on the next request rather than
   * living out its fifteen minutes.
   */
  credentialsVersion: number
}

export interface ApiKeyRecord {
  id: string
  name: string
  /** The visible first characters — index and display, never authentication. */
  prefix: string
  secretHash: string
  role: Role
  createdAt: string
  revokedAt: string | null
}

export interface DraftRecord {
  id: string
  formId: string
  formVersionId: string
  data: unknown
  updatedAt: string
  /**
   * When the draft stops being kept: set by each save, a lifetime after it. From this moment it is
   * answered as a draft that is not there, and the next sweep deletes it
   * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
   */
  expiresAt: string
}

/** A webhook registered against a form. */
export interface WebhookRecord {
  id: string
  formId: string
  url: string
  /** Shared with the receiver; signs every delivery. */
  secret: string
  /**
   * Failures in a row against this destination. Reset by any success.
   *
   * On the record rather than in the worker's memory for two reasons: memory
   * does not survive a restart, and a self-hoster with no operations team
   * needs a failing webhook to be visible on a screen rather than in a log
   * nobody is tailing.
   */
  consecutiveFailures: number
  /** When the breaker opened, or null while the destination is answering. */
  openedAt: string | null
}

/**
 * One queued delivery — the outbox row.
 *
 * It exists so that "a submission was accepted" and "its webhooks will be
 * delivered" are decided by the same COMMIT. The alternative, posting after
 * the insert returns, produces the two failures a self-hoster cannot debug:
 * the webhook fired and the submission rolled back, or the submission is
 * stored and nothing was ever sent.
 */
export interface DeliveryRecord {
  id: string
  webhookId: string
  submissionId: string
  /** Stable across every retry, so a receiver can be idempotent. */
  eventId: string
  body: string
  attempt: number
  /** Not before this instant. Set by the retry schedule. */
  nextAttemptAt: string
  /** `pending`, `delivered`, or `dead` once the attempts run out. */
  state: 'pending' | 'delivered' | 'dead'
  lastError: string | null
}

/**
 * One uploaded file, in four states.
 *
 * `offered` means somebody asked where to put a file and the bytes have not
 * arrived. `stored` means they have. `claimed` means a submission that
 * references it was accepted, which is the only state that makes a file worth
 * keeping — everything else is rubbish waiting to be collected. `collecting`
 * means the collector has taken it, before it removes the bytes: no submission
 * can claim it any more, its bytes may be partly gone, and its row goes once
 * they are ([0270](../../../docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).
 *
 * The row is written BEFORE the bytes, so a file that dies halfway through
 * uploading is still something the collector knows to look for. An orphan on
 * disk with no row is one nothing will ever find.
 *
 * `name` is what the reader called it and is shown back to them; it is never
 * part of `storageKey`, because a key built from a submitted filename is a
 * path traversal waiting for somebody to try it.
 */
export interface FileRecord {
  id: string
  formId: string
  /** What the reader called it. Display only. */
  name: string
  size: number
  contentType: string
  /** Where the bytes are, in whatever the host's storage calls a location. */
  storageKey: string
  state: 'offered' | 'stored' | 'claimed' | 'collecting'
  createdAt: string
  /** The submission that claimed it, or null. One file, one submission. */
  submissionId: string | null
  /**
   * Until when one request holds the right to receive this file's bytes, or null when
   * none does. Not a fourth state: the file is still `offered` while it is received, and
   * a lease that has run out is no lease. See `leaseFile`.
   */
  receivingUntil: string | null
}

/**
 * A form's examples, and the fictional sample every one of them starts from — the pair the
 * starter templates carry as `*.scenarios.json` and `*.sample.json`
 * ([0166](../../../docs/decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
 *
 * Beside the form and not inside a version. A published version is immutable
 * ([0025](../../../docs/decisions/0025-immutability-in-the-database.md)), and examples change
 * while the form does not: written into a version, every example added would mint one. One
 * record per form, replaced whole, because the scenario panes hand back the whole list.
 */
export interface ExamplesRecord {
  formId: string
  scenarios: readonly Scenario[]
  /** Where every example starts, or null when none was kept. */
  sample: Readonly<Record<string, unknown>> | null
  updatedAt: string
}

/**
 * What `Storage.publishVersion` writes: a new form with its first version, or the next version of a
 * form there is — with, either way, the audit row saying so.
 *
 * Two shapes rather than an optional `form`, because the condition the write is made on differs:
 * a new form is written only while no form holds its path, and the next version only while the
 * form's current version is still the one the publisher read. One that gave both would ask the
 * storage to check a form it is about to create.
 */
export type Publication =
  | {
      /** The form, which is new. It has no current version to give: it is created pointing at `version`. */
      form: Omit<FormRecord, 'currentVersionId'>
      replacing?: never
      version: FormVersionRecord
      audit?: AuditEntry
    }
  | {
      form?: never
      /**
       * The version the publisher read as the form's current one, or null when it read none. The
       * form is moved to `version` only while it is still there. An existing form is not touched
       * apart from its pointer, because its access settings are not the publisher's business.
       */
      replacing: string | null
      version: FormVersionRecord
      audit?: AuditEntry
    }

/**
 * What `Storage.insertSubmission` did. Only `stored: true` wrote anything; each refusal wrote
 * nothing at all.
 */
export type InsertOutcome =
  | { stored: true }
  /** A submission with this id is stored already: the same response sent again (0169). */
  | { stored: false; reason: 'id_taken' }
  /**
   * These files it names are no longer `stored` as it claims them: another submission claimed one
   * first, or the collector took it (0270).
   */
  | { stored: false; reason: 'files_taken'; files: readonly string[] }

export interface Storage {
  /**
   * The form at this path, or `undefined` for a path no form has — one holding a character this
   * storage cannot keep included, such as a NUL in PostgreSQL's `text`. It arrives from a URL, as
   * anybody wrote it, so it is an unknown form and never an error. `getDraft`, `getUserByEmail`, `getUserById`
   * and `findApiKeysByPrefix` find none the same way: what they look up arrives from a request too.
   */
  getFormByPath(path: string): Promise<FormRecord | undefined>
  listForms(): Promise<FormRecord[]>
  createForm(record: FormRecord): Promise<void>
  /**
   * Set a form's access, with the audit row saying so, in ONE commit, and answer the access it
   * replaced — or `null`, writing nothing and building no row, when no form has the id. `null`, not
   * `undefined`: TypeScript reads an object literal's method with no `return` as answering
   * `undefined` where the type admits it, so a storage written before this answered anything would
   * still compile, and make every change with no entry.
   *
   * The access replaced is the one this write overwrote, read in the same atomic step: a read before
   * the write would answer the access as it was before another change landed in between, and the
   * log would skip that change. The row is handed in as a function of it rather than as a row, as a
   * publish's is, because its detail names the access replaced, which only this step knows; it
   * commits with the change for a publish's reason, so that a change whose row cannot be written is
   * not made and a permission change is never in force and in no log
   * ([0279](../../../docs/decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).
   */
  updateFormAccess(formId: string, access: FormAccess, audit?: (before: FormAccess) => AuditEntry): Promise<FormAccess | null>
  /**
   * These two write without a condition, and nothing in the server calls them. Anything that moves
   * a form or adds a version — a revert, an import — goes through `publishVersion`, whose condition
   * is what stops a publish landing in between from being replaced (0266).
   */
  setCurrentVersion(formId: string, versionId: string): Promise<void>
  /** Without a condition, as `setCurrentVersion`. */
  insertVersion(record: FormVersionRecord): Promise<void>

  /**
   * A publish, as ONE commit.
   *
   * The three steps it replaces — create the form when it is new, insert the
   * version, point the form at it — used to be three calls, and the middle
   * failure is the one that hurts: a form row whose `currentVersionId` is
   * still null resolves to nothing, so the form exists, answers its URL, and
   * has no schema to render. `GET /f/:path` 404s for a form that is right
   * there in the list.
   *
   * The audit row travels with them for the same reason it travels with a
   * submission: a publish that rolled back must leave nothing saying it
   * happened, and a publish that happened must leave something.
   *
   * Returns false, and writes NOTHING — no form, no version, no audit row — when
   * the form is no longer what the publisher read: a new form's path is taken,
   * or an existing form's current version is not `replacing`, or the form is
   * gone. ATOMIC, as `insertSubmission` is and for its reason: a publish decides
   * from what it read, and works on — the form's versions listed, the next number
   * taken, its examples run — before it writes, so two publishes of one form
   * both pass every check made before this, and only the storage can decide which
   * of them moves it
   * ([0266](../../../docs/decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).
   */
  publishVersion(publication: Publication): Promise<boolean>
  getVersionById(id: string): Promise<FormVersionRecord | undefined>
  /** A form's examples, or undefined when none were ever kept for it. */
  getExamples(formId: string): Promise<ExamplesRecord | undefined>
  /**
   * Replace a form's examples and sample, with the audit row, in ONE commit — as a publish
   * carries its own: a change that rolled back must leave nothing saying it happened.
   *
   * The form must exist; the PostgreSQL storage has the database refuse one that does not.
   * Nothing here reads the examples: whether they are examples is the use-case's question,
   * asked before this is called, and again of what `getExamples` hands back.
   */
  keepExamples(record: ExamplesRecord, audit?: AuditEntry): Promise<void>
  findVersionByHash(formId: string, schemaHash: string): Promise<FormVersionRecord | undefined>
  latestVersionNumber(formId: string): Promise<number>
  /**
   * The submission and every delivery it triggers, in ONE transaction.
   *
   * One method rather than two calls, because the atomicity is the point and a
   * port that exposes them separately invites a caller to break it. See
   * docs/decisions/0024-postgres-over-mongodb.md, where this requirement is
   * what chose the database.
   */
  /**
   * The submission, the webhooks it triggers and the files it claims, in ONE
   * call because they belong in one COMMIT. A port that exposed them
   * separately would invite a caller to break that, and the three failures it
   * prevents — a webhook fired for a rolled-back submission, a stored
   * submission nothing was sent about, an accepted submission whose files the
   * collector deletes — are the ones a self-hoster cannot debug.
   *
   * Answers `stored: false`, and writes NOTHING — no submission, no delivery, no claim, no audit
   * row — in two cases, the first decided first:
   *
   * - `id_taken`, when a submission with `record.id` is already stored. The id is the one a
   *   response's token names, so that is the same response sent twice
   *   ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)).
   * - `files_taken`, naming them, when a file in `claimFileIds` is not `stored` as it is claimed:
   *   another submission claimed it first, or the collector took it
   *   ([0270](../../../docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).
   *   A file named twice is one file, claimed once.
   *
   * Stored, it releases the files the draft whose id is `record.id` held: a response sent with a
   * draft's token is stored under the draft's id
   * ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)), and what it did not claim
   * is no longer the draft's to keep. The release does not restart a file's day: one the response
   * left out is rubbish from its last stamp — the save that took hold of it, unless a draft took
   * hold of it or let go of it since ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
   *
   * ATOMIC, as `spendChallenge` is and for its reason: two sends of one response, two responses
   * naming one file, or a response and the collector, each pass every check made before this, and
   * only the storage can decide.
   */
  insertSubmission(
    record: SubmissionRecord,
    deliveries?: readonly DeliveryRecord[],
    claimFileIds?: readonly string[],
    audit?: AuditEntry,
  ): Promise<InsertOutcome>

  /**
   * Whether a submission with this id is stored.
   *
   * Asked before the replay, so a response sent again is told it was sent — rather than that
   * the files it names are unknown, which is what the claim would say of files the first send
   * already took. `insertSubmission` still decides: two sends at once both find nothing here.
   */
  hasSubmission(id: string): Promise<boolean>

  /**
   * Append one audit row.
   *
   * Append-only by contract, and the deployment is expected to back that with
   * a database role holding INSERT and SELECT and nothing else — an audit
   * log the application can edit is a log that says whatever the person who
   * broke in wants it to say. There is deliberately no update and no delete
   * on this port for anything to call.
   *
   * For a mutation that HAS a transaction, pass the entry to that call
   * instead, so the row and the thing it describes commit together. See
   * `insertSubmission`.
   */
  recordAudit(entry: AuditEntry): Promise<void>

  /** Newest first. Reading the log is itself a management-plane action. */
  listAudit(limit: number): Promise<AuditEntry[]>

  /**
   * Spend a solved challenge, once.
   *
   * Returns false when it has been spent already. The signature on a challenge
   * proves this server minted it and the hash proves somebody did the work —
   * and neither stops the same correct solution being sent a thousand times,
   * because a correct solution stays correct. Only a record of what has been
   * used can.
   *
   * It must be ATOMIC: two requests arriving with one solution both pass every
   * stateless check, and the database is the only thing that can decide which
   * of them spends it. An implementation that reads then writes has a race
   * exactly where the attacker is looking.
   */
  spendChallenge(challenge: string, expiresAtIso: string): Promise<boolean>

  /** Drop spent challenges that can no longer be replayed anyway. */
  forgetExpiredChallenges(beforeIso: string): Promise<number>

  insertFile(record: FileRecord): Promise<void>
  /**
   * The file with this id, or `undefined` for an id no file has — one in no shape this storage's
   * ids take included. It arrives from a URL and from a response, as anybody wrote it, so it is an
   * unknown file and never an error.
   */
  getFile(id: string): Promise<FileRecord | undefined>

  /**
   * Take the right to receive an `offered` file's bytes, until `untilIso`.
   *
   * Returns false when the file is not `offered`, or another request holds a lease that
   * has not run out at `nowIso`. ATOMIC, as `spendChallenge` is and for its reason: two
   * requests carrying bytes for one file both pass every check made before this, and only
   * the storage can decide which of them receives. A lease that reads and then writes hands
   * the file to both, and the second writes its bytes over the first's.
   *
   * `untilIso` is also the lease's name, handed back to `settleFile` and `releaseFile`. No
   * two requests can hold one at once: a lease is taken only once the last has run out,
   * so the next always runs out later.
   */
  leaseFile(id: string, nowIso: string, untilIso: string): Promise<boolean>

  /**
   * The bytes are kept: `stored`, and the lease cleared — only while the file is `offered`
   * and the lease named `untilIso` still holds it. Returns false and changes nothing
   * otherwise.
   *
   * It sets the state and nothing else. Its predecessor wrote back the whole record the
   * request had read before its scan, so a request that outlasted a faster one put a
   * claimed file back to `stored` with no submission, for the collector to delete.
   */
  settleFile(id: string, untilIso: string): Promise<boolean>

  /**
   * Give the lease back without keeping anything, so the retry a refusal invites is not
   * refused as busy. Only the lease named `untilIso`: a request that outlasted its own
   * must not free the one that took over.
   */
  releaseFile(id: string, untilIso: string): Promise<boolean>
  /**
   * Take the files nobody claimed in time, so that no submission can claim one, and return them.
   *
   * Every file neither `claimed` nor `collecting` that was created before `beforeIso`, that no saved
   * draft holds, and that no draft took hold of or let go of at or after `beforeIso`, is moved to
   * `collecting`; the files returned are those and every other already `collecting`, whatever its
   * age — one a pass took and did not finish. A file's day counts from the later of its offer and
   * its last stamp, so one a draft let go of is kept a day from then, not from its offer
   * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)). ATOMIC, as the claim in `insertSubmission` is and for
   * its reason: a claim and a pass both find a file `stored`, and only the storage can decide which
   * of them has it. One that reads the files and then moves them leaves a claim committed in
   * between to be collected under its submission
   * ([0270](../../../docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).
   *
   * **The collector yields to a respondent: it never waits.** A file another transaction is
   * writing — a claim not yet committed, another pass's take — is left out, not waited for, so a
   * take can never be one half of a deadlock with a claim, whose loser would be a respondent's
   * `500`. The next pass takes such a file if it is still not claimed. On PostgreSQL,
   * `FOR UPDATE SKIP LOCKED`.
   */
  takeAbandonedFiles(beforeIso: string): Promise<FileRecord[]>
  /**
   * Delete the rows of those of these files that are `collecting`, once their bytes are removed; no
   * other. However many: a pass can take more files than one statement can name.
   */
  deleteFiles(ids: readonly string[]): Promise<void>
  webhooksForForm(formId: string): Promise<WebhookRecord[]>
  insertWebhook(record: WebhookRecord): Promise<void>
  /** Health, after an attempt. The record is the breaker's only memory. */
  updateWebhook(record: WebhookRecord): Promise<void>
  listWebhooks(): Promise<WebhookRecord[]>
  /**
   * Deliveries that ran out of attempts.
   *
   * Dead, not deleted: the row is the evidence that something was supposed to
   * be sent and never arrived. Without a way to list them the evidence is in
   * a table nobody looks at, which is the same as not having it.
   */
  deadDeliveries(limit: number): Promise<DeliveryRecord[]>
  /** As `getFile`: `undefined` for an id no delivery has, whatever its shape, since it arrives from a URL. */
  getDelivery(id: string): Promise<DeliveryRecord | undefined>
  /** Oldest first, only those due. */
  claimDueDeliveries(nowIso: string, limit: number): Promise<DeliveryRecord[]>
  updateDelivery(record: DeliveryRecord): Promise<void>
  listSubmissions(): Promise<SubmissionRecord[]>
  /** Newest first. */
  listSubmissionsByForm(formId: string): Promise<SubmissionRecord[]>
  /**
   * At most `limit` of a form's submissions, newest first by time and then by id, and only those
   * listed after `before` in that order (0222). Bounded by an index rather than a count of rows
   * to skip, so a page costs the same at the end of a long list as at its start.
   */
  pageSubmissionsByForm(formId: string, limit: number, before?: SubmissionPlace): Promise<SubmissionRecord[]>
  listVersionsByForm(formId: string): Promise<FormVersionRecord[]>
  /**
   * Save a draft, and make the files it holds exactly those of `files` it can hold, answering which.
   *
   * A draft holds a file of its own form that is `stored`; any other id in `files` — a file taken,
   * claimed, not yet received, another form's, or none at all — is not held, and is left out of
   * `held`. The files the draft held before and does not now are released. A file it takes hold of
   * anew, or lets go of, is stamped with `record.updatedAt`, from which the collector counts its day;
   * one it held already and still holds is not stamped again, since the hold was stamped when it was
   * made — but it is kept from a take until the save commits, because the draft's response can
   * delete the hold meanwhile without waiting for the save. A `held` that names a file a pass has
   * taken is the defect this port exists to prevent. On PostgreSQL, `FOR KEY SHARE`
   * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
   *
   * ATOMIC, as the take is and for its reason: a save and a pass both find a file `stored`, and only
   * the storage can decide which has it. The save waits for a take another transaction is making of
   * a file it names, and holds the file only if the take rolls back; a pass never waits for a save.
   * Two saves of one draft at once each leave the draft and its holds as one of them wrote them:
   * whichever wrote last.
   */
  keepDraft(record: DraftRecord, files: readonly string[]): Promise<{ held: readonly string[] }>
  /** The draft, expired or not: whether an expired one is answered is the use-case's to decide. */
  getDraft(formId: string, draftId: string): Promise<DraftRecord | undefined>
  /**
   * Delete every draft whose `expiresAt` is at or before `nowIso`, releasing the files it held from
   * `nowIso`, and answer how many went.
   *
   * **The sweep never waits**, as the collector does not: a draft a save is writing, or a file a claim
   * is, is left to the next sweep rather than waited for, so a sweep can never be one half of a
   * deadlock with a respondent. A file left so is released all the same, without its stamp, and its
   * day counts from its last one. On PostgreSQL, `FOR UPDATE SKIP LOCKED`.
   */
  deleteExpiredDrafts(nowIso: string): Promise<number>
  insertUser(record: UserRecord): Promise<void>
  getUserByEmail(email: string): Promise<UserRecord | undefined>
  /** As `getUserByEmail`: `undefined` for an id no user has, whatever its shape, since it arrives from a URL or a token. */
  getUserById(id: string): Promise<UserRecord | undefined>
  listUsers(): Promise<UserRecord[]>
  /**
   * Disable or re-enable an account. Disabling also bumps `credentialsVersion`, so a
   * session issued before it stays refused after a later enable. Returns false when no
   * user has the id.
   */
  setUserDisabled(id: string, disabledAt: string | null): Promise<boolean>
  /**
   * Replace the password hash and bump `credentialsVersion`, so sessions issued under
   * the old password are refused. Returns false when no user has the id.
   */
  setUserPassword(id: string, passwordHash: string): Promise<boolean>
  insertApiKey(record: ApiKeyRecord): Promise<void>
  listApiKeys(): Promise<ApiKeyRecord[]>
  /** As `getUserById`: `undefined` for an id no key has, since it arrives from a URL. */
  getApiKey(id: string): Promise<ApiKeyRecord | undefined>
  findApiKeysByPrefix(prefix: string): Promise<ApiKeyRecord[]>
  revokeApiKey(id: string, atIso: string): Promise<void>
}
