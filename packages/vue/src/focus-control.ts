import { nextTick } from 'vue'

/**
 * Put a person in a control: past the tab a layout hides it behind, and into a group's first option, since a fieldset takes no
 * focus. The tab hears that something in it is wanted and opens itself, which is drawn a moment later, and what is hidden
 * takes no focus. So this waits for that.
 */
export async function focusControl(control: HTMLElement | null): Promise<void> {
  if (control === null) return
  control.dispatchEvent(new Event('formancy-reveal', { bubbles: true }))
  await nextTick()
  control.focus()
  // The id may name a component's host rather than its control: a design system's checkbox puts the engine's id on its host and
  // the input inside, and focusing a host that cannot take focus does nothing at all (0132). Or a group's, drawn with a
  // sentence where its controls would be, which takes the focus instead (0221). The same in every renderer.
  if (document.activeElement !== control) {
    control.querySelector<HTMLElement>('input, select, textarea, button, [data-formancy-part$="-unavailable"]')?.focus()
  }
}

/**
 * Put a person who turned the page with Enter in a box into the first question of the new one, since theirs has gone with its page: into
 * its box, and on the answer a group of radios has. **Never on a button**, "Remove" or "Bold", which the next Enter would press. A question
 * that is all buttons, a ranking or an empty list, takes the focus itself, or it would be passed over without a word. A page with no
 * question has the button that goes on.
 *
 * Between the steps and the buttons of this form, since one `<form>` may hold two of ours.
 */
export function focusPage(steps: Element, buttons: Element): Promise<void> {
  const isOnPage = (element: Element): boolean =>
    (steps.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
    (buttons.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING) !== 0
  const first = [
    ...(buttons.parentElement?.querySelectorAll('[data-formancy-field-path] :is(input, select, textarea, button, [contenteditable="true"]):not(:disabled)') ??
      []),
  ].find(isOnPage)
  const question = first?.closest<HTMLElement>('[data-formancy-field-path]')
  if (question === null || question === undefined) return focusControl(buttons.querySelector<HTMLElement>('[type="submit"]'))
  const box =
    question.querySelector<HTMLElement>('input[type="radio"]:checked:not(:disabled)') ??
    question.querySelector<HTMLElement>(':is(input, select, textarea, [contenteditable="true"]):not(:disabled)')
  if (box === null) question.tabIndex = -1
  return focusControl(box ?? question)
}
