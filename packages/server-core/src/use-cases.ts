import { getAt } from '@formancy/core'
import { diffSchemas } from '@formancy/spec'
import type { Change, FormSchema } from '@formancy/spec'
import { accessChangeDetail } from './access.js'
import { auditedBy } from './audit.js'
import type { Actor } from './auth.js'
import { draftKey, sameToken, submissionToken } from './signing.js'
import type { ServerDeps } from './deps.js'
import type { DraftRecord, FormAccess } from './ports.js'
import { namedFileIds } from './uploads.js'
import { rolesFor } from './who-is-filling.js'
import type { ResolveSenderRoles } from './who-is-filling.js'
import { pathsSetAside, questionsSetAside } from './set-aside.js'
import type { QuestionSetAside } from './set-aside.js'

/**
 * The backend's use-cases, framework-free.
 *
 * Identity and time are injected like every other capability: the server pins
 * one clock per request, so a submission can be replayed later and produce the
 * same computed values byte for byte. Nothing here reads Date.now or crypto.
 */

export interface ResolvedForm {
  formId: string
  versionId: string
  version: number
  schema: FormSchema
  schemaHash: string
}

export async function resolveForm(deps: ServerDeps, path: string): Promise<ResolvedForm | undefined> {
  const form = await deps.storage.getFormByPath(path)
  if (form === undefined || form.currentVersionId === null) return undefined
  const current = await deps.storage.getVersionById(form.currentVersionId)
  if (current === undefined) return undefined
  return {
    formId: form.id,
    versionId: current.id,
    version: current.version,
    schema: current.schema,
    schemaHash: current.schemaHash,
  }
}

/**
 * Change who may submit a form, and from where.
 *
 * Separate from publishing on purpose: access is a property of the deployment,
 * and changing it must not mint a new immutable form version or invalidate the
 * schema hash every client is holding.
 *
 * Sets the whole of it: `allowedOrigins` left out is no allowlist, not the list
 * kept. The audit row goes to the storage to commit with the change, as a
 * publish's does, built from the access the write replaced, which only the
 * write knows: a change whose row cannot be written is not made (0279).
 */
export async function setFormAccess(
  deps: ServerDeps,
  /** `actor` and `requestId` are who asked and in which request, which the audit row names. */
  input: { path: string; submit: 'authenticated' | 'public'; allowedOrigins?: string[]; actor?: Actor; requestId?: string },
): Promise<{ ok: boolean }> {
  const form = await deps.storage.getFormByPath(input.path)
  if (form === undefined) return { ok: false }

  const after: FormAccess = { accessSubmit: input.submit, allowedOrigins: input.allowedOrigins ?? null }
  const before = await deps.storage.updateFormAccess(form.id, after, (replaced) => ({
    id: deps.newId(),
    at: deps.nowIso(),
    ...(input.requestId === undefined ? {} : { requestId: input.requestId }),
    ...auditedBy(input.actor, { action: 'form.access.changed', subject: input.path, detail: accessChangeDetail(replaced, after) }),
  }))
  // The form was found a moment ago, so a storage that now finds none was built wrong, or the form
  // was deleted around the server, and either may have made the change. A 404 would say nothing
  // happened and leave no line in the log; thrown, it is a 500 the log names. `undefined` is what a
  // storage written in JavaScript before the port answered anything answers, having made the change
  // and kept no entry; taken for a change made, it would be a 204 for a change no entry records.
  if (before === null || before === undefined)
    throw new StorageLostFormError(`The storage found no form to change the access of, where it had just found "${input.path}".`)
  return { ok: true }
}

/**
 * A storage that found no form to change the access of, where `setFormAccess` had just found it.
 *
 * A class of its own so the log's line names it: the log keeps a fault's kind, never its message
 * (0168), and a plain `Error` would say nothing of what happened.
 */
export class StorageLostFormError extends Error {
  override readonly name = 'StorageLostFormError'
}

export interface ListedSubmission {
  id: string
  version: number
  submittedAt: string
  data: unknown
}

/** The submissions of one form, newest first, each tagged with the schema
 *  version that produced it. Undefined for an unknown form: the caller must
 *  404, and an empty list would lie about that. */
export async function listSubmissions(deps: ServerDeps, path: string): Promise<ListedSubmission[] | undefined> {
  const form = await deps.storage.getFormByPath(path)
  if (form === undefined) return undefined

  const versions = await deps.storage.listVersionsByForm(form.id)
  const versionNumberById = new Map(versions.map((version) => [version.id, version.version]))

  const records = await deps.storage.listSubmissionsByForm(form.id)
  return records.map((record) => ({
    id: record.id,
    version: versionNumberById.get(record.formVersionId) ?? 0,
    submittedAt: record.submittedAt,
    data: record.data,
  }))
}

/**
 * Every submission of a form as CSV, columns UNIONED across schema versions:
 * the current version's columns lead in its own order, and columns that only
 * exist in older versions follow — data outlives the field that collected it,
 * and an export that silently dropped extinct columns would lose it.
 *
 * A repeater is one column carrying its rows as JSON: rows-per-cell beats
 * exploding one submission across several CSV lines, which breaks every
 * spreadsheet join a business user will try.
 */
export async function exportCsv(deps: ServerDeps, path: string): Promise<string | undefined> {
  const form = await deps.storage.getFormByPath(path)
  if (form === undefined) return undefined

  const versions = await deps.storage.listVersionsByForm(form.id)
  const versionNumberById = new Map(versions.map((version) => [version.id, version.version]))

  const columns: string[] = []
  const seen = new Set<string>()
  for (const version of versions) {
    for (const column of dataColumns(version.schema)) {
      if (!seen.has(column)) {
        seen.add(column)
        columns.push(column)
      }
    }
  }

  const records = await deps.storage.listSubmissionsByForm(form.id)
  const lines = [['id', 'submittedAt', 'version', ...columns].map(csvCell).join(',')]
  for (const record of records) {
    const cells = [
      record.id,
      record.submittedAt,
      String(versionNumberById.get(record.formVersionId) ?? 0),
      ...columns.map((column) => cellValue(record.data, column)),
    ]
    lines.push(cells.map(csvCell).join(','))
  }
  return lines.join('\n') + '\n'
}

/** One column per collected answer: leaves as dotted paths through groups,
 *  a repeater as a single column, pages transparent as always. */
function dataColumns(schema: FormSchema): string[] {
  const columns: string[] = []
  const walk = (fields: readonly FormSchema['model']['fields'][number][], prefix: string): void => {
    for (const field of fields) {
      if (field.type === 'page') walk(field.fields ?? [], prefix)
      else if (field.type === 'group') walk(field.fields ?? [], `${prefix}${field.key}.`)
      else columns.push(`${prefix}${field.key}`)
    }
  }
  walk(schema.model.fields, '')
  return columns
}

/** The answer a submission holds at a column, read as the engine reads one: its own, so an
 *  unanswered `constructor` is an empty cell and not `function Object` (0185). */
function cellValue(data: unknown, column: string): string {
  const current = getAt(data, column.split('.'))
  if (current === undefined || current === null) return ''
  if (typeof current === 'object') return JSON.stringify(current)
  if (typeof current === 'string' && FORMULA_STARTERS.has(current.charAt(0))) {
    // Spreadsheets execute a cell that starts like a formula. A submission is
    // attacker-controlled and this file is opened by exactly the person worth
    // attacking, so neutralise with the apostrophe convention. Only strings:
    // a number cannot smuggle a formula, and a quoted -5 would break every
    // numeric column.
    return "'" + current
  }
  return typeof current === 'string' ? current : typeof current === 'number' || typeof current === 'boolean' ? String(current) : ''
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

/**
 * Start a draft: the server picks the id, and signs it.
 *
 * The id is the server's because an id a caller supplies is an id a caller can
 * enumerate — and enumerating them was enough to read other people's
 * part-filled answers.
 *
 * A draft is one response, so it comes with the token that response is sent with, naming the
 * draft's own id ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)). Resuming
 * hands back the same one, so a response whose answer was lost and is sent again after a reload
 * is refused as already sent rather than stored twice.
 */
export async function startDraft(deps: ServerDeps, input: { path: string }): Promise<{ draftId: string; token: string; submissionToken: string } | undefined> {
  const current = await resolveForm(deps, input.path)
  if (current === undefined) return undefined

  const draftId = deps.newId()
  return {
    draftId,
    token: draftKey(deps.draftSecret, current.formId, draftId),
    submissionToken: submissionToken(deps.draftSecret, current.formId, draftId),
  }
}

/**
 * How many days a saved draft is kept after its last save, unless the deployment says otherwise.
 *
 * Thirty, because a draft is somebody coming back to a form they began, and a month is long enough
 * for the forms this serves to be finished and short enough that what an abandoned draft holds — its
 * answers, and the files it names — does not stay for ever
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 */
export const DRAFT_LIFETIME_DAYS = 30

const DAY_MS = 86_400_000

/**
 * Write a draft, and hold exactly the files its answers name that it can hold, answering the ids it
 * named and does not hold — the ones its response would be refused for as `unknown_file`.
 *
 * The answers are read by `namedFileIds`, the walk the response's claim reads them by, so that the
 * draft holds what its response would claim and nothing else (0271).
 */
async function writeDraft(deps: ServerDeps, record: DraftRecord, schema: FormSchema): Promise<string[]> {
  const named = namedFileIds(schema, record.data)
  const { held } = await deps.storage.keepDraft(record, named)
  const holding = new Set(held)
  return named.filter((id) => !holding.has(id))
}

/** Whether `draft` has outlived its lifetime at `nowIso`: from that moment it is not there. */
const expired = (draft: DraftRecord, nowIso: string): boolean => Date.parse(draft.expiresAt) <= Date.parse(nowIso)

/**
 * Save (or re-save) a partial form, bound to the CURRENT version. Undefined for an unknown form.
 *
 * A save is a draft's lease renewed: it is kept a lifetime from now, and holds the files its answers
 * name, so the collector leaves them while the draft is kept. A file it names and cannot hold — taken
 * by the collector, claimed by another response, not yet received — does not stop the save: the
 * answers are kept, and `unknownFiles` names the file, so a page can ask for it again now rather than
 * at the response's refusal (0271). A draft that expired and is saved again is saved as a draft that
 * was never there would be: the answers it carries, under its key.
 */
export async function saveDraft(
  deps: ServerDeps,
  input: { path: string; draftId: string; token: string; data: unknown },
): Promise<{ version: number; saved: boolean; unknownFiles?: readonly string[] } | undefined> {
  const current = await resolveForm(deps, input.path)
  if (current === undefined) return undefined

  // Refused before the write, not after it. Overwriting is the worse half of
  // this: the person whose draft it is then submits the substituted content
  // under their own name, and nothing anywhere says otherwise.
  if (!sameToken(input.token, draftKey(deps.draftSecret, current.formId, input.draftId))) {
    return { version: current.version, saved: false }
  }

  const now = deps.nowIso()
  const lifetime = deps.draftLifetimeDays ?? DRAFT_LIFETIME_DAYS
  const record: DraftRecord = {
    id: input.draftId,
    formId: current.formId,
    formVersionId: current.versionId,
    data: input.data,
    updatedAt: now,
    expiresAt: new Date(Date.parse(now) + lifetime * DAY_MS).toISOString(),
  }
  const unknownFiles = await writeDraft(deps, record, current.schema)
  return { version: current.version, saved: true, ...(unknownFiles.length === 0 ? {} : { unknownFiles }) }
}

export interface DraftMigration {
  severity: 'lossy'
  /** Everything the two versions differ in, for whoever runs the form. */
  changes: Change[]
  /** What to tell the respondent: the questions they had answered that are no longer on it. */
  setAside: QuestionSetAside[]
}

export type ResumeOutcome =
  | {
      outcome: 'resumed'
      version: number
      schema: FormSchema
      schemaHash: string
      data: unknown
      /** Present when the rebind lost something; absent for a silent rebind. */
      migration?: DraftMigration
      /** What the response is sent with: the same on every resume, naming the draft's id. */
      submissionToken: string
      /** The roles whoever resumes it is judged by, as `FormToFill.roles` (0263). */
      roles?: readonly string[]
    }
  | {
      /** The schema changed in a way no automatic rebind survives: the draft
       *  comes back against ITS OWN version, and the caller offers a restart. */
      outcome: 'readOnly'
      version: number
      schema: FormSchema
      data: unknown
      /** The roles its own version is drawn for, when that version asks. */
      roles?: readonly string[]
    }

/**
 * Resume a draft — and migrate it LAZILY if the form was republished since,
 * which is versioning rule five: never migrate eagerly on publish, because
 * most drafts are abandoned and eager migration multiplies every publish by
 * every draft.
 *
 * diffSchemas drives the decision: `compatible` rebinds silently, `lossy`
 * rebinds with a report — declared renames carry their value to the new key,
 * removed fields move their value into `__orphaned` rather than deleting it, as does one turned into
 * something that keeps no answer —
 * and `breaking` refuses to rebind at all. A successful rebind is persisted,
 * so the migration runs once, not on every resume.
 *
 * Given `senderRoles`, a form that asks who is filling it in is handed out with the roles of whoever
 * resumes it (0263), asked BEFORE a rebind is written: the report goes out with the resume that
 * writes the rebind and with no other, so a failure to answer after the write would leave the draft
 * moved and its report lost.
 */
export async function resumeDraft(
  deps: ServerDeps,
  input: { path: string; draftId: string; token: string; senderRoles?: ResolveSenderRoles },
): Promise<ResumeOutcome | undefined> {
  const current = await resolveForm(deps, input.path)
  if (current === undefined) return undefined

  // Checked before the lookup, and answered identically to a draft that is not
  // there: replying differently would confirm which ids exist.
  if (!sameToken(input.token, draftKey(deps.draftSecret, current.formId, input.draftId))) {
    return undefined
  }

  // An expired draft is a draft that is not there, whether or not the sweep has reached it yet: the
  // lifetime the deployment states is the one a respondent meets, not the sweep's hour (0271).
  const draft = await deps.storage.getDraft(current.formId, input.draftId)
  if (draft === undefined || expired(draft, deps.nowIso())) return undefined

  const sendWith = submissionToken(deps.draftSecret, current.formId, draft.id)
  if (draft.formVersionId === current.versionId) {
    const roles = await rolesFor(current, input.senderRoles)
    return {
      outcome: 'resumed',
      version: current.version,
      schema: current.schema,
      schemaHash: current.schemaHash,
      data: draft.data,
      submissionToken: sendWith,
      ...(roles === undefined ? {} : { roles }),
    }
  }

  const draftVersion = await deps.storage.getVersionById(draft.formVersionId)
  if (draftVersion === undefined) return undefined

  const changes = diffSchemas(draftVersion.schema, current.schema)
  const severity = changes.reduce<'compatible' | 'lossy' | 'breaking'>(
    (worst, change) => (SEVERITY_RANK[change.severity] > SEVERITY_RANK[worst] ? change.severity : worst),
    'compatible',
  )

  if (severity === 'breaking') {
    // Drawn against its own version, so that version's document is the one asked about.
    const roles = await rolesFor(draftVersion, input.senderRoles)
    return {
      outcome: 'readOnly',
      version: draftVersion.version,
      schema: draftVersion.schema,
      data: draft.data,
      ...(roles === undefined ? {} : { roles }),
    }
  }

  // Before the write: a failure here leaves the draft as it was, for a resume that reports the change.
  const roles = await rolesFor(current, input.senderRoles)
  const migrated = migrateDraftData(draft.data, current.schema, pathsSetAside(draftVersion.schema, current.schema, changes))

  // The rebind is the server's write, not the respondent's save: it keeps the draft's expiry, and
  // holds what the migrated answers name — a file whose field was removed moves to `__orphaned`,
  // which no file field reads, and is released.
  await writeDraft(deps, { ...draft, formVersionId: current.versionId, data: migrated, updatedAt: deps.nowIso() }, current.schema)

  return {
    outcome: 'resumed',
    version: current.version,
    schema: current.schema,
    schemaHash: current.schemaHash,
    data: migrated,
    ...(severity === 'lossy' ? { migration: { severity, changes, setAside: questionsSetAside(draftVersion.schema, current.schema, draft.data) } } : {}),
    submissionToken: sendWith,
    ...(roles === undefined ? {} : { roles }),
  }
}

const SEVERITY_RANK = { compatible: 0, lossy: 1, breaking: 2 } as const

const FORMULA_STARTERS = new Set(['=', '+', '-', '@', String.fromCharCode(9), String.fromCharCode(13)])

function migrateDraftData(data: unknown, currentSchema: FormSchema, setAside: readonly string[]): unknown {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return data
  const migrated: Record<string, unknown> = structuredCloneJson(data as Record<string, unknown>)

  // Declared renames first: the value follows the field to its new key.
  applyRenames(currentSchema.model.fields, migrated)

  // Then removals: the value moves aside instead of vanishing. Only top-level
  // and group paths move; row members stay inside their (possibly orphaned)
  // repeater value, which travels as a whole.
  const orphaned: Record<string, unknown> = {}
  for (const dataPath of setAside) {
    if (dataPath.includes('[]')) continue
    const value = takeAtDottedPath(migrated, dataPath)
    if (value !== undefined) orphaned[dataPath] = value
  }
  if (Object.keys(orphaned).length > 0) {
    migrated['__orphaned'] = {
      ...(migrated['__orphaned'] as Record<string, unknown> | undefined),
      ...orphaned,
    }
  }
  return migrated
}

function applyRenames(fields: FormSchema['model']['fields'], data: Record<string, unknown>): void {
  for (const field of fields) {
    if (field.type === 'page') {
      applyRenames(field.fields ?? [], data)
      continue
    }
    // What the draft holds as its own, not `in`: every object answers `constructor`, so a
    // rename to it was never applied and one from it moved `function Object` (0185).
    if (field.renamedFrom !== undefined && !Object.hasOwn(data, field.key) && Object.hasOwn(data, field.renamedFrom)) {
      data[field.key] = data[field.renamedFrom]
      delete data[field.renamedFrom]
    }
    const held = getAt(data, [field.key])
    if (field.type === 'group' && typeof held === 'object' && held !== null) {
      applyRenames(field.fields ?? [], held as Record<string, unknown>)
    }
  }
}

/** Remove and return the value at a dotted path, pruning nothing else — what the draft
 *  holds there as its own, never what every object inherits. */
function takeAtDottedPath(data: Record<string, unknown>, dottedPath: string): unknown {
  const segments = dottedPath.split('.')
  const parent = getAt(data, segments.slice(0, -1))
  const last = segments[segments.length - 1]!
  if (parent === null || typeof parent !== 'object' || Array.isArray(parent) || !Object.hasOwn(parent, last)) {
    return undefined
  }
  const value = (parent as Record<string, unknown>)[last]
  delete (parent as Record<string, unknown>)[last]
  return value
}

/** JSON-safe deep clone: draft data is JSON by construction, and this package
 *  runs without structuredClone in its lib on purpose. */
function structuredCloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export interface ListedForm {
  path: string
  title: string
  version: number
  schemaHash: string
}

/** Every form with its current version — the admin's landing view. */
export async function listForms(deps: ServerDeps): Promise<ListedForm[]> {
  const forms = await deps.storage.listForms()
  const listed: ListedForm[] = []
  for (const form of forms) {
    if (form.currentVersionId === null) continue
    const current = await deps.storage.getVersionById(form.currentVersionId)
    if (current === undefined) continue
    listed.push({
      path: form.path,
      title: current.schema.title,
      version: current.version,
      schemaHash: current.schemaHash,
    })
  }
  return listed
}

export interface ListedVersion {
  version: number
  schemaHash: string
  title: string
}

/** A form's version history, newest first — metadata only, because a history
 *  view rendering fifty full schemas would be its own denial of service. */
export async function listVersions(deps: ServerDeps, path: string): Promise<ListedVersion[] | undefined> {
  const form = await deps.storage.getFormByPath(path)
  if (form === undefined) return undefined
  const versions = await deps.storage.listVersionsByForm(form.id)
  return versions.map((version) => ({
    version: version.version,
    schemaHash: version.schemaHash,
    title: version.schema.title,
  }))
}

/** One version's document, or why there is none to give. */
export type FormVersionOutcome = { ok: true; version: number; schemaHash: string; schema: FormSchema } | { ok: false; kind: 'unknown_form' | 'unknown_version' }

/**
 * One published version's document, by its number (0207): what an older version's submissions are
 * read against, since they answered its questions and not the current one's. The history above
 * leaves documents out on purpose; this is one, asked for by name.
 *
 * **Looked up among this form's own versions**, so reading one form never reads another's: a
 * version of another form, by its id or by its number, is as unknown as one never made, and says
 * nothing about where else it exists.
 *
 * **One spelling per version** — the number's own decimal digits, no sign, no leading zero, no
 * fraction or exponent — so one document is not reachable under several addresses.
 */
export async function formVersion(deps: ServerDeps, path: string, version: string): Promise<FormVersionOutcome> {
  const form = await deps.storage.getFormByPath(path)
  if (form === undefined) return { ok: false, kind: 'unknown_form' }
  if (!/^[1-9]\d{0,8}$/.test(version)) return { ok: false, kind: 'unknown_version' }
  const found = (await deps.storage.listVersionsByForm(form.id)).find((candidate) => candidate.version === Number(version))
  if (found === undefined) return { ok: false, kind: 'unknown_version' }
  return { ok: true, version: found.version, schemaHash: found.schemaHash, schema: found.schema }
}
