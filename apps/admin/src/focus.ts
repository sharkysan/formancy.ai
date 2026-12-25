/**
 * Puts the focus on what is drawn in place of what was pressed: as the `ref` of an element it runs once, as that
 * comes. A button that takes itself away leaves whoever works with the keyboard at the start of the page.
 */
export function focusOnArrival(element: HTMLElement | null): void {
  element?.focus()
}
