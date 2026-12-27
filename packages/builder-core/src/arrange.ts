import { encloses as layoutEncloses, nodeAt, samePath } from './layout.js'
import { layoutDropLocation } from './layout-drop.js'
import type { LayoutLocation } from './layout.js'
import type { FormSchema } from '@formancy/spec'

/**
 * A rectangle on screen, as plain numbers.
 *
 * `DOMRect`-shaped and deliberately not a `DOMRect`: this package compiles with
 * no DOM library ([0008](../../../docs/decisions/0008-layered-packages.md)), and
 * the caller already has the rectangle. Structural rather than nominal, so
 * passing a real `DOMRect` works without a cast.
 */
export interface Box {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

/** A layout node as the renderer drew it: its path, and the rectangle it occupies. */
export interface DrawnNode {
  readonly path: readonly number[]
  readonly box: Box
}

/**
 * What a drop would do: move the dragged node, or put it in a new row beside
 * the node it was dropped on.
 */
export type ArrangeDrop =
  | {
      readonly kind: 'move'
      readonly location: LayoutLocation
      readonly edge: 'before' | 'after'
      /** Which way the siblings run, so the indicator is drawn on the side the drop lands. */
      readonly axis: 'block' | 'inline'
      /** What it lands beside, where that is not what is under the pointer: the row round it, at the row's own edge. */
      readonly over?: readonly number[]
    }
  | { readonly kind: 'wrap'; readonly side: 'start' | 'end'; readonly over: readonly number[] }

/**
 * How wide an element has to be before its sides are worth aiming at.
 *
 * A side zone on a narrow control is one nobody can hit, and the whole element
 * would be side zones with no middle left to aim at.
 *
 * The comment this inherited also claimed it was what kept a **zero-sized**
 * element from being treated as all edge. It is not: with a width of zero the
 * zone is zero too, and neither `<` nor `>` holds at the edges, so the drop is a
 * move whatever this constant says. Measured by removing the check and watching
 * the zero-size case stay green. Said here because that element is every element
 * under jsdom, and believing the wrong guard protects it is how the real one gets
 * removed as redundant.
 */
export const SIDE_ZONE_MINIMUM = 80

/**
 * A quarter of the element, capped: a very wide field should not have a
 * 500-pixel side zone swallowing its middle.
 */
const SIDE_ZONE_MAXIMUM = 64

/** How far in from its upper or lower edge a row is aimed at, rather than the question in it that is under the pointer. A quarter of a low one, or it were all edge. */
const ROW_EDGE = 10

/**
 * Where a drag over the rendered form would land, decided from geometry and the
 * document alone.
 *
 * Shared by both builders, which is the whole reason it is here rather than in
 * the React package where it was written: the rendered form is a drop target in
 * each of them, going through the same session commands, and two implementations
 * of *where a drop lands* would be two answers to a question the user asks by
 * pointing at one place ([0050](../../../docs/decisions/0050-arrange-in-two-places.md)
 * is why the surface exists at all,
 * [0091](../../../docs/decisions/0091-a-second-builder-is-a-binding.md) is why it
 * is not duplicated).
 *
 * Returns undefined when no drop should be offered. Refused here rather than by
 * the session, so an indicator never promises a move that would snap back with
 * no explanation.
 */
export function arrangeDrop(input: {
  document: FormSchema
  layout: string
  /** Layout path of the node being dragged. */
  dragged: readonly number[]
  /** Layout path of the node under the pointer. */
  over: readonly number[]
  box: Box
  pointer: { readonly x: number; readonly y: number }
  /**
   * Whether the node under the pointer already sits side by side with its
   * siblings — a child of a row, or of a table.
   *
   * Asked of the caller rather than derived from the document, because it is a
   * fact about what the renderer DID: a layout node can be laid out side by side
   * by a container this function would have to re-implement the renderer to
   * predict.
   */
  sideBySide: boolean
  /** Where the row or table round it was drawn, for a node that sits side by side. Its edges mean above and below all of it. */
  row?: Box
  /**
   * Which way the node under the pointer reads, as the browser computed it.
   *
   * Asked of the caller for the reason `sideBySide` is: it is what the page DID,
   * and a `dir` anywhere above the form decides it. The start of a line is its
   * right edge in Arabic or Hebrew, and before this was asked, aiming at the right
   * side of a field there put the new neighbour on its left.
   */
  direction: 'ltr' | 'rtl'
}): ArrangeDrop | undefined {
  const { document, layout, dragged, over, box, pointer, sideBySide, row, direction } = input
  /** How far into the box the pointer is from the side a line starts on. */
  const fromStart = direction === 'rtl' ? box.right - pointer.x : pointer.x - box.left
  const level = isLevelWith(box, pointer)

  // ── Past the side of what holds others ─────────────────────────────────────
  //
  // A row's is its end: beside the last thing in it, and not a row round the row. Of
  // anything else, at the height of its heading or between two in it, nothing is meant.
  const past = fromStart < 0 ? 'before' : fromStart > box.width ? 'after' : undefined
  if (level && !sideBySide && past !== undefined) {
    const beside = nodeAt(document, layout, over)
    if (beside?.kind === 'row' && beside.children.length > 0) {
      const location = layoutDropLocation(document, layout, dragged, [...over, past === 'before' ? 0 : beside.children.length - 1], past)
      return location === undefined ? undefined : { kind: 'move', location, edge: past, axis: 'inline' }
    }
    if (beside !== undefined && 'children' in beside) return undefined
  }

  // ── Making a row, by aiming at a side ──────────────────────────────────────
  //
  // Only for something NOT already side by side with its siblings. There, the
  // two sides already mean "before" and "after", and giving them a second
  // meaning would make the commonest drag in a row ambiguous.
  //
  // And only level with the element: on it, or past its side, where a hand that
  // aims at an edge ends up. In the gap below, aimed here by `gapNeighbour`, the
  // pointer is between two nodes, where a drop moves and never builds a row.
  if (!sideBySide && box.width >= SIDE_ZONE_MINIMUM && level) {
    const zone = Math.min(box.width / 4, SIDE_ZONE_MAXIMUM)
    const side = fromStart < zone ? 'start' : fromStart > box.width - zone ? 'end' : undefined

    if (side !== undefined) {
      if (samePath(dragged, over)) return undefined
      if (layoutEncloses(dragged, over) || layoutEncloses(over, dragged)) return undefined
      // A span is of a table's columns, and a row has none.
      if (nodeAt(document, layout, dragged)?.span !== undefined) return undefined
      return { kind: 'wrap', side, over }
    }
  }

  // ── Above or below a whole row ─────────────────────────────────────────────
  //
  // A row is full of its children, so the pointer is never on the row, and "above
  // these two" could not be aimed at where the row is the first thing in its section.
  const around = over.slice(0, -1)
  if (sideBySide && row !== undefined && around.length > 0) {
    const zone = Math.min(row.height / 4, ROW_EDGE)
    const edge = zone === 0 ? undefined : pointer.y - row.top < zone ? 'before' : row.bottom - pointer.y < zone ? 'after' : undefined
    const location = edge === undefined ? undefined : layoutDropLocation(document, layout, dragged, around, edge)
    if (edge !== undefined && location !== undefined) return { kind: 'move', location, edge, axis: 'block', over: around }
  }

  // ── Moving ─────────────────────────────────────────────────────────────────
  //
  // Across for a node already inside a row: the two halves a person aims at
  // there are its start and its end, not its top and bottom.
  const edge = sideBySide ? (fromStart < box.width / 2 ? 'before' : 'after') : pointer.y < box.top + box.height / 2 ? 'before' : 'after'

  const location = layoutDropLocation(document, layout, dragged, over, edge)
  return location === undefined ? undefined : { kind: 'move', location, edge, axis: sideBySide ? 'inline' : 'block' }
}

/**
 * Which of a container's children a pointer in the space between them is aimed at.
 *
 * The browser reports a pointer in the gap between two fields as over their container,
 * because nothing else is there. Aimed at the container, a field dropped between two
 * others in a section landed above or below the whole section; between two top-level
 * fields, where the form itself carries no layout path, nothing was offered. So the gap
 * is read from where the children were drawn, rather than emitted as a target by the
 * renderer, which knows nothing about editing
 * ([0050](../../../docs/decisions/0050-arrange-in-two-places.md)). The nearer child is
 * the one aimed at, and `arrangeDrop` decides its edge as for any other.
 *
 * Generic so the caller gets back its own object — a surface passes its elements along
 * and draws the indicator on the one returned.
 *
 * On the form itself all round them as well: it is nothing to be aimed at, so past the side
 * of a question, where a hand that aims at an edge ends up, and in the white under the last
 * one nothing was offered. A section can be aimed at, and its heading and its padding are
 * its own. Past its side is past the side of the question in it at that height: it may have
 * no padding, and then the two edges are one.
 *
 * Returns undefined on one of the children, which is aimed at the ordinary way, and in a
 * section outside their extent.
 */
export function gapNeighbour<Node extends DrawnNode>(
  /** Layout path of the container the pointer is over; `[]` for the form itself. */
  container: readonly number[],
  /** Everything drawn where the pointer is; only the container's own children count. */
  nodes: readonly Node[],
  pointer: { readonly x: number; readonly y: number },
): Node | undefined {
  // A hidden tab's panel, or anything else not drawn, reports a zero box at the origin,
  // and counting it stretches the extent over whatever lies between there and the rest.
  const drawn = nodes.filter(({ path, box }) => path.length === container.length + 1 && layoutEncloses(container, path) && box.width > 0 && box.height > 0)

  // One surface can hold two drawings of one form, as the playground had it in React and
  // in Angular, side by side. A node found twice means the pointer is between the
  // drawings, not between two nodes of either.
  const paths = new Set(drawn.map(({ path }) => path.join('.')))
  if (paths.size !== drawn.length) return undefined

  if (drawn.some(({ box }) => contains(box, pointer))) return undefined
  const extent = {
    left: Math.min(...drawn.map(({ box }) => box.left)),
    right: Math.max(...drawn.map(({ box }) => box.right)),
    top: Math.min(...drawn.map(({ box }) => box.top)),
    bottom: Math.max(...drawn.map(({ box }) => box.bottom)),
  }
  if (container.length > 0 && !contains(extent, pointer)) return undefined

  let nearest: Node | undefined
  let nearestDistance = Infinity
  for (const child of drawn) {
    const distance = distanceTo(child.box, pointer)
    if (distance < nearestDistance) {
      nearest = child
      nearestDistance = distance
    }
  }
  return nearest !== undefined && container.length === 0 && isLevelWith(nearest.box, pointer) ? innermostAt(nearest, nodes, pointer) : nearest
}

/** What stands alone at the pointer's height inside `node`, all the way in; `node` itself where nothing does, or where several stand side by side. */
function innermostAt<Node extends DrawnNode>(node: Node, nodes: readonly Node[], pointer: { readonly y: number }): Node {
  const level = nodes.filter(
    ({ path, box }) => path.length === node.path.length + 1 && layoutEncloses(node.path, path) && box.width > 0 && box.height > 0 && isLevelWith(box, pointer),
  )
  const [alone] = level
  return alone === undefined || level.length > 1 ? node : innermostAt(alone, nodes, pointer)
}

type Edges = Pick<Box, 'left' | 'right' | 'top' | 'bottom'>

/** Edges included: a pointer on a border is on the element. */
function contains(box: Edges, pointer: { readonly x: number; readonly y: number }): boolean {
  return pointer.x >= box.left && pointer.x <= box.right && pointer.y >= box.top && pointer.y <= box.bottom
}

/** Whether the pointer is at the element's height, on it or to one side of it. */
function isLevelWith(box: Edges, pointer: { readonly y: number }): boolean {
  return pointer.y >= box.top && pointer.y <= box.bottom
}

/** Squared, since only the order matters. */
function distanceTo(box: Edges, pointer: { readonly x: number; readonly y: number }): number {
  const across = Math.max(box.left - pointer.x, 0, pointer.x - box.right)
  const down = Math.max(box.top - pointer.y, 0, pointer.y - box.bottom)
  return across * across + down * down
}
