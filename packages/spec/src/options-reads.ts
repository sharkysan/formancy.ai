/**
 * Which answers a sourced field's list is narrowed by, worked out once for every reader of them
 * ([0252](../../../docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
 *
 * A field's `optionsReads` names other fields as a rule's target names them, and both renderers'
 * searches and the server's `members` are told their answers. Here, beside the validation of the
 * property, rather than once in each of the three: a browser that read `addresses[].country`
 * from one row and a server that read it from another would show a person one list and check
 * their answer against a different one, and each side's tests would be green against itself
 * (0091). It sits in `@formancy/spec` because what a document's path means is the format's
 * decision, and out of `@formancy/core`, whose budget is the engine's.
 */

/** What a source is told: each entry as the document writes it, and that field's answer. */
export type OptionsAnswers = Readonly<Record<string, unknown>>

/** A row in either form a path is written in: `[2]` in an instance, `[]` in a rule target. */
const ROW = /\[\d*\]/
const ROW_INDEX = /\[(\d*)\]/g

/**
 * The path an `optionsReads` entry names for the field answering at `reader`, or `undefined` when
 * it names no row that field is in.
 *
 * The nth `[]` of the entry takes the nth index of the reader's own path, and only while the
 * entry's text before it is the reader's: `addresses[].country` read at `addresses[2].canton` is
 * `addresses[2].country`, and read at `canton`, or in another repeater's rows, is nothing — never
 * the same index of an unrelated list. An entry with no `[]` is one answer for every reader.
 *
 * `reader` may be written as a rule target too, `sites[].room`, and the answer is then in that
 * form: the validator asks this function whether an entry is reachable rather than stating the
 * rule a second time.
 */
export function optionsReadPath(entry: string, reader: string): string | undefined {
  const parts = entry.split('[]')
  const readerParts = reader.split(ROW)
  const indexes = [...reader.matchAll(ROW_INDEX)].map((match) => match[1] ?? '')
  if (parts.length > readerParts.length) return undefined

  let path = parts[0]!
  for (let row = 1; row < parts.length; row += 1) {
    // The text up to this row must be the reader's own: each earlier part already matched, so
    // matching this one matches the whole prefix.
    if (parts[row - 1] !== readerParts[row - 1]) return undefined
    path += `[${indexes[row - 1]!}]${parts[row]!}`
  }
  return path
}

/**
 * The answers a source is told for the field answering at `reader`: each entry of `reads` as the
 * document writes it, with that field's value as `read` finds it at the path the entry names.
 *
 * **An unanswered field is left out**, so a source can tell "nobody answered" from "answered with
 * nothing"; `undefined` would not survive JSON on its way to a source behind a request. `{}` for a
 * field that reads nothing, so every request carries it. Built with `Object.fromEntries`, so an
 * entry no validated document holds, `__proto__`, is a key and not the object's prototype (0185).
 *
 * **Each value is a copy, frozen all the way down, and so is the object.** One object is handed to
 * every request until an answer changes, and the values `read` finds are the form's own — on the
 * server, the very lists the submission stores. A source that sorted a list it was told in place
 * changed what the next request said was answered, and what was stored and sent to a webhook after
 * the replay had judged it; now the write throws, in the source.
 */
export function optionsAnswers(reads: readonly string[] | undefined, reader: string, read: (path: string) => unknown): OptionsAnswers {
  const answered: Array<[string, unknown]> = []
  for (const entry of reads ?? []) {
    const path = optionsReadPath(entry, reader)
    const value = path === undefined ? undefined : read(path)
    if (value !== undefined) answered.push([entry, frozenCopy(value)])
  }
  return Object.freeze(Object.fromEntries(answered))
}

/**
 * Whether two answers objects say the same: the same entries, each holding what the other's holds.
 *
 * By content, not identity, because every answers object holds copies: two worked out from one
 * unchanged list never share it. So a read field that was only touched or validated asks nothing
 * again, and neither does a list of ticks set again to what it held; one ticked in another order is
 * another answer. The values are a country, a building, a few ticks, so the walk is short.
 */
export function sameOptionsAnswers(a: OptionsAnswers, b: OptionsAnswers): boolean {
  return sameEntries(a, b)
}

/** A list or a plain object as a copy no reader can write into; a string, number, boolean or null as it is. */
function frozenCopy(value: unknown): unknown {
  if (Array.isArray(value)) return Object.freeze(value.map(frozenCopy))
  if (!isPlainObject(value)) return value
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, frozenCopy(inner)])))
}

function sameAnswer(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, index) => sameAnswer(item, b[index]))
  return isPlainObject(a) && isPlainObject(b) && sameEntries(a, b)
}

function sameEntries(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && sameAnswer(a[key], b[key]))
}

/**
 * An object an answer is written as, `{ id, name }`, and not an instance of something. Answers are
 * JSON; anything else a host wrote into the engine is handed over as it is, and compared by
 * identity, rather than copied into an empty object.
 */
function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
