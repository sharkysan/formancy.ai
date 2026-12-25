import type { LogicRule } from '@formancy/spec'
import type { Check } from './checks.js'
import type { BuiltInErrorCode } from './error-codes.js'
import { parsePath, templateWire } from './path.js'
import type { ValueStore } from './store.js'

/**
 * The deployment's checks, asked about the answers a form holds
 * ([0086](../../../docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)), and the four ways this goes wrong.
 *
 * **A stale answer wins.** Somebody types an address, the check goes out, they correct it, and the first answer lands second
 * and marks the corrected address taken. Each asking is an object of its own, and an answer to one that is not the wire's any more
 * is dropped. Debouncing narrows that window; only a token closes it.
 *
 * **Submit outruns the verdict.** `settle()` resolves when nothing is out, so a host can await it before submitting rather than
 * sending a form whose verdict was not in. The server does.
 *
 * **The field says nothing while it waits.** `isOut` is `checking` on the snapshot, so a control can say so rather than looking
 * finished.
 *
 * **The verdict is shown and decides nothing.** It did, from the release that brought checks through 0.17.0: the engine drew it
 * beside the field and sent the form all the same. So `codes` is read wherever the engine asks whether an answer is right.
 *
 * A check that cannot be answered — no checker supplied, or one that throws — fails the field CLOSED, like every other thing here
 * that cannot get an answer: an accepted bogus value is undetectable afterwards and a refusal is retryable.
 */
export interface CheckRuns {
  /**
   * Ask about what stands now at each of these wires, of fields and lists that there are, letting go what was asked of an earlier answer there. With `first`, only
   * where nobody has asked yet.
   */
  ask(wires: Iterable<string>, first?: boolean): void
  /** What the checks found wrong with the answer that stands there. */
  codes(wire: string): readonly string[]
  /** Whether an answer about it is still to come. */
  isOut(wire: string): boolean
  settle(this: void): Promise<void>
}

export function createCheckRuns({
  rules,
  checks,
  store,
  invalidate,
}: {
  /** The check rules that apply on this side. */
  readonly rules: readonly LogicRule[]
  readonly checks: Readonly<Record<string, Check>> | undefined
  readonly store: Pick<ValueStore, 'get' | 'root'>
  readonly invalidate: (wires: Iterable<string>) => void
}): CheckRuns {
  /** The latest asking about each wire: what was found wrong, and how many have not answered yet. */
  const asked = new Map<string, { readonly codes: string[]; awaited: number }>()
  let inFlight = 0
  const waiting: Array<() => void> = []

  const askOne = (wire: string, named: readonly LogicRule[]): void => {
    const value = store.get(parsePath(wire))
    // Counted before the first is asked, and this field's apart from the form's: one may answer at once, or an older one late.
    const mine = { codes: [] as string[], awaited: isNothing(value) ? 0 : named.length }
    inFlight += mine.awaited
    asked.set(wire, mine)
    invalidate([wire])
    if (mine.awaited === 0) return

    const answered = (code?: string): void => {
      inFlight -= 1
      mine.awaited -= 1
      if (code !== undefined) mine.codes.push(code)
      // The token: a verdict about a value nobody holds any more is not one about this field.
      if (asked.get(wire) === mine) invalidate([wire])
      if (inFlight === 0) for (const resolve of waiting.splice(0)) resolve()
    }
    const unanswered = (): void => answered('check_unavailable' satisfies BuiltInErrorCode)
    for (const { check = '' } of named) {
      try {
        // Its own names: `toString` is no check because every object answers to it (0185). Called now and not off a microtask, since
        // a debounced checker's timer starts when it is asked. One that is not there throws, as one that fails does.
        const checker = (Object.hasOwn(checks!, check) && checks![check]) as Check
        void Promise.resolve(checker({ check, path: wire, value, data: store.root() })).then(answered, unanswered)
      } catch {
        unanswered()
      }
    }
  }

  return {
    ask(wires, first) {
      for (const wire of wires) {
        // By the target as the document writes it: a list's column is one rule for each of its rows.
        const named = rules.filter(({ target }) => target === templateWire(wire))
        if (named.length > 0 && !(first && asked.has(wire))) askOne(wire, named)
      }
    },
    codes: (wire) => asked.get(wire)?.codes ?? [],
    isOut: (wire) => (asked.get(wire)?.awaited ?? 0) > 0,
    // Resolves at once where nothing is out, so a host may await it without asking whether this form has checks at all.
    settle: () => new Promise((resolve) => (inFlight === 0 ? resolve() : waiting.push(resolve))),
  }
}

/**
 * Whether nobody has answered. Emptiness is `required`'s question and not a check's, and asking a deployment whether nothing is
 * taken is asking it nothing. Narrower than what `required` takes for unanswered: half a matrix is stored, so it is asked about.
 */
const isNothing = (value: unknown): boolean => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
