import { DestroyRef, Directive, ElementRef, afterNextRender, inject, output } from '@angular/core'

/**
 * A button that sends the form, goes on, or opens the check: the one that Enter in a box presses, where the host has put the form in a
 * `<form>` ([0325](../../../docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). The browser presses the
 * first submit button of a form for that, and then sends the form itself, which would leave the page, so that is stopped.
 *
 * A key that is held down is pressed again and again, and each time counts for the browser: the same answers were sent three times. The
 * press on the button does not say that it was one of those, so the key is stopped before it.
 */
@Directive({
  selector: 'button[formancyEnter]',
  host: { type: 'submit', '(click)': 'press($event)' },
})
export class FormancyEnterButton {
  /** With the form of the box Enter was pressed in, and nothing where the button itself was pressed. */
  readonly formancyEnter = output<HTMLFormElement | null>()

  private readonly button = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement

  constructor() {
    const gone = inject(DestroyRef)
    // Once it is in the page: before that it belongs to no form.
    afterNextRender(() => {
      const form = this.button.form
      const once = (event: KeyboardEvent): void => {
        if (event.key === 'Enter' && event.repeat && (event.target as Element).matches('input, [type="submit"]')) event.preventDefault()
      }
      form?.addEventListener('keydown', once)
      gone.onDestroy(() => form?.removeEventListener('keydown', once))
    })
  }

  protected press(event: Event): void {
    event.preventDefault()
    const { form, ownerDocument } = this.button
    const at = ownerDocument.activeElement
    this.formancyEnter.emit(at !== this.button && form !== null && form.contains(at) ? form : null)
  }
}
