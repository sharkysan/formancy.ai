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
 */
export function optionsReadsErrors(schema: FormSchema): SchemaError[] {
  const fields = modelDataFields(schema.model)
  const byPath = new Map(fields.map(({ path, def }) => [path, def]))
  const pointers = fieldPointers(schema.model.fields, '/model/fields')
  const errors: SchemaError[] = []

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
      }
    })
  }
  return errors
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
