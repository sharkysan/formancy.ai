import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core'
import { numberTyped } from '@formancy/builder-core'
import type { BuilderText } from '@formancy/builder-core'
import { decimalKeypad } from '@formancy/spec'
import { takeHostOutOfLayout } from './host.js'
import { BuilderTextPipe } from './text.pipe.js'

interface Typed {
  readonly text: string
  readonly pushed: number | undefined
}

/**
 * A box for a number the document holds: a bound, the width of a column (0326).
 *
 * It keeps the text as it is typed, since the document refuses states a person passes through: "0" on the way to "0,5" is a width nobody
 * may have. A number is offered at once and an emptied box takes the number away. Text that is neither changes nothing, and once somebody
 * has left the box it says so; what was read stands in it then as the document writes it.
 */
@Component({
  selector: 'formancy-builder-number-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuilderTextPipe],
  template: `
    <input
      type="text"
      [attr.id]="boxId()"
      [attr.inputmode]="keypad()"
      [attr.aria-describedby]="described()"
      [attr.aria-invalid]="wrong() ? 'true' : null"
      [value]="draft()"
      (input)="type($event)"
      (blur)="leave()"
    />
    @if (wrong()) {
      <p [attr.id]="problemId()" data-formancy-part="property-problem">{{ 'property.notANumber' | builderText: text() }}</p>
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
  readonly changed = output<number | undefined>()

  /**
   * The text typed, and the number offered for it. A refused number leaves the document as it was, so nothing changes here and the text
   * stays; its echo keeps it too; and any other number is a change from elsewhere, an undo or another column, and is shown over it.
   */
  private readonly typed = linkedSignal<number | undefined, Typed | undefined>({
    source: this.value,
    computation: (value, previous) => (previous?.value !== undefined && previous.value.pushed === value ? previous.value : undefined),
  })
  private readonly left = signal(false)

  protected readonly draft = computed(() => {
    const value = this.value()
    return this.typed()?.text ?? (value === undefined ? '' : String(value))
  })
  protected readonly wrong = computed(() => this.left() && numberTyped(this.draft()) === undefined)
  protected readonly problemId = computed(() => `${this.boxId()}-problem`)
  protected readonly described = computed(() => {
    const names = [this.describedBy(), this.wrong() ? this.problemId() : null].filter((name) => name !== null)
    return names.length === 0 ? null : names.join(' ')
  })
  protected readonly keypad = computed(() => {
    const min = this.minimum()
    return min !== undefined && decimalKeypad({ min }) ? 'decimal' : null
  })

  constructor() {
    takeHostOutOfLayout()
  }

  protected type(event: Event): void {
    const text = (event.target as HTMLInputElement).value
    const number = numberTyped(text)
    this.left.set(false)
    // No number leaves the document with what it has.
    this.typed.set({ text, pushed: number === undefined ? this.value() : (number ?? undefined) })
    if (number !== undefined) this.changed.emit(number ?? undefined)
  }

  protected leave(): void {
    const number = numberTyped(this.draft())
    this.typed.update((typed) => (typed === undefined || typeof number !== 'number' ? typed : { ...typed, text: String(number) }))
    this.left.set(true)
  }
}
