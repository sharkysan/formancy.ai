/** Reveal enclosing tabs before focusing: hidden controls cannot emit focusin. */
export function focusControl(control: HTMLElement | null): void {
  if (control === null) return
  control.dispatchEvent(new Event('formancy-reveal', { bubbles: true }))
  control.focus()
  // The id may name a component's host rather than its control: a design system's
  // checkbox puts the engine's id on its host and the input inside, and focusing a host
  // that cannot take focus does nothing at all (0132). Or a group's, drawn with a sentence
  // where its controls would be, which takes the focus instead (0221). The same in both renderers.
  if (document.activeElement !== control) {
    control.querySelector<HTMLElement>('input, select, textarea, button, [data-formancy-part$="-unavailable"]')?.focus()
  }
}

/**
 * Put a person who turned the page with Enter in a box into the first box of the new one, since theirs has gone with its page. A page with
 * nothing to fill in has the button that goes on.
 */
export function focusPage(form: HTMLFormElement): void {
  focusControl(
    form.querySelector<HTMLElement>('[data-formancy-field-path] :is(input, select, textarea, button):not(:disabled)') ??
      form.querySelector<HTMLElement>('[type="submit"]'),
  )
}
