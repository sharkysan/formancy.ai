import { DestroyRef, Directive, ElementRef, afterNextRender, inject, output } from '@angular/core'

/**
 * A button that sends the form, goes on, or opens the check: the one that Enter in a box presses, where the host has put the form in a
 * `<form>` ([0325](../../../docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). The browser presses the
 * first submit button of a form for that, and then sends the form itself, which would leave the page, so that is stopped.
 *
 * A key that is held down is pressed again and again, and each time counts for the browser: the same answers were sent three times. The
 * press on the button does not say that it was one of those, so the key is stopped before it. And before whatever has the focus by then:
 * a page it turned puts the person in another question, where it would write empty lines.
 */
@Directive({
  selector: 'button[formancyEnter]',
  host: { type: 'submit', '(click)': 'press($event)' },
})
export class FormancyEnterButton {
  /** Whether it was Enter in a box, and not a press on the button itself. */
  readonly formancyEnter = output<boolean>()

  private readonly button = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement

  constructor() {
    const gone = inject(DestroyRef)
    // Once it is in the page: before that it belongs to no form.
    afterNextRender(() => {
      const form = this.button.form
      // Where the key went down. Only a text of several lines, or a button of a list, has a use for it again.
      let at: EventTarget | null = null
      const once = (event: KeyboardEvent): void => {
        if (event.key !== 'Enter') return
        if (!event.repeat) at = event.target
        else if (event.target !== at || (event.target as Element).matches('input, [type="submit"]')) event.preventDefault()
      }
      form?.addEventListener('keydown', once)
      gone.onDestroy(() => form?.removeEventListener('keydown', once))
    })
  }

  protected press(event: Event): void {
    event.preventDefault()
    const { form, ownerDocument } = this.button
    const at = ownerDocument.activeElement
    this.formancyEnter.emit(at !== this.button && form?.contains(at) === true)
  }
}
