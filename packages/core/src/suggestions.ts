import { ANSWER_KINDS, modelDataFields } from '@formancy/spec'
import type { FieldDef, FormModel, LogicRule } from '@formancy/spec'
import { parsePath, withinAny } from './path.js'

/**
 * Which fields a `suggest` rule still writes: the ones nobody has answered, in a form somebody is
 * filling from new ([0249](../../../docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
 *
 * A suggestion is a starting value, not the field's owner, so the question is who wrote the field
 * last, and only the engine sees that happen. It is kept here, out of the store, because it is not
 * part of the answer and must not be submitted:
 *
 * - **Fresh only, as a default is (0197).** In a form opened with nothing handed in, every target
 *   is the rule's. In anything handed in — a draft, a prefill, the server's replay of what the
 *   browser sent — none is: what it holds is somebody's, and so is what it leaves empty. That is
 *   what makes the replay agree with the browser by construction: a suggestion nobody changed
 *   reaches the server as an answer, like a typed one, and the replay writes none of its own.
 * - **A person writing a target releases it for good**, even with the value the rule suggested and
 *   even with nothing, and so does a write to a group around it or to the whole form: a suggestion
 *   that came back over a deleted value would overwrite an answer. Only a write to its partner, in
 *   a pair, takes it back (below).
 * - **A field shown again after its hiding cleared it is the rule's again**, as such a field takes
 *   its default again; the engine asks only once a value handed over has settled (0247).
 * - **Nothing is written where a hiding has cleared the field.** A computed rule writes there, and
 *   the rules of the pass read it before it is removed, because the replay computes it too. A
 *   suggestion the browser wrote there would be read and removed, never sent, and the replay, which
 *   owns nothing, would not write it: the two would decide by different values. Left empty, both
 *   read nothing, and the suggestion is written once the field is shown. The pass that does the
 *   hiding, the first among them, has written it already, as it has a default: 0247's rerun reads
 *   it cleared, and a reader that cannot be evaluated then keeps what it computed (A3's residual).
 * - **Only a field outside a repeater's rows that collects an answer is ever the rule's.** The
 *   document refuses the rest (`suggest-errors.ts`); an engine handed one anyway never writes it.
 * - **Of a pair, at most one is the rule's at a time** (0250), so the two cannot write each other
 *   round: a new form, or the pair shown again at once, owns only the later, written from the
 *   earlier, and a field taken back lets its partner go. A person writing one of the two takes the
 *   other back, so whichever is typed fills the other; a write holding both answers both.
 */
export interface Suggestions {
  /** Whether a pass writes the rule's result: a computed rule's always, a suggestion's while its field is the rule's and not cleared by a hiding. */
  writes(rule: LogicRule): boolean
  /** A person wrote `wire`: each target it is, holds or lies inside is released — every one for the root, whose wire is `''` — and the partner of each is taken back. Called before the write, so the pass it starts leaves the field alone. */
  typed(wire: string): void
  /** `wire` was shown again after its hiding cleared it: the targets in it are the rule's again, and their partners let go. True when there are any, so the pass runs again to fill them. */
  shown(wire: string): boolean
}

export function createSuggestions(input: {
  rules: readonly LogicRule[]
  model: FormModel
  /** Whether the form was opened with nothing handed in. */
  fresh: boolean
  /** The wires a hiding has cleared, as the engine keeps them. */
  cleared: ReadonlySet<string>
  /** The pairs of suggestions reading each other, earlier first, as `computedOrder` finds them. */
  pairs: ReadonlyArray<readonly [string, string]>
}): Suggestions {
  const fields = new Map(modelDataFields(input.model).map(({ path, def }) => [path, def]))
  const targets = input.rules.filter((rule) => rule.kind === 'suggest' && fillable(rule.target, fields.get(rule.target))).map((rule) => rule.target)
  const owned = new Set<string>()
  /** `taken` are the rule's again; of a pair then both owned, the one not taken goes, or the earlier when both were. */
  const take = (taken: readonly string[]): void => {
    for (const target of taken) if (targets.includes(target)) owned.add(target)
    for (const [earlier, later] of input.pairs) if (owned.has(earlier) && owned.has(later)) owned.delete(taken.includes(later) ? earlier : later)
  }
  if (input.fresh) take(targets)

  return {
    writes: (rule) => rule.kind !== 'suggest' || (owned.has(rule.target) && !withinAny(input.cleared, parsePath(rule.target))),

    typed(wire) {
      const written = targets.filter((target) => wire === '' || target === wire || target.startsWith(`${wire}.`) || wire.startsWith(`${target}.`))
      for (const target of written) owned.delete(target)
      for (const pair of input.pairs) if (written.includes(pair[0]) !== written.includes(pair[1])) take(pair.filter((target) => !written.includes(target)))
    },

    shown(wire) {
      const inside = targets.filter((target) => target === wire || target.startsWith(`${wire}.`))
      take(inside)
      return inside.length > 0
    },
  }
}

/** A field with one answer of its own: not in a row, not a group or a repeater, not a static text. */
function fillable(target: string, def: FieldDef | undefined): boolean {
  return def !== undefined && !target.includes('[]') && def.type !== 'group' && def.type !== 'repeater' && ANSWER_KINDS[def.type].shape !== 'nothing'
}
