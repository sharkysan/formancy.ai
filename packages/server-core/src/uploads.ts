import { getAt } from '@formancy/core'
import type { BuiltInErrorCode } from '@formancy/core'
import { modelDataPaths } from '@formancy/spec'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { maySubmit } from './access.js'
import { flattenPages } from './pages.js'
import type { FileRecord, FormRecord, Storage } from './ports.js'

/**
 * The file lifecycle: offered, stored, and then claimed, or taken and collected.
 *
 * **Bytes are not the submission's problem.** A submission stores what each
 * file is and where it went, never the bytes themselves, so a submission read
 * back years later is small, self-describing, and still says what was attached
 * even if the object store has since been emptied.
 *
 * **The claim happens inside the submission's transaction.** A submission
 * exists if and only if the files it names are claimed against it. Anything
 * looser gives one of the two failures nobody can debug: a rolled-back
 * submission leaving files claimed against nothing, or an accepted submission
 * referencing files the collector is about to delete.
 *
 * **Nothing here touches a disk.** This package has no filesystem and no
 * object store; it decides what is rubbish and the host deletes it. That is
 * the same split every other port here makes, and it is why the whole
 * lifecycle is testable without either.
 */

export interface OfferDeps {
  storage: Storage
  now: () => Date
  newId: () => string
}

export interface OfferInput {
  schema: FormSchema
  /** The form, for the access check — the same one a submission passes. */
  form: FormRecord
  actor: 'anonymous' | 'authenticated'
  origin: string | undefined
  /** The field the file is for, as a data path: `evidence`, `people[].passport`. */
  field: string
  name: string
  size: number
  contentType: string
}

export type OfferOutcome =
  | { ok: true; file: FileRecord }
  | {
      ok: false
      reason: 'not_allowed' | 'unknown_field' | 'not_a_file_field' | 'too_large' | 'not_accepted'
    }

/**
 * Agree where a file will go, and refuse it before a byte is sent.
 *
 * Checking here rather than after the upload is the difference between
 * refusing a 2 GB file and receiving one first. The browser's own `accept` and
 * size limits are a convenience for the person filling the form in; these are
 * the rule, because somebody posting to the endpoint directly has neither.
 */
export async function offerUpload(deps: OfferDeps, input: OfferInput): Promise<OfferOutcome> {
  // The same gate the submission passes, and the same function — a form
  // nobody may submit to is not a form anybody may upload to either, or the
  // store becomes free disk for whoever finds the path. Two copies of that
  // rule is one copy that gets forgotten.
  if (!maySubmit(input.form, input.actor, input.origin)) return { ok: false, reason: 'not_allowed' }

  const def = fileFieldAt(input.schema, input.field)
  if (def === undefined) return { ok: false, reason: 'unknown_field' }
  if (def.type !== 'file') return { ok: false, reason: 'not_a_file_field' }

  if (def.maxFileSize !== undefined && input.size > def.maxFileSize) {
    return { ok: false, reason: 'too_large' }
  }
  if (!accepted(def.accept, input.name, input.contentType)) {
    return { ok: false, reason: 'not_accepted' }
  }

  const id = deps.newId()
  const file: FileRecord = {
    id,
    formId: input.form.id,
    name: input.name,
    size: input.size,
    contentType: input.contentType,
    // Built from the id and the form, never from the submitted name. The name
    // is display only and may be anything at all, including `../../etc/passwd`.
    storageKey: `${input.form.id}/${id}`,
    state: 'offered',
    createdAt: deps.now().toISOString(),
    submissionId: null,
    receivingUntil: null,
  }

  await deps.storage.insertFile(file)
  return { ok: true, file }
}

/** What a deployment's scanner says about an upload's bytes. */
export type ScanVerdict = { clean: true } | { clean: false; finding: string }

/**
 * A deployment's virus scanner, asked about an upload's bytes before they are kept.
 *
 * A port because the deployment supplies it and there are two: the ClamAV adapter in
 * `@formancy/server`, and the doubles that test this decision. **Throwing means it could
 * not be asked** — a connection refused, a timeout — and never that the file is clean.
 */
export interface Scanner {
  scan(file: { name: string; contentType: string; size: number }, bytes: Uint8Array): Promise<ScanVerdict>
}

export type ScreenOutcome =
  | { ok: true }
  | { ok: false; reason: 'refused'; finding: string }
  /** `cause` is for the operator's log, never for the client: it can name an address. */
  | { ok: false; reason: 'scanner_unavailable'; cause: string }

/**
 * Whether an upload's bytes may be kept.
 *
 * **Fail closed.** A scanner that cannot be asked refuses the file, the same as one that
 * found something: a deployment that configured a scanner did so to keep unscanned files
 * out, and its being down is not a reason to let one in. The person is told to try again,
 * and the field offers exactly that. Without a scanner every upload is kept, as it was
 * before there was one — a supported state, said in the documentation rather than here
 * ([0131](../../../docs/decisions/0131-an-upload-is-scanned-before-it-is-kept.md)).
 */
export async function screenUpload(
  scanner: Scanner | undefined,
  file: { name: string; contentType: string; size: number },
  bytes: Uint8Array,
): Promise<ScreenOutcome> {
  if (scanner === undefined) return { ok: true }
  let verdict: ScanVerdict
  try {
    verdict = await scanner.scan({ name: file.name, contentType: file.contentType, size: file.size }, bytes)
  } catch (error) {
    return {
      ok: false,
      reason: 'scanner_unavailable',
      cause: error instanceof Error ? error.message : String(error),
    }
  }
  return verdict.clean ? { ok: true } : { ok: false, reason: 'refused', finding: verdict.finding }
}

/** Of these ids, the files that are there for a response to this form to have: this form's, with their bytes, and nobody's yet. */
export async function uploadedFiles(storage: Storage, formId: string, ids: readonly string[]): Promise<ReadonlyMap<string, FileRecord>> {
  const files = new Map<string, FileRecord>()
  for (const id of ids) {
    const file = await storage.getFile(id)
    if (file !== undefined && file.formId === formId && file.state === 'stored') files.set(id, file)
  }
  return files
}

export type ClaimOutcome =
  | { ok: true; ids: readonly string[] }
  | { ok: false; unknown: readonly string[] }
  /** Files that are there, each named in a field that takes no such file: the codes the engine gives one, by the field's path. */
  | { ok: false; errors: Record<string, string[]> }

/**
 * Which files a submission may claim, checked but not yet claimed.
 *
 * The claiming itself is `insertSubmission`'s job, in the same call that
 * stores the submission, so one COMMIT decides both — the same reasoning
 * that put the webhook queue there. A submission exists if and only if the
 * files it names belong to it. Claiming separately gives the two failures
 * nobody can debug: a rolled-back submission leaving files claimed against
 * nothing, or an accepted submission referencing bytes the collector is about
 * to delete.
 *
 * Refuses rather than skips. A submission naming a file that does not exist,
 * belongs to another form, or is already claimed is not a submission to fix up
 * quietly: the first is a bug or somebody guessing ids; the second is how an
 * id from a form you may submit to would let you attach a file from one you
 * may not; the third would make deleting a submission either leak bytes or
 * break a different one.
 *
 * And a file is judged again by the field it is named in, as it was uploaded: it was offered for a
 * field, which may have been another, and the engine judged what the response says of it.
 */
export async function filesToClaim(storage: Storage, input: { schema: FormSchema; formId: string; data: unknown }): Promise<ClaimOutcome> {
  const named = namedFileIds(input.schema, input.data)
  const files = await uploadedFiles(storage, input.formId, named)
  const unknown = named.filter((id) => !files.has(id))
  if (unknown.length > 0) return { ok: false, unknown }

  const errors: Record<string, string[]> = {}
  for (const { id, def, path } of referencedFiles(input.schema, input.data)) {
    const { name, size, contentType } = files.get(id)!
    const codes: BuiltInErrorCode[] = []
    if (def.maxFileSize !== undefined && size > def.maxFileSize) codes.push('maxFileSize')
    if (!accepted(def.accept, name, contentType)) codes.push('accept')
    if (codes.length > 0) errors[path] = [...new Set([...(errors[path] ?? []), ...codes])]
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, ids: [...files.keys()] }
}

/**
 * Files nobody claimed, old enough that nobody is going to: taken, and returned.
 *
 * Taken first — `collecting` — so that no submission can claim one while the
 * host removes its bytes: a claim that lands then is a submission accepted with
 * an attachment that is about to be gone
 * ([0270](../../../docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).
 * With them come any a pass took and did not finish, whatever their age.
 *
 * Returns the rows rather than deleting anything: the host removes the bytes
 * and then the rows, in that order, because a row without bytes is a broken
 * reference and bytes without a row are invisible rubbish. Of the two, the
 * second is the one you never find out about.
 */
export async function collectAbandonedFiles(storage: Storage, now: Date, afterHours: number): Promise<FileRecord[]> {
  const before = new Date(now.getTime() - afterHours * 3_600_000).toISOString()
  return storage.takeAbandonedFiles(before)
}

// ------------------------------------------------------------------ helpers

/** The field at a data path, with `[]` treated as "inside this repeater". */
function fileFieldAt(schema: FormSchema, path: string): FieldDef | undefined {
  const wanted = path.replace(/\[\]/g, '')
  const segments = wanted.split('.').filter((segment) => segment !== '')

  let fields: readonly FieldDef[] = flattenPages(schema.model.fields)
  let found: FieldDef | undefined

  for (const segment of segments) {
    found = fields.find((field) => field.key === segment)
    if (found === undefined) return undefined
    fields = flattenPages(found.fields ?? [])
  }
  return found
}

/** The HTML `accept` grammar, as the engine reads it. */
function accepted(accept: readonly string[] | undefined, name: string, contentType: string): boolean {
  if (accept === undefined || accept.length === 0) return true
  const lowerName = name.toLowerCase()
  const lowerType = contentType.toLowerCase()

  return accept.some((raw) => {
    const rule = raw.trim().toLowerCase()
    if (rule === '') return false
    if (rule.startsWith('.')) return lowerName.endsWith(rule)
    if (rule.endsWith('/*')) return lowerType.startsWith(rule.slice(0, -1))
    return lowerType === rule
  })
}

/**
 * Every file id answers name, each once, in the order they first name it.
 *
 * What a response claims and what a saved draft holds are read here, by one walk, so that the two can
 * never disagree about which files a set of answers names: a draft holding a file its response would
 * not claim keeps rubbish, and one not holding a file its response would claim loses it to the
 * collector ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 * Each once, however often the answers name it, as the claim takes it: a file named twice is one
 * file, and a refusal names it once.
 */
export function namedFileIds(schema: FormSchema, data: unknown): string[] {
  return [...new Set(referencedFiles(schema, data).map(({ id }) => id))]
}

/** A file as an answer names it: in which field, and where that is in the answers, `people[0].passport`. */
interface NamedFile {
  readonly id: string
  readonly def: FieldDef
  readonly path: string
}

/**
 * Every file a submission references.
 *
 * Driven by the SCHEMA, not by the shape of the values. Recognising an
 * attachment by "an object with an id" would let a client omit a property and
 * have its reference quietly not claimed — the submission would be accepted
 * carrying a dangling file id, and the collector would delete the bytes a day
 * later. Reading only the paths the model says are file fields cannot be
 * fooled that way, and a text answer that happens to look like a file is not
 * one.
 *
 * A repeater contributes rows the schema cannot know about, so the walk
 * expands over whatever rows the data actually has.
 */
function referencedFiles(schema: FormSchema, data: unknown): NamedFile[] {
  const found: NamedFile[] = []

  const walk = (fields: readonly FieldDef[], value: unknown, prefix: string): void => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return

    for (const field of flattenPages(fields)) {
      // What the submission holds, as the engine reads it: never a member of every object (0185).
      const held = getAt(value, [field.key])
      if (held === undefined) continue

      if (field.type === 'file') {
        if (!Array.isArray(held)) continue
        for (const entry of held) {
          const id = (entry as Record<string, unknown> | null)?.['id']
          if (typeof id === 'string') found.push({ id, def: field, path: `${prefix}${field.key}` })
        }
        continue
      }

      if (field.type === 'group') {
        walk(field.fields ?? [], held, `${prefix}${field.key}.`)
        continue
      }

      if (field.type === 'repeater' && Array.isArray(held)) {
        held.forEach((row, index) => walk(field.fields ?? [], row, `${prefix}${field.key}[${String(index)}].`))
      }
    }
  }

  walk(schema.model.fields, data, '')
  return found
}

/** Re-exported so a host can see which paths a schema's file fields live at. */
export function fileFieldPaths(schema: FormSchema): string[] {
  return modelDataPaths(schema.model).filter((path) => fileFieldAt(schema, path)?.type === 'file')
}
