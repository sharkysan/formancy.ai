import { ANSWER_KINDS, resolveText } from '@formancy/spec'
import type { FieldDef, FieldMatch, FormSchema } from '@formancy/spec'

/** A question that is no longer on the form, and that the draft had answered. */
export interface QuestionSetAside {
  /** Its data path in the version the draft was written in, `home.street` or `guests[].name`. */
  readonly path: string
  /** What it asked and what it stood in, "At home › Street", in that version's default language. */
  readonly label: string
}

/** A field that is no longer on the form, or asks nothing there, and what the draft held for it. */
export interface Gone {
  readonly field: FieldDef
  readonly path: string
  readonly value: unknown
}

/** A field that asks something of the person, where it stands. A hidden one is given its value by the host. */
interface Question {
  readonly field: FieldDef
  readonly path: string
  readonly label: string
  /** The groups and the list it stands in, and itself. */
  readonly line: ReadonlyArray<{ readonly field: FieldDef; readonly path: string }>
}

/** Whether a field asks a question of its own. A group and a list only hold those that do. */
export function asks(field: FieldDef): boolean {
  const { shape } = ANSWER_KINDS[field.type]
  return field.type !== 'hidden' && shape !== 'nothing' && shape !== 'page' && shape !== 'group' && shape !== 'rows'
}

function questionsOf(schema: FormSchema): Question[] {
  const walk = (fields: readonly FieldDef[], scope: string, label: string, above: Question['line']): Question[] =>
    fields.flatMap((field) => {
      if (field.type === 'page') return walk(field.fields ?? [], scope, label, above)
      const path = scope + field.key
      const said = label + (resolveText(schema, field.label, schema.i18n?.defaultLocale ?? '') ?? field.key)
      const line = [...above, { field, path }]
      return asks(field)
        ? [{ field, path, label: said, line }]
        : walk(field.fields ?? [], field.type === 'repeater' ? `${path}[].` : `${path}.`, `${said} › `, line)
    })
  return walk(schema.model.fields, '', '', [])
}

/**
 * The questions this draft had answered that the form no longer asks, in their own words.
 *
 * Said by the server, because nobody else can: the current version no longer has the question, and
 * the version that had it is not sent. A diff says every change, a new question and a reworded one
 * among them, and says a removal for what held no answer, so it is no list to read to a respondent.
 *
 * A question that moved into a group, or out of one, comes back empty and is on the form: a new
 * question under the key of one that went, or under the first it had, is taken for it, and neither is named.
 *
 * And only what the person answered is. Not what a computed rule wrote, and not a question a rule may
 * hide while its answer is kept, for whether they ever saw it is nothing a draft says.
 */
export function questionsSetAside(before: FormSchema, after: FormSchema, matches: readonly FieldMatch[], gone: readonly Gone[]): QuestionSetAside[] {
  const answered = new Set(gone.flatMap(({ field, path, value }) => answersIn(field, path, value)))
  const same = new Set(matches.flatMap(questionsMatched))
  const moved = new Set(questionsOf(after).flatMap(({ field }) => (same.has(field) ? [] : [field.key, field.renamedFrom])))

  const targets = (kind: string): Set<string> => new Set((before.logic?.rules ?? []).flatMap((rule) => (rule.kind === kind ? [rule.target] : [])))
  const computed = targets('computed')
  const hideable = targets('visible')
  // A rule clears what it hides, whole, unless the field it is on says to keep it.
  const theirs = ({ line }: Question): boolean => !line.some(({ field, path }) => computed.has(path) || (hideable.has(path) && field.clearOnHide === false))

  return questionsOf(before)
    .filter((question) => answered.has(question.path) && theirs(question))
    .filter(({ field }) => !moved.has(field.key) && (field.renamedFrom === undefined || !moved.has(field.renamedFrom)))
    .map(({ path, label }) => ({ path, label }))
}

/** The current version's side of each question that is a question in both. */
function questionsMatched({ before, after, within }: FieldMatch): FieldDef[] {
  return [...(before !== undefined && after !== undefined && asks(before) && asks(after) ? [after] : []), ...within.flatMap(questionsMatched)]
}

/** The paths of the questions answered in what the draft held for a field, those of every row of a list among them. */
function answersIn(field: FieldDef, path: string, value: unknown): string[] {
  if (asks(field)) return isAnswer(value) ? [path] : []
  const rows: readonly unknown[] = field.type === 'repeater' && Array.isArray(value) ? value : [value]
  const scope = field.type === 'repeater' ? `${path}[].` : `${path}.`
  return rows.flatMap((row) => (field.fields ?? []).flatMap((child) => answersIn(child, scope + child.key, ownValue(row, child.key))))
}

/** What an object holds there as its own, never what every object inherits (0185). */
function ownValue(holder: unknown, key: string): unknown {
  return isRecord(holder) && Object.hasOwn(holder, key) ? holder[key] : undefined
}

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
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
