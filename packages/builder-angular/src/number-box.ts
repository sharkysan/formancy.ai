import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core'
import { numberOffered, numberTyped } from '@formancy/builder-core'
import type { BuilderText } from '@formancy/builder-core'
import { decimalKeypad } from '@formancy/spec'
import { takeHostOutOfLayout } from './host.js'
import { BuilderTextPipe } from './text.pipe.js'

interface Typed {
  readonly text: string
  /** What the document held as the typing began. */
  readonly held: number | undefined
  readonly offered: number | undefined
}

/**
 * A box for a number the document holds: a bound, the width of a column (0326).
 *
 * It keeps the text as it is typed, since the document refuses states a person passes through: "0" on the way to "0,5" is a width nobody
 * may have. A number is offered at once and an emptied box takes the number away. Text that is neither puts back what the document held,
 * and a sentence says so as it is typed: one that came as the box is left would move the button that is being pressed. Left, the box shows
 * what the document holds, and so a number that was refused is not taken for one that is in it.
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
  /** What the number is about, where one box is handed on to another: what is typed is not the next one's. */
  readonly about = input('')
  readonly changed = output<number | undefined>()

  /**
   * The text, while it is another than the document's number. A refused number leaves the document as it was, so nothing changes here and
   * the text stays; the echo of what was offered leaves it alone too; and any other number is a change from elsewhere, an undo, and is
   * shown over it, as another column is.
   */
  private readonly typed = linkedSignal<{ value: number | undefined; about: string }, Typed | undefined>({
    source: () => ({ value: this.value(), about: this.about() }),
    computation: ({ value, about }, previous) =>
      previous?.value !== undefined && previous.source.about === about && previous.value.offered === value ? previous.value : undefined,
  })

  protected readonly draft = computed(() => {
    const value = this.value()
    return this.typed()?.text ?? (value === undefined ? '' : String(value))
  })
  protected readonly wrong = computed(() => numberTyped(this.draft()) === undefined)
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
    const typed = this.typed()
    const held = typed === undefined ? this.value() : typed.held
    const offered = numberOffered(text, held)
    this.typed.set({ text, held, offered })
    if (offered !== this.value()) this.changed.emit(offered)
  }

  protected leave(): void {
    if (!this.wrong()) this.typed.set(undefined)
  }
}
