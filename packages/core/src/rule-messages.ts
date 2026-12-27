import type { LogicRule, Text } from '@formancy/spec'
import { withGroups } from './path.js'

/** The sentences said at a field, by code. `failed` says of a code which group's rule it is from just now, flat: code, target, code, target. */
type MessagesOf = (target: string, failed?: readonly string[]) => Readonly<Record<string, string>>

/*
 * What each field's `validate` rules say for their codes, and those of the groups it is in (0323),
 * resolved once and looked up by the rules' own target — `items[].qty` is every row's (0198).
 *
 * From the document rather than from what was evaluated: a rule that runs only on the server
 * reports its code to a browser that never ran it, and the message is said all the same. The
 * document's validator has already refused two rules on one field sharing a code with a
 * message, so each code here has one sentence. A field's rule and its group's may share one, and
 * the condition editor gave them the same until 0323: the field's is said, unless it is known that
 * the group's is the one that failed.
 */
export function ruleMessages(rules: readonly LogicRule[], say: (text: Text) => string | undefined): MessagesOf {
  const byTarget = new Map<string, Array<[string, string]>>()
  for (const rule of rules) {
    if (rule.kind !== 'validate' || rule.code === undefined || rule.message === undefined) continue
    const said = say(rule.message)
    if (said === undefined) continue
    byTarget.set(rule.target, [...(byTarget.get(rule.target) ?? []), [rule.code, said]])
  }
  const resolved = new Map<string, Readonly<Record<string, string>>>()
  return (target, failed = []) => {
    let said = resolved.get(target)
    if (said === undefined) {
      const all = withGroups(target)
        .reverse()
        .flatMap((place) => byTarget.get(place) ?? [])
      // One empty record for every field whose rules say nothing, so its snapshot keeps its identity.
      resolved.set(target, (said = all.length === 0 ? NONE : Object.freeze(Object.fromEntries(all))))
    }
    const other = new Map(Object.entries(said))
    for (let at = 0; at < failed.length; at += 2) {
      const sentence = byTarget.get(failed[at + 1]!)?.find(([code]) => code === failed[at])?.[1]
      // A rule without a sentence has its code said, and not what another would have said.
      if (sentence === undefined) other.delete(failed[at]!)
      else other.set(failed[at]!, sentence)
    }
    const same = other.size === Object.keys(said).length && [...other].every(([code, sentence]) => said[code] === sentence)
    return same ? said : Object.freeze(Object.fromEntries(other))
  }
}

const NONE: Readonly<Record<string, string>> = Object.freeze({})
