import { ROW_ID } from '@formancy/spec'
import type { FieldDef, FormSchema, StoredFile } from '@formancy/spec'
import { ORPHANED } from './draft-migration.js'
import { flattenPages } from './pages.js'
import type { FileRecord } from './ports.js'
import { isRecord } from './set-aside.js'

type Held = Readonly<Record<string, unknown>>
/** What becomes of an answer that is neither a group's nor a list's. */
type Leaf = (field: FieldDef, value: unknown) => unknown

/**
 * A response with nothing in it but answers to what the form asks: in it, in its groups and in its rows.
 *
 * Done before it is judged, so that the engine, what is stored, what a webhook sends and what the sender is answered are the same, and
 * nothing looks at the rest. Whoever reads a response takes what is in it for answers, and no field looked at what a sender put beside them.
 *
 * Two names are formancy's own and stay: a row's id, and what a draft has laid aside because its question is gone, which is somebody's answer
 * and is as it was sent. An answer of the wrong kind stays as well, for the engine to refuse. What is no set of answers at all holds none.
 */
export function declaredAnswers(schema: FormSchema, data: unknown): Held {
  return isRecord(data) ? declared(schema.model.fields, data, [ORPHANED], (_field, value) => value) : {}
}

/**
 * The same answers with each file as it was uploaded: its name, its size, its kind and where its bytes are.
 *
 * A response says all of that of a file as well, and was believed. What is stored is what a receiver fetches the bytes by.
 */
export function withFilesAsUploaded(schema: FormSchema, data: unknown, files: ReadonlyMap<string, FileRecord>): unknown {
  if (files.size === 0 || !isRecord(data)) return data
  return declared(schema.model.fields, data, [ORPHANED], ({ type }, value) =>
    type === 'file' && Array.isArray(value)
      ? value.map((entry: unknown) => (isRecord(entry) ? asUploaded(files.get(String(entry['id'])), entry) : entry))
      : value,
  )
}

function asUploaded(file: FileRecord | undefined, entry: Held): StoredFile | Held {
  if (file === undefined) return entry
  const { id, name, size, contentType, storageKey } = file
  return { id, name, size, contentType, storageKey }
}

function declared(fields: readonly FieldDef[], held: Held, ours: readonly string[], leaf: Leaf): Held {
  const byKey = new Map(flattenPages(fields).map((field) => [field.key, field]))
  return Object.fromEntries(
    Object.entries(held).flatMap(([key, value]) => {
      const field = byKey.get(key)
      if (field === undefined) return ours.includes(key) ? [[key, value]] : []
      return [[key, within(field, value, leaf)]]
    }),
  )
}

function within(field: FieldDef, value: unknown, leaf: Leaf): unknown {
  const { type, fields = [] } = field
  if (type === 'group') return isRecord(value) ? declared(fields, value, [], leaf) : value
  if (type === 'repeater')
    return Array.isArray(value) ? value.map((row: unknown) => (isRecord(row) ? declared(fields, row, [ROW_ID, ORPHANED], leaf) : row)) : value
  return leaf(field, value)
}
