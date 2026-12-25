import { inject } from 'vue'
import type { InjectionKey } from 'vue'
import { layoutNodeShows } from '@formancy/spec'
import type { LayoutNode } from '@formancy/spec'

/** Which answers a drawing shows: on a paged form, those of the page somebody is on. */
export type Shows = (path: string) => boolean

export const SHOWS: InjectionKey<Shows> = Symbol('formancy-shows')

/** A node of an arrangement with its place among its siblings, as the author wrote them. */
export interface PlacedNode {
  readonly node: LayoutNode
  readonly index: number
}

/**
 * The nodes with anything to show, each keeping its place in the arrangement as it was written, since a builder finds a node by that (0137). The arrangement holds
 * the fields of every page, and drawn whole it put questions on the screen that Next does not check.
 */
export function useShownNodes(): (nodes: readonly LayoutNode[]) => PlacedNode[] {
  const shows = inject(SHOWS, undefined)
  return (nodes) => nodes.flatMap((node, index) => (shows === undefined || layoutNodeShows(node, shows) ? [{ node, index }] : []))
}
