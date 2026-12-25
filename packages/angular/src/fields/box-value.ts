import { Directive, ElementRef, effect, inject, input } from '@angular/core'
import { boxSays } from '@formancy/spec'

/**
 * The answer in a box of the browser's own — a number, a date, a time — in place of `[value]`.
 *
 * `[value]` writes the box whenever the answer is another, and every keystroke makes it another. So the box was written
 * with what the engine had made of half an answer, before the next key: the minus of "-0.5" was gone, and a date with its
 * month taken out was emptied. This leaves a box alone that already says the answer, which React does by itself.
 */
@Directive({ selector: 'input[formancyBoxValue]' })
export class FormancyBoxValue {
  readonly formancyBoxValue = input.required<string>()

  constructor() {
    const box = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement
    effect(() => {
      const answer = this.formancyBoxValue()
      if (!boxSays(box.value, answer)) box.value = answer
    })
  }
}
