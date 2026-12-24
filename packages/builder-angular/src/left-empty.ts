/**
 * Whether somebody has left this box, and left it empty (0288).
 *
 * A browser blurs the focused box when its window loses the focus too, and gives it back when the
 * window has it again. That is somebody fetching the words they are about to paste, not somebody
 * done with the box, and the box is still the document's active element, which tells the two apart.
 * Nor is a box left that is taken away while it has the focus, which blurs it as well.
 */
export function leftEmpty(event: Event): boolean {
  const box = event.target as HTMLInputElement
  return box.value === '' && box.isConnected && box.ownerDocument.activeElement !== box
}
