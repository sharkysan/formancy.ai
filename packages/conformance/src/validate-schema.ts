import { SPEC_VERSIONS, modelDataPaths } from '@formancy/spec'
import type { FieldDef } from '@formancy/spec'
import type { FixtureProblem } from './validate.js'
import { accessibleNameProblem, messageCatalogue, validateI18n } from './validate-text.js'
import { CONTAINER_TYPE_SET, FIELD_TYPES, FIELD_TYPE_SET, RULE_KINDS, RULE_KIND_SET, UNLABELLED_TYPES } from './vocabulary.js'
import { asRecord, describeValue } from './values.js'

/**
 * The document a fixture ships with: its version, its fields and the rules over them.
 *
 * Split out of `validate.ts` when the budget refused the read-only steps (0256). A new field type
 * or rule kind changes this half; a new step kind, the other — so a step is never written beside
 * the field walk it does not touch.
 */

/**
 * Field properties the pre-spec fixture dialect used and the spec then landed
 * differently. Each one must be a loud error rather than an ignored extra key:
 * the review proved a `children` schema mounts as an EMPTY form in the engine
 * — and passes, because none of its assertions can reach a field.
 */
const RETIRED_FIELD_KEYS: Readonly<Record<string, string>> = {
  children: 'renamed: the spec calls this "fields"',
  visibleWhen: 'moved: behaviour lives in schema.logic rules, e.g. { "target": "...", "kind": "visible", "cel": "..." }',
  requiredWhen: 'moved: behaviour lives in schema.logic rules, e.g. { "target": "...", "kind": "required", "cel": "..." }',
  calculate: 'moved: behaviour lives in schema.logic rules, e.g. { "target": "...", "kind": "computed", "cel": "..." }',
}

export function validateSchema(value: unknown, at: string): FixtureProblem[] {
  const schema = asRecord(value)
  if (schema === undefined) {
    return [{ path: at, message: `expected an object, got ${describeValue(value)}` }]
  }

  const problems: FixtureProblem[] = []

  if (!SPEC_VERSIONS.includes(schema['specVersion'] as never)) {
    problems.push({
      path: `${at}.specVersion`,
      message: `expected one of ${SPEC_VERSIONS.map((version) => `"${version}"`).join(', ')}`,
    })
  }
  for (const key of ['id', 'title'] as const) {
    if (typeof schema[key] !== 'string' || schema[key] === '') {
      problems.push({ path: `${at}.${key}`, message: 'expected a non-empty string' })
    }
  }

  const model = asRecord(schema['model'])
  if (model === undefined) {
    problems.push({
      path: `${at}.model`,
      message: `expected an object, got ${describeValue(schema['model'])}`,
    })
    return problems
  }

  const fields = model['fields']
  if (!Array.isArray(fields)) {
    problems.push({
      path: `${at}.model.fields`,
      message: `expected an array, got ${describeValue(fields)}`,
    })
    return problems
  }

  // The names a message reference may resolve to. A fixture is allowed to be
  // written in references instead of literals, but THE RULE still holds: every
  // control must end up with an accessible name, so a reference that resolves
  // nowhere is exactly as unfindable as no label at all.
  const messages = messageCatalogue(schema['i18n'])
  problems.push(...validateI18n(schema['i18n'], `${at}.i18n`))

  const fieldProblems = validateFields(fields, `${at}.model.fields`, messages)
  problems.push(...fieldProblems)

  // Rule targets are only checked against a model that is itself sound, for
  // the same reason step paths are: one broken field would otherwise report a
  // problem per rule and bury its cause.
  const targets =
    fieldProblems.length === 0
      ? // The spec's own walk, so a rule target means exactly what it means to
        // the engine and to diffSchemas. The cast bridges the fixture's readonly
        // field tree to the spec's mutable one; the walk never mutates.
        new Set(modelDataPaths({ fields: fields as FieldDef[] }))
      : undefined
  problems.push(...validateLogic(schema['logic'], `${at}.logic`, targets))

  return problems
}

/**
 * The logic section is the spec's `FormLogic`, verbatim. A rule aimed at a
 * path the model does not define would evaluate against nothing, so targets
 * are held to the model the same way step paths are — in the spec's data-path
 * grammar, where a row-scoped target reads `contacts[].email`.
 */
function validateLogic(value: unknown, at: string, targets: ReadonlySet<string> | undefined): FixtureProblem[] {
  if (value === undefined) return []
  const logic = asRecord(value)
  if (logic === undefined) {
    return [{ path: at, message: `expected an object with a rules array, got ${describeValue(value)}` }]
  }

  const rules = logic['rules']
  if (!Array.isArray(rules)) {
    return [{ path: `${at}.rules`, message: `expected an array, got ${describeValue(rules)}` }]
  }
  if (rules.length === 0) {
    return [{ path: `${at}.rules`, message: 'expected at least one rule; drop the logic section instead' }]
  }

  const problems: FixtureProblem[] = []
  rules.forEach((value, index) => {
    const where = `${at}.rules[${index}]`
    const rule = asRecord(value)
    if (rule === undefined) {
      problems.push({ path: where, message: `expected an object, got ${describeValue(value)}` })
      return
    }

    const target = rule['target']
    if (typeof target !== 'string' || target === '') {
      problems.push({ path: `${where}.target`, message: 'expected a data path, e.g. "address.city" or "items[].qty"' })
    } else if (targets !== undefined && !targets.has(target)) {
      problems.push({ path: `${where}.target`, message: `no field at data path ${JSON.stringify(target)}` })
    }

    const kind = rule['kind']
    if (typeof kind !== 'string' || !RULE_KIND_SET.has(kind)) {
      problems.push({
        path: `${where}.kind`,
        message: `expected one of ${Object.keys(RULE_KINDS).join(', ')}, got ${JSON.stringify(kind)}`,
      })
    }

    if (typeof rule['cel'] !== 'string' || rule['cel'] === '') {
      problems.push({ path: `${where}.cel`, message: 'expected a non-empty CEL expression' })
    }

    if (rule['code'] !== undefined && (typeof rule['code'] !== 'string' || rule['code'] === '')) {
      problems.push({ path: `${where}.code`, message: 'expected a non-empty string' })
    }
  })

  return problems
}

function validateFields(fields: readonly unknown[], at: string, messages: ReadonlySet<string> | undefined): FixtureProblem[] {
  const problems: FixtureProblem[] = []
  const seen = new Set<string>()

  fields.forEach((value, index) => {
    const where = `${at}[${index}]`
    const field = asRecord(value)
    if (field === undefined) {
      problems.push({ path: where, message: `expected an object, got ${describeValue(value)}` })
      return
    }

    const key = field['key']
    if (typeof key !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      problems.push({
        path: `${where}.key`,
        message: 'expected an identifier: a letter or underscore followed by letters, digits or underscores',
      })
    } else if (seen.has(key)) {
      problems.push({ path: `${where}.key`, message: `duplicate key "${key}" among its siblings` })
    } else {
      seen.add(key)
    }

    for (const [retired, hint] of Object.entries(RETIRED_FIELD_KEYS)) {
      if (field[retired] !== undefined) {
        problems.push({ path: `${where}.${retired}`, message: hint })
      }
    }

    const type = field['type']
    if (typeof type !== 'string' || !FIELD_TYPE_SET.has(type)) {
      problems.push({
        path: `${where}.type`,
        message: `expected one of ${Object.keys(FIELD_TYPES).join(', ')}, got ${JSON.stringify(type)}`,
      })
      return
    }

    const nested = field['fields']
    const isContainer = CONTAINER_TYPE_SET.has(type)
    if (isContainer) {
      if (!Array.isArray(nested) || nested.length === 0) {
        problems.push({ path: `${where}.fields`, message: `a ${type} needs at least one field` })
      } else {
        problems.push(...validateFields(nested, `${where}.fields`, messages))
      }
    } else if (nested !== undefined) {
      problems.push({ path: `${where}.fields`, message: `a ${type} cannot hold fields` })
    }

    const labelProblem = accessibleNameProblem(field['label'], messages)
    if (!isContainer && !UNLABELLED_TYPES.has(type)) {
      // A driver reaches a control by role and accessible name, and nothing
      // else — see driver.ts. A control without a label is therefore a control
      // no conforming driver can find, so the case could not run honestly.
      if (labelProblem !== undefined) {
        problems.push({
          path: `${where}.label`,
          message: `a ${type} ${labelProblem}: drivers resolve controls by accessible name only`,
        })
      }
    } else if (field['label'] !== undefined && labelProblem !== undefined) {
      problems.push({ path: `${where}.label`, message: labelProblem })
    }

    // Option labels are accessible names too: a driver clicks a radio by the
    // name beside it, not by its stored value.
    const options = field['options']
    if (Array.isArray(options)) {
      for (const [index, option] of options.entries()) {
        const record = asRecord(option)
        if (record === undefined) continue
        const problem = accessibleNameProblem(record['label'], messages)
        if (problem !== undefined) {
          problems.push({ path: `${where}.options[${String(index)}].label`, message: problem })
        }
      }
    }
  })

  return problems
}
