/**
 * A bound on the work one evaluation may do.
 *
 * The structural limits in `limits.ts` bound the shape of an expression; this
 * bounds what that shape costs against real data. `items.all(x, others.exists(
 * y, ...))` is a small, legal expression and is quadratic in data the author
 * never sees, so the ceiling has to be enforced where the data is.
 */
export interface EvaluationBudget {
  /**
   * Steps are reads of the value bag plus calls into our own functions. They
   * are counted deterministically, so the same evaluation costs the same on a
   * phone and on a server, and a submission that succeeded in the browser
   * cannot fail its replay.
   */
  readonly maxSteps: number
  /**
   * An optional wall-clock ceiling, for defence in depth. Needs `monotonicMs`:
   * this package never reads a clock of its own.
   */
  readonly maxDurationMs?: number | undefined
  readonly monotonicMs?: (() => number) | undefined
}

export const DEFAULT_BUDGET: EvaluationBudget = Object.freeze({ maxSteps: 20_000 })

/**
 * What all the evaluations of one pass over a form may spend together: `capturePass` hands it out, and each takes what it spent.
 *
 * One evaluation has its budget, and how many there are is up to the answers: a rule for a row is evaluated for each. A rule that looks
 * through its own list costs some ten steps for each row there is, for a row, so a million is one such rule for some three hundred rows, or
 * ten of them for a little under a hundred. A step is made to stand for about a microsecond of work, so a pass is over within a second or two.
 */
export const STEPS_PER_PASS = 1_000_000

/** What an evaluation takes of a pass's budget before it does anything: it has to be set up, which costs about as much. */
export const STEPS_PER_EVALUATION = 20

/** What one that fails takes besides: the failure is written down, with where in the expression it was. */
export const STEPS_PER_FAILURE = 50

export interface PassBudget {
  left: number
  /** Whether one of the pass had too much to look at, see `wasTooMuch`. */
  tooMuch?: boolean
}

export class BudgetExceeded extends Error {
  override readonly name = 'BudgetExceeded'
  readonly reason: 'steps' | 'time'
  readonly steps: number

  constructor(reason: 'steps' | 'time', steps: number, detail: string) {
    super(detail)
    this.reason = reason
    this.steps = steps
  }
}

export interface Meter {
  /** Steps spent so far. */
  readonly steps: number
  /**
   * Set once the budget was broken, and never cleared.
   *
   * CEL's logical operators absorb an error from one operand when the other
   * decides the result, so a thrown budget failure can vanish. The caller
   * checks this after the pass and refuses a result the meter did not pay for.
   */
  readonly overspent: BudgetExceeded | undefined
  /**
   * Spend `count` steps (one when omitted), or throw `BudgetExceeded`. The
   * bulk form is how producing a collection is priced by its SIZE: an internal
   * split() pays for every element it creates, so production drains the budget
   * the same way iteration does.
   */
  charge(count?: number): void
  /** A view of `values` that charges a step for every read reaching into it. */
  measure(values: unknown): unknown
}

/**
 * How often the wall clock is consulted. Reading a clock is far more expensive
 * than the step it guards, and an overshoot of a few hundred cheap steps does
 * not matter when the budget is measured in milliseconds.
 */
const CLOCK_INTERVAL = 256

/**
 * What it costs that a map is asked for its keys. The library asks each map it meets whether there is one, which is nothing for a row of a
 * list, and goes through all of them where it compares two, which for a thousand keys is a thousandth of a second.
 */
const keysCost = (count: number): number => (count > 64 ? count : count >> 4)

export function createMeter(budget: EvaluationBudget): Meter {
  const { maxSteps, maxDurationMs, monotonicMs } = budget
  const deadline = maxDurationMs !== undefined && monotonicMs !== undefined ? monotonicMs() + maxDurationMs : undefined

  let steps = 0
  let sinceClock = 0
  let overspent: BudgetExceeded | undefined

  function stop(reason: 'steps' | 'time', detail: string): never {
    overspent ??= new BudgetExceeded(reason, steps, detail)
    throw overspent
  }

  function charge(count = 1): void {
    steps += count
    if (steps > maxSteps) {
      stop('steps', `Evaluation used more than ${maxSteps} steps and was stopped.`)
    }
    if (deadline !== undefined && monotonicMs !== undefined) {
      sinceClock += count
      if (sinceClock >= CLOCK_INTERVAL) {
        sinceClock = 0
        if (monotonicMs() > deadline) {
          stop('time', `Evaluation ran longer than ${String(maxDurationMs)}ms and was stopped.`)
        }
      }
    }
  }

  /** Built once per object per pass: a rule reading a row member by member would otherwise
   *  copy the row at every read. */
  const asMaps = new WeakMap<object, MeteredMap>()

  /**
   * Only plain objects and arrays are wrapped. A Proxy has no internal slots,
   * so a wrapped Date throws from getTime() and a wrapped Decimal would no
   * longer be recognised as one; those values are handed through untouched,
   * which is safe because they hold a bounded amount of data.
   *
   * An object holding a member of its own named `constructor` is handed over as
   * a `Map` instead, because the library tells a map by `value.constructor`: to
   * it such an object was no map at all, and every expression reading it failed
   * — a repeater row with a field keyed `constructor` failed every rule on the
   * row (0185). A `Map` is the library's other map, read through `get`.
   */
  function measure(value: unknown): unknown {
    if (!isTraversable(value)) return value
    if (!Array.isArray(value) && Object.hasOwn(value as object, 'constructor')) {
      const source = value as Record<string, unknown>
      let map = asMaps.get(source)
      if (map === undefined) asMaps.set(source, (map = new MeteredMap(Object.entries(source), read)))
      charge(keysCost(map.size))
      return map
    }
    return new Proxy(value as object, {
      get(target, key, receiver) {
        charge()
        return measure(Reflect.get(target, key, receiver))
      },
      ownKeys(target) {
        const keys = Reflect.ownKeys(target)
        charge(keysCost(keys.length))
        return keys
      },
    })
  }

  /* A member read out of a `MeteredMap`: charged and measured, as the Proxy's `get` does. */
  function read(member: unknown): unknown {
    charge()
    return measure(member)
  }

  return {
    get steps() {
      return steps
    },
    get overspent() {
      return overspent
    },
    charge,
    measure,
  }
}

/**
 * A `Map` whose every member read is charged, for an object the library could not read as
 * a map (see `measure`). The library reads a `Map`'s members through `get` and by iterating
 * its entries, and so does `toExpressionValue` with a result, so those are what charge;
 * `has`, `keys` and `size` charge nothing, as the Proxy's `has` and `ownKeys` do not. Its
 * `constructor` is `Map`'s, because that is how the library knows a map from a message.
 */
class MeteredMap extends Map<string, unknown> {
  readonly #read: (member: unknown) => unknown

  constructor(entries: ReadonlyArray<readonly [string, unknown]>, read: (member: unknown) => unknown) {
    super(entries)
    this.#read = read
  }

  override get(key: string): unknown {
    return this.#read(super.get(key))
  }

  override *entries(): MapIterator<[string, unknown]> {
    for (const [key, member] of super.entries()) yield [key, this.#read(member)]
  }

  override [Symbol.iterator](): MapIterator<[string, unknown]> {
    return this.entries()
  }
}
Object.defineProperty(MeteredMap.prototype, 'constructor', { value: Map })

function isTraversable(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  if (Array.isArray(value)) return true
  const prototype = Object.getPrototypeOf(value) as object | null
  return prototype === Object.prototype || prototype === null
}
