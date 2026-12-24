import { Directive, ElementRef, afterNextRender, inject } from '@angular/core'
import { focusedNear } from './tree-focus.js'

/**
 * A question a command asks before it acts: what to add, where to put it, what to call it.
 *
 * It takes the focus when it opens, so Tab goes to the first answer and Escape is heard, whether a
 * key in the tree opened it or a button after it
 * ([0289](../../../docs/decisions/0289-every-command-of-a-tree-has-a-button.md)). The dialog itself
 * and not its first answer, which Enter would then choose before anybody had read the question.
 */
@Directive({ selector: '[formancyCommandDialog]', host: { role: 'dialog', tabindex: '-1' } })
export class FormancyCommandDialog {
  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    afterNextRender(() => {
      // A box in it that took the focus as it was drawn keeps it.
      if (!element.contains(focusedNear(element))) element.focus()
    })
  }
}
