import { modelDataFields, optionsAnswers, sameOptionsAnswers } from '@formancy/spec'
import type { FormModel, OptionsAnswers } from '@formancy/spec'
import { unanswered } from './answered.js'
import { instancePaths } from './computed-targets.js'
import { formatPath, parsePath } from './path.js'
import type { Path } from './path.js'
import type { ValueStore } from './store.js'
import type { Suggestions } from './suggestions.js'
import { getAt } from './value.js'

/**
 * What a person's write does that no other write does: `setValue`, once the engine has let it
 * through to a field a person may answer (0181, 0189).
 *
 * A rule's write, a value handed over — a draft, a prefill, the server's replay of what the browser
 * sent — and a row added, moved or removed do none of it. That is what keeps the replay judging
 * what the browser sent by construction: whatever a person's write changes beyond the field
 * written, the browser holds by the time it sends, and the replay, which never calls `setValue`,
 * changes nothing of it.
 *
 * - **The suggestions it reaches are released** before the write, so the pass the write starts
 *   leaves them alone ([0249](../../../docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
 * - **An answer chosen from a list that reads what the write changes is cleared**, in the same
 *   change, as cascading selects do ([0253](../../../docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
 *   The list for other answers is another list: a canton of Switzerland left chosen under Germany
 *   was an answer the control no longer offered, refused at submission or never. A change is a
 *   change of what the list's source is told (0252), compared by content, so a value written again
 *   as it was clears nothing; a changed one clears even a choice the new list may still hold. A
 *   write that holds the choice as well — a group, a row, a list or the whole form written at once,
 *   as a host restores a draft — supplies it, and nothing there is cleared; a list holding nothing
 *   chosen, `null`, an empty string or no ticks, has nothing to clear. A list reading the one
 *   cleared is then cleared in turn, country to canton to town, until a round clears nothing: a
 *   round for each step of the cascade and one more, every comparison with the form as it was
 *   before the write. Lists that read one another would clear one another, and the validator
 *   refuses the loop (`optionsReads.cycle`). The write and every clearing are one transaction, so
 *   the store's listeners and the rules see one change, never the new country beside the old canton.
 */
export function createPersonsWrite(model: FormModel, store: ValueStore, suggestions: Pick<Suggestions, 'typed'>): (path: Path, value: unknown) => void {
  // Every field reading answers is a list from a source: the schema refuses `optionsReads` without one.
  const lists = modelDataFields(model).filter(({ def }) => def.optionsReads !== undefined)
  return (path, value) => {
    suggestions.typed(formatPath(path))
    const before = store.root()
    store.transact(() => {
      store.set(path, value)
      let cleared: boolean
      do {
        cleared = false
        for (const { path: target, def } of lists) {
          for (const at of instancePaths(store.root(), target)) {
            // The write supplies a choice it holds; nothing chosen is nothing to clear; and a list told
            // the same, as the form was before the write and as it is now, offers what it offered.
            const held = path.every((segment, index) => segment === at[index])
            const told = (root: unknown): OptionsAnswers => optionsAnswers(def.optionsReads, formatPath(at), (read) => getAt(root, parsePath(read)))
            if (held || unanswered(def, store.get(at)) || sameOptionsAnswers(told(before), told(store.root()))) continue
            store.remove(at)
            cleared = true
          }
        }
      } while (cleared)
    })
  }
}
