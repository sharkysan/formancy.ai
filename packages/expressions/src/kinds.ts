/**
 * What an expression is FOR, and therefore what it is allowed to do.
 *
 * The allowed function set is a property of the kind rather than a global
 * switch: a `visible` expression decides whether a user sees a field, so it
 * must be pure and side-effect free even if a later version of this package
 * grows functions that are not. Making capability a property of the kind means
 * a new function is unavailable everywhere until someone adds it to a kind on
 * purpose.
 */
export type ExpressionKind = 'visible' | 'disabled' | 'required' | 'computed' | 'validate' | 'suggest' | 'offered'

export const EXPRESSION_KINDS: readonly ExpressionKind[] = Object.freeze(['visible', 'disabled', 'required', 'computed', 'validate', 'suggest', 'offered'])

/**
 * Functions every kind may call. All of them are pure, total and bounded by
 * the structural limits: none reads a clock, a random source, the network or
 * anything else outside the value bag it is handed.
 */
const READ_ONLY_CORE: readonly string[] = [
  // Collections and presence.
  'size',
  'has',
  'all',
  'exists',
  'exists_one',
  'filter',
  'map',
  // Strings.
  'startsWith',
  'endsWith',
  'contains',
  'matches',
  'lowerAscii',
  'upperAscii',
  'trim',
  'indexOf',
  'lastIndexOf',
  'substring',
  'split',
  'join',
  // Conversions.
  'bool',
  'int',
  'double',
  'string',
  'dyn',
  'type',
  'timestamp',
  'duration',
  // Calendar arithmetic on a value that was handed in, not on the current time.
  'getFullYear',
  'getMonth',
  'getDayOfMonth',
  'getDayOfYear',
  'getDayOfWeek',
  'getDate',
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
  // Exact decimal money.
  'dec',
  'round',
  'roundSignificant',
  'divide',
]

/**
 * The clock. Injected, frozen per evaluation pass and therefore replayable, so
 * it is safe in a condition; see `capabilities.ts`.
 */
const CLOCK: readonly string[] = ['now', 'today']

/**
 * Who is filling the form in. Injected as the clock is, and like it from outside the values handed
 * in, so in `UNREPRODUCIBLE` too (0261). A server judges a replay with the roles its deployment
 * supplies, never with any a browser sent.
 */
const VIEWER: readonly string[] = ['hasRole']

/**
 * Randomness. Allowed only where the result is stored with the submission.
 * A `visible` or `required` expression that flips on a coin toss would make a
 * form's behaviour unreproducible for support and unverifiable on the server.
 */
const RANDOM: readonly string[] = ['random']

export interface KindPolicy {
  readonly allowedFunctions: ReadonlySet<string>
  /**
   * The result types this kind accepts, or `any` for a computed value, which
   * is whatever the field it feeds is declared to hold.
   */
  readonly resultTypes: ReadonlySet<string> | 'any'
}

function policy(functions: readonly (readonly string[])[], resultTypes: ReadonlySet<string> | 'any'): KindPolicy {
  return Object.freeze({
    allowedFunctions: new Set(functions.flat()),
    resultTypes,
  })
}

const BOOLEAN = new Set(['bool'])
/**
 * A validation expression answers "is this acceptable": `false` or a non-empty
 * string both mean no, and the string is the message shown to the user.
 */
const BOOLEAN_OR_MESSAGE = new Set(['bool', 'string'])

export const KIND_POLICIES: Readonly<Record<ExpressionKind, KindPolicy>> = Object.freeze({
  visible: policy([READ_ONLY_CORE, CLOCK, VIEWER], BOOLEAN),
  disabled: policy([READ_ONLY_CORE, CLOCK, VIEWER], BOOLEAN),
  required: policy([READ_ONLY_CORE, CLOCK, VIEWER], BOOLEAN),
  validate: policy([READ_ONLY_CORE, CLOCK, VIEWER], BOOLEAN_OR_MESSAGE),
  computed: policy([READ_ONLY_CORE, CLOCK, VIEWER, RANDOM], 'any'),
  // Written into its field by the engine as a computed result is, so it may call what computed may and give
  // any type; the two differ in when the engine writes, not in what an expression may do (0249).
  suggest: policy([READ_ONLY_CORE, CLOCK, VIEWER, RANDOM], 'any'),
  // Whether one option is on offer is a condition like `visible`'s and is held to the same: an option that came and went on a
  // coin toss would be offered to somebody one moment and withdrawn the next, and nobody could say which they saw (0262).
  offered: policy([READ_ONLY_CORE, CLOCK, VIEWER], BOOLEAN),
})

/**
 * What a reproducible expression may not call, whatever its kind allows: the clock, the random source
 * and who is viewing, which come from outside the values handed in and so give two evaluations of
 * the same values two answers. A caller with nothing to capture them in asks for none (0228, 0261).
 */
export const UNREPRODUCIBLE: ReadonlySet<string> = new Set([...CLOCK, ...RANDOM, ...VIEWER])

/** A kind's policy without `UNREPRODUCIBLE`. */
export function reproducibleOf(kindPolicy: KindPolicy): KindPolicy {
  return policy([[...kindPolicy.allowedFunctions].filter((name) => !UNREPRODUCIBLE.has(name))], kindPolicy.resultTypes)
}
