import { evaluate } from '@formancy/expressions'
import type { Capabilities } from '@formancy/expressions'
import type { CompiledRule } from './prepared-form.js'
import type { FieldSnapshot } from './snapshot.js'

/** What a field with nothing withdrawn reads: one list, frozen, so a snapshot keeps its identity. */
const NONE: readonly string[] = Object.freeze([])

/** The options the `offered` rules withdraw, pass by pass. */
export interface OfferedOptions {
  /** Evaluates every offered rule against this pass's values, and answers the targets whose withdrawn options changed. */
  apply(bag: Readonly<Record<string, unknown>>, capabilities: Capabilities): string[]
  /** The option values withdrawn from the field at `wire` now. */
  withdrawn(wire: string): readonly string[]
}

/*
 * Which options are not on offer now
 * ([0262](../../../docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).
 *
 * An `offered` rule keeps one of its field's own options on offer while its expression holds; while
 * it is false, the option is withdrawn from what can be newly chosen. Nothing stored moves: a value
 * already chosen stays, and a control still lists it, because withdrawing it would clear a record
 * somebody else set. So this reads the values a pass has already settled and writes only its own
 * map, which is why it is not in the engine: nothing there waits on it.
 *
 * A rule that errors withdraws nothing, as a `visible` rule that errors shows its field (0022): a
 * broken rule leaves its option on offer rather than taking somebody's choice away. A field's list
 * is replaced only when what it says changes, so its snapshot keeps its identity across a pass that
 * changes nothing here. A rule aimed into a repeater's rows, which the validator refuses, is keyed by
 * its template path, which no row's snapshot reads, so it withdraws nothing from any row.
 *
 * A block comment rather than JSDoc, with one line of that below for the declaration a host reads.
 */
/** The options a document's offered rules withdraw, worked out again each pass. */
export function createOfferedOptions(rules: readonly CompiledRule[]): OfferedOptions {
  const offered = rules.filter((entry) => entry.rule.kind === 'offered')
  let current = new Map<string, readonly string[]>()

  return {
    apply(bag, capabilities) {
      const next = new Map<string, string[]>()
      for (const { rule, program } of offered) {
        const outcome = evaluate(program, bag, { capabilities })
        if (outcome.ok && outcome.value === false) next.set(rule.target, [...(next.get(rule.target) ?? []), rule.option!])
      }
      const was = current
      const changed: string[] = []
      current = new Map()
      for (const target of new Set([...was.keys(), ...next.keys()])) {
        const before = was.get(target) ?? NONE
        const after = next.get(target) ?? NONE
        const same = before.length === after.length && before.every((value, index) => value === after[index])
        if (!same) changed.push(target)
        // A list that says the same keeps its identity, so nothing comparing it sees a change.
        if (after.length > 0) current.set(target, same ? before : Object.freeze(after))
      }
      return changed
    },
    withdrawn: (wire) => current.get(wire) ?? NONE,
  }
}

/*
 * What a control offers of a field's options: every one but those an `offered` rule withdraws, and
 * a withdrawn one the field holds, as its one answer or among its several, still — so a record
 * holding it shows it chosen rather than an empty box, which the next change would store as though
 * the viewer had cleared it. One function both renderers draw by, so they cannot decide it apart
 * (0262). The same list when nothing is withdrawn, so a control memoising on it keeps what it drew.
 */
/** The options a control offers now: all but those withdrawn, except the ones the field holds. */
export function withoutWithdrawn<T extends { value: string }>(
  options: readonly T[],
  { withdrawn, value }: Pick<FieldSnapshot, 'withdrawn' | 'value'>,
): readonly T[] {
  // `[value].flat()`: a list of ticks holds several answers, any other field one.
  return withdrawn.length === 0 ? options : options.filter((option) => !withdrawn.includes(option.value) || [value].flat().includes(option.value))
}
