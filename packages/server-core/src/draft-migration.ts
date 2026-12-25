import { ANSWER_KINDS, ROW_ID, canonicalize, fitsAnswerShape, matchFields, temporalShapeRegExp } from '@formancy/spec'
import type { FieldDef, FieldMatch, FormSchema, TemporalFieldType } from '@formancy/spec'
import { asks, isRecord, questionsSetAside } from './set-aside.js'
import type { Gone, QuestionSetAside } from './set-aside.js'

/** Where answers are kept that no field of the form has a place for: the draft's own, and each row's of a list. */
export const ORPHANED = '__orphaned'

/** What stands in a draft under a name of formancy's own, and is no answer a rename could bring along. */
const OURS: ReadonlySet<string> = new Set([ROW_ID, ORPHANED])

type Held = Readonly<Record<string, unknown>>

/** Where a group's answers start: `at` within the draft or the row, and `told` as a question is named, `g[].`. */
interface Scope {
  readonly at: string
  readonly told: string
}

/**
 * A draft's answers, each where `after` asks its question, and the questions `after` no longer asks.
 *
 * An answer follows its field, as `matchFields` says which that is. Where the field went, or keeps no
 * such answer any more, the answer moves to `__orphaned` under the path it had, in its row if it stood
 * in one. Left under a key that means something else now, it was dropped when the form was sent, or
 * refused the form where the page shows no answer to put right.
 *
 * No answer is deleted. A `null` is none: it is how a control leaves what nobody answered.
 */
export function migrateDraft(before: FormSchema, after: FormSchema, data: unknown): { data: unknown; setAside: QuestionSetAside[] } {
  if (!isRecord(data)) return { data, setAside: [] }
  const gone: Gone[] = []
  const matches = matchFields(before.model.fields, after.model.fields)
  const moved = carryWithAside(matches, data, '', gone, keeps)
  return { data: moved, setAside: questionsSetAside(before, after, matches, gone) }
}

/**
 * The answers of a response, each where `after` asks its question, as though somebody gave the same ones to it.
 *
 * An answer that does not fit what its question has become stays there, where a draft's is laid aside: the point is to see what the form
 * makes of it, and laid aside it looks like a question that nobody has answered.
 */
export function answersGivenTo(before: FormSchema, after: FormSchema, data: unknown): unknown {
  return isRecord(data) ? carryWithAside(matchFields(before.model.fields, after.model.fields), data, '', [], () => true) : data
}

/** Whether an answer is left with its question. */
type Stays = (after: FieldDef, before: FieldDef, value: unknown) => boolean

/** One draft, or one row: what stands in it, and beside it what has no place in it any more. */
function carryWithAside(matches: readonly FieldMatch[], held: Held, told: string, gone: Gone[], stay: Stays): Held {
  const aside = new Map<string, unknown>()
  const next = carry(matches, held, { at: '', told }, aside, gone, stay)
  if (aside.size === 0) return next

  const kept = new Map(Object.entries(isRecord(next[ORPHANED]) ? next[ORPHANED] : {}))
  for (const [path, value] of aside) {
    // Beside what an earlier version left there under the same path, and not over it. No key has a `#`.
    // The answer is read once, whatever is there: a draft is anybody's to write.
    const said = canonicalize(value)
    let name = path
    for (let nth = 2; kept.has(name) && canonicalize(kept.get(name)) !== said; nth++) name = `${path}#${String(nth)}`
    kept.set(name, value)
  }
  return { ...next, [ORPHANED]: Object.fromEntries(kept) }
}

function carry(matches: readonly FieldMatch[], held: Held, scope: Scope, aside: Map<string, unknown>, gone: Gone[], stay: Stays): Held {
  const read = new Set<string>()
  const next = new Map<string, unknown>()

  for (const { before, after, within } of matches) {
    if (before === undefined) continue
    // Its own key, or the one it was renamed from: a page still open on an older version saves by that one.
    const key = [before.key, before.renamedFrom].find((name) => name !== undefined && !OURS.has(name) && Object.hasOwn(held, name))
    if (key === undefined) continue
    read.add(key)

    const value = held[key]
    const at = scope.at + before.key
    const told = scope.told + before.key
    const stays = after !== undefined && stay(after, before, value)
    if (stays) next.set(after.key, inside(after, within, value, { at, told }, aside, gone, stay))
    else if (value !== null && value !== undefined) aside.set(at, value)

    const askedStill = after !== undefined && ((stays && after.type === before.type) || (asks(before) && asks(after)))
    if (!askedStill) gone.push({ field: before, path: told, value })
  }

  // What neither version has a field for stays: a row's identity, what was kept aside before, what a client
  // added. Unless a field has the key now: one matched above, or a new one with no place for it.
  const fresh = new Map(matches.flatMap(({ before, after }) => (before === undefined && after !== undefined ? [[after.key, after] as const] : [])))
  for (const [key, value] of Object.entries(held)) {
    if (read.has(key)) continue
    const field = fresh.get(key)
    if (next.has(key) || (field !== undefined && !fits(field, value))) aside.set(scope.at + key, value)
    else next.set(key, value)
  }
  return Object.fromEntries(next)
}

/** A group's answers and each row's of a list, carried in their turn. Any other answer as it is. */
function inside(
  after: FieldDef,
  within: readonly FieldMatch[],
  value: unknown,
  { at, told }: Scope,
  aside: Map<string, unknown>,
  gone: Gone[],
  stay: Stays,
): unknown {
  if (after.type === 'group' && isRecord(value)) return carry(within, value, { at: `${at}.`, told: `${told}.` }, aside, gone, stay)
  if (after.type === 'repeater' && Array.isArray(value)) {
    return value.map((row: unknown) => (isRecord(row) ? carryWithAside(within, row, `${told}[].`, gone, stay) : row))
  }
  return value
}

/**
 * Whether the field has a place for this answer.
 *
 * One that does not fit the type its field has now is not left there: the box stands empty over it, and
 * the form is refused for what the person cannot see. In a field whose type is the same it stays as it
 * was saved, since what is half typed need not fit.
 */
function keeps(after: FieldDef, before: FieldDef, value: unknown): boolean {
  const { shape } = ANSWER_KINDS[after.type]
  const simple = shape !== 'group' && shape !== 'rows' && shape !== 'nothing'
  if (simple && before.type === after.type) return true
  // A matrix and a signature are both objects, and files and rows both lists, and neither is the other.
  return (typeof value !== 'object' || ANSWER_KINDS[before.type].shape === shape) && fits(after, value)
}

/** Whether it is an answer of the field's type: a date in its shape, a choice among its own, where it lists them. */
function fits(field: FieldDef, value: unknown): boolean {
  const { shape } = ANSWER_KINDS[field.type]
  if (!fitsAnswerShape(shape, value)) return false
  if (shape === 'temporal') return temporalShapeRegExp(field.type as TemporalFieldType, field.precision).test(value as string)
  if (shape !== 'choice' && shape !== 'choices') return true
  return field.options === undefined || [value].flat().every((chosen) => field.options?.some((option) => option.value === chosen))
}
