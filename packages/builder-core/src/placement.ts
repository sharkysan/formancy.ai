import { layoutChildren, unreferencedPaths } from '@formancy/spec'
import type { FormSchema, LayoutNode } from '@formancy/spec'
import { containerAt, dataPathOf, locate } from './navigate.js'

/**
 * Put a field that was just added to the model on the form as well, in every arrangement the document has (0319).
 *
 * A form with an arrangement draws what is in it and nothing else, so a field in the model alone is collected and never asked. Beside its
 * neighbour in the model, since that is the place somebody chose for it, and never in the neighbour's row or table: the two in it were put side by side on
 * purpose, and a third would narrow both, or push every cell after it along.
 *
 * Changes `draft`, as part of the edit that added the field, so that one undo takes both back.
 *
 * `only` names the arrangements it is put into, for a field that was moved: one that leaves it out goes on leaving it out.
 */
export function placeOnForm(draft: FormSchema, keyPath: readonly string[], only?: ReadonlySet<string>): void {
  const found = locate(draft, keyPath)
  const field = found?.siblings[found.index]
  if (field === undefined || draft.layouts === undefined) return
  // A page is not placed: the questions on it are.
  if (field.type === 'page') {
    for (const child of field.fields ?? []) placeOnForm(draft, [...keyPath, child.key], only)
    return
  }

  const path = dataPathOf(draft, keyPath)
  for (const layout of draft.layouts) {
    if (only !== undefined && !only.has(layout.name)) continue
    // Not one that is on the form with its group already, or that a list arranges in its rows.
    if (path === undefined || !(unreferencedPaths(draft, layout.name) ?? []).includes(path)) continue
    const { siblings, index } = besideNeighbour(draft, layout.nodes, keyPath) ?? { siblings: layout.nodes, index: layout.nodes.length }
    siblings.splice(index, 0, { kind: 'field', path })
  }
}

/** The arrangements that draw the answer at `path`: by a place of its own, with the group or the list it is in, or by what is inside it. */
export function onTheForm(draft: FormSchema, path: string): ReadonlySet<string> {
  return new Set(
    (draft.layouts ?? []).filter(({ nodes }) => placesOf(nodes).some((placed) => within(path, placed) || within(placed, path))).map(({ name }) => name),
  )
}

/**
 * Take the field at `path`, and what is inside it, out of every arrangement; with `onlyWithin`, out of those that draw it with the group it is in.
 *
 * Its places and no picture of its answer: a code of an answer that is not there is refused by the validator, by name, rather than gone.
 */
export function takeOffTheForm(draft: FormSchema, path: string, { onlyWithin = false } = {}): void {
  for (const layout of draft.layouts ?? []) {
    if (onlyWithin && !placesOf(layout.nodes).some((placed) => placed !== path && within(path, placed))) continue
    layout.nodes = without(layout.nodes, path)
  }
}

/** Put fields where a group stood that is taken apart: its places are about to go, and what was inside it was drawn by them. */
export function placeInsteadOf(draft: FormSchema, group: string, paths: readonly string[]): void {
  for (const layout of draft.layouts ?? []) {
    if (!placesOf(layout.nodes).includes(group)) continue
    const gap = linesOf(layout.nodes, group)[0]
    gap?.siblings.splice(gap.index + 1, 0, ...paths.map((path): LayoutNode => ({ kind: 'field', path })))
  }
}

const within = (path: string, outer: string): boolean => path === outer || path.startsWith(`${outer}.`)

const placesOf = (nodes: readonly LayoutNode[]): string[] => nodes.flatMap((node) => (node.kind === 'field' ? [node.path] : placesOf(layoutChildren(node))))

const without = (nodes: readonly LayoutNode[], path: string): LayoutNode[] =>
  nodes.flatMap((node): LayoutNode[] => {
    if (node.kind === 'field') return within(node.path, path) ? [] : [node]
    return 'children' in node ? [{ ...node, children: without(node.children, path) }] : [node]
  })

interface Gap {
  readonly siblings: LayoutNode[]
  readonly index: number
}

/** The gap after the nearest field before this one that the arrangement has, or else before the nearest after it. */
function besideNeighbour(draft: FormSchema, nodes: LayoutNode[], keyPath: readonly string[]): Gap | undefined {
  // From the field's own container outwards, and no further than its page: beside a question of another page it would be asked with those.
  for (let depth = keyPath.length - 1; depth >= 0; depth -= 1) {
    const parent = keyPath.slice(0, depth)
    const fields = containerAt(draft, parent) ?? []
    const at = fields.findIndex(({ key }) => key === keyPath[depth])
    const gapsOf = (key: string): Gap[] => {
      const path = dataPathOf(draft, [...parent, key])
      return path === undefined || path === '' ? [] : linesOf(nodes, path)
    }

    for (const { key } of fields.slice(0, at).reverse()) {
      const last = gapsOf(key).at(-1)
      if (last !== undefined) return { siblings: last.siblings, index: last.index + 1 }
    }
    for (const { key } of fields.slice(at + 1)) {
      const first = gapsOf(key)[0]
      if (first !== undefined) return first
    }

    const found = locate(draft, parent)
    if (found?.siblings[found.index]?.type === 'page') return undefined
  }
  return undefined
}

/** Where each node that draws the answer at `path`, or one inside it, has its line: itself, or the row or the table it stands in. */
function linesOf(nodes: LayoutNode[], path: string, row?: Gap): Gap[] {
  return nodes.flatMap((node, index) => {
    const line = row ?? { siblings: nodes, index }
    if (node.kind === 'field') return within(node.path, path) ? [line] : []
    return 'children' in node ? linesOf(node.children, path, node.kind === 'row' || node.kind === 'table' ? line : undefined) : []
  })
}
