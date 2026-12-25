import { calledFunctionName, checkedTypeName, childNodes, isCelNode } from './ast.js'
import type { CelNode, ExpressionAst } from './ast.js'
import { translateCelError } from './cel.js'
import type { DeclaredByMember } from './cel.js'
import { decimalFromString } from './decimal.js'
import { ExpressionError, withHint } from './errors.js'
import { KIND_POLICIES, UNREPRODUCIBLE, reproducibleOf } from './kinds.js'
import type { ExpressionKind, KindPolicy } from './kinds.js'
import type { ParsedExpression } from './parse.js'
import { patternOf, timeZoneOf } from './program-facts.js'
import type { ResultType } from './types.js'

export interface CheckOptions {
  readonly kind: ExpressionKind
  /**
   * Refuse the clock and the random source, whatever the kind allows, so the same values always
   * give the same result: for a caller with nothing to capture them in (0228).
   */
  readonly reproducible?: boolean | undefined
}

export type CheckOutcome = { readonly ok: true; readonly type: ResultType } | { readonly ok: false; readonly error: ExpressionError }

/**
 * Check a parsed expression against the environment it was parsed with and
 * against the policy of its kind.
 *
 * Everything here happens when the form author saves, never when a user
 * submits: an undeclared field, a mistyped comparison or a call the kind does
 * not permit must be impossible to persist.
 */
export function check(ast: ExpressionAst, options: CheckOptions): CheckOutcome {
  const parsed = ast as ParsedExpression
  if (!parsed.declared) {
    // Without declarations every identifier is dyn and the type checker agrees
    // with anything, so a check that looked like it passed would be worthless.
    throw new TypeError('check needs an expression parsed with variable declarations')
  }
  const reproducible = options.reproducible === true
  const policy = reproducible ? reproducibleOf(KIND_POLICIES[options.kind]) : KIND_POLICIES[options.kind]

  const outcome = parsed.program.check()
  if (!outcome.valid) {
    const error = translateCelError(outcome.error, parsed.source)
    const offending = celErrorNode(outcome.error)
    const hint = hintForDeclaredByMember(error.message, parsed, offending) ?? hintForTypeError(error.message, parsed, offending)
    return { ok: false, error: hint === undefined ? error : withHint(error, hint) }
  }

  const wholeRead = findWholeRead(parsed.node, false, parsed.program.declaredByMember, parsed.source)
  if (wholeRead !== undefined) return { ok: false, error: wholeRead }

  const badLiteral = findInvalidDecimalLiteral(parsed.node, parsed.source)
  if (badLiteral !== undefined) return { ok: false, error: badLiteral }

  const badEquality = findDecimalEqualityMismatch(parsed.node, parsed.source)
  if (badEquality !== undefined) return { ok: false, error: badEquality }

  // Type checking first: a misspelled function should be reported as unknown
  // rather than as forbidden, which would send the author looking for a
  // permission they cannot grant.
  const forbidden = findForbiddenCall(parsed.node, policy, { kind: options.kind, reproducible }, parsed.source)
  if (forbidden !== undefined) return { ok: false, error: forbidden }

  const madeUp = findWorkedOut(parsed.node, parsed.source)
  if (madeUp !== undefined) return { ok: false, error: madeUp }

  if (policy.resultTypes !== 'any' && !policy.resultTypes.has(outcome.type)) {
    return {
      ok: false,
      error: new ExpressionError({
        kind: 'policy',
        code: 'result_type_not_allowed',
        // "An offered expression": every kind is a plain English word, read with its own article —
        // as `spec/src/diff-rules.ts` reads it too, which cannot import this package (0008).
        message: `${/^[aeiou]/.test(options.kind) ? 'An' : 'A'} ${options.kind} expression must produce ${describe(policy.resultTypes)}, but this one produces ${outcome.type}.`,
        source: parsed.source,
        position: { start: parsed.node.start, end: parsed.node.end },
      }),
    }
  }

  return { ok: true, type: outcome.type }
}

/** The kind an expression was checked as, and whether it was asked to be reproducible. */
interface AskedFor {
  readonly kind: ExpressionKind
  readonly reproducible: boolean
}

/**
 * The allow-list is checked on the AST rather than by leaving functions out of
 * the environment, because the set differs per kind and the environment is
 * shared. A name that reaches evaluation is therefore one that two independent
 * gates agreed on.
 */
function findForbiddenCall(node: CelNode, policy: KindPolicy, asked: AskedFor, source: string): ExpressionError | undefined {
  const called = calledFunctionName(node)
  if (called !== undefined && !policy.allowedFunctions.has(called)) {
    const unreproducible = asked.reproducible && UNREPRODUCIBLE.has(called)
    return new ExpressionError({
      kind: 'policy',
      code: 'function_not_allowed',
      message: `${called}() cannot be used in a ${asked.reproducible ? 'reproducible ' : ''}${asked.kind} expression.`,
      source,
      position: { start: node.start, end: node.end },
      hint: unreproducible
        ? 'It reads the clock or a random source, or who is viewing, so the same values could give two results. Hand the value in instead.'
        : `Allowed here: ${[...policy.allowedFunctions].sort().join(', ')}.`,
    })
  }

  for (const child of childNodes(node)) {
    const forbidden = findForbiddenCall(child, policy, asked, source)
    if (forbidden !== undefined) return forbidden
  }
  return undefined
}

/**
 * What has to be written in the expression and is worked out: the pattern of a `matches()` or the time zone of a calendar getter.
 *
 * How long either takes is decided by what it says. A regular expression can go on for ever, and asking the calendar for a zone there is none
 * of takes it fifty milliseconds. Worked out from an answer, that would be up to whoever fills the form in, and nobody could look at it before.
 */
function findWorkedOut(node: CelNode, source: string): ExpressionError | undefined {
  const isWritten = (handed: CelNode): boolean => handed.op === 'value' && typeof handed.args === 'string'
  const refused = (handed: CelNode, code: string, message: string, hint: string): ExpressionError =>
    new ExpressionError({ kind: 'policy', code, message, source, position: { start: handed.start, end: handed.end }, hint })

  const pattern = patternOf(node)
  if (pattern !== undefined && !isWritten(pattern)) {
    return refused(
      pattern,
      'pattern_not_literal',
      'matches() takes its pattern as text written in the expression, and this one is worked out.',
      'Write the pattern in quotes, e.g. code.matches("^[A-Z]{2}$"). To look for an answer in another, use contains().',
    )
  }
  const zone = timeZoneOf(node)
  if (zone !== undefined && !isWritten(zone)) {
    return refused(
      zone,
      'time_zone_not_literal',
      'A time zone is text written in the expression, and this one is worked out.',
      'Write the zone in quotes, e.g. at.getHours("Europe/Zurich").',
    )
  }
  for (const child of childNodes(node)) {
    const found = findWorkedOut(child, source)
    if (found !== undefined) return found
  }
  return undefined
}

/**
 * A node of the type the checker made for something declared by member is that thing read whole,
 * unless a member is selected from it by name: `row.amount`, `row["amount"]`, `has(row.amount)`.
 * Anywhere else, in a list, a map, a branch or the result, it would hand its members on as `dyn`,
 * which declaring them by member is for not to happen (0231).
 */
function findWholeRead(node: CelNode, selected: boolean, declared: ReadonlyMap<string, DeclaredByMember>, source: string): ExpressionError | undefined {
  const whole = declaredByMemberOf(node, declared)
  if (whole !== undefined && !selected) {
    return new ExpressionError({
      kind: 'type',
      code: 'variable_read_whole',
      message: `${whole.path} is declared by member, so it is read one member at a time.`,
      source,
      position: { start: node.start, end: node.end },
      hint: `Read one of its members: ${membersOf(whole)}.`,
    })
  }

  for (const child of childNodes(node)) {
    const found = findWholeRead(child, selectsAMemberOf(node, child), declared, source)
    if (found !== undefined) return found
  }
  return undefined
}

/** Whether `node` selects a member of `operand` by its name, so that `operand` is not read whole. */
function selectsAMemberOf(node: CelNode, operand: CelNode): boolean {
  if (node.op !== '.' && node.op !== '[]') return false
  const [from, key] = node.args as [unknown, unknown]
  if (from !== operand) return false
  return node.op === '.' || (isCelNode(key) && key.op === 'value' && typeof key.args === 'string')
}

/** What `node` is, if its type is one the checker made for something declared by member. */
function declaredByMemberOf(node: CelNode, declared: ReadonlyMap<string, DeclaredByMember>): DeclaredByMember | undefined {
  const type = checkedTypeName(node)
  return type === undefined ? undefined : declared.get(type)
}

function membersOf(declared: DeclaredByMember): string {
  return declared.members.map((member) => `${declared.path}.${member}`).join(', ')
}

/**
 * The checker's refusals that something declared by member caused, made into advice: a member it
 * does not declare, `No such key`, and an overload the type it made for a whole read has none of,
 * whose message names that type, `$row`, and not the variable.
 */
function hintForDeclaredByMember(message: string, parsed: ParsedExpression, offending: CelNode | undefined): string | undefined {
  const declared = parsed.program.declaredByMember
  if (/^No such key: /.test(message) && offending !== undefined) {
    // What a member was selected from is the selection's child of such a type, in `row.amont` as in `row["amont"]`.
    const selectedFrom = childNodes(offending)
      .map((child) => declaredByMemberOf(child, declared))
      .find((entry) => entry !== undefined)
    if (selectedFrom !== undefined) return `${selectedFrom.path} declares ${selectedFrom.members.join(', ')}.`
  }

  let named: DeclaredByMember | undefined
  for (const [typeName, entry] of declared) {
    // The longest named: `$row` is in `$row.address` too.
    if (message.includes(typeName) && (named === undefined || entry.path.length > named.path.length)) named = entry
  }
  return named === undefined ? undefined : `${named.path} is declared by member, so it is read one member at a time: ${membersOf(named)}.`
}

/** The AST node the implementation attached to its type error, if it did. */
function celErrorNode(error: unknown): CelNode | undefined {
  const node = (error as { node?: unknown } | null)?.node
  return isCelNode(node) ? node : undefined
}

/**
 * Turn the implementation's overload message into advice.
 *
 * `no such overload: decimal * double` is accurate and tells a form author
 * nothing. The missing overload is deliberate — see `decimal.ts` — so the
 * error has to carry the way to write what they meant.
 */
function hintForTypeError(message: string, parsed: ParsedExpression, offending: CelNode | undefined): string | undefined {
  if (!/no such overload:.*\bdecimal\b/.test(message)) return undefined

  if (/decimal \/ decimal/.test(message)) {
    return 'Decimal division needs a number of places: write divide(a, b, 2).'
  }
  if (!/\b(double|u?int)\b/.test(message)) return undefined

  // Only a literal that is an operand OF THE FAILING NODE may be quoted: the
  // first numeric literal anywhere in the source can be a perfectly fine one,
  // and a hint the author follows must not produce the next type error.
  const literal = offending === undefined ? undefined : operandNumericLiteral(offending, parsed.source)
  if (literal === undefined) {
    return (
      'Convert the double or int side with dec(), which takes the digits as a quoted string, ' +
      'an int, or, in spec 7, a double, read as the decimal it prints as: mixing decimal with double or int ' +
      'would give back the rounding error decimal exists to avoid.'
    )
  }
  return `Write dec(${JSON.stringify(literal)}) instead of ${literal}: mixing decimal with double or int would give back the rounding error decimal exists to avoid.`
}

/**
 * The written form of a numeric literal standing directly under `node`, e.g.
 * the `0.19` of `round(price, 2) * 0.19`, including a unary minus when there
 * is one. Deeper literals belong to other expressions and are not this
 * error's business.
 */
function operandNumericLiteral(node: CelNode, source: string): string | undefined {
  for (const child of childNodes(node)) {
    const literal = child.op === '-_' ? (child.args as CelNode) : child
    if (isCelNode(literal) && literal.op === 'value' && (typeof literal.args === 'number' || typeof literal.args === 'bigint')) {
      return source.slice(child.start, child.end)
    }
  }
  return undefined
}

/**
 * `price == discount` with `discount: dyn` — the pair types.ts recommends for
 * an optional money field — type-checks, and then the implementation's
 * universal equality answers `false` for two equal amounts. Equality is the
 * only operator with that silent fallback, so it gets its own gate: a decimal
 * may only meet another decimal, and everything else is rejected at save time
 * with the rewrite the author needs. (A mismatch the checker cannot see, dyn
 * against dyn, errors at evaluation instead; see `registerDecimal`.)
 */
function findDecimalEqualityMismatch(node: CelNode, source: string): ExpressionError | undefined {
  if (node.op === '==' || node.op === '!=') {
    const [left, right] = node.args as [CelNode, CelNode]
    const leftType = checkedTypeName(left)
    const rightType = checkedTypeName(right)
    if (leftType !== undefined && rightType !== undefined && (leftType === 'decimal') !== (rightType === 'decimal')) {
      const other = leftType === 'decimal' ? right : left
      const otherType = leftType === 'decimal' ? rightType : leftType
      const written = source.slice(other.start, other.end)
      const isNumericLiteral = other.op === 'value' && (typeof other.args === 'number' || typeof other.args === 'bigint')
      const suggestion = isNumericLiteral ? `dec(${JSON.stringify(written)})` : `dec(${written})`
      return new ExpressionError({
        kind: 'type',
        code: 'decimal_equality_mismatch',
        message: `${node.op} compares a decimal against a ${otherType}, which would never be equal, even for the same amount.`,
        source,
        position: { start: node.start, end: node.end },
        hint: `Compare decimals to decimals: write ${suggestion}, or declare the field as decimal.`,
      })
    }
  }

  for (const child of childNodes(node)) {
    const mismatch = findDecimalEqualityMismatch(child, source)
    if (mismatch !== undefined) return mismatch
  }
  return undefined
}

/**
 * `dec("nineteen ninety")` type-checks, because its argument is a string. The
 * argument is almost always a literal, and a literal can be validated now
 * rather than at the moment a user submits the form.
 */
function findInvalidDecimalLiteral(node: CelNode, source: string): ExpressionError | undefined {
  if (node.op === 'call') {
    const [name, args] = node.args as [string, CelNode[]]
    const argument = Array.isArray(args) && args.length === 1 ? args[0] : undefined
    if (name === 'dec' && argument?.op === 'value' && typeof argument.args === 'string') {
      try {
        decimalFromString(argument.args)
      } catch (error) {
        return new ExpressionError({
          kind: 'type',
          code: 'invalid_decimal_literal',
          message: `${JSON.stringify(argument.args)} is not a decimal number.`,
          source,
          position: { start: argument.start, end: argument.end },
          hint: 'Write the digits with an optional sign and decimal point, e.g. dec("19.90").',
          cause: error,
        })
      }
    }
  }

  for (const child of childNodes(node)) {
    const invalid = findInvalidDecimalLiteral(child, source)
    if (invalid !== undefined) return invalid
  }
  return undefined
}

function describe(types: ReadonlySet<string>): string {
  return [...types].sort().join(' or ')
}
