import type { FocusEvent } from 'react'

/**
 * Whether somebody has left this box, and left it empty (0288).
 *
 * A browser blurs the focused box when its window loses the focus too, and gives it back when the
 * window has it again. That is somebody fetching the words they are about to paste, not somebody
 * done with the box, and the box is still the document's active element, which tells the two apart.
 */
export function leftEmpty({ currentTarget: box }: FocusEvent<HTMLInputElement>): boolean {
  return box.value === '' && box.ownerDocument.activeElement !== box
}
