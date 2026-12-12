import { getAt, parsePath } from '@formancy/core'
import { canonicalize, optionsAnswers } from '@formancy/spec'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { flattenPages } from './pages.js'

/**
 * Checking that a sourced answer is one the deployment's own source offers.
 *
 * The engine already refuses a value no *document* option offers
 * ([0076](../../../docs/decisions/0076-an-answer-is-one-of-the-options.md)), and
 * it runs on both sides. A `optionsSource` field has no document options, so that
 * check has nothing to compare against — deliberately, because a list living
 * outside the document cannot be checked against the document.
 *
 * So the server asks the deployment instead, and the deployment answers with a
 * database query rather than with a request to an address a form author typed.
 * That is why the port takes a function and this package ships no HTTP client:
 * `@formancy/server-core` imports no `URL` and no `fetch`, and adding an outbound
 * request here would add confused-deputy surface to a regulatory set that claims
 * none.
 */

/** One named source, as the deployment configured it. */
export interface ServerOptionsSource {
  /**
   * Which of these values this source does NOT offer, for these answers.
   *
   * Phrased as the rejects rather than the members so an adapter can answer from a
   * SQL `IN` clause without materialising a list — a source with two million rows
   * is exactly the case `optionsSource` exists for.
   *
   * `answers` is what the browser's search was told for the same field and row: each
   * `optionsReads` entry as the document writes it, with the answer submitted for it, a
   * field nobody answered left out, and `{}` for a field that reads nothing. The values
   * are those of every field and row told the same answers, so an adapter narrows once,
   * `WHERE building = $1 AND code IN (…)`
   * ([0252](../../../docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
   *
   * **An adapter that ignores `answers` checks against its whole list**, as before the
   * argument existed. That weakens what is checked: a value from the list for other
   * answers — a room of another building — is accepted.
   *
   * `answers` is frozen and its values are copies, because they were the submission's own
   * lists: an adapter that writes into them — sorts one in place — throws, and the submission
   * is refused as the source unavailable rather than stored as nobody sent it.
   *
   * Absent means: *this source exists, and I cannot check membership.* That is a
   * legitimate configuration and it weakens the guarantee, which is why the
   * guarantee is written down rather than implied.
   */
  members?(values: readonly string[], answers: Readonly<Record<string, unknown>>): Promise<readonly string[]>
}

export type ServerOptionsSources = Readonly<Record<string, ServerOptionsSource>>

/** One sourced answer: where, from which list, the value, and what that list is told. */
export interface SourcedAnswer {
  path: string
  source: string
  value: string
  /** What the field's `optionsReads` names, in its own row, as `optionsAnswers` works it out. */
  answers: Readonly<Record<string, unknown>>
}

/**
 * Every sourced answer in a submission, as `path → { source, value, answers }`.
 *
 * Walked from the SCHEMA over the value, never from the value's own shape — the
 * same way `referencedFileIds` does it. A walk driven by what arrived would let a
 * client dodge the check by omitting a property.
 *
 * The value is what the replay judged, `engine.value()`: a branch a rule hides has
 * already been cleared from it unless it says `clearOnHide: false`, and a page the
 * answers walk past has NOT been stripped, since every rule reads it — so an answer
 * there is checked, though it is not stored (0246).
 *
 * `answers` is read from the whole value by `optionsAnswers`, the function both
 * renderers' searches are told with, so a value is checked against the list its
 * field's answers narrow to as they were submitted: the list a browser asked for
 * with those answers. Where a read field changed after the choice was made, that is
 * not the list the person chose from, and an adapter reading the answers refuses a
 * choice the new list does not offer (0252).
 */
export function sourcedAnswers(schema: FormSchema, value: unknown): readonly SourcedAnswer[] {
  const found: SourcedAnswer[] = []
  const read = (path: string): unknown => getAt(value, parsePath(path))

  const walk = (fields: readonly FieldDef[], data: unknown, prefix: string): void => {
    if (typeof data !== 'object' || data === null) return

    for (const field of flattenPages(fields)) {
      const at = prefix === '' ? field.key : `${prefix}.${field.key}`
      // What the submission holds, as the engine reads it: never a member of every object (0185).
      const held = getAt(data, [field.key])

      if (field.fields !== undefined) {
        // A repeater's rows are a list; a group's children are one object.
        if (Array.isArray(held)) {
          for (const [index, row] of held.entries()) {
            walk(field.fields, row, `${at}[${String(index)}]`)
          }
        } else {
          walk(field.fields, held, at)
        }
        continue
      }

      if (field.optionsSource === undefined) continue
      const told = optionsAnswers(field.optionsReads, at, read)

      // A list answer is several answers to one question. This asked
      // `typeof held !== 'string'` and an array is not a string, so every value
      // in a sourced `selectboxes` was stored with nothing having looked at it —
      // hazard A7 wearing a different shape of answer.
      //
      // One entry per VALUE and the field's own path on each: the field is wrong
      // when any of its answers is, and naming an index would describe a payload
      // rather than the question.
      const answers = Array.isArray(held) ? held : [held]
      for (const answer of answers) {
        // An empty answer is `required`'s business, not this one's, and a
        // non-string is `modelViolations`' — a source asked about `{"$gt": ""}`
        // is a source handed a query it did not expect.
        if (typeof answer !== 'string' || answer === '') continue
        found.push({ path: at, source: field.optionsSource, value: answer, answers: told })
      }
    }
  }

  walk(schema.model.fields, value, '')
  return found
}

/** What asking the deployment produced. */
export type MembershipOutcome =
  | { ok: true }
  /** Values the deployment's own source does not offer, by field path. */
  | { ok: false; kind: 'invalid'; errors: Record<string, string[]> }
  /**
   * A source could not answer.
   *
   * Failed CLOSED, always. An accepted bogus value is undetectable afterwards; a
   * refusal is retryable and the draft still holds the answers. It is the same rule
   * the engine applies to a validation rule it cannot evaluate.
   */
  | { ok: false; kind: 'source_unavailable'; source: string }

/**
 * Ask each source about the values submitted for it.
 *
 * One call per source and set of answers rather than per answer, so a deployment sees
 * `IN (…)` and not a query per row. Grouped by the answers' canonical form, so two
 * fields told the same answers, listed in another order, are one question; a row told
 * another building is another question, since its list is another list (0252).
 */
export async function checkMembership(schema: FormSchema, value: unknown, sources: ServerOptionsSources | undefined): Promise<MembershipOutcome> {
  const answers = sourcedAnswers(schema, value)
  if (answers.length === 0 || sources === undefined) return { ok: true }

  const byQuestion = new Map<string, { name: string; told: Readonly<Record<string, unknown>>; group: Array<{ path: string; value: string }> }>()
  for (const answer of answers) {
    const key = `${answer.source}\u0000${canonicalize(answer.answers)}`
    const question = byQuestion.get(key) ?? { name: answer.source, told: answer.answers, group: [] }
    question.group.push({ path: answer.path, value: answer.value })
    byQuestion.set(key, question)
  }

  const errors: Record<string, string[]> = {}

  for (const { name, told, group } of byQuestion.values()) {
    // Its own, never inherited: `constructor` names no list this deployment has (0185).
    const source = Object.hasOwn(sources, name) ? sources[name] : undefined
    // A source the deployment has not configured cannot vouch for anything. Treated
    // as unavailable rather than as absent: the document says these answers come
    // from somewhere, and accepting them unchecked would be the silent version of
    // the same failure.
    if (source === undefined) return { ok: false, kind: 'source_unavailable', source: name }
    if (source.members === undefined) continue

    let rejected: readonly string[]
    try {
      rejected = await source.members(
        group.map((entry) => entry.value),
        told,
      )
    } catch {
      return { ok: false, kind: 'source_unavailable', source: name }
    }

    const refused = new Set(rejected)
    for (const entry of group) {
      if (!refused.has(entry.value)) continue
      // The same code word a document option produces, so a message catalogue
      // learns one word rather than two for one idea.
      errors[entry.path] = [...(errors[entry.path] ?? []), 'option']
    }
  }

  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, kind: 'invalid', errors }
}

/**
 * The source names a document uses, for the publish-time vocabulary check.
 *
 * Walked over the schema rather than over any data, because publishing has none.
 */
export function sourceNamesIn(schema: FormSchema): readonly string[] {
  const names = new Set<string>()
  const walk = (fields: readonly FieldDef[]): void => {
    for (const field of fields) {
      if (field.optionsSource !== undefined) names.add(field.optionsSource)
      if (field.fields !== undefined) walk(field.fields)
    }
  }
  walk(schema.model.fields)
  return [...names]
}
