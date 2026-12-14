import { modelDataFields } from './paths.js'
import { schemaError } from './schema-errors.js'
import type { SchemaError } from './schema-errors.js'
import type { FieldDef, FieldOption, FormSchema } from './types.js'

/**
 * The field types one answer or several are chosen from their own options. A ranking orders every
 * option it lists and a matrix's options are its scale, so neither has a choice to withdraw one from.
 */
const CHOSEN_FROM: ReadonlySet<string> = new Set(['select', 'radio', 'selectboxes'])

const NONE: readonly FieldOption[] = Object.freeze([])

/**
 * The options an `offered` rule on this field may name
 * ([0262](../../../docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)):
 * the `options` of a dropdown, a radio group or a list of ticks that names no `optionsSource`, and
 * none for anything else. A field with a source draws the source's rows, which are the deployment's
 * and not the document's to name, and never its own `options`: a list of ticks may list both, and a
 * rule naming one of those would validate and withdraw nothing. The validator refuses any other
 * value, and the builders' option picker lists these, so the two cannot disagree.
 */
export function offerableOptions(def: FieldDef | undefined): readonly FieldOption[] {
  return def !== undefined && CHOSEN_FROM.has(def.type) && def.optionsSource === undefined ? (def.options ?? NONE) : NONE
}

/**
 * What an `offered` rule may name, and where.
 *
 * An offered rule keeps one of its field's own options on offer while its expression holds. The
 * schema cannot see from a rule into the field it names, so both refusals are made here:
 *
 * - **An option the field does not offer to choose** (`rule.unknownOption`), at the option: a
 *   misspelt value, a field with no options of its own, a field with a source (even a list of
 *   ticks that lists the value beside it), or a ranking's or a matrix's. The rule would withdraw
 *   nothing, silently, while the document looked as though it did.
 * - **A field in a repeater's rows** (`rule.offeredInRow`), at the target: an option is offered or
 *   not on a field of the form, and a row's would be withdrawn row by row with nothing to say
 *   which row's answers decide it.
 *
 * A target no field has is `rule.unknownTarget`'s already, and is not refused a second time; a
 * rule without an option, or with an empty one, the schema has refused at the option.
 */
export function offeredErrors(schema: FormSchema): SchemaError[] {
  const fields = new Map(modelDataFields(schema.model).map(({ path, def }) => [path, def]))
  const errors: SchemaError[] = []

  for (const [index, rule] of (schema.logic?.rules ?? []).entries()) {
    if (rule.kind !== 'offered' || rule.option === undefined || rule.option === '' || !fields.has(rule.target)) continue
    const at = `/logic/rules/${String(index)}`
    if (rule.target.includes('[]')) {
      errors.push(schemaError(`${at}/target`, 'rule.offeredInRow', { target: rule.target }))
    } else if (!offerableOptions(fields.get(rule.target)).some((option) => option.value === rule.option)) {
      errors.push(schemaError(`${at}/option`, 'rule.unknownOption', { target: rule.target, option: rule.option }))
    }
  }
  return errors
}
