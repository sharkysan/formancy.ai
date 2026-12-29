/**
 * What an evaluation is charged beside its reads, and how the charging gets into an expression: the calls spliced into a parsed tree, and what
 * each of them costs (0314).
 *
 * Apart from `cel.ts`, which wraps the library, because this changes with what a step is to stand for. It knows the shape of the library's nodes
 * and imports nothing of it.
 */
import { childNodes } from './ast.js'
import type { CelNode } from './ast.js'
import type { Meter } from './budget.js'
import { withoutPlaceholders } from './placeholder-types.js'
import { ASKS_THE_CALENDAR } from './program-facts.js'

/** What this needs of the library's environment: somewhere to register a function, and to have a call parsed. */
interface Registry {
  registerFunction(signature: string, handler: (value: unknown) => unknown): unknown
  parse(source: string): { readonly ast: unknown }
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
export const digitCost = (digits: string): number => Math.floor(digits.length / 16)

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
export function registerMetering(environment: Registry, current: (name: string) => { readonly meter: Meter }): void {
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
export interface MeteredNode {
  readonly op: string
  readonly args: unknown
  readonly meta: {
    alternate?: MeteredNode
    macro?: unknown
    check: unknown
    evaluate: unknown
  }
  clone(op: OperatorHandle, args: unknown): MeteredNode
  setMeta(key: string, value: unknown): MeteredNode
}

interface OperatorHandle {
  readonly name: string
  readonly check: unknown
  readonly evaluate: unknown
}

/** The comprehension expansion's payload; a plain mutable object. */
interface ComprehensionArgs {
  iterable: MeteredNode
  step: MeteredNode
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
 *
 * `emptyIsDyn` is for an expression the library refuses without it (`cel.ts`).
 */
export function instrumentForMetering(root: MeteredNode, environment: Registry, emptyIsDyn: boolean): void {
  // A genuine call node to steal the `call` operator functions from: nodes can
  // only be built through clone(), and the operator table is not exported.
  const template = environment.parse(`${STEP_FUNCTION}(true)`).ast as MeteredNode
  const callOp: OperatorHandle = {
    name: 'call',
    check: template.meta.check,
    evaluate: template.meta.evaluate,
  }
  const wrapCall = (name: string, inner: MeteredNode): MeteredNode => inner.clone(callOp, [name, [inner]])
  // What is gone through is wrapped anyway, and the variable has its type from the wrapper: there an empty list's elements become `dyn`.
  const iterableOp: OperatorHandle = emptyIsDyn ? { ...callOp, check: withoutPlaceholders(callOp.check) } : callOp

  /** Nodes some wrapper already prices, so a second one would double-charge. */
  const sizeCharged = new Set<MeteredNode>()

  /**
   * Redirect `node` through a metering call without touching its parent: the
   * wrapper becomes the node's alternate and the node's own behaviour moves
   * into a clone. Parents, captured macro expansions and AST walkers keep
   * their references; only check and evaluation follow the detour.
   */
  function wrapInPlace(node: MeteredNode, name = SIZE_FUNCTION): boolean {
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
  function walkComprehensions(node: MeteredNode): void {
    if (node.op === 'rcall') {
      const alternate = node.meta.alternate
      if (alternate !== undefined && alternate.op === 'comprehension') {
        const args = alternate.args as ComprehensionArgs
        args.step = wrapCall(STEP_FUNCTION, args.step)
        sizeCharged.add(args.iterable)
        args.iterable = args.iterable.clone(iterableOp, [SIZE_FUNCTION, [args.iterable]])
      }
    }
    for (const child of childNodes(node as unknown as CelNode)) {
      walkComprehensions(child as unknown as MeteredNode)
    }
  }

  /** Second pass: everything that produces or rescans by size. */
  function walkProducers(node: MeteredNode): void {
    if (node.op === 'call') {
      const [name, handed] = node.args as [string, MeteredNode[]]
      if (handed[0] !== undefined && name === 'duration') wrapInPlace(handed[0], DURATION_FUNCTION)
      if (handed[0] !== undefined && ARGUMENT_METERED_CALLS.has(name)) wrapInPlace(handed[0])
    } else if (node.op === 'rcall') {
      const [name, receiver, handed] = node.args as [string, MeteredNode, MeteredNode[]]
      if (ASKS_THE_CALENDAR.test(name) && handed[0] !== undefined) wrapInPlace(handed[0], TIME_ZONE_FUNCTION)
      if (name === 'matches') wrapInPlace(receiver, MATCHED_FUNCTION)
      if (SEARCHING_CALLS.has(name) && handed[0] !== undefined && wrapInPlace(receiver, SEARCHED_FUNCTION)) wrapInPlace(handed[0], NEEDLE_FUNCTION)
      if (SIZE_METERED_CALLS.has(name)) wrapInPlace(node)
      if (RECEIVER_METERED_CALLS.has(name) && receiver !== undefined) wrapInPlace(receiver)
    } else if (node.op === '+') {
      wrapInPlace(node)
    }
    for (const child of childNodes(node as unknown as CelNode)) {
      walkProducers(child as unknown as MeteredNode)
    }
  }

  walkComprehensions(root)
  walkProducers(root)
}
