import { describeLayoutNode, isLayoutContainer, layoutChildrenAt, nodesOfLayout } from './index.js'
import type { LayoutLocation } from './index.js'
import { resolveText } from '@formancy/spec'
import type { FieldDef, FormSchema, LayoutNode, Text } from '@formancy/spec'
import { createBuilderText } from './messages.js'
import type { BuilderText } from './messages.js'
import { nameOf } from './tree.js'

/**
 * Turning an arrangement into something a keyboard can walk.
 *
 * The same job `tree.ts` does for the model, and deliberately not the same
 * code: a model node is addressed by key and a layout node by position, and
 * the one function that took either would be the function that mixed them up.
 *
 * The describing matters more here than it does for fields. A field row can
 * say "Email" and be understood; a layout row that says "Row" three times over
 * tells somebody moving things by keyboard nothing at all, so a container is
 * named by what it holds.
 */

export interface LayoutTreeNode {
  /** Index path from the layout's own node list. Never empty. */
  path: readonly number[]
  node: LayoutNode
  /** 0 for a top-level node. Drives indentation and `aria-level`. */
  depth: number
  isContainer: boolean
  /** What to show in the row and read out in an announcement. */
  name: string
}

/** What a heading of the form says, in the form's own language, as a field's name is read. */
const headingIn =
  (schema: FormSchema) =>
  (label: Text | undefined): string | undefined =>
    resolveText(schema, label, schema.i18n?.defaultLocale ?? '')

/**
 * What each row is, in a word that moving it does not change: a node has no name of its own, and by its place alone the one that slid into it was
 * taken for it. After a move another row was marked, and Delete took that one out (0319).
 */
export function layoutRowKeys(rows: readonly LayoutTreeNode[]): string[] {
  const seen = new Map<string, number>()
  return rows.map(({ node }) => {
    const what = JSON.stringify(node)
    const nth = seen.get(what) ?? 0
    seen.set(what, nth + 1)
    return `${what}#${String(nth)}`
  })
}

/** Every node of one layout, a container immediately followed by its contents. */
export function flattenLayout(schema: FormSchema, layout: string, text: BuilderText = createBuilderText()): LayoutTreeNode[] {
  const roots = nodesOfLayout(schema, layout)
  if (roots === undefined) return []

  const naming = (path: string): string => nameOfPath(schema, path)
  const said = headingIn(schema)
  const rows: LayoutTreeNode[] = []

  const walk = (nodes: readonly LayoutNode[], prefix: readonly number[], depth: number): void => {
    for (const [index, node] of nodes.entries()) {
      const path = [...prefix, index]
      const isContainer = isLayoutContainer(node)
      rows.push({ path, node, depth, isContainer, name: describeLayoutNode(node, naming, text, said) })
      if (isContainer) walk(node.children, path, depth + 1)
    }
  }

  walk(roots, [], 0)
  return rows
}

/**
 * What a person should call the field at a data path.
 *
 * Falls back to the path itself rather than to nothing: a layout that places
 * `contact.email` when no such field exists is invalid and the builder has to
 * be able to show the broken row, not hide it behind an empty string.
 */
export function nameOfPath(schema: FormSchema, path: string): string {
  const def = fieldAtPath(schema, path)
  return def === undefined ? path : nameOf(schema, def)
}

function fieldAtPath(schema: FormSchema, path: string): FieldDef | undefined {
  const segments = path.split('.')
  let fields: readonly FieldDef[] = flattenPages(schema.model.fields)
  let found: FieldDef | undefined

  for (const segment of segments) {
    found = fields.find((field) => field.key === segment)
    if (found === undefined) return undefined
    fields = flattenPages(found.fields ?? [])
  }
  return found
}

/** A page contributes no segment to a data path, so it is stepped through. */
function flattenPages(fields: readonly FieldDef[]): FieldDef[] {
  const out: FieldDef[] = []
  for (const field of fields) {
    if (field.type === 'page') out.push(...flattenPages(field.fields ?? []))
    else out.push(field)
  }
  return out
}

/**
 * A `LayoutLocation` as a sentence, for the keyboard move palette.
 *
 * Same trap as the model's version: a move index counts positions in the
 * container AFTER the node has been lifted out, so describing it against the
 * document as it stands names the wrong neighbours. `moving` excludes the
 * traveller, and it has to be the path as it stood BEFORE the lift, which is
 * what the caller has.
 */
export function describeLayoutTarget(
  schema: FormSchema,
  location: LayoutLocation,
  moving?: readonly number[],
  text: BuilderText = createBuilderText(),
): string {
  const naming = (path: string): string => nameOfPath(schema, path)
  const said = headingIn(schema)
  const container = containerNodeAt(schema, location)
  const where = container === undefined ? text('target.layout', { layout: location.layout }) : describeLayoutNode(container, naming, text, said)

  const siblings = (layoutChildrenAt(schema, location.layout, location.parent) ?? []).filter((_node, index) => !liftedFromHere(location, moving, index))

  if (siblings.length === 0) return text('target.firstItem', { where })

  const before = siblings[location.index - 1]
  const after = siblings[location.index]

  const name = (node: LayoutNode): string => describeLayoutNode(node, naming, text, said)
  if (before === undefined) return text('target.before', { where, name: name(after!) })
  if (after === undefined) return text('target.after', { where, name: name(before) })
  return text('target.between', { where, before: name(before), after: name(after) })
}

/** Whether index `at` in this container is the node being moved out of it. */
function liftedFromHere(location: LayoutLocation, moving: readonly number[] | undefined, at: number): boolean {
  if (moving === undefined) return false
  if (moving.length !== location.parent.length + 1) return false
  if (!location.parent.every((step, index) => step === moving[index])) return false
  return moving[moving.length - 1] === at
}

function containerNodeAt(schema: FormSchema, location: LayoutLocation): LayoutNode | undefined {
  if (location.parent.length === 0) return undefined
  const siblings = layoutChildrenAt(schema, location.layout, location.parent.slice(0, -1))
  return siblings?.[location.parent[location.parent.length - 1]!]
}
