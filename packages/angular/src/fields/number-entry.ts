import { Directive, ElementRef, afterRenderEffect, computed, inject, input, signal } from '@angular/core'
import { decimalKeypad, formatNumberForDisplay, parseNumberEntry, plainSelection } from '@formancy/spec'
import type { FieldBinding } from '../field.js'
import { injectFormText } from '../text.js'

/**
 * What the box holds while it has focus: the text typed, the answer that text wrote, and, the render it begins, where the
 * selection the browser placed in the text shown goes in it. The text is the box's own because the number cannot say it: `1.`
 * stores as 1 and `-0` as zero, so a box rewritten from the answer would eat the point of 1.05 and the minus of -0.5, and
 * `1'234` written back as 1234 would leave nowhere to type the next group.
 */
interface Draft {
  readonly text: string
  readonly wrote: unknown
  readonly selection?: readonly [number, number]
}

/**
 * A text box that is a number field's: what it shows, what is typed in it, and the answer that makes
 * ([0254](../../../../docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md),
 * [0325](../../../../docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)).
 *
 * A directive, since two boxes are one: the default control's and the one Material draws in its form field. The template binds
 * `[value]` to what it shows, after giving it the field: Material's input has a `value` of its own, which moves the label out of
 * the way of a number, and hears of none that is written past it.
 */
@Directive({
  selector: 'input[formancyNumberEntry]',
  exportAs: 'formancyNumberEntry',
  host: {
    '[attr.inputmode]': 'keypad()',
    '(mousedown)': 'press()',
    '(focus)': 'arrive()',
    '(mouseup)': 'release()',
    '(input)': 'type()',
    '(blur)': 'leave()',
  },
})
export class FormancyNumberEntry {
  readonly formancyNumberEntry = input.required<FieldBinding>()

  private readonly box = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement
  private readonly separators = injectFormText().separators
  private readonly snapshot = computed(() => this.formancyNumberEntry().snapshot())
  private readonly draft = signal<Draft | null>(null)

  /**
   * The decimal keypad only where `min` rules a negative out: it is reported (MDN) to have no
   * minus key on iOS, and the full keyboard has one.
   */
  protected readonly keypad = computed(() => (decimalKeypad(this.snapshot().def) ? 'decimal' : null))

  /** The answer without grouping or padding, as it is edited; a text that is no number, as typed. */
  private readonly plain = computed(() => {
    const value = this.snapshot().value
    return typeof value === 'number' ? formatNumberForDisplay(value, {}, this.separators) : typeof value === 'string' ? value : ''
  })

  /**
   * Blurred, the answer as the field shows it; focused, the draft while the answer is the one it
   * wrote, and the plain answer once something else — a rule, a reset, the host — wrote over it.
   * A computed value is rounded to its places, focused too: its box shows what its words say.
   * Computed, not read-only: a person's answer in a form opened read-only keeps every digit.
   */
  readonly shown = computed(() => {
    const snapshot = this.snapshot()
    const value = snapshot.value ?? null
    const draft = this.draft()
    if (draft !== null && !snapshot.readOnly) return draft.wrote === value ? draft.text : this.plain()
    return typeof value === 'number' ? formatNumberForDisplay(value, snapshot.def, this.separators, snapshot.computed) : this.plain()
  })

  /**
   * A press on the box before it has focus: the caret it places is the browser's to set once the
   * press is down, so the draft begins when it ends, from where the caret was put.
   */
  private pressed = false

  constructor() {
    // A host that writes over what was typed, back to the answer drawn last, changes nothing that the binding looks at. So the box is looked
    // at once each text typed in it is drawn.
    afterRenderEffect({
      write: () => {
        this.draft()
        const shown = this.shown()
        if (this.box.value !== shown) this.box.value = shown
      },
    })
    // Taking focus rewrites the text, which moves the browser's selection to its end: a keyboard's
    // select-all would be lost, and a digit typed to replace the answer appended to it. Once the
    // plain text is drawn, the selection goes back between the same digits (0254).
    afterRenderEffect({
      write: () => {
        const selection = this.draft()?.selection
        if (selection !== undefined) this.box.setSelectionRange(...selection)
      },
    })
  }

  private hasFocus(): boolean {
    return this.box === this.box.ownerDocument.activeElement
  }

  protected press(): void {
    this.pressed = !this.hasFocus()
  }

  /** A keyboard's focus begins the draft from the selection it made, all of the text. */
  protected arrive(): void {
    if (!this.pressed) this.begin()
  }

  /** A press begins it once it ends, from the caret or the selection it placed. */
  protected release(): void {
    if (!this.pressed) return
    this.pressed = false
    if (this.hasFocus()) this.begin()
  }

  private begin(): void {
    if (this.snapshot().readOnly) return
    const plain = this.plain()
    const selection = plainSelection(this.box.value, plain, [this.box.selectionStart ?? 0, this.box.selectionEnd ?? 0], this.separators)
    this.draft.set({ text: plain, wrote: this.snapshot().value ?? null, selection })
  }

  /**
   * A number is stored as the number; an emptied box, or a sign or a decimal separator alone, as no
   * answer; and anything else as typed, for the engine to report as no number rather than for the
   * box to guess at.
   */
  protected type(): void {
    const text = this.box.value
    const answer = parseNumberEntry(text, this.snapshot().def, this.separators)
    const wrote = answer === undefined ? text : answer
    this.draft.set({ text, wrote })
    this.formancyNumberEntry().setValue(wrote)
  }

  /** Shaped as the field shows it once the person leaves, and touched; nothing is written. */
  protected leave(): void {
    this.pressed = false
    this.draft.set(null)
    this.formancyNumberEntry().touch()
  }
}
