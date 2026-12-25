import { ROW_ID, isTooDeep } from '@formancy/spec'
import type { FieldDef, FormSchema, StoredFile } from '@formancy/spec'
import { ORPHANED } from './draft-migration.js'
import { flattenPages } from './pages.js'
import type { FileRecord } from './ports.js'
import { isRecord } from './set-aside.js'

type Held = Readonly<Record<string, unknown>>
/** What becomes of an answer that is neither a group's nor a list's. */
type Leaf = (field: FieldDef, value: unknown) => unknown

export interface DeclaredAnswers {
  readonly answers: Held
  /** Where in what was sent stood something that no field asks for, `utm` or `people[0].note`: the first of them, at most `SAID_AT_MOST`. */
  readonly leftOut: readonly string[]
}

/** How many are named to the sender. A response may hold some ten thousand keys, and one is enough to see what is wrong. */
const SAID_AT_MOST = 20

/** What a signature is, of which a sender may add to neither. */
const OF_A_SIGNATURE: ReadonlySet<string> = new Set(['drawn', 'typed'])

/**
 * A response with nothing in it but answers to what the form asks, in it, in its groups and in its rows, and what was beside them.
 *
 * Done before it is judged, so that the engine, what is stored, what a webhook sends and what the sender is answered are the same, and
 * nothing looks at the rest. Whoever reads a response takes what is in it for answers, and no field looked at what a sender put beside them.
 * It is named to the sender, or a page that spells a key wrong would lose the answer and be told that all is well.
 *
 * Two names are formancy's own and stay: a row's id, and what a draft has laid aside because its question is gone, which is somebody's answer
 * and is as it was sent, unless it is nested deeper than a document may be. An answer of the wrong kind stays as well, for the engine to
 * refuse. What is no set of answers at all holds none.
 */
export function declaredAnswers(schema: FormSchema, data: unknown): DeclaredAnswers {
  if (!isRecord(data)) return { answers: {}, leftOut: [] }
  const leftOut: string[] = []
  const answers = declared(
    schema.model.fields,
    data,
    [ORPHANED],
    ({ type }, value) =>
      type === 'signature' && isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => OF_A_SIGNATURE.has(key))) : value,
    { at: '', leftOut },
  )
  return { answers, leftOut }
}

/**
 * The same answers with each file as it was uploaded: its name, its size, its kind and where its bytes are.
 *
 * A response says all of that of a file as well, and was believed. What is stored is what a receiver fetches the bytes by. One that is not among
 * `files` is left as the response has it, for the claim to refuse, or taken out.
 */
export function withFilesAsUploaded(schema: FormSchema, data: unknown, files: ReadonlyMap<string, FileRecord>, others: 'left' | 'taken out'): unknown {
  if (!isRecord(data)) return data
  const asUploaded = (entry: unknown): unknown[] => {
    const file = isRecord(entry) ? files.get(String(entry['id'])) : undefined
    if (file === undefined) return others === 'left' ? [entry] : []
    const { id, name, size, contentType, storageKey } = file
    return [{ id, name, size, contentType, storageKey } satisfies StoredFile]
  }
  return declared(schema.model.fields, data, [ORPHANED], ({ type }, value) => (type === 'file' && Array.isArray(value) ? value.flatMap(asUploaded) : value))
}

/** Where a set of answers stands in the response, and where to note what is left out of it. */
interface Noting {
  readonly at: string
  readonly leftOut: string[]
}

function declared(fields: readonly FieldDef[], held: Held, ours: readonly string[], leaf: Leaf, noting?: Noting): Held {
  const byKey = new Map(flattenPages(fields).map((field) => [field.key, field]))
  return Object.fromEntries(
    Object.entries(held).flatMap(([key, value]) => {
      const field = byKey.get(key)
      if (field !== undefined) return [[key, within(field, value, leaf, noting && { ...noting, at: `${noting.at}${key}` })]]
      if (ours.includes(key) && !isTooDeep(value)) return [[key, value]]
      if (noting !== undefined && noting.leftOut.length < SAID_AT_MOST) noting.leftOut.push(`${noting.at}${key}`)
      return []
    }),
  )
}

function within(field: FieldDef, value: unknown, leaf: Leaf, noting?: Noting): unknown {
  const { type, fields = [] } = field
  if (type === 'group') return isRecord(value) ? declared(fields, value, [], leaf, noting && { ...noting, at: `${noting.at}.` }) : value
  if (type === 'repeater') {
    return Array.isArray(value)
      ? value.map((row: unknown, index) =>
          isRecord(row) ? declared(fields, row, [ROW_ID, ORPHANED], leaf, noting && { ...noting, at: `${noting.at}[${String(index)}].` }) : row,
        )
      : value
  }
  return leaf(field, value)
}
