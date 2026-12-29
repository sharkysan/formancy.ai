import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core'
import type { ElementRef } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { parsePath } from '@formancy/core'
import type { FieldDef, LayoutNode } from '@formancy/spec'
import { FormancyEnterButton } from './enter-button.js'
import { focusPage } from './focus-control.js'
import { injectSubmit } from './submit.js'
import { injectWizard } from './wizard.js'
import type { WizardBinding } from './wizard.js'
import { injectEngine } from './provide.js'
import { FormancyLayout } from './layout.js'
import { FORMANCY_FIELD_ADDITION } from './field-addition.js'
import type { FormancyFieldAddition } from './field-addition.js'
import { FORMANCY_FIELD_BESIDE } from './field-beside.js'
import type { FormancyFieldBeside } from './field-beside.js'
import { FormancyFieldSlot, FormancyRepeaterSection } from './slots.js'
import { FormancyTextPipe, injectFormText } from './text.js'
import { FormancyReview } from './review.js'
import { injectGoToField } from './go-to-field.js'
import type { ReviewedAnswer } from '@formancy/core/words'

export interface SubmitOutcome {
  ok: boolean
  errors: Record<string, string[]>
  /** The canonical value, present when accepted. */
  data?: unknown
}

/**
 * Renders the whole form from the engine: one slot per field, resolved through
 * the registry. Slots subscribe individually, so a keystroke re-renders one
 * field and a visibility flip mounts or unmounts exactly the fields it hit.
 * A paged schema renders a stepper, one page at a time, navigation, and the
 * submit control on the last page — a failed submit navigates to the first
 * page with a problem instead of leaving the user on a clean review page
 * staring at a rejection. A form opened read-only ends in neither a submit nor
 * a check-answers step: it has nothing to send (0258).
 */
@Component({
  selector: 'formancy-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The host's additions and what it puts beside a control, for the fields the registry creates
  // below; see field-addition.ts and field-beside.ts.
  providers: [
    { provide: FORMANCY_FIELD_ADDITION, useFactory: () => inject(FormancyForm).fieldAddition },
    { provide: FORMANCY_FIELD_BESIDE, useFactory: () => inject(FormancyForm).fieldBeside },
  ],
  imports: [FormancyEnterButton, FormancyFieldSlot, FormancyRepeaterSection, FormancyLayout, FormancyReview, FormancyTextPipe, NgTemplateOutlet],
  template: `
    <!-- What ends the form: sending it, or checking the answers first where it asks (0204);
         nothing, in a form opened read-only, which has nothing to send (0258). -->
    <ng-template #end>
      @if (!readOnly) {
        @if (review()) {
          <button data-formancy-part="check-answers" (formancyEnter)="check()">{{ 'review.open' | formancyText }}</button>
        } @else if (!hideSubmit()) {
          <button data-formancy-part="submit" (formancyEnter)="onSubmit()">{{ submitText() }}</button>
        }
      }
    </ng-template>
    @if (reviewing()) {
      <formancy-review (changed)="change($event)">
        @if (!hideSubmit()) {
          <button data-formancy-part="submit" (formancyEnter)="onSubmit()">{{ submitText() }}</button>
        }
      </formancy-review>
    } @else if (wizard; as w) {
      <nav #steps data-formancy-part="stepper" [attr.aria-label]="'form.progress' | formancyText">
        <ol>
          @for (page of w.livePages(); track page.key) {
            <li [attr.aria-current]="page.index === w.page() ? 'step' : null">{{ pageLabel(page) }}</li>
          }
        </ol>
      </nav>
      <!-- The current step's help text (0194), under the steps and above its questions. -->
      @if (pageDescription(); as said) {
        <p data-formancy-part="description">{{ said }}</p>
      }
      <!-- A paged form with a layout is the layout, a page at a time. This dropped the
           layout for any paged form while the React binding drew every page's fields on
           every step; both now ask the spec which nodes the page leaves empty (0137). -->
      @if (arrangement(); as nodes) {
        <formancy-layout [nodes]="nodes" [labels]="labels()" [page]="w.page()" />
      } @else {
        @for (wire of staticOnPage(); track wire) {
          <formancy-field [path]="wire" [fallbackLabel]="fallbackFor(wire)" />
        }
        @for (wire of repeatersOnPage(); track wire) {
          <formancy-repeater [wire]="wire" [labels]="labels()" />
        }
      }
      <div #buttons data-formancy-part="wizard-nav">
        @if (w.canGoBack()) {
          <button type="button" (click)="w.back()">{{ 'form.back' | formancyText }}</button>
        }
        @if (w.canGoNext()) {
          <button (formancyEnter)="onNext($event)">{{ 'form.next' | formancyText }}</button>
        } @else {
          <ng-container *ngTemplateOutlet="end" />
        }
      </div>
    } @else if (arrangement(); as nodes) {
      <formancy-layout [nodes]="nodes" [labels]="labels()" />
      <ng-container *ngTemplateOutlet="end" />
    } @else {
      @for (wire of staticWires; track wire) {
        <formancy-field [path]="wire" [fallbackLabel]="fallbackFor(wire)" />
      }
      @for (wire of repeaterWires; track wire) {
        <formancy-repeater [wire]="wire" [labels]="labels()" />
      }
      <ng-container *ngTemplateOutlet="end" />
    }
  `,
})
export class FormancyForm {
  private readonly engine = injectEngine()
  private readonly submit = injectSubmit()
  private readonly injector = inject(Injector)
  private readonly steps = viewChild<ElementRef<HTMLElement>>('steps')
  private readonly buttons = viewChild<ElementRef<HTMLElement>>('buttons')

  protected readonly wizard: WizardBinding | undefined = this.engine.wizard() === undefined ? undefined : injectWizard()

  /** Fixed when the engine is built (0258), so a plain field rather than a signal. */
  protected readonly readOnly = this.engine.readOnly

  /** The current step's help text (0194), or nothing on a form with no pages. */
  protected readonly pageDescription = computed(() => {
    const page = this.wizard?.page()
    return page === undefined ? undefined : this.engine.text(this.engine.pages()[page]?.def.description)
  })

  /**
   * Display text per wire path (row fields by their template wire,
   * `items[].name`). A `label` on the model definition wins — that is how
   * fixture schemas carry text until the spec's i18n section lands.
   */
  readonly labels = input<Record<string, string>>()
  /**
   * Render a named entry from the schema's `layouts` instead of model order.
   * Unknown or absent, the form falls back to model order.
   */
  readonly layout = input<string>()
  readonly submitLabel = input<string>()
  /**
   * Draw no button that sends the form, for a host that sends it with one of its own: `injectSubmit` does what ours does, the focus and the page of the first
   * problem included. "Check your answers" stays where it is asked for, and nothing follows the answers.
   */
  readonly hideSubmit = input(false, { transform: booleanAttribute })
  /**
   * Show the answers in words before sending, each with a way back to its question: the last
   * step offers "Check your answers" in place of sending (0204). Off unless asked for.
   */
  readonly review = input(false)
  /**
   * The host's own content under a field, by the field's path (a row's field by its own, as its
   * wrapper's `data-formancy-field-path` says), or nothing: a template drawn in the field's
   * wrapper, after its label, description, control and error, as
   * `data-formancy-part="field-addition"`, and given the path and the field's binding (0233).
   */
  readonly fieldAddition = input<FormancyFieldAddition>()
  /**
   * The host's own content beside a field's control, on the control's line, by the field's path
   * (a row's field by its own), or nothing: a template drawn after the box of a select or a
   * typeahead, the two wrapped in `data-formancy-part="field-control-row"` and the content in
   * `data-formancy-part="field-beside"`, and given the path and the field's binding (0237). No
   * other control draws it, and a field the host gives nothing is drawn exactly as without it.
   * A template for a path that had none, or none for a path that had one, draws the box again,
   * and a person in it loses the keyboard: to show nothing for a while, give a template that
   * draws nothing, which keeps the box.
   */
  readonly fieldBeside = input<FormancyFieldBeside>()
  readonly submitted = output<SubmitOutcome>()

  /** Whether the answers are being checked. */
  protected readonly reviewing = signal(false)
  private readonly goToField = injectGoToField()

  private readonly text = injectFormText()
  /** The host's word when it gave one, and the form's language's otherwise (0171). */
  protected readonly submitText = computed(() => this.submitLabel() ?? this.text('form.submit'))

  protected readonly pages = this.engine.pages()
  protected readonly repeaterWires = this.engine.repeaterPaths()

  // Row fields render inside their repeater's own section, never in the flat
  // list — a row needs its remove button and its position context. The static
  // wires never change: visibility is per-slot metadata, not list membership.
  protected readonly staticWires = this.engine.fieldPaths().filter((wire) => !this.repeaterWires.some((repeater) => wire.startsWith(`${repeater}[`)))

  protected readonly staticOnPage = computed(() => {
    const wizard = this.wizard
    if (wizard === undefined) return this.staticWires
    return this.staticWires.filter((wire) => this.engine.pageOf(parsePath(wire)) === wizard.page())
  })

  protected readonly repeatersOnPage = computed(() => {
    const wizard = this.wizard
    if (wizard === undefined) return this.repeaterWires
    return this.repeaterWires.filter((wire) => this.engine.pageOf(parsePath(wire)) === wizard.page())
  })

  /**
   * The nodes of the named layout, or undefined to fall back to model order —
   * a mistyped layout name should not produce an empty form.
   */
  protected readonly arrangement = computed<readonly LayoutNode[] | undefined>(() => {
    const name = this.layout()
    if (name === undefined) return undefined
    return this.engine.schema().layouts?.find((candidate) => candidate.name === name)?.nodes
  })

  protected fallbackFor(wire: string): string | undefined {
    return this.labels()?.[wire]
  }

  protected pageLabel(page: { key: string; def: FieldDef }): string {
    return this.engine.text(page.def.label) ?? page.key
  }

  /** Whoever pressed Enter in a box goes on typing on the next page: theirs went with its page. */
  protected async onNext(inBox: boolean): Promise<void> {
    if ((await this.wizard?.next()) !== true || !inBox) return
    afterNextRender(
      () => {
        const [steps, buttons] = [this.steps()?.nativeElement, this.buttons()?.nativeElement]
        if (steps !== undefined && buttons !== undefined) focusPage(steps, buttons)
      },
      { injector: this.injector },
    )
  }

  /** Validate everything as a send would; open the review only when nothing is wrong. */
  protected check(): void {
    if (this.submit().ok) this.reviewing.set(true)
  }

  /** Leave the review for the page the question is on, and focus it once that is drawn. */
  protected change(answer: ReviewedAnswer): void {
    this.reviewing.set(false)
    this.goToField(answer.field)
  }

  protected onSubmit(): void {
    const outcome = this.submit()
    this.submitted.emit(outcome.ok ? { ok: true, errors: outcome.errors, data: this.engine.value() } : { ok: false, errors: outcome.errors })
  }
}
