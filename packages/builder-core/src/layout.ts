import { LAYOUT_LEAF_KINDS, layoutChildren } from '@formancy/spec'
import type { FormSchema, LayoutNode, Text } from '@formancy/spec'
import { createBuilderText } from './messages.js'
import type { BuilderText } from './messages.js'

/**
 * Navigating an arrangement.
 *
 * A layout node has no key. A field is `contact.email` wherever it sits; a row
 * is "the second thing inside the third thing", and every insert or removal
 * renumbers its neighbours. So a layout address is an index path, and these
 * helpers exist because reading one wrong is silent — you edit a different
 * node and the document stays valid.
 *
 * Kept apart from the field commands rather than folded in beside them,
 * because the two addressing schemes look alike and are not: `['a','b']` is a
 * key path into the model and `[0, 1]` is a position path into one layout, and
 * a function that took either would be a function that could confuse them.
 */

/** Where a layout node goes: which arrangement, which container, which slot. */
export interface LayoutLocation {
  /** The layout's name. Arrangements are asked for by name, never by index. */
  layout: string
  /** Index path of the container, root-first. `[]` is the layout itself. */
  parent: readonly number[]
  index: number
}

/** A layout node's address. `path` is never empty — that would be the layout. */
export interface LayoutAddress {
  layout: string
  path: readonly number[]
}

/** The kinds that hold other nodes. A `field` node is a leaf. */
export const LAYOUT_CONTAINER_KINDS = ['section', 'row', 'column'] as const

export type LayoutContainerKind = (typeof LAYOUT_CONTAINER_KINDS)[number]

export function isLayoutContainer(node: LayoutNode): node is Extract<LayoutNode, { children: LayoutNode[] }> {
  // `!LAYOUT_LEAF_KINDS.has(kind)`, not `kind !== 'field'`. The old spelling was true
  // while `field` was the only childless node, and `qrcode` is the second — so it
  // claimed a code has children and every caller of this predicate believed it.
  return !LAYOUT_LEAF_KINDS.has(node.kind)
}

/** The named layout's top-level node list, or undefined if there is no such layout. */
export function nodesOfLayout(document: FormSchema, name: string): LayoutNode[] | undefined {
  return document.layouts?.find((layout) => layout.name === name)?.nodes
}

/**
 * The child list of the container at `parent` — the layout's own list for `[]`.
 *
 * Undefined rather than empty when the path points at a field or at nothing,
 * so a caller cannot insert into a leaf and get an array nobody reads back.
 */
export function childrenAt(document: FormSchema, layout: string, parent: readonly number[]): LayoutNode[] | undefined {
  let nodes: LayoutNode[] | undefined = nodesOfLayout(document, layout)
  if (nodes === undefined) return undefined
  for (const step of parent) {
    if (!isPosition(step)) return undefined
    const node: LayoutNode | undefined = nodes[step]
    if (node === undefined || !isLayoutContainer(node)) return undefined
    nodes = node.children
  }
  return nodes
}

/**
 * Whether a path step is a position: a whole number. Typed as one, but a caller nothing
 * type-checks — an agent's JSON — can hand over '__proto__', which passes a bounds
 * check (NaN compares false both ways) and indexes an array's prototype. Every lookup
 * by position goes through this.
 */
export function isPosition(step: unknown): step is number {
  return Number.isInteger(step)
}

/** The node at `path`, or undefined. An empty path addresses no node. */
export function nodeAt(document: FormSchema, layout: string, path: readonly number[]): LayoutNode | undefined {
  if (path.length === 0) return undefined
  const last = path[path.length - 1]
  if (!isPosition(last)) return undefined
  const siblings = childrenAt(document, layout, path.slice(0, -1))
  return siblings?.[last]
}

/** Every container's index path in one layout, the layout itself first. */
export function containerPaths(document: FormSchema, layout: string): number[][] {
  const nodes = nodesOfLayout(document, layout)
  if (nodes === undefined) return []

  const paths: number[][] = [[]]
  const walk = (children: readonly LayoutNode[], prefix: number[]): void => {
    for (const [index, node] of children.entries()) {
      if (!isLayoutContainer(node)) continue
      const here = [...prefix, index]
      paths.push(here)
      walk(node.children, here)
    }
  }
  walk(nodes, [])
  return paths
}

/** Whether `maybeAncestor` is `path` itself or encloses it. */
export function encloses(maybeAncestor: readonly number[], path: readonly number[]): boolean {
  if (maybeAncestor.length > path.length) return false
  return maybeAncestor.every((step, at) => path[at] === step)
}

export function samePath(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((step, at) => b[at] === step)
}

/**
 * A human name for one layout node, for a tree row and for an announcement.
 *
 * A row has nothing to call itself, so it is named by what it holds: "Row with
 * First name and Last name" is findable in a list of six rows and "Row" is not.
 *
 * In the builder's language. Whole sentences per kind rather than a kind slotted
 * into a template, because an adjective and an article agree with their noun in
 * most languages — "Empty {kind}" has no correct German ("Leerer Abschnitt",
 * "Leere Tabelle") — and the list is joined by the language rather than by an
 * English "and" written into the code
 * ([0114](../../../docs/decisions/0114-the-builder-speaks-the-authors-language.md)).
 *
 * `said` is what a heading says that names its words rather than holding them: without it a section of a translated form was called by
 * its contents, and nobody could match it with the one that is headed "About you" on the form.
 */
export function describeNode(
  node: LayoutNode,
  nameOfPath: (path: string) => string,
  text: BuilderText = createBuilderText(),
  said: (label: Text | undefined) => string | undefined = (label) => (typeof label === 'string' ? label : undefined),
): string {
  if (node.kind === 'field') return nameOfPath(node.path)
  // A code is named by what it encodes, not by being a code: "Code for Booking
  // reference" is findable in a tree and "Code" is not — the same reasoning a row is
  // named by what it holds.
  if (node.kind === 'qrcode') return text('layout.codeFor', { name: nameOfPath(node.path) })

  const label = said(node.label)
  if (label !== undefined && label !== '') return text(`layout.named.${node.kind}`, { label })

  // One level down, and no further. Recursing all the way produced "Section
  // with Row with First name and Last name and Email", where the reader has
  // no way to tell which "and" separates what. A nested container is named as
  // what it is; its own row in the tree says what is in it.
  const inside = layoutChildren(node).map((child) => shortNameOf(child, nameOfPath, text, said))
  if (inside.length === 0) return text(`layout.empty.${node.kind}`)
  return text(`layout.with.${node.kind}`, { list: text.list(inside) })
}

function shortNameOf(node: LayoutNode, nameOfPath: (path: string) => string, text: BuilderText, said: (label: Text | undefined) => string | undefined): string {
  if (node.kind === 'field') return nameOfPath(node.path)
  if (node.kind === 'qrcode') return text('layout.codeFor.inList', { name: nameOfPath(node.path) })
  const label = said(node.label)
  return label === undefined || label === '' ? text(`layout.inList.${node.kind}`) : text(`layout.inList.named.${node.kind}`, { label })
}
