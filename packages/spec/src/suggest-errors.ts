import { ANSWER_KINDS } from './answers.js'
import { modelDataFields } from './paths.js'
import { schemaError } from './schema-errors.js'
import type { SchemaError } from './schema-errors.js'
import type { FormSchema } from './types.js'

/**
 * Where a `suggest` rule may not be aimed (0249).
 *
 * A suggestion fills a field until somebody answers it, so it needs a field with one answer of its
 * own, no other writer and nothing else filling it first. The schema cannot see across rules or
 * into the field a target names, so each refusal is made here, at the rule's `target`:
 *
 * - **A field in a repeater's rows** (`items[].x`): whether somebody has answered it is kept for
 *   one field, and a row added later, moved or removed has no such record of its own.
 * - **A group or a repeater**: it holds other fields' answers rather than one of its own, so typing
 *   into them would not release the suggestion, and it would write over them on every pass.
 * - **A `static` field**, which collects no answer, so there is nothing to suggest.
 * - **A field with a `default`**: both would fill a new form, and one would be overwritten unseen.
 * - **A field a `computed` rule writes, or one inside a field a computed rule writes whole**: that
 *   rule writes it whatever is typed, so nobody could ever answer the suggestion (0181).
 *
 * A target no field has is `rule.unknownTarget`'s, and a second suggest rule on one field
 * `rule.duplicate`'s, as for every kind.
 */
export function suggestErrors(schema: FormSchema): SchemaError[] {
  const rules = schema.logic?.rules ?? []
  const fields = new Map(modelDataFields(schema.model).map(({ path, def }) => [path, def]))
  const computed = rules.filter((rule) => rule.kind === 'computed').map((rule) => rule.target)
  const errors: SchemaError[] = []

  for (const [index, rule] of rules.entries()) {
    if (rule.kind !== 'suggest') continue
    const at = `/logic/rules/${String(index)}/target`
    const { target } = rule
    const def = fields.get(target)
    const around = computed.find((written) => target.startsWith(`${written}.`))

    if (target.includes('[]')) errors.push(schemaError(at, 'rule.suggestInRow', { target }))
    if (def?.type === 'group' || def?.type === 'repeater') errors.push(schemaError(at, 'rule.suggestOnContainer', { target, type: def.type }))
    if (def !== undefined && ANSWER_KINDS[def.type].shape === 'nothing') errors.push(schemaError(at, 'rule.suggestOnStatic', { target }))
    if (def?.default !== undefined) errors.push(schemaError(at, 'rule.suggestWithDefault', { target }))
    if (computed.includes(target)) errors.push(schemaError(at, 'rule.suggestOnComputed', { target }))
    if (around !== undefined) errors.push(schemaError(at, 'rule.suggestInComputed', { target, computed: around }))
  }
  return errors
}
