import { evaluate, wasTooMuch } from '@formancy/expressions'
import type { Pass } from '@formancy/expressions'
import type { BuiltInErrorCode } from './error-codes.js'
import { templateWire, withGroups } from './path.js'
import type { CompiledRule } from './prepared-form.js'
import type { RuleRuns } from './rule-runs.js'
import type { FieldNode } from './rows.js'

type Bag = Record<string, unknown>

/** A code a rule found, and for a rule about a group that rule's target: its sentence is said for it, and not the one of a rule about the field (0323). */
export interface Found {
  readonly code: string
  readonly about?: string
}

/** What the `validate` rules find wrong. Apart from the engine, which says what is asked and keeps what is said. */
export interface ValidateRules {
  /**
   * Over one set of answers: what they find wrong with what stands at a field or a list, and with the groups it speaks for (`spokenFor`). A rule is worked out once at each place it is
   * about, however many fields of a group say what it found.
   */
  over(bag: Bag, pass: Pass): (node: FieldNode, groups: readonly string[]) => readonly Found[]
}

/** Whether somebody can be sent to it: a text asks nothing, and a hidden answer is nowhere to be seen. */
const isAsked = ({ def }: FieldNode): boolean => def.type !== 'static' && def.type !== 'hidden'

/**
 * The groups a field speaks for: each it is in, since a group has no place to say what is wrong with it. A text or a hidden answer speaks for one only where no question or list of it is
 * shown, since somebody would be sent there and find nothing to mend, and said nowhere it would refuse nothing.
 */
export function spokenFor(node: FieldNode, shown: () => readonly FieldNode[]): readonly string[] {
  const groups = withGroups(node.wire).slice(1)
  if (groups.length === 0 || isAsked(node)) return groups
  const asked = new Set(
    shown()
      .filter(isAsked)
      .flatMap(({ wire }) => withGroups(wire)),
  )
  return groups.filter((group) => !asked.has(group))
}

/** The texts and hidden answers beside `wire`, which may speak for a group it is in from when it is hidden, and no longer once it is shown. */
export function besideIt(wire: string, nodes: readonly FieldNode[]): string[] {
  const groups = withGroups(wire).slice(1)
  if (groups.length === 0) return []
  return nodes.filter((node) => !isAsked(node) && withGroups(node.wire).some((group) => groups.includes(group))).map((node) => node.wire)
}

export function createValidateRules(
  rules: readonly CompiledRule[],
  runs: Pick<RuleRuns, 'rowBag'>,
  repeaterOf: (path: FieldNode['path']) => FieldNode | undefined,
): ValidateRules {
  const byTarget = new Map<string, CompiledRule[]>()
  for (const entry of rules) byTarget.set(entry.rule.target, [...(byTarget.get(entry.rule.target) ?? []), entry])

  return {
    over(bag, pass) {
      const found = new Map<string, readonly string[]>()

      const at = (place: string, { path }: FieldNode): readonly string[] => {
        const known = found.get(place)
        if (known !== undefined) return known
        const said = (byTarget.get(templateWire(place)) ?? []).flatMap(({ rule, row, program }) => {
          // A rule about a list itself, or about a group that a list is in, reads the form's answers, as a field's does.
          const values = row === undefined ? bag : runs.rowBag(bag, repeaterOf(path)!, path[row.repeater.path.length] as number)
          const outcome = evaluate(program, values, (rule.runsOn ?? 'both') === 'both' ? pass : pass.apart)
          // Fail CLOSED: a validate rule that cannot evaluate cannot vouch for the value; the author sees the broken rule instead of bad data.
          const code = wasTooMuch(outcome)
            ? ('too_much' satisfies BuiltInErrorCode)
            : !outcome.ok || outcome.value === false
              ? (rule.code ?? ('invalid' satisfies BuiltInErrorCode))
              : outcome.value
          return typeof code === 'string' && code !== '' ? [code] : []
        })
        found.set(place, said)
        return said
      }

      return (node, groups) => {
        const own = at(node.wire, node).map((code) => ({ code }))
        // What its own rule says already is not said again for a group, and of two groups the nearest says it.
        const codes = new Set(own.map(({ code }) => code))
        const ofGroups = groups.flatMap((group) =>
          at(group, node).flatMap((code) => (codes.has(code) ? [] : (codes.add(code), [{ code, about: templateWire(group) }]))),
        )
        return [...own, ...ofGroups]
      }
    },
  }
}
