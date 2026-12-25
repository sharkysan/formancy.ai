import { canonicalize } from '@formancy/spec'
import { checkMembership } from './options-membership.js'
import { maySubmit } from './access.js'
import { declaredAnswers, withFilesAsUploaded } from './declared-answers.js'
import { filesToClaim, namedFileIds, uploadedFiles } from './uploads.js'
import { resolveForm } from './use-cases.js'
import type { ResolvedForm } from './use-cases.js'
import { submissionToken, submissionTokenId } from './signing.js'
import type { ServerDeps } from './deps.js'
import { replay } from './replaying.js'
import { rolesFor } from './who-is-filling.js'
import type { ResolveSenderRoles } from './who-is-filling.js'

/**
 * Submitting a form: what a respondent is handed, the replay, and what is stored.
 *
 * Its own file because `use-cases.ts` named it as the next family to leave when its size
 * budget refused growth, and the submission is what grew.
 */

export type SubmissionOutcome =
  /** `leftOut` where something stood in it that no field asks for: where, and it is not kept (0315). */
  | { ok: true; id: string; canonicalData: unknown; leftOut?: readonly string[] }
  | { ok: false; kind: 'unknown_form' }
  | { ok: false; kind: 'version_changed'; current?: ResolvedForm }
  /** With the names of the checks the document has asked that this deployment does not have, which refuses it for good (0086). */
  | { ok: false; kind: 'invalid'; errors: Record<string, string[]>; checksMissing?: readonly string[] }
  /** The deployment would be asked about more of its answers than `checksPerResponse` allows, and has been asked about none. */
  | { ok: false; kind: 'too_many_checks'; asked: number; limit: number }
  /** The caller may not submit this form: not public, or not from this origin. */
  | { ok: false; kind: 'forbidden' }
  /**
   * A source that should have vouched for an answer could not.
   *
   * Failed closed and never accepted unchecked: a bogus value that is stored is
   * undetectable afterwards, while a refusal is retryable and the draft still holds
   * the answers.
   */
  | { ok: false; kind: 'source_unavailable'; source: string }
  /** An anonymous response arrived without the token its form was handed out with. */
  | { ok: false; kind: 'token_required' }
  /**
   * A token this server did not sign for this form: forged, another form's, or signed under
   * a key the deployment no longer has. Loading the form again hands out a good one.
   */
  | { ok: false; kind: 'token_invalid' }
  /** The response this token names is already stored, as `id`; nothing was stored again. */
  | { ok: false; kind: 'token_spent'; id: string }

/** A published form as a respondent is handed it: its current version, and what to send it with. */
export interface FormToFill extends ResolvedForm {
  /** Names the id the response will be stored under, signed for this form (0169). */
  submissionToken: string
  /**
   * The roles the reader is judged by, when the caller handed `senderRoles` and the form asks who is
   * filling it in (0263): what the browser's engine is built with. Absent otherwise.
   */
  roles?: readonly string[]
}

/**
 * The form a respondent fills in, with the token their response is sent with.
 *
 * A fresh id on every call, because every reading is a response that might be sent: two
 * people handed one token would find the second refused as already sent. Minting writes
 * nothing — an HMAC over the form and the id — so handing one to everybody who reads the form
 * costs this server a hash and fills no table
 * ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)).
 */
export async function formToFill(deps: ServerDeps, path: string, senderRoles?: ResolveSenderRoles): Promise<FormToFill | undefined> {
  const resolved = await resolveForm(deps, path)
  if (resolved === undefined) return undefined
  // Asked only of a form that asks, so a directory that is down touches no other (0263).
  const roles = await rolesFor(resolved, senderRoles)
  return { ...resolved, submissionToken: submissionToken(deps.draftSecret, resolved.formId, deps.newId()), ...(roles === undefined ? {} : { roles }) }
}

/**
 * Accept one submission: resolve the version the client says it rendered,
 * replay the engine over the submitted data, and store the CANONICAL result.
 *
 * The replay is the whole point. Computed values are recomputed and overwrite
 * whatever arrived; visibility is evaluated server-side and hidden branches
 * are stripped, so a client cannot smuggle data by lying about what was shown.
 * Client validation is UX; this is truth.
 *
 * And it is stored once. A response is stored under the id its token names, and the storage
 * refuses that id twice, so the same response sent again — a retry after an answer that never
 * arrived, a replay — is told it was sent rather than stored as somebody else
 * ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)).
 */
export async function createSubmission(
  deps: ServerDeps,
  input: {
    path: string
    declaredSchemaHash: string
    data: unknown
    /** Defaults to anonymous: the caller must prove otherwise, not the reverse. */
    actor?: 'anonymous' | 'authenticated'
    origin?: string
    requestId?: string
    /**
     * The token the form was handed out with. Required of an anonymous response. A signed-in
     * one may leave it out and is stored under a fresh id, as before; one it sends is checked
     * and spent like any other, because a token that is ignored when it is wrong is decoration.
     */
    token?: string
    /**
     * The sender's roles, as the caller resolves them: asked only for a replay about to judge a
     * document that asks who is filling it in, after the access policy, the token and the version,
     * so nothing is asked about a response refused before it is judged
     * ([0263](../../../docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
     * The replay is then judged with the answer rather than with `deps.capabilities.roles`. Absent,
     * it is judged with what `deps.capabilities` says.
     */
    senderRoles?: ResolveSenderRoles
  },
): Promise<SubmissionOutcome> {
  const form = await deps.storage.getFormByPath(input.path)
  if (form === undefined) return { ok: false, kind: 'unknown_form' }

  const actor = input.actor ?? 'anonymous'
  if (!maySubmit(form, actor, input.origin)) {
    return { ok: false, kind: 'forbidden' }
  }

  // Before the version and the replay: once a response is stored, nothing else about a second
  // send of it matters, and a refusal for something else would invite a third.
  let id: string
  if (input.token === undefined) {
    if (actor === 'anonymous') return { ok: false, kind: 'token_required' }
    id = deps.newId()
  } else {
    const named = submissionTokenId(deps.draftSecret, form.id, input.token)
    if (named === undefined) return { ok: false, kind: 'token_invalid' }
    if (await deps.storage.hasSubmission(named)) return { ok: false, kind: 'token_spent', id: named }
    id = named
  }

  const current = await resolveForm(deps, input.path)
  if (current === undefined) return { ok: false, kind: 'unknown_form' }

  if (input.declaredSchemaHash !== current.schemaHash) {
    // The thin slice's staleVersionPolicy is `reject`: the acceptCompatible
    // policy arrives with draft migration, driven by diffSchemas severity.
    return { ok: false, kind: 'version_changed', current }
  }

  // Here, where nothing but the replay is left to refuse it, and the document is known.
  const sender = await rolesFor(current, input.senderRoles)
  const { answers, leftOut } = declaredAnswers(current.schema, input.data)
  let judged = await judge(deps, current, answers, sender)
  if (!judged.ok) return judged
  // The rules read a file's name and size from the answers, on a page the answers walk past too. Where the response says another than was uploaded,
  // or names a file nobody uploaded, they are asked again about what is there: a page that sends what the upload was answered with, as the
  // renderers do, is judged once.
  const files = await uploadedFiles(deps.storage, current.formId, namedFileIds(current.schema, answers))
  // One that was there a moment ago and is a response's by now is refused as the claim below refuses it, and not left out: as sent already where
  // that response is this one, sent twice at once.
  const gone = judged.ids.filter((file) => !files.has(file))
  if (gone.length > 0) return (await deps.storage.hasSubmission(id)) ? { ok: false, kind: 'token_spent', id } : unknownFiles(gone)
  const uploaded = withFilesAsUploaded(current.schema, answers, files)
  if (canonicalize(uploaded) !== canonicalize(answers)) {
    judged = await judge(deps, current, uploaded, sender)
    if (!judged.ok) return judged
  }
  const { ids } = judged
  const canonical = withFilesAsUploaded(current.schema, judged.kept, files)

  // Queued in the SAME call that stores the submission, so one COMMIT decides
  // both. Posting after the insert returns gives the two failures a
  // self-hoster cannot debug: the webhook fired and the submission rolled
  // back, or the submission is stored and nothing was ever sent.
  const hooks = await deps.storage.webhooksForForm(current.formId)
  // The CANONICAL value, not the request body: the receiver sees what was
  // stored, with computed fields recomputed and hidden branches stripped.
  const body = JSON.stringify({ id, form: input.path, data: canonical })
  const queued = hooks.map((hook) => ({
    id: deps.newId(),
    webhookId: hook.id,
    submissionId: id,
    // Stable for every retry of this delivery, which is what lets a receiver
    // dedupe. A fresh id per attempt would turn our retry into their duplicate.
    eventId: deps.newId(),
    body,
    attempt: 0,
    nextAttemptAt: deps.nowIso(),
    state: 'pending' as const,
    lastError: null,
  }))

  const at = deps.nowIso()
  const written = await deps.storage.insertSubmission(
    {
      id,
      formId: current.formId,
      formVersionId: current.versionId,
      data: canonical,
      submittedAt: at,
    },
    queued,
    ids,
    // In the transaction, not after it: a submission that rolled back must
    // leave nothing behind saying it happened, and an audit row for a
    // submission nobody can find is worse than no row at all.
    //
    // No actor id — this route accepts anonymous submissions, and who
    // submitted is the form's own data rather than the audit log's business.
    // `actor` says only whether anybody was signed in.
    {
      id: deps.newId(),
      at,
      action: 'submission.created',
      subject: input.path,
      ...(input.requestId === undefined ? {} : { requestId: input.requestId }),
      // The version, so a reader can tell which schema this answered without
      // joining. Never the answers.
      detail: {
        submissionId: id,
        version: current.version,
        authenticated: input.actor === 'authenticated',
      },
    },
  )
  if (written.stored) return { ok: true, id, canonicalData: canonical, ...(leftOut.length === 0 ? {} : { leftOut }) }
  // Two sends of one response at once both found nothing stored above; the storage decided
  // which of them it is, and wrote nothing at all for the other.
  if (written.reason === 'id_taken') return { ok: false, kind: 'token_spent', id }
  // A file checked above was claimed by another response, or taken by the collector, before
  // this one's claim: refused as a retry would be, with nothing written (0270).
  return unknownFiles(written.files)
}

/** A response found fine: what is kept of it, and the files it names, for the storage to claim. */
interface Accepted {
  readonly ok: true
  readonly kept: unknown
  readonly ids: readonly string[]
}

/** Everything a response is refused for once it is known which form it answers: the document, the deployment's lists, and the files. */
async function judge(
  deps: ServerDeps,
  current: ResolvedForm,
  answers: unknown,
  sender: readonly string[] | undefined,
): Promise<Accepted | Extract<SubmissionOutcome, { ok: false }>> {
  const replayed = await replay(deps, current.schema, answers, sender)
  if (!replayed.ok) return replayed
  const { engine } = replayed

  // What is kept: the replay judged what the client sent, as the browser did, and keeps it without
  // what a page the answers walk past holds (0246).
  const kept = engine.submission()

  // Asked AFTER the engine and BEFORE anything is written, so a refusal stores
  // nothing. The engine cannot do this itself: a `optionsSource` field has no
  // document options to compare against, which is exactly what naming a source
  // means.
  // Against what was judged rather than what is kept: an answer on a page the answers walk past is
  // not stored, but the rules read it, so one its list does not offer is refused as on every release.
  const membership = await checkMembership(current.schema, engine.value(), deps.optionsSources)
  if (!membership.ok) {
    return membership.kind === 'invalid'
      ? { ok: false, kind: 'invalid', errors: membership.errors }
      : { ok: false, kind: 'source_unavailable', source: membership.source }
  }

  // Checked before the insert and claimed inside it. A submission naming a
  // file that is not hers is not a submission.
  const claimable = await filesToClaim(deps.storage, {
    schema: current.schema,
    formId: current.formId,
    data: kept,
  })
  if (!claimable.ok) return 'errors' in claimable ? { ok: false, kind: 'invalid', errors: claimable.errors } : unknownFiles(claimable.unknown)
  return { ok: true, kept, ids: claimable.ids }
}

/**
 * The refusal for a response naming files it cannot claim — none there, another form's, or no
 * longer `stored` — whether the check finds them so or the claim does.
 */
function unknownFiles(ids: readonly string[]): Extract<SubmissionOutcome, { ok: false }> {
  return { ok: false, kind: 'invalid', errors: { _files: [`unknown_file:${ids.join(',')}`] } }
}
