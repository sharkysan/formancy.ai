import { MOST_ROWS } from '@formancy/spec'
import type { FieldDef, FormSchema } from '@formancy/spec'

/**
 * The lists of a response that are longer than any list may be, each with the code the engine gives one: undefined where there is none.
 *
 * Asked before the engine is built, which works out the rules of a row for every row before it says that a list is too long. A list within this and over its own `maxItems` is the engine's to refuse, as in a browser,
 * and one that is not shown is its to clear. One longer than this is no answer a form gives, shown or not.
 */
export function overlongLists(schema: FormSchema, data: unknown): Record<string, string[]> | undefined {
  const found = within(schema.model.fields, data, '')
  return found.length === 0 ? undefined : Object.fromEntries(found.map((path) => [path, ['maxItems']]))
}

function within(fields: readonly FieldDef[], value: unknown, prefix: string): string[] {
  if (typeof value !== 'object' || value === null) return []
  return fields.flatMap((def) => {
    // A page is how a form is walked through, and nothing in the answers.
    if (def.type === 'page') return within(def.fields ?? [], value, prefix)
    const held: unknown = Object.hasOwn(value, def.key) ? (value as Record<string, unknown>)[def.key] : undefined
    const path = `${prefix}${def.key}`
    if (def.type === 'group') return within(def.fields ?? [], held, `${path}.`)
    return def.type === 'repeater' && Array.isArray(held) && held.length > MOST_ROWS ? [path] : []
  })
}
