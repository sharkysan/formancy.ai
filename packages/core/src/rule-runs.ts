import { evaluate, wasTooMuch } from '@formancy/expressions'
import type { EvaluateOptions, EvaluationOutcome } from '@formancy/expressions'
import type { Path } from './path.js'
import { formatPath } from './path.js'
import { walkTemplate } from './prepared-form.js'
import type { CompiledRule } from './prepared-form.js'
import type { FieldNode, Rows } from './rows.js'
import { getAt, setAt } from './value.js'

/** What the expressions of a form read: each top-level answer by its key. */
export type Bag = Record<string, unknown>

export interface RuleRuns {
  /** The bag of one row: the form's, with the row as `item` and its position as `index`. */
  rowBag(bag: Bag, repeater: FieldNode, index: number): Bag
  /** What a rule works out to in each place it runs: once for the form, and a row rule once for each row, in that row's bag. */
  each(entry: CompiledRule, bag: Bag, pass: EvaluateOptions, use: (path: Path, outcome: EvaluationOutcome) => void): void
  /**
   * The places whose `required`, `computed` or `visible` rule had too much to look at, since the engine last cleared it: a refusal, and
   * not a rule that says no. Taken for that, whoever writes enough would decide which of the rules hold (0314).
   */
  readonly tooMuch: Set<string>
}

/* Where the rules of a form run, over the rows there are. Apart from the engine, which says when and does with it what each kind asks for. */
export function createRuleRuns(rows: Rows): RuleRuns {
  const tooMuch = new Set<string>()
  /** Each row with what nobody has answered in it, made once: a changed row is another object, and every rule of a row reads the same. */
  const filled = new WeakMap<object, unknown>()

  /*
   * Follows the same convention as the top-level bag: every leaf the template declares is PRESENT, with null standing in for the answer a
   * person has not typed yet. CEL errors on a missing map key, and a fail-closed validate rule must not misfire on an untouched field.
   */
  const rowBag: RuleRuns['rowBag'] = (bag, repeater, index) => {
    // A row that is none, as a list written by hand may hold, is read as an empty one.
    const row = Object(rows.of(repeater)[index] ?? {}) as object
    let item: unknown = filled.get(row)
    if (item === undefined) {
      const members: FieldNode[] = []
      walkTemplate(repeater.def.fields ?? [], [], repeater.page, members)
      item = row
      for (const { path } of members) if (getAt(item, path) === undefined) item = setAt(item, path, null)
      filled.set(row, item)
    }
    return { ...bag, item, index }
  }

  return {
    rowBag,
    tooMuch,
    each({ program, targetPath, row, rule: { kind } }, bag, pass, use) {
      const at = (path: Path, values: Bag): void => {
        const outcome = evaluate(program, values, pass)
        if (kind !== 'disabled' && kind !== 'suggest' && wasTooMuch(outcome)) tooMuch.add(formatPath(path))
        use(path, outcome)
      }
      if (row === undefined) at(targetPath, bag)
      else rows.of(row.repeater).forEach((_row, index) => at([...row.repeater.path, index, ...row.memberPath], rowBag(bag, row.repeater, index)))
    },
  }
}
