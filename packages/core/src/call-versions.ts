import { ADDED_CALLS, compile } from '@formancy/expressions'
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
 * **How it tells.** The engine compiles a rule for its document's version, without what a later
 * one added (`ADDED_CALLS`), so a call is refused here where it does not compile alone for that
 * version, handed what the rule hands it. What it is handed is read from the rule checked with the
 * fields declared as the model says, as `expressionProblems` checks it, so that `dec(price)` is
 * handed a double; where that check refuses the rule, it is read as the engine declares the fields.
 *
 * **What it cannot see** is `dec` of a value neither reading types: a row's member, a group's,
 * `dyn()`, or a field in any rule the strict reading refuses — every rule comparing a field the model
 * types with null, wherever in the rule the comparison is. `dec(dyn)` compiles for version 6, so the publish passes it;
 * the engine, compiling for version 6, fails it at every evaluation as 0.14.0 did, so the two
 * readers agree and the rule's author is told only by what it does not do (arc42 §11).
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
      const added = laterCall(call, declared)
      if (added === undefined) continue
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

function compiled(cel: string, kind: ExpressionKind, variables: VariableDeclarations, specVersion?: number): Program | undefined {
  const outcome = compile(cel, { kind, variables, specVersion })
  return outcome.ok ? outcome.program : undefined
}

/**
 * The signature, as an author reads it, of a call the declared version does not have — or undefined
 * for one it has. Told by compiling the call alone for that version, handed what the rule hands it
 * and as a computed value, which may be of any type, as the engine compiles the rule for it, so the two cannot disagree; named from `ADDED_CALLS`,
 * exactly where the checker typed what it is handed and by name and count where it read a `dyn`:
 * `round(dyn, int, string)` is `round(decimal, int, string)`. `dec(dyn)` compiles for version 6, and
 * is decided when it runs.
 */
function laterCall(call: FunctionCall, declared: number): { signature: string; version: number } | undefined {
  const later = Object.keys(ADDED_CALLS).filter((signature) => signature.startsWith(`${call.name}(`))
  const handed = call.arguments.map((_, at) => `a${String(at)}`)
  const variables = Object.fromEntries(call.arguments.map((type, at) => [handed[at], type])) as VariableDeclarations
  if (later.length === 0 || compiled(`${call.name}(${handed.join(', ')})`, 'computed', variables, declared) !== undefined) return undefined
  const signature =
    later.find((candidate) => candidate === `${call.name}(${call.arguments.join(', ')})`) ??
    later.find((candidate) => candidate.split(', ').length === call.arguments.length)
  return signature === undefined ? undefined : { signature, version: ADDED_CALLS[signature] ?? declared }
}
