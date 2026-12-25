import { BudgetExceeded, DEFAULT_BUDGET, STEPS_PER_EVALUATION, STEPS_PER_FAILURE, STEPS_PER_PASS, createMeter } from './budget.js'
import type { EvaluationBudget, PassBudget } from './budget.js'
import { captureCapabilities } from './capabilities.js'
import type { Capabilities, CapabilitySource } from './capabilities.js'
import { translateCelError } from './cel.js'
import type { CompiledProgram, Program } from './compile.js'
import { ExpressionError } from './errors.js'
import { resolveValueLimits } from './limits.js'
import type { ValueLimits } from './limits.js'
import { bindValues, createWithinLimits, toExpressionValue } from './values.js'
import type { ExpressionValue, WithinLimits } from './values.js'

export interface EvaluateOptions {
  /** One frozen draw of everything impure; see `capabilities.ts`. */
  readonly capabilities: Capabilities
  readonly budget?: Partial<EvaluationBudget> | undefined
  /** Bounds on the values entering this pass; see `ValueLimits`. */
  readonly valueLimits?: Partial<ValueLimits> | undefined
  /**
   * What was found within the limits already, for a caller that evaluates many expressions over the same values; `capturePass` makes one.
   */
  readonly withinLimits?: WithinLimits | undefined
  /** What this evaluation and the others of its pass may spend together; `capturePass` makes one. */
  readonly passBudget?: PassBudget | undefined
}

/** What the expressions of one pass over a form are evaluated with. */
export interface Pass extends EvaluateOptions {
  readonly passBudget: PassBudget
  /**
   * The same with a budget of its own, for the expressions that one side alone evaluates. Out of one budget the server would lack, for those
   * both sides have, what the browser still had, and the two would come to different ends (0314).
   */
  readonly apart: EvaluateOptions
}

/**
 * One draw of everything impure, one look at each value, however many expressions read it, and one budget for all of them. For as long as
 * nobody changes a value in place.
 */
export function capturePass(source: CapabilitySource): Pass {
  const shared = { capabilities: captureCapabilities(source), withinLimits: createWithinLimits() }
  return { ...shared, passBudget: { left: STEPS_PER_PASS }, apart: { ...shared, passBudget: { left: STEPS_PER_PASS } } }
}

export type EvaluationOutcome =
  | {
      readonly ok: true
      readonly value: ExpressionValue
      /** What the pass cost, for tuning a budget against real forms. */
      readonly steps: number
    }
  | { readonly ok: false; readonly error: ExpressionError }

/**
 * Evaluate a compiled program against one value bag.
 *
 * Failures come back as values rather than exceptions: a form that a user has
 * half filled in produces evaluation errors constantly, and they are part of
 * the engine's normal control flow rather than an exceptional condition.
 */
export function evaluate(program: Program, values: Record<string, unknown>, options: EvaluateOptions): EvaluationOutcome {
  const outcome = evaluated(program, values, options)
  if (options.passBudget !== undefined && wasTooMuch(outcome)) options.passBudget.tooMuch = true
  return outcome
}

function evaluated(program: Program, values: Record<string, unknown>, options: EvaluateOptions): EvaluationOutcome {
  const compiled = program as CompiledProgram
  const { passBudget } = options
  if (passBudget !== undefined) passBudget.left -= STEPS_PER_EVALUATION
  const left = passBudget?.left ?? Infinity
  if (left < 0) return { ok: false, error: budgetError(passExceeded(0), compiled.source) }

  const own = resolveBudget(options.budget)
  const meter = createMeter(left < own.maxSteps ? { ...own, maxSteps: left } : own)
  const pass = { capabilities: options.capabilities, meter }

  try {
    const bound = bindValues(compiled.reads, values, compiled.source, resolveValueLimits(options.valueLimits), options.withinLimits)
    const raw = compiled.parsed.program.run(meter.measure(bound) as Record<string, unknown>, pass)
    const value = toExpressionValue(raw, compiled.source)

    // The CEL logical operators absorb an error from one side when the other
    // side decides the result, which can swallow a budget failure. The meter
    // remembers, so an over-budget pass is reported even when it produced one.
    if (meter.overspent !== undefined) {
      return { ok: false, error: budgetError(meter.overspent, compiled.source) }
    }
    return { ok: true, value, steps: meter.steps }
  } catch (error) {
    if (passBudget !== undefined) passBudget.left -= STEPS_PER_FAILURE
    return { ok: false, error: translateEvaluationError(error, compiled.source) }
  } finally {
    if (passBudget !== undefined) passBudget.left -= meter.steps
  }
}

const passExceeded = (steps: number): BudgetExceeded =>
  new BudgetExceeded('steps', steps, `The expressions of one pass used more than ${STEPS_PER_PASS} steps together and were stopped.`)

/**
 * Whether an evaluation came to nothing because of how much there was to look at, a value over a limit or a budget that ran out, and not
 * because of what the expression says. How much there is is up to whoever writes the answers.
 */
export const wasTooMuch = (outcome: EvaluationOutcome): boolean =>
  !outcome.ok && (outcome.error.kind === 'budget' || outcome.error.code === 'value_limit_exceeded')

function resolveBudget(overrides?: Partial<EvaluationBudget>): EvaluationBudget {
  if (overrides === undefined) return DEFAULT_BUDGET
  return {
    maxSteps: overrides.maxSteps ?? DEFAULT_BUDGET.maxSteps,
    maxDurationMs: overrides.maxDurationMs,
    monotonicMs: overrides.monotonicMs,
  }
}

/**
 * Unwrap whatever the evaluator threw. Our own errors travel as the `cause` of
 * the implementation's error once it has wrapped a failing handler.
 */
function translateEvaluationError(error: unknown, source: string): ExpressionError {
  for (let current: unknown = error, depth = 0; current != null && depth < 8; depth++) {
    if (current instanceof BudgetExceeded) return budgetError(current, source)
    if (current instanceof ExpressionError) return current
    if (current instanceof RangeError) {
      return new ExpressionError({
        kind: 'runtime',
        code: 'invalid_value',
        message: current.message,
        source,
        cause: error,
      })
    }
    current = (current as { cause?: unknown }).cause
  }
  return translateCelError(error, source)
}

function budgetError(exceeded: BudgetExceeded, source: string): ExpressionError {
  return new ExpressionError({
    kind: 'budget',
    code: exceeded.reason === 'steps' ? 'steps_exceeded' : 'time_exceeded',
    message: exceeded.message,
    source,
    hint: 'Narrow the collection this expression walks, or move part of it into its own field.',
    cause: exceeded,
  })
}
