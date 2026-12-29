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
 * Put a person who turned the page with Enter in a box into the first box of the new one, since theirs has gone with its page. A page with
 * nothing to fill in has the button that goes on.
 */
export function focusPage(form: HTMLFormElement): Promise<void> {
  return focusControl(
    form.querySelector<HTMLElement>('[data-formancy-field-path] :is(input, select, textarea, button):not(:disabled)') ??
      form.querySelector<HTMLElement>('[type="submit"]'),
  )
}
