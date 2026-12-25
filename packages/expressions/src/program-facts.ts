import { calledFunctionName, checkedTypeName, childNodes } from './ast.js'
import type { CelNode } from './ast.js'
import type { SourceSpan } from './errors.js'

/** A function an expression calls, at the span of the whole call. */
export interface FunctionCall {
  readonly name: string
  /**
   * The type the checker gave each argument, in order, `dyn` where it gave none; a method's
   * receiver is not among them. One name is several functions — `dec("19.90")` and `dec(price)`
   * read differently — and this is what tells them apart (0255).
   */
  readonly arguments: readonly string[]
  readonly position: SourceSpan
}

/**
 * A place where an expression's arithmetic is not exact. `double`: a subexpression the checker
 * typed as a double, named where it is outermost, so `double("4.35") * 100.0` is one place and
 * not three. `integer_division`: a `/` between integers, which drops the remainder.
 */
export interface InexactStep {
  readonly kind: 'double' | 'integer_division'
  readonly position: SourceSpan
}

/**
 * Every function a checked expression calls, outside in and then left to right, by the same test
 * the kind's allow-list applies (0229). A caller refusing a kind of call reads this rather than
 * probing the source, which a spelling it did not think of would get past.
 */
export function calledFunctions(root: CelNode): readonly FunctionCall[] {
  const calls: FunctionCall[] = []
  const visit = (node: CelNode): void => {
    const name = calledFunctionName(node)
    if (name !== undefined) calls.push({ name, arguments: argumentTypes(node), position: spanOf(node) })
    for (const child of childNodes(node)) visit(child)
  }
  visit(root)
  return calls
}

/**
 * The patterns an expression hands `matches()`, each as it is written there. `check` refuses one that is worked out, so these are all
 * there are, and whoever runs the expression over what strangers type can look at each before it does.
 */
export function literalPatterns(root: CelNode): readonly string[] {
  const patterns: string[] = []
  const visit = (node: CelNode): void => {
    const pattern = patternOf(node)
    if (typeof pattern?.args === 'string') patterns.push(pattern.args)
    for (const child of childNodes(node)) visit(child)
  }
  visit(root)
  return patterns
}

/** The calls that take a time zone: the calendar's, `getHours("Europe/Zurich")`, which are handed that and nothing else. */
export const ASKS_THE_CALENDAR = /^get[A-Z]/

/** What a calendar getter is handed as its time zone, or undefined for any other node and for one that is handed none. */
export function timeZoneOf(node: CelNode): CelNode | undefined {
  return ASKS_THE_CALENDAR.test(calledFunctionName(node) ?? '') ? handedTo(node)[0] : undefined
}

/** What a call of `matches()` is handed as its pattern, or undefined for any other node. */
export function patternOf(node: CelNode): CelNode | undefined {
  return calledFunctionName(node) === 'matches' ? (handedTo(node).at(-1)) : undefined
}

/** The nodes a call is handed, past its name and, for a method, its receiver: `[name, args]` or `[name, receiver, args]`. */
function handedTo(call: CelNode): readonly CelNode[] {
  const handed = (call.args as readonly unknown[]).at(-1)
  return Array.isArray(handed) ? (handed as readonly CelNode[]) : []
}

/** The type of each of them, as the checker has it. */
function argumentTypes(call: CelNode): readonly string[] {
  return handedTo(call).map((argument) => checkedTypeName(argument) ?? 'dyn')
}

/**
 * Where a checked expression computes through a double or divides integers, read from the types
 * the checker wrote (0229). It holds what is known before the expression runs, so a value typed
 * `dyn` is named nowhere, whatever it holds when it runs: a caller that needs a value exact
 * declares its type.
 */
export function inexactSteps(root: CelNode): readonly InexactStep[] {
  const steps: InexactStep[] = []
  const visit = (node: CelNode, insideDouble: boolean): void => {
    const type = checkedTypeName(node)
    const double = type === 'double'
    if (double && !insideDouble) steps.push({ kind: 'double', position: spanOf(node) })
    if (node.op === '/' && (type === 'int' || type === 'uint')) steps.push({ kind: 'integer_division', position: spanOf(node) })
    for (const child of childNodes(node)) visit(child, double)
  }
  visit(root, false)
  return steps
}

function spanOf(node: CelNode): SourceSpan {
  return { start: node.start, end: node.end }
}
