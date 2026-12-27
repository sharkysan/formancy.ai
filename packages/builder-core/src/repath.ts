/**
 * What the rest of the document does when a path moves, or goes.
 *
 * A field lives in four places at once: the model, the layouts that arrange it,
 * the rules that read and target it, and the metadata the logic panel reopens
 * from. `renameField` and `unwrapField` change where an answer lives, and every
 * one of those four has to follow in the same edit or the document is quietly
 * wrong — a layout node placing a path nothing has, or worse, a condition
 * reading one, which goes on compiling and evaluates to null forever.
 *
 * Its own file because `session.ts` is where everything went and the size
 * budget refused the next thing added to it. This is the family the refusal
 * named: eight functions, one subject.
 */
import { ruleKindLabel } from './logic.js'
import type { BuilderText } from './messages.js'
import { rulePathOf } from './navigate.js'
import type { FormSchema, LayoutNode, LogicRule } from '@formancy/spec'
import { PAGE_TARGETED_RULE_KINDS, layoutChildren } from '@formancy/spec'
import { parse, pathsReadThrough, referencedPaths, rewritePath, rewriteReadsThrough } from '@formancy/expressions'
import type { RewriteOutcome } from '@formancy/expressions'

/**
 * Whether `path` is `prefix` itself or a field inside it — including a field in its
 * rows, `items[].qty` inside `items`, which is how a rule names one.
 */
export function underPath(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[].`)
}

/** Drop every layout node placing `dataPath`, or anything inside it. */
export function unplaceEverywhere(draft: FormSchema, dataPath: string): void {
  for (const layout of draft.layouts ?? []) {
    layout.nodes = pruned(layout.nodes, (path) => underPath(path, dataPath))
  }
}

/**
 * Drop every layout node placing `dataPath` ITSELF, leaving what is inside it.
 *
 * What unwrapping a group needs, and the reason the two are separate: a group is
 * placeable in its own right, so the node placing it goes with it — while the
 * nodes placing its children stay, repointed at where those answers moved to.
 */
export function unplaceOnly(draft: FormSchema, dataPath: string): void {
  for (const layout of draft.layouts ?? []) {
    layout.nodes = pruned(layout.nodes, (path) => path === dataPath)
  }
}

function pruned(nodes: readonly LayoutNode[], goes: (path: string) => boolean): LayoutNode[] {
  const kept: LayoutNode[] = []
  for (const node of nodes) {
    if (node.kind === 'field' || node.kind === 'qrcode') {
      // A code goes when the answer it encodes goes, exactly as its placement does:
      // what would remain is a node drawing a picture of nothing, and the validator
      // would then refuse the document the builder had just produced.
      if (!goes(node.path)) kept.push(node)
      continue
    }
    // The container stays even when it empties. Removing one field should not
    // silently take a row with it and rearrange everything beside it.
    kept.push({ ...node, children: pruned(layoutChildren(node), goes) })
  }
  return kept
}

/**
 * Drop every rule that could only ever have been about this page.
 *
 * `skip` names a page KEY rather than a data path, because a page carries no
 * answer of its own. So a page that goes leaves a rule aimed at nothing, the
 * validator refuses the whole edit, and the page becomes undeletable — which is
 * what it was between 0.3.0 and this.
 */
export function unskipEverywhere(draft: FormSchema, pageKey: string): void {
  const rules = draft.logic?.rules
  if (rules === undefined) return
  draft.logic = {
    ...draft.logic,
    rules: rules.filter((rule) => !(PAGE_TARGETED_RULE_KINDS.includes(rule.kind as never) && rule.target === pageKey)),
  }
}

/**
 * Point every rule at the new path: its target, its condition, and the metadata
 * the visual panel reopens from. Returns a sentence naming what refused, or
 * undefined when every rule followed.
 *
 * All three, because a rule names a field in three places and a change that
 * moves two of them is the worst of the three outcomes. Rewriting the condition
 * and not `editor` holds only until somebody reopens the logic panel, which
 * recompiles the CEL **from** that metadata and silently restores the path this
 * was called to change.
 *
 * `check` is left alone deliberately: it is the NAME of a validator the
 * deployment answers, never a data path
 * ([0086](../../../docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)).
 */
export function repathRules(draft: FormSchema, before: string, after: string, text: BuilderText): string | undefined {
  const rules = draft.logic?.rules ?? []
  // Every rule is rewritten into a copy first, so a refusal on rule 4 does not
  // leave rules 1 to 3 changed. `attempt` discards the draft on a refusal, but
  // relying on that would make this function correct only where it is called.
  const rewrites = new Map<number, LogicRule>()
  // The same move as a rule names it: a field in a repeater row is `items[].qty` to
  // a rule's target and to the editor's metadata, and `item.qty` to the condition of
  // a rule in that row (0129). Left at the dotted path, a rename of a row field
  // succeeded and left every rule in the row reading it under its old name: `item`
  // is dynamic, so a field it lacks is just null, nothing refused the edit, and
  // publishing only warned.
  const from = rulePathOf(draft, before)
  const to = rulePathOf(draft, after)

  for (const [index, rule] of rules.entries()) {
    const next: LogicRule = { ...rule }
    // In the session's language, because it is set into a refusal that is: half a
    // German sentence and half an English one was what this said.
    const cannotFollow = (reason: string): string =>
      text('refuse.ruleCannotFollow', {
        number: index + 1,
        kind: ruleKindLabel(rule.kind, text),
        target: rule.target,
        reason,
      })

    // A page-targeted rule names a PAGE KEY, which is not a data path and does
    // not move when a field does.
    if (!PAGE_TARGETED_RULE_KINDS.includes(rule.kind as never) && underPath(rule.target, from)) {
      next.target = `${to}${rule.target.slice(from.length)}`
    }

    // A `check` carries no expression at all: it names a validator the
    // deployment answers. An EMPTY one is not a state to handle — the schema
    // refuses `cel: ""` and `draftIsComplete` will not compose one — so there is
    // no third case here.
    if (rule.cel !== undefined) {
      let cel = rule.cel
      for (const [rewrite, was, is] of waysToRead(before, after, from, to)) {
        const outcome = rewrite(cel, was, is)
        if (!outcome.ok) return cannotFollow(outcome.error.message)
        cel = outcome.source
      }
      if (cel !== rule.cel) next.cel = cel
    }

    const editor = repathEditor(rule.editor, from, to)
    if (editor !== undefined) next.editor = editor

    rewrites.set(index, next)
  }

  for (const [index, rule] of rewrites) rules[index] = rule
  return undefined
}

/**
 * What an unwrapping of the group at `container` does to the rest of the document: what was in it is named without it, everywhere. Returns why it refuses, `where` being the group as the author sees it, or undefined.
 *
 * A rule about the group itself, or one that reads it whole, refuses: `!has(i.dims)` is true of every row once there is no such group, so a rule that checks an answer would take each,
 * and what it was about would still be followed (0322).
 */
export function repathUnwrapped(draft: FormSchema, container: string, where: string, keys: readonly string[], text: BuilderText): string | undefined {
  const parent = container.slice(0, Math.max(0, container.lastIndexOf('.')))
  const group = rulePathOf(draft, container)
  const inRow = readInRow(group, group)?.from
  for (const [index, rule] of (draft.logic?.rules ?? []).entries()) {
    const ast = rule.cel === undefined ? undefined : parse(rule.cel)
    const reads = ast?.ok === true ? [...referencedPaths(ast.ast), ...pathsReadThrough(rule.cel!)] : []
    if (!reads.some((path) => path === container || path === group || path === inRow)) continue
    const refused = text('refuse.ruleCannotFollow', {
      number: index + 1,
      kind: ruleKindLabel(rule.kind, text),
      target: rule.target,
      reason: text('refuse.readsTheGroup', { group: container }),
    })
    return text('refuse.unwrapReads', { where, refused })
  }
  for (const key of keys) {
    const [from, to] = [`${container}.${key}`, parent === '' ? key : `${parent}.${key}`]
    repathEverywhere(draft, from, to)
    const refused = repathRules(draft, from, to, text)
    if (refused !== undefined) return text('refuse.unwrapRenames', { where, from, to, refused })
  }
  return undefined
}

/**
 * The first rule that names the field at `before`, as a sentence, where the field goes into a list or out of one and no rule can follow it: a list has an
 * answer for each row, and what is outside of it has one.
 */
export function ruleLeftBehind(draft: FormSchema, before: string, text: BuilderText): string | undefined {
  const from = rulePathOf(draft, before)
  // What a rewriting would change is what reads it, and one that cannot be read may.
  const reads = (cel: string): boolean =>
    waysToRead(before, `${before}_`, from, `${from}_`).some(([rewrite, was, is]) => {
      const outcome = rewrite(cel, was, is)
      return !outcome.ok || outcome.changed
    })
  for (const [index, rule] of (draft.logic?.rules ?? []).entries()) {
    const about = !PAGE_TARGETED_RULE_KINDS.includes(rule.kind as never) && underPath(rule.target, from)
    if (!about && (rule.cel === undefined || !reads(rule.cel))) continue
    return text('refuse.ruleCannotFollow', {
      number: index + 1,
      kind: ruleKindLabel(rule.kind, text),
      target: rule.target,
      reason: text('refuse.answersOfAList'),
    })
  }
  return undefined
}

/**
 * The ways a rule's condition reads what is at `before`, each with what to rewrite there: by its own path, by `item` in a rule of its row, and through something else, a list it is a
 * column of or a name given to what it is in (0322). `from` and `to` are the same move as a rule names it.
 *
 * For every rule, not only those targeting the row: only a rule in a row can read `item` at all, and keys are unique across the form, so `item.qty` in another repeater's row reads a
 * field that row lacks — nothing before the rename and nothing after it, which publishing warns about either way (`unknownReferences`).
 */
function waysToRead(
  before: string,
  after: string,
  from: string,
  to: string,
): Array<[(source: string, from: string, to: string) => RewriteOutcome, string, string]> {
  const row = readInRow(from, to)
  return [
    [rewritePath, before, after],
    ...(row === undefined
      ? []
      : ([
          [rewritePath, row.from, row.to],
          [rewriteReadsThrough, row.from, row.to],
        ] as Array<[typeof rewriteReadsThrough, string, string]>)),
    [rewriteReadsThrough, from, to],
  ]
}

/**
 * How a rule in the row reads what moved — `item.qty` to `item.amount` — or nothing
 * when what moved is not inside a row. Renaming the repeater itself is not a move
 * inside its row: `item` is still `item`.
 *
 * What moves a path keeps it in its row: a rename changes the last key, an unwrap
 * removes one group, and a move out of the row is refused before it comes here
 * (`ruleLeftBehind`). So a path in a row stays at the same `[]`.
 */
function readInRow(from: string, to: string): { from: string; to: string } | undefined {
  const marker = from.indexOf('[]')
  if (marker === -1) return undefined
  const member = marker + '[].'.length
  return { from: `item.${from.slice(member)}`, to: `item.${to.slice(member)}` }
}

/**
 * The editor metadata with every condition's field repathed, or undefined when
 * it is not the shape this builder writes.
 *
 * Shape-checked rather than cast: `editor` is `unknown` in the spec on purpose,
 * so another tool's metadata may be anything at all, and rewriting a field of
 * an object we do not recognise is how a document acquires nonsense that
 * validates.
 */
function repathEditor(editor: unknown, before: string, after: string): unknown {
  if (typeof editor !== 'object' || editor === null) return undefined
  const group = editor as { conditions?: unknown }
  if (!Array.isArray(group.conditions)) return undefined

  return {
    ...editor,
    conditions: group.conditions.map((condition: unknown) => {
      if (typeof condition !== 'object' || condition === null) return condition
      // A group inside the group (0127), repathed the same way one level down. Left
      // flat, a renamed field inside "(A and B) or C" would reopen under its old name.
      if (Array.isArray((condition as { conditions?: unknown }).conditions)) {
        return repathEditor(condition, before, after)
      }
      const field = (condition as { field?: unknown }).field
      if (typeof field !== 'string' || !underPath(field, before)) return condition
      return { ...condition, field: `${after}${field.slice(before.length)}` }
    }),
  }
}

/** Point every layout node at the new path, including fields inside a group. */
export function repathEverywhere(draft: FormSchema, before: string, after: string): void {
  const walk = (nodes: LayoutNode[]): void => {
    for (const [index, node] of nodes.entries()) {
      if (node.kind === 'field' || node.kind === 'qrcode') {
        // A code follows a rename. A declared rename keeps the answer, so a code of it
        // must keep encoding the same answer -- leaving the old path behind would turn
        // a rename into a silently broken code.
        if (underPath(node.path, before)) {
          nodes[index] = { ...node, path: after + node.path.slice(before.length) }
        }
        continue
      }
      walk(layoutChildren(node) as LayoutNode[])
    }
  }
  for (const layout of draft.layouts ?? []) walk(layout.nodes)
}
