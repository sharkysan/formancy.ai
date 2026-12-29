/**
 * The ONLY module in the repository that may import the CEL implementation.
 *
 * `@marcbachmann/cel-js` is MIT, zero-dependency and fast, but it has one
 * maintainer. Keeping every reference to it behind this file means swapping in
 * `@bufbuild/cel` or a fork is a one-file change rather than a migration.
 */
import { Environment, ParseError, EvaluationError, TypeError as CelTypeError } from '@marcbachmann/cel-js'
import type { ObjectSchema, RegisteredFunctionHandler } from '@marcbachmann/cel-js'
import { ADDED_CALLS } from './added-calls.js'
import type { CelNode } from './ast.js'
import type { Meter } from './budget.js'
import type { Capabilities } from './capabilities.js'
import {
  Decimal,
  addDecimal,
  compareDecimal,
  decimalFromDouble,
  decimalFromDoubleDigits,
  decimalFromString,
  decimalToString,
  divideDecimal,
  multiplyDecimal,
  negateDecimal,
  parseRoundingMode,
  roundDecimal,
  roundSignificant,
  subtractDecimal,
} from './decimal.js'
import { ExpressionError } from './errors.js'
import type { ExpressionErrorKind, SourceSpan } from './errors.js'
import { parserLimits } from './limits.js'
import type { StructuralLimits } from './limits.js'
import { digitCost, instrumentForMetering, registerMetering } from './metering.js'
import type { MeteredNode } from './metering.js'
import type { DeclaredType, MemberDeclarations, ResultType, VariableDeclarations } from './types.js'
import { timestampToString } from './values.js'

/** One evaluation pass: its frozen capabilities and its share of the budget. */
export interface EvaluationPass {
  readonly capabilities: Capabilities
  readonly meter: Meter
}

/** A variable, or a member, declared by member: its path, and its members' names in order. */
export interface DeclaredByMember {
  readonly path: string
  readonly members: readonly string[]
}

/** A parsed, reusable program. Parsing is the expensive step; evaluation is hot. */
export interface CelProgram {
  /** The tree that is checked and run: another one after a check that had to read the source a second time. */
  readonly node: CelNode
  /**
   * What is declared by member, by the name of the type the checker gives it, which no value of
   * any other type has: a node of one of these types is that variable or member read whole.
   */
  readonly declaredByMember: ReadonlyMap<string, DeclaredByMember>
  check(): CelCheckOutcome
  run(values: Record<string, unknown>, pass: EvaluationPass): unknown
}

export type CelCheckOutcome = { readonly valid: true; readonly type: ResultType } | { readonly valid: false; readonly error: unknown }

export interface CelRuntime {
  parse(source: string): CelProgram
}

export interface RuntimeSpec {
  readonly limits: StructuralLimits
  /**
   * When omitted every identifier is `dyn`, which is what a caller wants for
   * `referencedPaths` on an expression it has no schema for. When present,
   * undeclared identifiers are a type error.
   */
  readonly variables?: VariableDeclarations | undefined
  /** The document's version, below which a call `ADDED_CALLS` names is not registered; see `ParseOptions`. */
  readonly specVersion?: number | undefined
}

/**
 * CEL's own spelling of our declared types. `google.protobuf.*` is the CEL
 * spec's name for these, not a protobuf dependency.
 */
const CEL_TYPE_NAMES: Readonly<Record<DeclaredType, string>> = Object.freeze({
  bool: 'bool',
  int: 'int',
  double: 'double',
  decimal: 'decimal',
  string: 'string',
  timestamp: 'google.protobuf.Timestamp',
  list: 'list<dyn>',
  map: 'map<dyn, dyn>',
  dyn: 'dyn',
})

const RESULT_TYPE_NAMES: Readonly<Record<string, ResultType>> = Object.freeze({
  'google.protobuf.Timestamp': 'timestamp',
  'google.protobuf.Duration': 'duration',
  'list<dyn>': 'list',
  'map<dyn, dyn>': 'map',
})

export function createRuntime(spec: RuntimeSpec): CelRuntime {
  const environment = new Environment({
    unlistedVariablesAreDyn: spec.variables === undefined,
    limits: parserLimits(spec.limits),
  })

  /**
   * The pass a registered function belongs to. Evaluation is synchronous and
   * single-threaded, so a slot set for the duration of one call is enough to
   * give the handlers their capabilities without making them ambient.
   */
  let pass: EvaluationPass | undefined

  function current(name: string): EvaluationPass {
    if (pass === undefined) throw new Error(`${name}() was called outside an evaluation pass`)
    pass.meter.charge()
    return pass
  }

  const specVersion = spec.specVersion ?? Infinity
  /** A call a later version added, registered only from that version on (`ADDED_CALLS`, 0255). */
  const since: Since = (signature, returns, handler) => {
    if ((ADDED_CALLS[signature] ?? 1) <= specVersion) environment.registerFunction(`${signature}: ${returns}`, handler)
  }

  registerDecimal(environment, current, since)
  registerCapabilityFunctions(environment, current, since)
  registerMetering(environment, current)

  const declaredByMember = new Map<string, DeclaredByMember>()
  if (spec.variables !== undefined) {
    for (const [name, declared] of Object.entries(spec.variables)) {
      if (typeof declared === 'string') {
        environment.registerVariable(name, CEL_TYPE_NAMES[declared])
      } else {
        environment.registerVariable({ name, schema: celSchema(declared) })
        collectDeclaredByMember(name, declared, declaredByMember)
      }
    }
  }

  return {
    parse(source) {
      const read = (emptyIsDyn: boolean) => {
        const made = environment.parse(source)
        instrumentForMetering(made.ast as unknown as MeteredNode, environment, emptyIsDyn)
        return made
      }
      let parsed = read(false)
      return {
        get node() {
          return parsed.ast
        },
        declaredByMember,
        check() {
          let result = parsed.check()
          if (!result.valid) {
            // Once more with `dyn` for what a list that is written empty holds, which takes `[].exists(e, e == 2)` (#353). Second and not
            // first: it refuses some of what goes without it, and a rule in a version that is published is never refused by a later release.
            parsed = read(true)
            result = parsed.check()
          }
          if (!result.valid) return { valid: false, error: result.error }
          const name = result.type ?? 'dyn'
          return { valid: true, type: RESULT_TYPE_NAMES[name] ?? (name as ResultType) }
        },
        run(values, evaluationPass) {
          pass = evaluationPass
          try {
            const result: unknown = parsed(values)
            return result
          } finally {
            pass = undefined
          }
        },
      }
    },
  }
}

/** The library's spelling of members declared by member: each member's type, or its own. */
function celSchema(members: MemberDeclarations): ObjectSchema {
  return Object.fromEntries(
    Object.entries(members).map(([member, declared]) => [member, typeof declared === 'string' ? CEL_TYPE_NAMES[declared] : celSchema(declared)]),
  )
}

/**
 * The library names the type it makes for a variable declared by `schema` `$` and the
 * variable's name, and a nested member's `$` and its path: `$row`, `$row.address`. Its 8.0.0 does,
 * and `declared-members.test.ts` fails if a later one names them otherwise, because a whole read
 * would then pass unseen.
 */
function collectDeclaredByMember(path: string, members: MemberDeclarations, into: Map<string, DeclaredByMember>): void {
  into.set(`$${path}`, { path, members: Object.keys(members).sort() })
  for (const [member, declared] of Object.entries(members)) {
    if (typeof declared !== 'string') collectDeclaredByMember(`${path}.${member}`, declared, into)
  }
}

type PassAccessor = (name: string) => EvaluationPass

/** Registers a call `ADDED_CALLS` names only for a document of the version that added it or later. */
type Since = (signature: string, returns: string, handler: RegisteredFunctionHandler) => void

/** What a runtime value is, in words a form author uses, for error messages. */
function runtimeTypeName(value: unknown): string {
  if (value === null) return 'null'
  if (value instanceof Date) return 'timestamp'
  if (Array.isArray(value)) return 'list'
  return typeof value === 'object' ? 'map' : typeof value
}

/**
 * Registers `decimal` as a first-class CEL type with no implicit conversion to
 * or from `double`. The absence of a `decimal * double` overload is the whole
 * point: it turns `price * 0.19` into a check-time error.
 */
function registerDecimal(environment: Environment, current: PassAccessor, since: Since): void {
  environment.registerType('decimal', { ctor: Decimal, fields: {} })

  environment.registerFunction('dec(string): decimal', (text: string) => {
    current('dec').meter.charge(digitCost(text))
    return decimalFromString(text)
  })
  // The int form is the sanctioned way to bring a counted quantity into money
  // arithmetic: `dec(quantity) * price` rather than an implicit widening.
  environment.registerFunction('dec(int): decimal', (units: bigint) => {
    current('dec')
    return new Decimal(units, 0)
  })
  // A number field reaches a rule as a double, and a double is exact only as the text it prints
  // as. `dec(x, 15)` first cuts it to fifteen significant digits, as a spreadsheet keeps, so a half
  // that the double stores a hair below still rounds up (0255).
  since('dec(double)', 'decimal', (value: number) => {
    current('dec')
    return decimalFromDouble(value)
  })
  since('dec(double, int)', 'decimal', (value: number, digits: bigint) => {
    current('dec')
    return decimalFromDoubleDigits(value, Number(digits))
  })
  environment.registerFunction('round(decimal, int): decimal', (value: Decimal, places: bigint) => {
    current('round')
    return roundDecimal(value, Number(places))
  })
  // The mode is a string because CEL has no enum; a typo is refused when it runs, naming both.
  since('round(decimal, int, string)', 'decimal', (value: Decimal, places: bigint, mode: string) => {
    current('round')
    return roundDecimal(value, Number(places), parseRoundingMode(mode))
  })
  since('roundSignificant(decimal, int)', 'decimal', (value: Decimal, digits: bigint) => {
    current('roundSignificant')
    return roundSignificant(value, Number(digits))
  })
  since('roundSignificant(decimal, int, string)', 'decimal', (value: Decimal, digits: bigint, mode: string) => {
    current('roundSignificant')
    return roundSignificant(value, Number(digits), parseRoundingMode(mode))
  })
  // There is no `/` for decimals: division does not stay exact, so the number
  // of places is the author's decision and has to be written down.
  environment.registerFunction('divide(decimal, decimal, int): decimal', (a: Decimal, b: Decimal, places: bigint) => {
    current('divide')
    return divideDecimal(a, b, Number(places))
  })
  environment.registerFunction('string(decimal): string', (value: Decimal) => {
    const written = decimalToString(value)
    current('string').meter.charge(digitCost(written) * 2)
    return written
  })

  environment.registerOperator('decimal + decimal', addDecimal)
  environment.registerOperator('decimal - decimal', subtractDecimal)
  environment.registerOperator('decimal * decimal', multiplyDecimal)
  environment.registerOperator('-decimal', negateDecimal)
  environment.registerOperator('decimal == decimal', (a: Decimal, b: Decimal) => {
    return compareDecimal(a, b) === 0
  })
  // A decimal beside a string, double or int must not fall through to the
  // implementation's universal cross-type equality: that fallback answers
  // `false` for a decimal next to its own written form — silently wrong for
  // exactly the values people compare money against. These overloads make the
  // meeting a loud error instead. (`decimal == dyn` cannot be used here: it
  // makes runtime dispatch of decimal == decimal through dyn slots ambiguous.)
  for (const otherType of ['string', 'double', 'int']) {
    environment.registerOperator(`decimal == ${otherType}`, (a: unknown, b: unknown) => {
      const other = a instanceof Decimal ? b : a
      throw new RangeError(
        `A decimal can only be compared to another decimal, not to a ${runtimeTypeName(other)}; ` + 'convert the other side with dec() first',
      )
    })
  }
  // `!=` is derived from `==` by the implementation; registering it is an error.
  environment.registerOperator('decimal < decimal', (a: Decimal, b: Decimal) => {
    return compareDecimal(a, b) < 0
  })
  environment.registerOperator('decimal <= decimal', (a: Decimal, b: Decimal) => {
    return compareDecimal(a, b) <= 0
  })
  environment.registerOperator('decimal > decimal', (a: Decimal, b: Decimal) => {
    return compareDecimal(a, b) > 0
  })
  environment.registerOperator('decimal >= decimal', (a: Decimal, b: Decimal) => {
    return compareDecimal(a, b) >= 0
  })
}

/**
 * The impure functions a form may call: the clock, a draw and who is viewing. They exist in the
 * environment so that an expression using them type-checks, but every one of them reads the
 * frozen pass rather than any ambient source.
 */
function registerCapabilityFunctions(environment: Environment, current: PassAccessor, since: Since): void {
  environment.registerFunction('now(): google.protobuf.Timestamp', () => {
    return new Date(current('now').capabilities.nowMs)
  })
  // Midnight UTC of the caller's civil date: a form compares dates, and the
  // zone that date was decided in is the caller's business, not ours.
  environment.registerFunction('today(): google.protobuf.Timestamp', () => {
    return new Date(`${current('today').capabilities.today}T00:00:00Z`)
  })
  environment.registerFunction('random(): double', () => {
    return current('random').capabilities.random
  })
  // Who is viewing is the host's to say (0261). Without roles this is an error, never false: false would
  // guess that nobody holds a role, and `!hasRole("guest")` would show a field to everybody. Either way
  // a rule could fail open, so the engine refuses to be built first; this is the floor for a caller without one.
  since('hasRole(string)', 'bool', (role: string) => {
    const { roles } = current('hasRole').capabilities
    if (roles === undefined) throw new Error('hasRole() needs the roles of whoever is filling the form in, and this pass carries none')
    return roles.includes(role)
  })
  // CEL specifies string(timestamp) as RFC 3339; this implementation does not
  // have the overload, so we supply it rather than leave a hole in the surface.
  environment.registerFunction('string(google.protobuf.Timestamp): string', (date: Date) => {
    current('string')
    return timestampToString(date)
  })
}

/**
 * Turn whatever the CEL implementation threw into our own error.
 *
 * Its messages embed a multi-line source caret diagram, which is useful in a
 * terminal and noise in a form builder's error list, so only the summary is
 * kept and the span is reported separately.
 */
export function translateCelError(error: unknown, source: string): ExpressionError {
  if (error instanceof ExpressionError) return error

  const kind = celErrorKind(error)
  const code = readString(error, 'code') ?? 'cel_error'
  return new ExpressionError({
    kind,
    code,
    message: celErrorMessage(error),
    source,
    position: celErrorSpan(error),
    cause: error,
  })
}

function celErrorKind(error: unknown): ExpressionErrorKind {
  if (error instanceof ParseError) {
    return readString(error, 'code') === 'limit_exceeded' ? 'limit' : 'syntax'
  }
  if (error instanceof CelTypeError) return 'type'
  if (error instanceof EvaluationError) return 'runtime'
  return 'runtime'
}

function celErrorMessage(error: unknown): string {
  const summary = readString(error, 'summary')
  if (summary !== undefined && summary.length > 0) return summary
  const message = error instanceof Error ? error.message : String(error)
  return message.split('\n')[0] ?? message
}

function celErrorSpan(error: unknown): SourceSpan | undefined {
  const range = (error as { range?: { start?: unknown; end?: unknown } } | null)?.range
  if (typeof range?.start === 'number' && typeof range.end === 'number') {
    return { start: range.start, end: range.end }
  }
  const pos = (error as { node?: { pos?: unknown } } | null)?.node?.pos
  return typeof pos === 'number' ? { start: pos, end: pos } : undefined
}

function readString(value: unknown, key: string): string | undefined {
  const read = (value as Record<string, unknown> | null)?.[key]
  return typeof read === 'string' ? read : undefined
}
