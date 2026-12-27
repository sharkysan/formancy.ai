import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import type { SchemaError } from '@formancy/spec/validate'
import type { ServerDeps } from './deps.js'
import { resolveForm } from './use-cases.js'
import type { ResolvedForm } from './use-cases.js'
import { createFormEngine } from '@formancy/core'
import {
  callVersionErrors,
  crossWidthComparisons,
  expressionProblems,
  misshapenTemporalLiterals,
  requiredContainers,
  unknownReferences,
} from '@formancy/core/authoring'
import { sourceNamesIn } from './options-membership.js'
import { examplesThatStopHolding } from './examples.js'
import type { AuditEntry } from './audit.js'
import type { Actor } from './auth.js'
import type { FormVersionRecord } from './ports.js'
import { unsafePatterns } from './redos.js'
import type { UnsafePattern } from './redos.js'

/**
 * Publishing a form: the save gate, and who may overwrite whom.
 *
 * Its own file because `use-cases.ts` had become the place every family went,
 * and the size budget refused the next thing added to it — the entry already
 * said the seam was one use-case family per file, and this is the family.
 */
export type PublishOutcome = Published | PublishRefusal

export interface Published {
  ok: true
  formId: string
  versionId: string
  version: number
  schemaHash: string
  /**
   * Things worth telling the publisher that are not grounds to refuse.
   *
   * Always present, empty when there is nothing to say, so a caller reads a
   * list rather than branching on whether there is one. Sentences rather
   * than codes: the only consumers are a person reading a CLI, an admin
   * screen or a log, and a code would need a catalogue nobody would write
   * ([0097](../../../docs/decisions/0097-a-publish-may-warn.md)).
   */
  warnings: readonly string[]
}

export type PublishRefusal =
  | { ok: false; kind: 'invalid_schema'; errors?: SchemaError[] }
  | { ok: false; kind: 'invalid_logic'; message: string }
  | { ok: false; kind: 'unsafe_pattern'; patterns: UnsafePattern[] }
  /** The document names a list this deployment has never heard of. */
  | { ok: false; kind: 'unknown_options_source'; sources: string[] }
  /**
   * Somebody else published while this editor was editing.
   *
   * The same kind and the same body the submission path uses, deliberately: a
   * client that already knows how to handle one stale version handles both.
   */
  | { ok: false; kind: 'version_changed'; current?: ResolvedForm }
  /**
   * This exact document is already a version of this form, and not the current
   * one — somebody republishing an older version to undo a bad publish.
   *
   * `UNIQUE (form_id, schema_hash)` is what makes republishing the CURRENT
   * document idempotent rather than a version factory, and it refuses this too:
   * without this branch the insert raised and the route answered **500**. A
   * published version is immutable and cannot be published twice
   * ([0025](../../../docs/decisions/0025-immutability-in-the-database.md)), so
   * the honest answer names the version it already is.
   */
  | { ok: false; kind: 'already_published'; version: number }

/**
 * Publish a schema as a form's next version.
 *
 * This is the save gate: structural validation, then the ENGINE's own compile
 * — type-checked expressions, kind policies and the cycle graph — so a form
 * that can loop or read a ghost field is refused here and never persisted.
 * Republishing the identical document is idempotent, because "deploy again"
 * must never manufacture a version.
 */
export async function publishForm(
  deps: ServerDeps,
  input: {
    path: string
    schema: unknown
    actor?: Actor
    /**
     * The hash of the version this edit started from, when there was one.
     *
     * **Optional, and that is the decision.** A script, the CLI and an agent
     * publish a document they composed rather than one they opened, and have
     * nothing to declare; requiring it would make every one of them read the
     * current version first to satisfy a rule about editors. What declares is
     * the thing that OPENED a version — the builder — and declaring is how it
     * asks to be told it has been overtaken.
     *
     * `null` declares that there was none: the form is being begun, and a form that has come to this path
     * since is somebody else's (0298).
     */
    basedOnSchemaHash?: string | null
    /** The request this publish is answering, which its audit row names (`AuditEntry.requestId`). */
    requestId?: string
  },
): Promise<PublishOutcome> {
  const judged = await judgeDocument(deps, input.schema)
  if (!judged.ok) return judged

  /*
   * Read optimistically, write conditionally (0266). An attempt decides from what it read and
   * writes only while the form is still that, so another publish landing anywhere in between —
   * while the versions are listed, the number taken, the examples run — leaves it unwritten, and
   * it starts again from a fresh read. Answered as though the two had come one after the other:
   * one that declared its base meets 0092's refusal, or the republish that changes nothing; one
   * that declared nothing lands as the next version, as it would have a moment later.
   */
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const outcome = await attemptPublish(deps, input, judged)
    if (outcome !== undefined) return outcome
  }
  return overtaken(deps, input.path)
}

/** Overtaken on every attempt: the form is being published faster than this publish completes, and what is current now is a better answer than holding the request for the next. */
export async function overtaken(deps: ServerDeps, path: string): Promise<PublishRefusal> {
  const current = await resolveForm(deps, path)
  return { ok: false, kind: 'version_changed', ...(current === undefined ? {} : { current }) }
}

/** A document that may be published on this deployment, and what is worth saying of it all the same. */
export interface PublishableDocument {
  readonly ok: true
  readonly schema: FormSchema
  readonly hash: string
  readonly warnings: readonly string[]
}

/**
 * Whether a document may be published on this deployment, whatever form it is for.
 *
 * The save gate itself, asked by a publish and by the preview of one, so that a preview cannot say yes to what the publish
 * then refuses.
 */
export async function judgeDocument(deps: ServerDeps, document: unknown): Promise<PublishableDocument | PublishRefusal> {
  const validated = validateSchema(document)
  if (!validated.valid) return { ok: false, kind: 'invalid_schema', errors: validated.errors }
  const schema: FormSchema = validated.schema

  // The validator's version errors for what a rule calls, which it cannot read: a document saying
  // version 6 that calls what 7 added is one spec 6's readers refuse or misread (0255).
  const laterCalls = callVersionErrors(schema)
  if (laterCalls.length > 0) return { ok: false, kind: 'invalid_schema', errors: laterCalls }

  try {
    createFormEngine({ schema, capabilities: deps.capabilities })
  } catch (error) {
    return {
      ok: false,
      kind: 'invalid_logic',
      message: error instanceof Error ? error.message : String(error),
    }
  }

  // Expressions that compile and then fail for every value anybody enters.
  // The engine cannot refuse these — it declares leaves as `dyn` so that a
  // half-typed answer is not a type error, which also makes `seats * 4` look
  // fine until it runs. Refused here rather than at render, so a form already
  // published with the mistake keeps opening for whoever is filling it in.
  const problems = expressionProblems(schema)
  if (problems.length > 0) {
    return {
      ok: false,
      kind: 'invalid_logic',
      message: problems.map((problem) => problem.message).join('\n'),
    }
  }

  // A temporal answer compared across widths: refused where 0236's literals only warn, because
  // no valid document could declare a precision before spec 6, so nothing valid becomes invalid.
  const widths = crossWidthComparisons(schema)
  if (widths.length > 0) {
    return {
      ok: false,
      kind: 'invalid_logic',
      message: widths.map((found) => found.message).join('\n'),
    }
  }

  /*
   * And the ones that are worth saying rather than refusing.
   *
   * A rule reading a path no field provides is a real defect — it evaluates to
   * nothing for the life of an immutable version — and refusing it is not
   * available: documents valid today would become invalid tomorrow, and what a
   * reader accepts is the frozen version contract. So is a date or time compared
   * with text not written as its answers are, which holds at the wrong moment for
   * the life of the version (0236), and `required` on a group, which asks for nothing (0323). Computed before the storage branches below so
   * that every successful return carries the same answer, including the
   * idempotent one.
   */
  const doubtful = [...unknownReferences(schema), ...misshapenTemporalLiterals(schema), ...requiredContainers(schema)]
  const warnings = [...doubtful.map((found) => found.message), ...checksNobodyAnswers(schema, deps)]

  // Before the schema is persisted, because after it is there is no way to
  // time out a regular expression that has already started matching.
  const unsafe = await unsafePatterns(schema)
  if (unsafe.length > 0) {
    return {
      ok: false,
      kind: 'unsafe_pattern',
      patterns: unsafe,
    }
  }

  // The source names a document uses, checked against the vocabulary this deployment
  // actually has — but only when it HAS one. With no `optionsSources` configured the
  // server cannot judge, so publishing is allowed and the audit detail records the
  // names, which is what lets an operator compare them with their configuration.
  //
  // Caught here rather than at the first submission, because a published version is
  // frozen forever: a form naming a list nobody can resolve is a form whose select
  // renders a message instead of a chooser, and nothing would have said so.
  // Its own names: `constructor` is not a list because every object answers to it (0185).
  const sources = deps.optionsSources
  if (sources !== undefined) {
    const unknown = sourceNamesIn(schema).filter((name) => !Object.hasOwn(sources, name) || sources[name] === undefined)
    if (unknown.length > 0) return { ok: false, kind: 'unknown_options_source', sources: unknown }
  }

  return { ok: true, schema, hash: schemaHash(schema), warnings }
}

/**
 * The checks a document has this server ask that it does not have, one sentence for each field.
 *
 * Said and not refused, as a list nobody can resolve is only where the deployment has lists: a form may be published ahead of the
 * deployment that will answer it. But each is refused as long as nobody does (0086), so the form takes no response with an answer there.
 */
function checksNobodyAnswers(schema: FormSchema, { checks }: ServerDeps): string[] {
  return (schema.logic?.rules ?? []).flatMap(({ kind, check, target, runsOn }) =>
    kind !== 'check' || check === undefined || runsOn === 'client' || (checks !== undefined && Object.hasOwn(checks, check))
      ? []
      : [
          `This server has no check named "${check}", which the form has it ask about "${target}". Every response with an answer there is refused until it has one.`,
        ],
  )
}

/**
 * How many times a publish is attempted before it is refused as overtaken.
 *
 * Chosen, not measured. Each attempt after the first means another publish of the same form
 * landed while this one worked, and each runs the form's examples again. Two authors at once need
 * two attempts, and each further author one more; past a few, the form moves faster than one
 * publish runs. Only a publish that declared nothing can use more than two: one that declared its base is
 * answered by its second read, refused or the republish of what is there.
 */
export const ATTEMPTS = 3

/** What a publish would write: the form's next version, or a form of its own where there is none yet. */
export interface NextVersion {
  readonly kind: 'next'
  /** The form it is the next version of, with what is current there. Absent for the first. */
  readonly form?: { readonly id: string; readonly current?: FormVersionRecord; readonly replacing: string | null }
  readonly version: number
  /** Its warnings, and what stops holding among the examples the deployment keeps (0166). */
  readonly warnings: readonly string[]
}

/** That there is nothing to write, since the document is the version that is out. */
export interface AlreadyOut {
  readonly kind: 'out'
  readonly formId: string
  readonly current: FormVersionRecord
}

/**
 * What a publish of a document that may be published would come to, with the form as it is now.
 *
 * Reads and decides, and writes nothing: a publish writes what it says, and a preview shows it. `undefined` where the form
 * moved while it was being read, and a fresh read is needed.
 */
export async function standingOf(
  deps: ServerDeps,
  input: { path: string; basedOnSchemaHash?: string | null },
  { schema, hash, warnings }: PublishableDocument,
): Promise<NextVersion | AlreadyOut | PublishRefusal | undefined> {
  const existing = await deps.storage.getFormByPath(input.path)

  if (existing === undefined) {
    // A base declared for a form that has none is an editor working from something
    // this deployment never published — a path that was deleted, or the wrong
    // instance. Publishing anyway would make their document version 1 of a form
    // they believe already has a history. One that declared there is none is right.
    if (input.basedOnSchemaHash !== undefined && input.basedOnSchemaHash !== null) return { ok: false, kind: 'version_changed' }
    return { kind: 'next', version: 1, warnings }
  }

  // The version this publish replaces, as read: the write moves the form only from here.
  const replacing = existing.currentVersionId
  const current = replacing === null ? undefined : await deps.storage.getVersionById(replacing)
  if (current !== undefined && current.schemaHash === hash) return { kind: 'out', formId: existing.id, current }

  // AFTER the idempotent case on purpose. An editor whose document already
  // matches what is published has nothing to merge — somebody else wrote
  // exactly what they were going to write — and telling them to resolve a
  // conflict with themselves would be a worse answer than silence.
  if (input.basedOnSchemaHash !== undefined && input.basedOnSchemaHash !== (current?.schemaHash ?? null)) {
    return {
      ok: false,
      kind: 'version_changed',
      ...(current === undefined
        ? {}
        : {
            current: {
              formId: existing.id,
              versionId: current.id,
              version: current.version,
              schema: current.schema,
              schemaHash: current.schemaHash,
            },
          }),
    }
  }

  // An older version of this form already holds this exact document. The
  // unique index would raise on the insert and the route answered 500 —
  // reverting by republishing yesterday's document is a reasonable thing to
  // try, and it crashed.
  const already = (await deps.storage.listVersionsByForm(existing.id)).find((candidate) => candidate.schemaHash === hash)
  if (already !== undefined) {
    // A refusal writes nothing, so no write can say whether the form was still as read. One
    // that has moved since may have moved to this very document, which a fresh read answers as
    // the republish it is; refused, that would be "already published" of the current version.
    const now = await deps.storage.getFormByPath(input.path)
    if (now?.currentVersionId !== replacing) return undefined
    return { ok: false, kind: 'already_published', version: already.version }
  }

  const version = (await deps.storage.latestVersionNumber(existing.id)) + 1
  // The form's examples, against the version it has and this one: each that stops holding
  // is said, and nothing is refused for it (0166). A first publish has none to run, since
  // examples are kept beside a form the deployment already has.
  const stopped = await examplesThatStopHolding(deps.storage, existing.id, current, { schema, version })
  return { kind: 'next', form: { id: existing.id, replacing, ...(current === undefined ? {} : { current }) }, version, warnings: [...warnings, ...stopped] }
}

/**
 * One attempt at the storage half of a publish: read the form as it is now, decide, and write
 * only while it is still that. `undefined` when it was not — another publish moved it in between —
 * and then nothing was written.
 */
async function attemptPublish(
  deps: ServerDeps,
  input: { path: string; actor?: Actor; basedOnSchemaHash?: string | null; requestId?: string },
  judged: PublishableDocument,
): Promise<PublishOutcome | undefined> {
  const { schema, hash } = judged
  const standing = await standingOf(deps, input, judged)
  if (standing === undefined || 'ok' in standing) return standing
  if (standing.kind === 'out') {
    const { formId, current } = standing
    return { ok: true, formId, versionId: current.id, version: current.version, schemaHash: hash, warnings: judged.warnings }
  }

  const { form, version, warnings } = standing
  const versionId = deps.newId()
  const audit = publishAudit(deps, input, { path: input.path, version, hash, sources: sourceNamesIn(schema) })
  if (form !== undefined) {
    const written = await deps.storage.publishVersion({
      replacing: form.replacing,
      version: { id: versionId, formId: form.id, version, schema, schemaHash: hash },
      audit,
    })
    return written ? { ok: true, formId: form.id, versionId, version, schemaHash: hash, warnings } : undefined
  }

  const formId = deps.newId()
  // Written only while no form holds the path: another first publish of it may have landed since
  // this one found none, and then this is its next version, from a fresh read.
  const written = await deps.storage.publishVersion({
    form: {
      id: formId,
      path: input.path,
      // A newly published form is private. Opening it is a separate,
      // deliberate act through setFormAccess.
      accessSubmit: 'authenticated',
      allowedOrigins: null,
    },
    version: { id: versionId, formId, version, schema, schemaHash: hash },
    audit,
  })
  return written ? { ok: true, formId, versionId, version, schemaHash: hash, warnings } : undefined
}

/**
 * The audit row for a publish, built here so it can travel INSIDE the
 * transaction rather than being appended after it.
 *
 * Before this it was written by the route once all three storage calls had
 * returned, which meant a publish could half-apply and still be recorded as
 * having happened. Now it rolls back with everything else.
 */
function publishAudit(
  deps: ServerDeps,
  input: { actor?: Actor; requestId?: string },
  about: { path: string; version: number; hash: string; sources: readonly string[] },
): AuditEntry {
  return {
    id: deps.newId(),
    at: deps.nowIso(),
    action: 'form.published',
    subject: about.path,
    ...(input.actor === undefined ? {} : { actorKind: input.actor.kind, actorId: input.actor.id }),
    ...(input.requestId === undefined ? {} : { requestId: input.requestId }),
    detail: {
      version: about.version,
      schemaHash: about.hash,
      /*
       * The lists this version needs the deployment to resolve, named in the record that
       * freezes it -- and only when there are any, so an ordinary form's audit row does
       * not grow a field saying "none".
       *
       * `SAFETY-ANALYSIS.md` A7 tells a manufacturer to treat `optionsSource` as a
       * per-field weakening of A6's guarantee, "enumerable from the publish audit
       * detail". It was not: this recorded the version and the hash and nothing else, so
       * the document described a record that did not exist. Written here rather than the
       * sentence being softened, because an operator comparing a form's sources with
       * their own configuration is exactly the use the sentence names.
       *
       * Joined into a string because an audit detail is flat by design -- one level, no
       * nesting, so a reader never has to walk it.
       */
      ...(about.sources.length === 0 ? {} : { optionsSources: [...about.sources].sort().join(', ') }),
    },
  }
}
