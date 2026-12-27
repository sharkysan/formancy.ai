import type { FormSchema } from '@formancy/spec'
import type { BuilderText } from './messages.js'
import { containerAt, dataPathOf, locate, rulePathOf } from './navigate.js'
import type { Location } from './session.js'
import { onTheForm, placeOnForm, takeOffTheForm } from './placement.js'
import { repathEverywhere, repathRules, ruleLeftBehind } from './repath.js'

/**
 * Move a field, with what is said about it: where it stands on the form, and the rules that name it.
 *
 * Its answer has another address in a group or a list than outside of it, and everything that names a field names that address. A rule that was left
 * behind could not be evaluated any more, or read a name with which the form does not open; and the form lost the question, or refused the move (0319).
 *
 * Changes `draft`. The one description of a move, for the command and for asking where a field may go: the second had one of its own, and offered what
 * the first refused.
 */
export function moveInto(draft: FormSchema, from: readonly string[], to: Location, text: BuilderText): { path: string; message: string } | undefined {
  const found = locate(draft, from)
  if (found === undefined) return { path: '/model/fields', message: text('refuse.noField', { path: from.join('.') }) }
  // Both read before it is lifted: afterwards neither can be.
  const before = dataPathOf(draft, from) ?? ''
  const shown = onTheForm(draft, before)

  const [moved] = found.siblings.splice(found.index, 1)
  const container = containerAt(draft, to.parent)
  if (moved === undefined || container === undefined) return { path: '/model/fields', message: text('refuse.noContainer', { path: to.parent.join('.') }) }
  container.splice(Math.max(0, Math.min(to.index, container.length)), 0, moved)

  const keyPath = [...to.parent, moved.key]
  const after = dataPathOf(draft, keyPath) ?? ''
  // A page has no address of its own, and to another page a question takes the one it has.
  if (before === after || before === '' || after === '') return undefined

  const [listBefore, listAfter] = [listOf(rulePathOf(draft, before)), listOf(rulePathOf(draft, after))]
  if (listBefore === listAfter) {
    const refused = repathRules(draft, before, after, text)
    if (refused !== undefined) return { path: '/logic/rules', message: text('refuse.moveFollows', { before, after, refused }) }
    repathEverywhere(draft, before, after)
  } else {
    const refused = ruleLeftBehind(draft, before, text)
    if (refused !== undefined) return { path: '/logic/rules', message: text('refuse.moveFollows', { before, after, refused }) }
    takeOffTheForm(draft, before)
  }
  // In a group or a list that is on the form whole it is drawn with that, and placed as well it would be there twice.
  takeOffTheForm(draft, after, { onlyWithin: true })
  placeOnForm(draft, keyPath, shown)
  return undefined
}

/** The list whose row an answer is in, as a rule names it, or nothing for one the form has once. */
const listOf = (rulePath: string): string => rulePath.slice(0, rulePath.lastIndexOf('[]') + 1)
