/**
 * Run `act` if somebody has left this box, and left it empty (0288).
 *
 * A browser blurs the focused box when its window loses the focus too, and gives it back when the
 * window has it again. That is somebody fetching the words they are about to paste, not somebody
 * done with the box, and the box is still the active element of what it stands in, which tells the
 * two apart.
 *
 * Nor is a box left that is taken away while it has the focus, as when the host shows another
 * field. Chromium blurs it before it takes it out, while everything about it still says that it was
 * left, so this asks once the event is over: a box that is gone by then was not.
 */
export function onceLeftEmpty(event: Event, act: () => void): void {
  const box = event.target as HTMLInputElement
  queueMicrotask(() => {
    if (box.value === '' && box.isConnected && (box.getRootNode() as Document | ShadowRoot).activeElement !== box) act()
  })
}
