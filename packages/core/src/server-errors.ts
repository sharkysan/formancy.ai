import type { BuiltInErrorCode } from './error-codes.js'
import { templateWire, withGroups } from './path.js'
import type { CompiledRule } from './prepared-form.js'
import type { LogicRule } from '@formancy/spec'

/**
 * What the server found wrong with the answers it was sent, until they are other ones.
 *
 * Apart from the engine because it changes for a reason of its own: which of it an edit answers. A new value answers what was said of the old one, and of a group it is in what a rule
 * about the group said, which stands at each of the group's fields. What was said of another field for another reason stays: an address that is taken is taken whatever stands beside it.
 */
export interface ServerErrors {
  of(wire: string): readonly string[]
  /**
   * Which group's rule a code at a field is from, as `ruleMessages` takes it. The server sends the code and not the rule, so it is told by what the browser knows: `here` is what it found wrong
   * itself, and a rule about the field that ran here and is not in it holds. Where that ran nowhere but on the server too, nobody can tell, and nothing is said of it.
   */
  failed(wire: string, here: readonly string[]): readonly string[]
  /** Takes over what the server said, and answers where. */
  set(errors: Readonly<Record<string, readonly string[]>>): string[]
  /** Takes back what a write at `written` answers, `related` being the fields it changes, and answers at which others there was some. */
  answered(written: ReadonlySet<string>, related: readonly string[]): string[]
}

const NONE: readonly string[] = Object.freeze([])

export function createServerErrors(rules: readonly LogicRule[], compiled: readonly CompiledRule[]): ServerErrors {
  const said = new Map<string, readonly string[]>()

  /** Of each target, whether a code can be from a rule about it that the server asks. A check answers what it likes, and so does a rule that works its code out. */
  const mayBeFrom = new Map<string, Array<(code: string) => boolean>>()
  const add = (target: string, of: (code: string) => boolean): void => void mayBeFrom.set(target, [...(mayBeFrom.get(target) ?? []), of])
  for (const { kind, target, runsOn = 'server' } of rules) if (kind === 'check' && runsOn !== 'client') add(target, () => true)
  /** The rules only the server asks, each as its target and its code. */
  const onServerAlone = new Set<string>()
  for (const { rule, program } of compiled) {
    if (rule.kind !== 'validate' || rule.runsOn === 'client') continue
    const own = rule.code ?? ('invalid' satisfies BuiltInErrorCode)
    if (rule.runsOn === 'server') onServerAlone.add(`${rule.target} ${own}`)
    add(rule.target, program.resultType === 'bool' ? (code) => code === own || code === ('too_much' satisfies BuiltInErrorCode) : () => true)
  }

  return {
    of: (wire) => said.get(wire) ?? NONE,
    failed(wire, here) {
      const [own, ...groups] = withGroups(templateWire(wire))
      return (said.get(wire) ?? NONE).flatMap((code) => {
        const group = groups.find((target) => onServerAlone.has(`${target} ${code}`))
        return group === undefined || here.includes(code) || onServerAlone.has(`${own!} ${code}`) ? [] : [code, group]
      })
    },
    set(errors) {
      for (const [wire, codes] of Object.entries(errors)) said.set(wire, [...codes])
      return Object.keys(errors)
    },
    answered(written, related) {
      for (const wire of related) said.delete(wire)
      if (said.size === 0) return []
      const changed: string[] = []
      for (const group of new Set([...written].flatMap((wire) => withGroups(wire).slice(1)))) {
        const from = mayBeFrom.get(templateWire(group))
        if (from === undefined) continue
        for (const [wire, codes] of said) {
          const left = withGroups(wire).includes(group) ? codes.filter((code) => !from.some((is) => is(code))) : codes
          if (left.length === codes.length) continue
          if (left.length === 0) said.delete(wire)
          else said.set(wire, left)
          changed.push(wire)
        }
      }
      return changed
    },
  }
}
