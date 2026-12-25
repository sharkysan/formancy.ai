import { ROW_ID } from '@formancy/spec'
import type { LogicRule } from '@formancy/spec'
import type { Check } from './checks.js'
import type { BuiltInErrorCode } from './error-codes.js'
import { parsePath } from './path.js'
import { relatedWires } from './related-wires.js'
import { sameList } from './same-list.js'
import type { ValueStore } from './store.js'
import { getAt } from './value.js'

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
  /** Ask about each answer that a write at one of `written` has changed. The root's wire, `''`, is all there are. */
  ask(written: ReadonlySet<string>): void
  /** Ask once more about what was refused: a directory that was away may be back, and what was wrong may have stood in another answer. */
  askAgain(): void
  /** What the checks found wrong with what stands at a field or a list, or with a group it is in. */
  codes(wire: string): readonly string[]
  /** Whether an answer about it is still to come. */
  isOut(wire: string): boolean
  settle(this: void): Promise<void>
}

/** One check, asked about one answer. */
interface Asking {
  /** The answer, or each of several, after the id of the row it stands in: a row that takes another's place is another. */
  readonly about: readonly unknown[]
  /** The fields and lists that show what it says. */
  readonly places: readonly string[]
  out: boolean
  /** What it said, and while the same answer is asked about again, what it said the last time. */
  code: string | undefined
}

export function createCheckRuns({
  rules,
  checks,
  store,
  rowsOf,
  nodes,
  invalidate,
}: {
  /** The check rules that apply on this side. */
  readonly rules: readonly LogicRule[]
  readonly checks: Readonly<Record<string, Check>> | undefined
  readonly store: Pick<ValueStore, 'get' | 'root'>
  /** The rows a list has now. */
  readonly rowsOf: (list: string) => readonly unknown[]
  /** The fields and lists there are now. */
  readonly nodes: () => Iterable<{ readonly wire: string }>
  readonly invalidate: (wires: Iterable<string>) => void
}): CheckRuns {
  /** The latest asking of each check about each wire. */
  const asked = new Map<string, Map<string, Asking>>()
  let inFlight = 0
  const waiting: Array<() => void> = []

  /** Not off a microtask up to its first wait: a debounced checker's timer starts when it is asked, and one that is not there refuses at once. */
  const put = async (mine: Asking, wire: string, check: string, value: unknown): Promise<void> => {
    try {
      // Its own names: `toString` is no check because every object answers to it (0185). One that is not there throws, as one that fails does.
      const checker = (Object.hasOwn(checks!, check) && checks![check]) as Check
      mine.code = await checker({ check, path: wire, value, data: store.root() })
    } catch {
      mine.code = 'check_unavailable' satisfies BuiltInErrorCode
    }
    mine.out = false
    inFlight -= 1
    // The token: a verdict about a value nobody holds any more is not one about this field.
    if (asked.get(wire)?.get(check) === mine) invalidate(mine.places)
    if (inFlight === 0) for (const resolve of waiting.splice(0)) resolve()
  }
  /** What has been asked about a field or a list, and about each group it is in. */
  const about = (wire: string): Asking[] => withGroups(wire).flatMap((at) => [...(asked.get(at)?.values() ?? [])])

  function ask(written: ReadonlySet<string>, again = false): void {
    // Each rule at each answer it is about: a list's column is one for each of its rows. By the rules and not by the fields, since a
    // group is none.
    const all = rules.flatMap(({ target, check = '' }) => {
      const [list = '', column] = target.split('[]')
      return column === undefined
        ? [{ wire: target, check, row: undefined }]
        : rowsOf(list).map((row, index) => ({ wire: `${list}[${String(index)}]${column}`, check, row: getAt(row, [ROW_ID]) }))
    })
    const changed = new Set(relatedWires(all, written))
    const places = new Map<string, string[]>()
    const questions: Array<() => Promise<void>> = []
    for (const { wire, check, row } of all) {
      const value = store.get(parsePath(wire))
      const now = [row, value].flat()
      const last = asked.get(wire)?.get(check)
      // Whatever else has been written, a row beside it among it, this answer may be the one that was asked about.
      if (again ? last?.out !== false || last.code === undefined : !changed.has(wire) || (last !== undefined && sameList(last.about, now))) continue
      if (!places.has(wire)) places.set(wire, [])
      const mine: Asking = { about: now, places: places.get(wire)!, out: !isNothing(value), code: again ? last?.code : undefined }
      asked.set(wire, (asked.get(wire) ?? new Map<string, Asking>()).set(check, mine))
      if (mine.out) questions.push(() => put(mine, wire, check, value))
    }
    if (places.size === 0) return
    for (const { wire } of nodes()) for (const at of withGroups(wire)) places.get(at)?.push(wire)
    // Counted before the first is asked: one may answer at once.
    inFlight += questions.length
    // Told once for all of them: everybody who listens goes through the form each time.
    invalidate([...places.values()].flat())
    for (const question of questions) void question()
  }

  return {
    ask,
    askAgain: () => ask(new Set(), true),
    codes: (wire) => about(wire).flatMap(({ code }) => code ?? []),
    isOut: (wire) => about(wire).some(({ out }) => out),
    // Resolves at once where nothing is out, so a host may await it without asking whether this form has checks at all.
    settle: () => new Promise((resolve) => (inFlight === 0 ? resolve() : waiting.push(resolve))),
  }
}

/**
 * A wire and that of each group it stands in: `people[0].address.zip` stands in `people[0].address`. What is wrong with a group is
 * shown at each of its fields, since a group has no place to say it: an answer given in several boxes is wrong in all of them.
 */
export function withGroups(wire: string): string[] {
  const at = wire.lastIndexOf('.')
  return at === -1 ? [wire] : [wire, ...withGroups(wire.slice(0, at))]
}

/**
 * Whether nobody has answered. Emptiness is `required`'s question and not a check's, and asking a deployment whether nothing is
 * taken is asking it nothing. Of a group, that nobody has answered any of it: the id of a row in it is the engine's. Narrower than what
 * `required` takes for unanswered: half a matrix is stored, so it is asked about.
 *
 * By a list of what is still to be looked at, and not by calling itself: an answer comes as deep as whoever sent it liked.
 */
function isNothing(answer: unknown): boolean {
  const parts = [{ part: answer, isRow: false }]
  for (const { part, isRow } of parts) {
    if (part !== null && typeof part === 'object') {
      // The engine's in a row, and in a table of choices the name of a line like any other.
      for (const [key, inner] of Object.entries(part)) if (!isRow || key !== ROW_ID) parts.push({ part: inner, isRow: Array.isArray(part) })
    } else if (part !== undefined && part !== null && part !== '') return false
  }
  return true
}
