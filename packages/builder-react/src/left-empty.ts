import type { FocusEvent } from 'react'

/**
 * Whether somebody has left this box, and left it empty (0288).
 *
 * A browser blurs the focused box when its window loses the focus too, and gives it back when the
 * window has it again. That is somebody fetching the words they are about to paste, not somebody
 * done with the box, and the box is still the active element of what it stands in, which tells the
 * two apart. A box taken away while it has the focus says nothing: React hands on no blur for it.
 */
export function leftEmpty({ currentTarget: box }: FocusEvent<HTMLInputElement>): boolean {
  return box.value === '' && (box.getRootNode() as Document | ShadowRoot).activeElement !== box
}
