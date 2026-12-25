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
import { childNodes } from './ast.js'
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
import { ASKS_THE_CALENDAR } from './program-facts.js'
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
      const parsed = environment.parse(source)
      instrumentForMetering(parsed.ast as unknown as SurgicalNode, environment)
      return {
        node: parsed.ast,
        declaredByMember,
        check() {
          const result = parsed.check()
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
 * The internal metering pass-throughs, `T -> T` so they are invisible to the
 * type checker. Their names never appear in an author's expression: the policy
 * allow-list rejects them at check time, and the only call sites are the ones
 * `instrumentForMetering` splices in.
 */
const STEP_FUNCTION = '__it'
const SIZE_FUNCTION = '__sz'
const DURATION_FUNCTION = '__du'
const TIME_ZONE_FUNCTION = '__tz'
const SEARCHED_FUNCTION = '__se'
const NEEDLE_FUNCTION = '__ne'
const MATCHED_FUNCTION = '__ma'

/**
 * One step buys this many characters of internal string production. Charging
 * per character would make ordinary concatenation absurdly expensive against a
 * 20k budget; charging per string would make length free. Sixty-four keeps a
 * legal 16 KiB field worth a few hundred steps.
 */
const STRING_CHUNK = 64

/** Steps a number written out costs to be read, which is more work for a digit than for a letter that is only passed over. */
const digitCost = (digits: string): number => Math.floor(digits.length / 16)

/**
 * The longest text `duration()` is handed, and what reading one costs. The library reads one from its beginning again for each digit, so
 * that a thousand digits take a second. The longest that holds a number of each unit is `2562047h47m16s854ms775us807ns`.
 */
const LONGEST_DURATION = 32
const DURATION_COST = 50

/** What the hour, the day or the month in a time zone costs: it is asked of the host's calendar, some hundreds of times slower than a read. */
const TIME_ZONE_COST = 200

/**
 * Whether the host's calendar knows a time zone, each asked for once: for one it does not know it looks fifty milliseconds. As many are kept
 * as expressions name, since a zone is written in the expression (`check.ts`).
 */
const knownZones = new Map<string, boolean>()
function isTimeZone(zone: string): boolean {
  const known = knownZones.get(zone)
  if (known !== undefined) return known
  let there = true
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
  } catch {
    there = false
  }
  knownZones.set(zone, there)
  return there
}

/**
 * What looking for one text in another costs beyond going through the other: at worst every place of the one is compared with all of the
 * other, some two thousand characters in the time of a step.
 */
const searchCost = (within: number, needle: number): number => Math.floor((within * needle) / 2_048)

/** Steps a produced value costs beyond the call itself, by its SIZE. */
function sizeCost(value: unknown): number {
  if (typeof value === 'string') return Math.floor(value.length / STRING_CHUNK)
  if (Array.isArray(value)) return value.length
  if (value instanceof Map) return value.size
  if (typeof value === 'object' && value !== null) {
    const prototype = Object.getPrototypeOf(value) as object | null
    if (prototype === Object.prototype || prototype === null) return Object.keys(value).length
  }
  return 0
}

/**
 * The step meter charges reads of the value bag, which leaves everything an
 * expression produces INTERNALLY free: `s.split("")` mints a list as long as
 * the field, and a comprehension walks it without spending a step. These two
 * functions are the counter for that side: `__it` marks one comprehension
 * iteration, `__sz` prices a value by the size it was just produced or
 * consumed at. Both count deterministically, so a submission that passed in
 * the browser replays identically on the server.
 */
function registerMetering(environment: Environment, current: PassAccessor): void {
  environment.registerFunction(`${STEP_FUNCTION}(T): T`, (value: unknown) => {
    current(STEP_FUNCTION)
    return value
  })
  environment.registerFunction(`${SIZE_FUNCTION}(T): T`, (value: unknown) => {
    current(SIZE_FUNCTION).meter.charge(sizeCost(value))
    return value
  })
  const charged = (name: string, cost: (value: unknown) => number): void => {
    environment.registerFunction(`${name}(T): T`, (value: unknown) => {
      current(name).meter.charge(cost(value))
      return value
    })
  }
  charged(DURATION_FUNCTION, (text) => {
    if (typeof text === 'string' && text.length > LONGEST_DURATION) {
      throw new RangeError(`A duration is written in ${LONGEST_DURATION} characters at most, and this is ${text.length}`)
    }
    return DURATION_COST
  })
  charged(TIME_ZONE_FUNCTION, (zone) => {
    if (typeof zone === 'string' && !isTimeZone(zone)) throw new RangeError(`There is no time zone ${JSON.stringify(zone)}`)
    return TIME_ZONE_COST
  })
  // A regular expression goes back over what it has read, a bounded number of times in one that a publish lets through.
  charged(MATCHED_FUNCTION, (text) => (typeof text === 'string' ? Math.floor(text.length / 4) : 0))

  // The library works out the last argument of a method first and what it is called on last, so the text that is looked for is there before
  // the one that is looked through, which may itself be the outcome of a search.
  const lookedFor: number[] = []
  charged(NEEDLE_FUNCTION, (text) => {
    lookedFor.push(typeof text === 'string' ? text.length : 0)
    return sizeCost(text)
  })
  charged(SEARCHED_FUNCTION, (text) => sizeCost(text) + searchCost(typeof text === 'string' ? text.length : 0, lookedFor.pop() ?? 0))
}

/**
 * The mutable face of a parsed node, used only by the instrumentation below.
 *
 * `meta` is where the implementation caches a node's behaviour: `alternate` is
 * the tree a macro expanded to at parse time (check and evaluation follow it
 * instead of the visible node), and `check`/`evaluate` are the node's own
 * operator functions. Everything here is public API of the node object, just
 * not of the package's typings.
 */
interface SurgicalNode {
  readonly op: string
  readonly args: unknown
  readonly meta: {
    alternate?: SurgicalNode
    macro?: unknown
    check: unknown
    evaluate: unknown
  }
  clone(op: OperatorHandle, args: unknown): SurgicalNode
  setMeta(key: string, value: unknown): SurgicalNode
}

interface OperatorHandle {
  readonly name: string
  readonly check: unknown
  readonly evaluate: unknown
}

/** The comprehension expansion's payload; a plain mutable object. */
interface ComprehensionArgs {
  iterable: SurgicalNode
  step: SurgicalNode
}

/** The calls whose RESULT size an expression can inflate internally. */
const SIZE_METERED_CALLS: ReadonlySet<string> = new Set(['split', 'join'])

/**
 * The calls that walk their whole RECEIVER on every evaluation. Inside a
 * comprehension each of them rescans per iteration, so the receiver's size is
 * the real per-iteration cost and gets charged as such. The calendar getters
 * and conversions are absent on purpose: their receivers are scalar.
 */
const RECEIVER_METERED_CALLS: ReadonlySet<string> = new Set([
  'contains',
  'startsWith',
  'endsWith',
  'matches',
  'indexOf',
  'lastIndexOf',
  'substring',
  'lowerAscii',
  'upperAscii',
  'trim',
  'size',
  'split',
  'join',
])

/** The calls that look for their first argument in their receiver. */
const SEARCHING_CALLS: ReadonlySet<string> = new Set(['contains', 'indexOf', 'lastIndexOf', 'split'])

/** The functions that go through a text they are handed, written `size(s)` where a method is written `s.size()`. */
const ARGUMENT_METERED_CALLS: ReadonlySet<string> = new Set(['size', 'int', 'double', 'bool', 'timestamp', 'string'])

/**
 * Splice the metering calls into a freshly parsed tree, before its first check.
 *
 * Comprehension macros expand at PARSE time into a `comprehension` node stored
 * as the rcall's alternate, so the amplifying positions are reachable and
 * mutable: the STEP (runs once per iteration -> `__it`), the ITERABLE (its
 * size is the iteration count -> `__sz`), plus `split`/`join` results and `+`
 * (the two ways to mint something big from something small). Wrappers are
 * clones carrying the wrapped node's source span, so every error still points
 * at what the author wrote; walkers over `node.args` (policy allow-list,
 * referencedPaths) never see them because they live in `meta.alternate` and in
 * the expansion, not in the visible tree.
 */
function instrumentForMetering(root: SurgicalNode, environment: Environment): void {
  // A genuine call node to steal the `call` operator functions from: nodes can
  // only be built through clone(), and the operator table is not exported.
  const template = environment.parse(`${STEP_FUNCTION}(true)`).ast as unknown as SurgicalNode
  const callOp: OperatorHandle = {
    name: 'call',
    check: template.meta.check,
    evaluate: template.meta.evaluate,
  }
  const wrapCall = (name: string, inner: SurgicalNode): SurgicalNode => inner.clone(callOp, [name, [inner]])

  /** Nodes some wrapper already prices, so a second one would double-charge. */
  const sizeCharged = new Set<SurgicalNode>()

  /**
   * Redirect `node` through a metering call without touching its parent: the
   * wrapper becomes the node's alternate and the node's own behaviour moves
   * into a clone. Parents, captured macro expansions and AST walkers keep
   * their references; only check and evaluation follow the detour.
   */
  function wrapInPlace(node: SurgicalNode, name = SIZE_FUNCTION): boolean {
    if (sizeCharged.has(node)) return false
    // A macro object reads its arguments positionally rather than as
    // expressions; nothing wrapped here is one, but a guard beats a corrupted
    // tree if the implementation ever grows a macro named like these calls.
    if (node.meta.macro !== undefined) return false
    sizeCharged.add(node)
    const inner = node.meta.alternate ?? node.clone({ name: node.op, check: node.meta.check, evaluate: node.meta.evaluate }, node.args)
    node.setMeta('alternate', wrapCall(name, inner))
    return true
  }

  /**
   * First pass: comprehensions. It must run to completion before any
   * `wrapInPlace`, because that mutation swaps a node's alternate for a call
   * wrapper and would hide the `comprehension` this pass is looking for.
   */
  function walkComprehensions(node: SurgicalNode): void {
    if (node.op === 'rcall') {
      const alternate = node.meta.alternate
      if (alternate !== undefined && alternate.op === 'comprehension') {
        const args = alternate.args as ComprehensionArgs
        args.step = wrapCall(STEP_FUNCTION, args.step)
        sizeCharged.add(args.iterable)
        args.iterable = wrapCall(SIZE_FUNCTION, args.iterable)
      }
    }
    for (const child of childNodes(node as unknown as CelNode)) {
      walkComprehensions(child as unknown as SurgicalNode)
    }
  }

  /** Second pass: everything that produces or rescans by size. */
  function walkProducers(node: SurgicalNode): void {
    if (node.op === 'call') {
      const [name, handed] = node.args as [string, SurgicalNode[]]
      if (handed[0] !== undefined && name === 'duration') wrapInPlace(handed[0], DURATION_FUNCTION)
      if (handed[0] !== undefined && ARGUMENT_METERED_CALLS.has(name)) wrapInPlace(handed[0])
    } else if (node.op === 'rcall') {
      const [name, receiver, handed] = node.args as [string, SurgicalNode, SurgicalNode[]]
      if (ASKS_THE_CALENDAR.test(name) && handed[0] !== undefined) wrapInPlace(handed[0], TIME_ZONE_FUNCTION)
      if (name === 'matches') wrapInPlace(receiver, MATCHED_FUNCTION)
      if (SEARCHING_CALLS.has(name) && handed[0] !== undefined && wrapInPlace(receiver, SEARCHED_FUNCTION)) wrapInPlace(handed[0], NEEDLE_FUNCTION)
      if (SIZE_METERED_CALLS.has(name)) wrapInPlace(node)
      if (RECEIVER_METERED_CALLS.has(name) && receiver !== undefined) wrapInPlace(receiver)
    } else if (node.op === '+') {
      wrapInPlace(node)
    }
    for (const child of childNodes(node as unknown as CelNode)) {
      walkProducers(child as unknown as SurgicalNode)
    }
  }

  walkComprehensions(root)
  walkProducers(root)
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
