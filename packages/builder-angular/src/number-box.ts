import { ChangeDetectionStrategy, Component, afterRenderEffect, computed, effect, input, output, signal, viewChild } from '@angular/core'
import type { ElementRef } from '@angular/core'
import { numberOffered, numberProblem } from '@formancy/builder-core'
import type { BuilderText } from '@formancy/builder-core'
import { decimalKeypad } from '@formancy/spec'
import { takeHostOutOfLayout } from './host.js'
import { BuilderTextPipe } from './text.pipe.js'

/** What stands in a box while it is another text than the document's number. */
interface Typed {
  readonly text: string
  /** What the document held as the typing began. */
  readonly held: number | undefined
  /** What was offered to the document for the text. */
  readonly offered: number | undefined
  /** What the document can hold where it refused that: what it held, and every number offered on the way. */
  readonly passed: readonly (number | undefined)[]
  readonly isRefused: boolean
}

/**
 * A box for a number the document holds: a bound, the width of a column (0326).
 *
 * It keeps the text as it is typed, since the document refuses states a person passes through: "0" on the way to "0,5" is a width nobody
 * may have. A number is offered at once and an emptied box takes the number away. Text that is no number, and a number the document
 * refuses, put back what the document held as the typing began, and a sentence says so while it is typed: one that came as the box is left
 * would move the button that is being pressed. Such a text stays in the box with its sentence; any other gives way, once the box is left,
 * to the number as the document writes it.
 */
@Component({
  selector: 'formancy-builder-number-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuilderTextPipe],
  template: `
    <input
      #box
      type="text"
      [attr.id]="boxId()"
      [attr.inputmode]="keypad()"
      [attr.aria-describedby]="described()"
      [attr.aria-invalid]="problem() === undefined ? null : 'true'"
      [value]="draft()"
      (input)="type($event)"
      (blur)="leave()"
    />
    @if (problem(); as id) {
      <p [attr.id]="problemId()" data-formancy-part="property-problem">{{ id | builderText: text() }}</p>
    }
  `,
})
export class FormancyNumberBox {
  readonly boxId = input.required<string>()
  readonly value = input<number | undefined>(undefined)
  /** The least it may be, which decides the keypad a phone offers. */
  readonly minimum = input<number | undefined>(undefined)
  readonly describedBy = input<string | null>(null)
  readonly text = input.required<BuilderText>()
  /** What the number is about, where one box is handed on to another: what is typed is not the next one's. */
  readonly about = input('')
  readonly changed = output<number | undefined>()

  private readonly typed = signal<Typed | undefined>(undefined)
  /** The box was left, and gives way to the document's number once that is known to be the one typed. */
  private readonly isLeft = signal(false)

  protected readonly draft = computed(() => {
    const value = this.value()
    return this.typed()?.text ?? (value === undefined ? '' : String(value))
  })
  protected readonly problem = computed(() => numberProblem(this.draft(), this.typed()?.isRefused === true))
  protected readonly problemId = computed(() => `${this.boxId()}-problem`)
  protected readonly described = computed(() => {
    const names = [this.describedBy(), this.problem() === undefined ? null : this.problemId()].filter((name) => name !== null)
    return names.length === 0 ? null : names.join(' ')
  })
  protected readonly keypad = computed(() => {
    const min = this.minimum()
    return min !== undefined && decimalKeypad({ min }) ? 'decimal' : null
  })

  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box')

  constructor() {
    takeHostOutOfLayout()
    // A text that came and went between two draws changes nothing that the binding looks at, and would stay in the box.
    afterRenderEffect({
      write: () => {
        this.typed()
        const box = this.box().nativeElement
        const draft = this.draft()
        if (box.value !== draft) box.value = draft
      },
    })
    let drawn: { readonly value?: number | undefined; readonly about?: string; readonly typed?: Typed | undefined } = {}
    // Once the document's number has arrived for the text: keys may come before anything is drawn, and the input is stale until then.
    effect(() => {
      const [now, value, about, isLeft] = [this.typed(), this.value(), this.about(), this.isLeft()]
      const before = drawn
      drawn = { value, about, typed: now }
      if (now === undefined) return
      const isTyped = now !== before.typed
      // What is typed for one column is not the next one's.
      if (about !== before.about) return this.typed.set(undefined)
      if (now.offered === value) {
        // Taken: it gives way to the document's number once the box is left. Text that was not stays, with its sentence.
        if (isLeft && numberProblem(now.text, now.isRefused) === undefined) this.typed.set(undefined)
        return
      }
      // A number that is none of ours is a change from elsewhere, and so is any where nothing new was typed, an undo: it is shown over the text.
      if (!isTyped || !now.passed.includes(value)) {
        if (isTyped || value !== before.value) this.typed.set(undefined)
        return
      }
      const back: Typed = { ...now, offered: now.held, isRefused: true }
      drawn = { value, about, typed: back }
      this.typed.set(back)
      if (now.held !== value) this.changed.emit(now.held)
    })
  }

  protected type(event: Event): void {
    const text = (event.target as HTMLInputElement).value
    const before = this.typed() ?? { held: this.value(), offered: this.value(), passed: [] }
    const offered = numberOffered(text, before.held)
    this.typed.set({ text, held: before.held, offered, passed: [...before.passed, before.offered], isRefused: false })
    this.isLeft.set(false)
    if (offered !== before.offered) this.changed.emit(offered)
  }

  protected leave(): void {
    this.isLeft.set(true)
  }
}
