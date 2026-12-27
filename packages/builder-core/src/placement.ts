import { unreferencedPaths } from '@formancy/spec'
import type { FormSchema, LayoutNode } from '@formancy/spec'
import { containerAt, dataPathOf, locate } from './navigate.js'

/**
 * Put a field that was just added to the model on the form as well, in every arrangement the document has (0319).
 *
 * A form with an arrangement draws what is in it and nothing else, so a field in the model alone is collected and never asked. Beside its
 * neighbour in the model, since that is the place somebody chose for it, and never in the neighbour's row: the two in it were put side by side on
 * purpose, and a third would narrow both.
 *
 * Changes `draft`, as part of the edit that added the field, so that one undo takes both back.
 */
export function placeOnForm(draft: FormSchema, keyPath: readonly string[]): void {
  const found = locate(draft, keyPath)
  const field = found?.siblings[found.index]
  if (field === undefined || draft.layouts === undefined) return
  // A page is not placed: the questions on it are.
  if (field.type === 'page') {
    for (const child of field.fields ?? []) placeOnForm(draft, [...keyPath, child.key])
    return
  }

  const path = dataPathOf(draft, keyPath)
  for (const layout of draft.layouts) {
    // Not one that is on the form with its group already, or that a list arranges in its rows.
    if (path === undefined || !(unreferencedPaths(draft, layout.name) ?? []).includes(path)) continue
    const { siblings, index } = besideNeighbour(draft, layout.nodes, keyPath) ?? { siblings: layout.nodes, index: layout.nodes.length }
    siblings.splice(index, 0, { kind: 'field', path })
  }
}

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

/** Where each node that draws the answer at `path`, or one inside it, has its line: itself, or the row it stands in. */
function linesOf(nodes: LayoutNode[], path: string, row?: Gap): Gap[] {
  return nodes.flatMap((node, index) => {
    const line = row ?? { siblings: nodes, index }
    if (node.kind === 'field') return node.path === path || node.path.startsWith(`${path}.`) ? [line] : []
    return 'children' in node ? linesOf(node.children, path, node.kind === 'row' ? line : undefined) : []
  })
}
