import { compile } from '@formancy/expressions'
import type { ExpressionKind, VariableDeclarations } from '@formancy/expressions'
import type { FormSchema } from '@formancy/spec'
import { ROW_VARIABLES } from './expression-problems.js'
import { bagType, topLevelDataFields } from './top-level-fields.js'

/** A regular expression that a rule matches answers with, and what the rule is for. */
export interface RulePattern {
  readonly target: string
  readonly pattern: string
}

/**
 * The regular expressions the rules of a document hand `matches()`: all there are, since a pattern that is worked out is refused where the
 * rule is compiled. For whoever runs a form over what strangers type, and looks at each pattern before it does.
 *
 * Read from the rule as the engine declares its fields. One the engine refuses has none here, and is refused by the engine.
 */
export function rulePatterns(schema: FormSchema): RulePattern[] {
  const fields: VariableDeclarations = Object.fromEntries(topLevelDataFields(schema.model.fields).map((def) => [def.key, bagType(def)]))
  return (schema.logic?.rules ?? []).flatMap(({ kind, cel, target }) => {
    if (kind === 'check' || cel === undefined) return []
    const compiled = compile(cel, {
      // A skip is compiled as a `visible` is.
      kind: (kind === 'skip' ? 'visible' : kind) satisfies ExpressionKind,
      variables: target.includes('[]') ? { ...fields, ...ROW_VARIABLES } : fields,
      specVersion: Number(schema.specVersion),
    })
    return compiled.ok ? compiled.program.patterns.map((pattern) => ({ target, pattern })) : []
  })
}
