import { compile } from '@formancy/expressions'
import type { ExpressionKind, FunctionCall, Program, VariableDeclarations } from '@formancy/expressions'
import { SCHEMA_ERRORS, renderSchemaError } from '@formancy/spec'
import type { FormSchema, SchemaError } from '@formancy/spec'
import { ROW_VARIABLES, strictDeclarations } from './expression-problems.js'
import { bagType, topLevelDataFields } from './top-level-fields.js'

/**
 * A rule's calls to what the version its document declares does not have (0255), as the
 * validator's version errors: `version.call`, at the rule's `cel`, with the values a builder
 * translates by.
 *
 * **The problem this exists for.** The version ledger (`@formancy/spec`) says which version each
 * construct of a document arrived in, and the validator refuses a later one. A rule's expression
 * is one string to the validator, which reads no CEL, so a version 6 document could call what
 * version 7 added and publish. Packages 0.14.0, spec 6's last reader, refuse `roundSignificant`,
 * `round` with a mode and `dec` with digits when the engine is built — and accept `dec` of a
 * number, because a number field is `dyn` to the engine, and then fail it at every evaluation.
 * Either way a document that says it is version 6 is one a version 6 reader cannot read.
 *
 * **How it tells.** `dec` and `round` were there before, so a call is told by its name and what
 * it is handed (`FunctionCall.arguments`), read from the rule checked with the fields declared as
 * the model says, as `expressionProblems` checks it, so that `dec(price)` is handed a double. Where
 * that check refuses the rule — one comparing a number with null — it is read as the engine
 * declares the fields, which still tells a name and a count apart.
 *
 * **What it cannot see** is `dec` of a value neither reading types: a row's member, a group's,
 * `dyn()`, or a field behind a null check. This version reads the double there and a 0.14.0
 * engine stops the rule; arc42 §11 and `call-versions.test.ts` hold that as debt.
 */
export function callVersionErrors(schema: FormSchema): SchemaError[] {
  const declared = Number(schema.specVersion)
  const strict = strictDeclarations(schema)
  const loose: VariableDeclarations = Object.fromEntries(topLevelDataFields(schema.model.fields).map((def) => [def.key, bagType(def)]))
  const errors: SchemaError[] = []

  for (const [index, rule] of (schema.logic?.rules ?? []).entries()) {
    // A check names a validator and has no expression; a skip is compiled as a `visible` is.
    if (rule.kind === 'check' || rule.cel === undefined) continue
    const kind: ExpressionKind = rule.kind === 'skip' ? 'visible' : rule.kind
    const row = rule.target.includes('[]') ? ROW_VARIABLES : {}
    // Undefined for a rule the engine refuses, which it names in its own words.
    const program = compiled(rule.cel, kind, { ...strict, ...row }) ?? compiled(rule.cel, kind, { ...loose, ...row })

    for (const call of program?.calls ?? []) {
      const added = addedIn(call)
      if (added === undefined || added.version <= declared) continue
      const values = { call: added.signature, version: String(added.version), declared: schema.specVersion }
      errors.push({
        path: `/logic/rules/${String(index)}/cel`,
        code: 'version.call',
        values,
        message: renderSchemaError(SCHEMA_ERRORS['version.call'], values),
      })
    }
  }
  return errors
}

function compiled(cel: string, kind: ExpressionKind, variables: VariableDeclarations): Program | undefined {
  const outcome = compile(cel, { kind, variables })
  return outcome.ok ? outcome.program : undefined
}

/**
 * The version a call arrived in, where it is later than the first, as the signature an author
 * reads. The ledger's counterpart for what a rule calls, which the spec cannot read: version 7
 * added `roundSignificant`, a mode for `round`, and `dec` of a double, with digits or without.
 */
function addedIn(call: FunctionCall): { signature: string; version: number } | undefined {
  const handed = call.arguments.length
  if (call.name === 'roundSignificant')
    return { signature: handed === 3 ? 'roundSignificant(decimal, int, string)' : 'roundSignificant(decimal, int)', version: 7 }
  if (call.name === 'round' && handed === 3) return { signature: 'round(decimal, int, string)', version: 7 }
  if (call.name === 'dec' && handed === 2) return { signature: 'dec(double, int)', version: 7 }
  if (call.name === 'dec' && call.arguments[0] === 'double') return { signature: 'dec(double)', version: 7 }
  return undefined
}
