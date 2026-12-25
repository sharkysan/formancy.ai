import { ChangeDetectionStrategy, Component, afterRenderEffect, computed, signal, viewChild } from '@angular/core'
import type { ElementRef } from '@angular/core'
import { decimalKeypad, formatNumberForDisplay, parseNumberEntry, plainSelection, showsNumberDisplay } from '@formancy/spec'
import { injectFormText } from '../text.js'
import { FormancyBoxValue } from './box-value.js'
import { FieldComponentBase, FormancyFieldShell } from './field-shell.js'

/**
 * The `number` field and its two scale widgets.
 *
 * Its own file, matching `packages/react/src/fields/scale-fields.tsx` — the two
 * renderers keep the same seams on purpose, so a reader looking for the rating
 * finds the same filename in either. It left `text-fields.ts` for the ordinary
 * reason: a scale and a text box change for different reasons.
 *
 * **Both are widgets and neither changes the answer**
 * ([0104](../../../docs/decisions/0104-spec-4-opens-with-a-widget-not-a-type.md)),
 * so one component branches in its template rather than three fighting over one
 * registry entry — the shape `selectboxes` uses for its tag picker.
 *
 * The two things a scale control gets wrong, and what is done about each:
 *
 * **The keyboard.** Stars drawn as a row of buttons are a row of tab stops that
 * a screen reader announces as unrelated controls, with no sense that they form
 * a scale or that one is chosen. A rating is a **radio group**: one tab stop,
 * arrow keys along the scale. And the group is named with `aria-labelledby`,
 * because a `label[for]` names a form control and a `role="radiogroup"` is not
 * one — in React the group rendered with no accessible name at all until that
 * was fixed.
 *
 * **The bounds.** A scale needs both ends and the format cannot require them:
 * `min` and `max` are optional on every number field, and making them
 * conditional on a widget would mean a document that stops validating when
 * somebody changes presentation. So a field without them falls back to the
 * ordinary number input rather than inventing 1–5 or 0–100.
 *
 * **The box**, without a widget, is the browser's number input, unless the field says how its
 * number is shown — `grouping` or `decimals` (spec 7,
 * [0254](../../../docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
 * A number input cannot show `1'234.50`, so it is a text box then, a branch of its own in the
 * template, since its type, keypad and focus all differ.
 */
@Component({
  selector: 'formancy-number-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyBoxValue, FormancyFieldShell],
  template: `
    <formancy-field-shell [field]="field" [label]="context.label" [path]="context.path">
      @if (scale() !== undefined && widget() === 'rating') {
        <!-- The group carries the field's wiring and the radios carry the name
             that binds them. An "aria-describedby" repeated eleven times is the
             error text read eleven times. Never "aria-busy": a group that is
             may not be read out until it is not. -->
        <div
          role="radiogroup"
          [id]="control().id"
          [attr.aria-labelledby]="labelId()"
          [attr.aria-invalid]="control()['aria-invalid']"
          [attr.aria-required]="control()['aria-required']"
          [attr.aria-describedby]="control()['aria-describedby']"
          data-formancy-part="rating"
        >
          @for (value of steps(); track value) {
            <label data-formancy-part="rating-step" [attr.data-chosen]="value === chosen() ? 'true' : null">
              <input
                type="radio"
                [attr.name]="control().id"
                [value]="value"
                [checked]="value === chosen()"
                [disabled]="control().disabled === true"
                (change)="field.setValue(value)"
                (blur)="field.touch()"
              />
              <!-- The number is the accessible name. A star with no name reads
                   as "radio button, blank". -->
              <span data-formancy-part="rating-label">{{ value }}</span>
            </label>
          }
        </div>
      } @else if (scale() !== undefined && widget() === 'slider') {
        <div data-formancy-part="slider">
          <input
            type="range"
            [id]="control().id"
            [attr.name]="control().name"
            [attr.aria-invalid]="control()['aria-invalid']"
            [attr.aria-busy]="control()['aria-busy']"
            [attr.aria-required]="control()['aria-required']"
            [attr.aria-describedby]="control()['aria-describedby']"
            [disabled]="control().disabled === true"
            [min]="scale()!.min"
            [max]="scale()!.max"
            [step]="scale()!.step"
            [value]="shown()"
            (input)="onRange($event)"
            (blur)="field.touch()"
          />
          <!-- A span, not an "output". An "output" carries an implicit
               role="status", which makes it a live region -- so every step of a
               drag would be announced on top of the value the range input
               announces itself. That is the double-announcement bug, and the
               playground's own accessible-name guard is what found it. The
               slider announces its own value; this is decoration, so it is
               hidden from the tree entirely. -->
          <span data-formancy-part="slider-value" aria-hidden="true">{{ shown() }}</span>
        </div>
      } @else if (shownAs()) {
        <input
          #entry
          type="text"
          [attr.inputmode]="keypad()"
          [id]="control().id"
          [attr.name]="control().name"
          [attr.autocomplete]="field.snapshot().def.autocomplete ?? null"
          [attr.placeholder]="authoredPlaceholder()"
          [attr.aria-invalid]="control()['aria-invalid']"
          [attr.aria-busy]="control()['aria-busy']"
          [attr.aria-required]="control()['aria-required']"
          [attr.aria-describedby]="control()['aria-describedby']"
          [disabled]="control().disabled === true"
          [readOnly]="field.snapshot().readOnly"
          [value]="shownText()"
          (mousedown)="onEntryPress($event)"
          (focus)="onEntryFocus($event)"
          (mouseup)="onEntryRelease($event)"
          (input)="onEntry($event)"
          (blur)="onEntryBlur()"
        />
      } @else {
        <input
          type="number"
          [id]="control().id"
          [attr.name]="control().name"
          [attr.autocomplete]="field.snapshot().def.autocomplete ?? null"
          [attr.placeholder]="authoredPlaceholder()"
          [attr.aria-invalid]="control()['aria-invalid']"
          [attr.aria-busy]="control()['aria-busy']"
          [attr.aria-required]="control()['aria-required']"
          [attr.aria-describedby]="control()['aria-describedby']"
          [disabled]="control().disabled === true"
          [readOnly]="field.snapshot().readOnly"
          [formancyBoxValue]="text()"
          (input)="onInput($event)"
          (blur)="field.touch()"
        />
      }
    </formancy-field-shell>
  `,
})
export class FormancyNumberField extends FieldComponentBase {
  protected readonly widget = computed(() => this.field.snapshot().def.widget)
  protected readonly labelId = computed(() => this.field.snapshot().ids.label)

  /**
   * Both ends and a step, or nothing.
   *
   * The step defaults to one because that is what `<input type="range">` steps
   * by with no attribute: leaving it out and writing it are the same control.
   * The opposite reading — that a missing step means continuous — is what a
   * reader assumes and is wrong.
   */
  protected readonly scale = computed<{ min: number; max: number; step: number } | undefined>(() => {
    const def = this.field.snapshot().def
    if (def.min === undefined || def.max === undefined || def.max <= def.min) return undefined
    return { min: def.min, max: def.max, step: def.step !== undefined && def.step > 0 ? def.step : 1 }
  })

  /** Every value on the scale, both ends included. */
  protected readonly steps = computed<number[]>(() => {
    const scale = this.scale()
    if (scale === undefined) return []
    const out: number[] = []
    // A half-step of slack, because the ends are inclusive — 0 to 10 is eleven
    // options, and a scale that started at 1 would drop the answer somebody
    // meant. The slack is for the same binary-fraction reason the engine's step
    // check has a tolerance.
    for (let value = scale.min; value <= scale.max + scale.step / 2; value += scale.step) {
      out.push(Math.round(value / scale.step) * scale.step)
    }
    return out
  })

  protected readonly chosen = computed<number | undefined>(() => {
    const value = this.field.snapshot().value
    return typeof value === 'number' ? value : undefined
  })

  /**
   * Where the thumb sits when there is no answer.
   *
   * A range input with no value sits at the midpoint — the browser's own
   * behaviour — so the thumb's position is a claim about an answer that does not
   * exist. The engine is told nothing, so `required` still bites; the read-out
   * shows where the thumb is rather than pretending it is the answer.
   */
  protected readonly shown = computed(() => {
    const chosen = this.chosen()
    if (chosen !== undefined) return chosen
    const scale = this.scale()
    return scale === undefined ? 0 : scale.min + (scale.max - scale.min) / 2
  })

  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'number' ? String(value) : ''
  })

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value
    this.field.setValue(raw === '' ? null : Number(raw))
  }

  private readonly separators = injectFormText().separators

  /** Whether the field says how its number is shown, and so is a text box (0254). */
  protected readonly shownAs = computed(() => showsNumberDisplay(this.field.snapshot().def))

  /**
   * The decimal keypad only where `min` rules a negative out: it is reported (MDN) to have no
   * minus key on iOS, and the full keyboard has one.
   */
  protected readonly keypad = computed(() => (decimalKeypad(this.field.snapshot().def) ? 'decimal' : null))

  /**
   * What the box holds while it has focus — the text typed, the answer that text wrote, and, the
   * render it begins, where the selection the browser placed in the text shown goes in it — and
   * null while it has none. The text is the box's own because the number cannot say it: `1.`
   * stores as 1 and `-0` as zero, so a box rewritten from the answer would eat the point of 1.05
   * and the minus of -0.5, and `1'234` written back as 1234 would leave nowhere to type the next
   * group.
   */
  protected readonly draft = signal<{ readonly text: string; readonly wrote: unknown; readonly selection?: readonly [number, number] } | null>(null)

  private readonly entry = viewChild<ElementRef<HTMLInputElement>>('entry')

  /**
   * A press on the box before it has focus: the caret it places is the browser's to set once the
   * press is down, so the draft begins when it ends, from where the caret was put.
   */
  private pressed = false

  constructor() {
    super()
    // Taking focus rewrites the text, which moves the browser's selection to its end: a keyboard's
    // select-all would be lost, and a digit typed to replace the answer appended to it. Once the
    // plain text is drawn, the selection goes back between the same digits (0254).
    afterRenderEffect({
      write: () => {
        const selection = this.draft()?.selection
        if (selection !== undefined) this.entry()?.nativeElement.setSelectionRange(...selection)
      },
    })
  }

  /** The answer without grouping or padding, as it is edited; a text that is no number, as typed. */
  protected readonly plainText = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'number' ? formatNumberForDisplay(value, {}, this.separators) : typeof value === 'string' ? value : ''
  })

  /**
   * Blurred, the answer as the field shows it; focused, the draft while the answer is the one it
   * wrote, and the plain answer once something else — a rule, a reset, the host — wrote over it.
   * A computed value is rounded to its places, focused too: its box shows what its words say.
   * Computed, not read-only: a person's answer in a form opened read-only keeps every digit.
   */
  protected readonly shownText = computed(() => {
    const snapshot = this.field.snapshot()
    const value = snapshot.value ?? null
    const draft = this.draft()
    if (draft !== null && !snapshot.readOnly) return draft.wrote === value ? draft.text : this.plainText()
    return typeof value === 'number' ? formatNumberForDisplay(value, snapshot.def, this.separators, snapshot.computed) : this.plainText()
  })

  protected onEntryPress(event: Event): void {
    const input = event.target as HTMLInputElement
    this.pressed = input !== input.ownerDocument.activeElement
  }

  /** A keyboard's focus begins the draft from the selection it made, all of the text. */
  protected onEntryFocus(event: Event): void {
    if (!this.pressed) this.begin(event.target as HTMLInputElement)
  }

  /** A press begins it once it ends, from the caret or the selection it placed. */
  protected onEntryRelease(event: Event): void {
    if (!this.pressed) return
    this.pressed = false
    const input = event.target as HTMLInputElement
    if (input === input.ownerDocument.activeElement) this.begin(input)
  }

  private begin(input: HTMLInputElement): void {
    if (this.field.snapshot().readOnly) return
    const plain = this.plainText()
    const selection = plainSelection(input.value, plain, [input.selectionStart ?? 0, input.selectionEnd ?? 0], this.separators)
    this.draft.set({ text: plain, wrote: this.field.snapshot().value ?? null, selection })
  }

  /** Shaped as the field shows it once the person leaves, and touched; nothing is written. */
  protected onEntryBlur(): void {
    this.pressed = false
    this.draft.set(null)
    this.field.touch()
  }

  /**
   * A number in the form's separators is stored as the number; an emptied box, or a sign or a
   * decimal separator alone, as no answer; and anything else as typed, for the engine to report
   * as no number rather than for the box to guess at: `12,5` where the decimal separator is `.`
   * is neither 125 nor 12.5.
   */
  protected onEntry(event: Event): void {
    const text = (event.target as HTMLInputElement).value
    const answer = parseNumberEntry(text, this.field.snapshot().def, this.separators)
    const wrote = answer === undefined ? text : answer
    this.draft.set({ text, wrote })
    this.field.setValue(wrote)
  }

  protected onRange(event: Event): void {
    this.field.setValue((event.target as HTMLInputElement).valueAsNumber)
  }
}
