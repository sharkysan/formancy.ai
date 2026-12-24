import { ANSWER_KINDS, resolveText } from '@formancy/spec'
import type { Change, FieldDef, FormSchema } from '@formancy/spec'

/** A question that is no longer on the form, and that the draft had answered. */
export interface QuestionSetAside {
  /** Its data path in the version the draft was written in, `home.street` or `guests[].name`. */
  readonly path: string
  /** What it asked and what it stood in, "At home › Street", in that version's default language. */
  readonly label: string
}

/** A field that asks something of the person, where it stands. A hidden one is given its value by the host. */
interface Question {
  readonly field: FieldDef
  readonly path: string
  readonly label: string
  /** Where its answers are: the one object it stands in, or each row of a list. */
  readonly holders: readonly unknown[]
}

function* questionsOf(schema: FormSchema, data?: unknown): Generator<Question> {
  function* walk(fields: readonly FieldDef[], path: string, label: string, holders: readonly unknown[]): Generator<Question> {
    for (const field of fields) {
      const { shape } = ANSWER_KINDS[field.type]
      if (shape === 'page') {
        yield* walk(field.fields ?? [], path, label, holders)
        continue
      }
      if (shape === 'nothing' || field.type === 'hidden') continue
      const at = path + field.key
      const said = label + (resolveText(schema, field.label, schema.i18n?.defaultLocale ?? '') ?? field.key)
      const inside = holders.map((holder) => ownValue(holder, field.key))
      if (shape === 'group') yield* walk(field.fields ?? [], `${at}.`, `${said} › `, inside)
      else if (shape === 'rows')
        yield* walk(
          field.fields ?? [],
          `${at}[].`,
          `${said} › `,
          inside.flatMap((rows) => (Array.isArray(rows) ? (rows as unknown[]) : [])),
        )
      else yield { field, path: at, label: said, holders }
    }
  }
  yield* walk(schema.model.fields, '', '', [data])
}

/**
 * The questions this draft had answered that the form no longer asks, in their own words.
 *
 * Said by the server, because nobody else can: the current version no longer has the question, and
 * the version that had it is not sent. A diff says every change, a new question and a reworded one
 * among them, and says a removal for what held no answer, so it is no list to read to a respondent.
 *
 * The form still asks a question that moved: a key is one question's in a document, so it is found by
 * its key wherever it stands, or by the key it says it was renamed from.
 *
 * And only what the person answered. Not what a computed rule wrote, and not a question a rule may
 * hide while its answer is kept, for whether they ever saw it is nothing a draft says.
 */
export function questionsSetAside(before: FormSchema, after: FormSchema, data: unknown): QuestionSetAside[] {
  const asked = new Set([...questionsOf(after)].flatMap(({ field }) => [field.key, ...(field.renamedFrom === undefined ? [] : [field.renamedFrom])]))
  const targets = (kind: string): string[] => (before.logic?.rules ?? []).flatMap((rule) => (rule.kind === kind ? [rule.target] : []))
  const computed = targets('computed')
  const hideable = targets('visible')

  return [...questionsOf(before, data)]
    .filter(({ field }) => !asked.has(field.key))
    .filter(({ path }) => !computed.some((target) => within(path, target)))
    .filter(({ field, path }) => field.clearOnHide !== false || !hideable.some((target) => within(path, target)))
    .filter(({ field, holders }) => holders.some((holder) => isAnswer(ownValue(holder, field.key))))
    .map(({ path, label }) => ({ path, label }))
}

/**
 * The paths whose answers have nowhere to stand in the current version, and move aside.
 *
 * What was removed, and a question whose key now names something that keeps no such answer: text on the
 * form, whose answer was dropped when the form was sent, or a group or a list of other questions, which
 * refused it for good with nothing on the page to put right.
 */
export function pathsSetAside(before: FormSchema, after: FormSchema, changes: readonly Change[]): string[] {
  const questions = new Set([...questionsOf(before)].map(({ path }) => path))
  const still = new Set([...questionsOf(after)].map(({ path }) => path))
  const hidden = hiddenPaths(after)
  return changes.flatMap(({ kind, path }) => {
    const at = path.replace(/^model\.fields\./, '')
    if (kind === 'field.removed') return [at]
    return kind === 'field.typeChanged' && questions.has(at) && !still.has(at) && !hidden.has(at) ? [at] : []
  })
}

/** Where a hidden field is: it asks nothing and keeps what it holds, so its answer stays where it is. */
function hiddenPaths(schema: FormSchema): Set<string> {
  const found = new Set<string>()
  const walk = (fields: readonly FieldDef[], path: string): void => {
    for (const field of fields) {
      const at = path + field.key
      if (field.type === 'hidden') found.add(at)
      walk(field.fields ?? [], field.type === 'page' ? path : field.type === 'repeater' ? `${at}[].` : `${at}.`)
    }
  }
  walk(schema.model.fields, '')
  return found
}

/** Whether a rule on `target` is on this path: on the field, or on the group or the list it stands in. */
function within(path: string, target: string): boolean {
  return path === target || path.startsWith(`${target}.`) || path.startsWith(`${target}[]`)
}

/** What the draft holds there as its own, never what every object inherits (0185). */
function ownValue(holder: unknown, key: string): unknown {
  return holder !== null && typeof holder === 'object' && !Array.isArray(holder) && Object.hasOwn(holder, key)
    ? (holder as Record<string, unknown>)[key]
    : undefined
}

/**
 * Whether somebody put anything there. An empty box, an unticked one, a list of nothing and a signature
 * with no line in it are how a control leaves a question nobody touched. Not what `required` asks,
 * to which half a matrix is no answer: a half somebody filled in is theirs to be told of.
 */
function isAnswer(value: unknown): boolean {
  if (value === undefined || value === null || value === false) return false
  if (typeof value === 'string') return value.trim() !== ''
  return typeof value !== 'object' || Object.values(value).some(isAnswer)
}
