import { ANSWER_KINDS } from './answers.js'
import { optionsReadPath } from './options-reads.js'
import { modelDataFields } from './paths.js'
import { schemaError } from './schema-errors.js'
import type { SchemaError } from './schema-errors.js'
import type { FieldDef, FormSchema } from './types.js'

/**
 * What a sourced field's `optionsReads` may not name (0252).
 *
 * An entry is a data path, and the schema checks that it is written as one. Whether it names an
 * answer this field can be told needs the model, so it is checked here, at the entry:
 *
 * - **No field has the path**, or it is a page's key, which has no answer of its own.
 * - **A group, a repeater or a static field**: the first two hold other fields' answers and the
 *   third collects none, so the source would be told an object, a list of rows or nothing.
 * - **The field itself**: its own answer is what is being chosen, and a list narrowed by it would
 *   be asked for again by every choice.
 * - **A field in the rows of a repeater this field is not in**: there is no row to read it from.
 *   Asked of `optionsReadPath`, the function the renderers and the server resolve an entry with,
 *   so a document accepted here is one whose answers each of them can find.
 * - **A list that reads, through the lists it reads, this one**: a person's change of an answer a
 *   list reads clears the choice made from it (0253), so lists in a loop clear each other and can
 *   never all be answered. Each entry that closes a loop is refused, with the loop it closes.
 */
export function optionsReadsErrors(schema: FormSchema): SchemaError[] {
  const fields = modelDataFields(schema.model)
  const byPath = new Map(fields.map(({ path, def }) => [path, def]))
  const pointers = fieldPointers(schema.model.fields, '/model/fields')
  const errors: SchemaError[] = []
  /** Each reader's entries that are none of the above, the edges a loop could run along. */
  const reads = new Map<string, Array<{ entry: string; pointer: string }>>()

  for (const { path: reader, def } of fields) {
    if (def.optionsReads === undefined) continue
    const at = `${pointers.get(def)!}/optionsReads`
    def.optionsReads.forEach((entry, index) => {
      const pointer = `${at}/${String(index)}`
      const read = byPath.get(entry)
      if (read === undefined) errors.push(schemaError(pointer, 'optionsReads.unknown', { entry }))
      else if (read.type === 'group' || read.type === 'repeater' || ANSWER_KINDS[read.type].shape === 'nothing') {
        errors.push(schemaError(pointer, 'optionsReads.notAnAnswer', { entry, type: read.type }))
      } else if (entry === reader) errors.push(schemaError(pointer, 'optionsReads.self', { entry }))
      else if (optionsReadPath(entry, reader) === undefined) {
        errors.push(schemaError(pointer, 'optionsReads.otherRows', { entry, repeater: entry.slice(0, entry.lastIndexOf('[]')) }))
      } else reads.set(reader, [...(reads.get(reader) ?? []), { entry, pointer }])
    })
  }

  // Entries and readers are both written as a rule's target is, `legs[].to`, so a loop inside a
  // row is found as one: every row's lists are the same loop.
  for (const [reader, entries] of reads) {
    for (const { entry, pointer } of entries) {
      const back = pathBack(entry, reader, reads)
      if (back !== undefined) errors.push(schemaError(pointer, 'optionsReads.cycle', { entry, loop: [reader, ...back].join(' → ') }))
    }
  }
  return errors
}

/**
 * The shortest way from the list at `from` to the list at `to` along what each list reads, both
 * ends included, or `undefined` where there is none. Breadth first, so the loop an error names is
 * the shortest one its entry closes.
 */
function pathBack(from: string, to: string, reads: ReadonlyMap<string, ReadonlyArray<{ entry: string }>>): string[] | undefined {
  // Each list reached, with the one it was reached from. A map's walk takes in what is added to it
  // as it goes, in order, so the walk is the queue.
  const came = new Map<string, string | undefined>([[from, undefined]])
  for (const at of came.keys()) {
    if (at === to) {
      const path = [to]
      for (let step = came.get(to); step !== undefined; step = came.get(step)) path.push(step)
      return path.reverse()
    }
    for (const { entry } of reads.get(at) ?? []) if (!came.has(entry)) came.set(entry, at)
  }
  return undefined
}

/** The JSON Pointer of every field, by its definition, pages and containers walked through. */
function fieldPointers(fields: readonly FieldDef[], base: string, into = new Map<FieldDef, string>()): Map<FieldDef, string> {
  fields.forEach((field, index) => {
    const pointer = `${base}/${String(index)}`
    into.set(field, pointer)
    if (field.fields !== undefined) fieldPointers(field.fields, `${pointer}/fields`, into)
  })
  return into
}
