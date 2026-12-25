import { ChangeDetectionStrategy, Component, DestroyRef, afterRenderEffect, computed, inject, input, signal, untracked, viewChild } from '@angular/core'
import type { ElementRef, Signal } from '@angular/core'
import { parsePath } from '@formancy/core'
import { injectEngine } from './provide.js'
import { injectGoToField } from './go-to-field.js'
import { summaryDrawn } from './own-summary.js'
import { errorSentence } from '@formancy/core/words'
import { injectFormText } from './text.js'

/**
 * The error summary a failed submit focuses.
 *
 * The semantics are deliberate and easy to get wrong: the container takes
 * focus via tabindex="-1" — focusing it already makes screen readers announce
 * it, so role="alert" would announce it TWICE. Each entry is a real in-page
 * link to the offending control, because links are what "take me to the
 * problem" already means to assistive tech.
 */
@Component({
  selector: 'formancy-error-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (errors().length > 0) {
      <div data-formancy-part="error-summary" tabindex="-1" #region>
        <h2 data-formancy-part="error-summary-heading">{{ heading() }}</h2>
        <ul>
          @for (entry of entries(); track entry.path) {
            <li><a [attr.href]="'#' + controlIdOf(entry.path)" (click)="goTo($event, entry.path)">{{ entry.text }}</a></li>
          }
        </ul>
      </div>
    }
  `,
})
export class FormancyErrorSummary {
  readonly labels = input<Record<string, string>>()

  private readonly engine = injectEngine()
  private readonly text = injectFormText()
  private readonly region = viewChild<ElementRef<HTMLElement>>('region')

  protected readonly errors: Signal<ReadonlyArray<{ path: string; codes: readonly string[] }>>

  constructor() {
    const errors = signal(this.engine.visibleErrors())
    const refusals = signal(this.engine.refusals())
    const unsubscribe = this.engine.subscribe(() => {
      errors.set(this.engine.visibleErrors())
      refusals.set(this.engine.refusals())
    })
    const destroyed = inject(DestroyRef)
    destroyed.onDestroy(unsubscribe)
    destroyed.onDestroy(summaryDrawn(this.engine))
    this.errors = errors.asReadonly()

    // Each time the form is refused, and never because the list has changed: it does so while
    // somebody types, and as they leave a field with a mistake in it for the next. So the container
    // is read untracked. afterRenderEffect, because it only exists in the DOM once the render that
    // shows it ran.
    afterRenderEffect(() => {
      if (refusals() > 0) untracked(this.region)?.nativeElement.focus()
    })
  }

  /**
   * Each entry: the field's name and each of its codes said as the field says it (0191).
   * `codes` stays given for a host whose own wording of the entry used it.
   */
  protected readonly entries = computed(() =>
    this.errors().map(({ path, codes }) => {
      const { def, messages } = this.engine.getFieldSnapshot(parsePath(path))
      const problems = codes.map((code) => errorSentence(this.text, def, code, messages)).join(' ')
      return { path, text: this.text('errors.entry', { label: this.labelFor(path), problems, codes: codes.join(', ') }) }
    }),
  )

  /** Counted by the form's language, never by `=== 1` (0171). */
  protected readonly heading = computed(() => this.text('errors.heading', { count: this.errors().length }))

  protected labelFor(path: string): string {
    // The host's words first, then the field's own label in the form's language, and the
    // path only for a field with neither — as the React summary names it.
    return this.labels()?.[path] ?? this.labels()?.[path.replace(/\[\d+\]/, '[]')] ?? this.engine.getFieldSnapshot(parsePath(path)).label ?? path
  }

  protected controlIdOf(path: string): string {
    return this.engine.getFieldSnapshot(parsePath(path)).ids.control
  }

  private readonly goToField = injectGoToField()

  protected goTo(event: Event, path: string): void {
    // The hash alone scrolls but does not focus; do both — on the question's own page, which a
    // paged form may not be showing: a problem listed on another page had no element to focus,
    // and the link did nothing (0205).
    event.preventDefault()
    this.goToField(path)
  }
}
