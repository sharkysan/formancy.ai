import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, signal, viewChild } from '@angular/core'
import { optionsStatus } from '@formancy/core/words'
import { narrowOptionsByLabel, optionByLabel } from '@formancy/spec'
import { injectFormText } from '../text.js'
import { FieldComponentBase, FormancyFieldShell } from './field-shell.js'

/**
 * A combobox over the same answer a select holds.
 *
 * One file per control, because a control changes for its own reasons.
 * These were one 1,909-line file — the second largest in the repository,
 * and the place things went.
 */
/**
 * `widget: "typeahead"` - the same select, narrowed by typing.
 *
 * An ARIA 1.2 editable combobox over a listbox popup: a text box with
 * `role="combobox"` and a `<ul role="listbox">` of `<li role="option">`. DOM focus
 * never leaves the text box, so the arrowed-over option is named by
 * `aria-activedescendant` - the only thing that says where somebody is when what
 * they are moving through does not hold focus.
 *
 * **The list element exists while the popup is collapsed.** `aria-expanded` and
 * `aria-controls` are required properties of the role, and an `aria-controls`
 * pointing at an element that is not there is an unresolvable IDREF - so the
 * listbox is rendered and `hidden` rather than created when it opens.
 *
 * `aria-autocomplete="list"`, never `"both"`: nothing is written into the box on
 * the person's behalf, and `"both"` announces an inline completion that does not
 * exist. No `aria-haspopup`: `listbox` is the role's implicit popup.
 *
 * While a source is being asked, the box carries `aria-busy` and is never disabled:
 * disabling the element somebody just typed into blurs it, and the browser then
 * resets focus to the document body — the same reason the scanner's button stays
 * enabled while a scan is in flight.
 *
 * `aria-selected` is on the CHOSEN option and nothing else. Following the arrow
 * keys with it tells a screen reader the answer changed every time somebody
 * pressed Down to read the next row.
 *
 * **It cannot store what somebody typed.** `setValue` is reached from two places
 * here, with an option's own value or with `null`, and the text goes nowhere but
 * the filter - which is what makes
 * [0065](../../../docs/decisions/0065-a-widget-is-authored-not-registered.md)
 * structural rather than remembered. The filter itself is
 * `narrowOptionsByLabel` from `@formancy/spec`, the same function React calls, so
 * a query cannot narrow one way here and another way there.
 *
 * Every piece of state is a signal, and the field's own state arrives through
 * `injectField`, which is a signal fed by `engine.subscribeField`. Reading
 * `engine.getFieldSnapshot` instead - or wrapping a plain call in `computed()`,
 * which has no reactive dependency at all - renders this once and never again.
 * That bug has been written twice in this repository.
 */
@Component({
  selector: 'formancy-typeahead-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyFieldShell, NgTemplateOutlet],
  template: `
    <formancy-field-shell [field]="field" [label]="context.label" [path]="context.path">
      <!-- The box, written once and drawn either alone, as it always was, or first in a row
           with what the host puts beside it (0237). -->
      <ng-template #box>
        <!-- The popup's containing block, and the reason it is an element rather than
             nothing at all.

             The popup was absolutely positioned with 'top: auto', on the reasoning that
             it would then land at its STATIC position -- where it would have sat in the
             flow, directly under the box. That holds inside a block container and NOT
             inside a grid or flex one, and every theme lays a field out with
             'display: grid'. For an absolutely positioned child of a grid container the
             static position is the container's own content-box origin, so the list opened
             over its own label and box rather than under them. Measured in the playground
             before the fix: the field's top edge was 457px, an in-flow child would have
             sat at 537px, and the popup sat at 459px.

             So the popup is given a containing block that wraps the control and nothing
             else, and every theme positions it against that explicitly. The status region
             stays OUTSIDE it, because it is a row of the field's grid exactly as the
             error region is. Where a host draws something beside the field (0237), the
             row around this holds the anchor and that content and nothing else, so the
             list still opens under the box and not under the host's content. The React
             binding does the same, for the same reasons. -->
        <div data-formancy-part="typeahead-anchor">
          <input
            type="text"
            role="combobox"
            [id]="control().id"
            [attr.name]="control().name"
            [attr.aria-invalid]="control()['aria-invalid']"
            [attr.aria-required]="control()['aria-required']"
            [attr.aria-describedby]="control()['aria-describedby']"
            [disabled]="control().disabled === true"
            data-formancy-part="typeahead"
            autocomplete="off"
            aria-autocomplete="list"
            [attr.aria-busy]="remote.busy() ? 'true' : control()['aria-busy']"
            [attr.aria-expanded]="expanded()"
            [attr.aria-controls]="listboxId()"
            [attr.aria-activedescendant]="activeId()"
            [value]="text()"
            (input)="onInput($event)"
            (click)="opened.set(true)"
            (keydown)="onKeyDown($event)"
            (blur)="onBlur()"
          />
          <!-- Named, because the listbox role is one whose accessible name is required.
               Not with the name the field already has: two elements answering to the
               same accessible name make every query by that name ambiguous. -->
          <ul
            #listbox
            [id]="listboxId()"
            role="listbox"
            [attr.aria-label]="popupLabel()"
            data-formancy-part="typeahead-listbox"
            [hidden]="!expanded()"
          >
            @for (option of matches(); track option.value) {
              <li [id]="optionId(option.value)" role="option" data-formancy-part="typeahead-option" [attr.data-active]="option.value === activeValue() ? 'true' : null" [attr.aria-selected]="chosen()?.value === option.value ? 'true' : null" (mousedown)="$event.preventDefault()" (click)="choose(option.value)">{{ option.label }}</li>
            }
          </ul>
        </div>
      </ng-template>
      @if (beside(); as template) {
        <div data-formancy-part="field-control-row"><ng-container *ngTemplateOutlet="box" /><div data-formancy-part="field-beside"><ng-container *ngTemplateOutlet="template; context: { $implicit: context.path, field: field }" /></div></div>
      } @else {
        <ng-container *ngTemplateOutlet="box" />
      }
      <!-- Present from the start and empty until there is something to say: a live
           region created at the moment it gets its text is one several screen
           readers never announce. -->
      <!-- ONE region, one sentence in it at a time, and never the error region: a
           source being down is not a wrong answer, and the error region is the
           control's describedby target carrying the engine's verdict. -->
      <p role="status" data-formancy-part="typeahead-status" [attr.data-state]="statusState()">{{ statusMessage() }}</p>
    </formancy-field-shell>
  `,
})
export class FormancyTypeaheadSelect extends FieldComponentBase {
  /**
   * What is in the box while somebody types, or null when the box is simply
   * showing the answer.
   *
   * Two states rather than one string, because "empty because they cleared it" and
   * "empty because there is no answer" are different facts, and only the first
   * clears the answer on the way out.
   */
  protected readonly query = signal<string | null>(null)
  /** Whether the person opened the list. Only they open it and close it. */
  protected readonly opened = signal(false)
  /**
   * Whether the list is showing: opened, and not disabled by a rule. A box a rule disables
   * under the person is not reliably blurred, so a list left open would stay on screen with
   * rows a click still stores into a field nobody may change, and its region would say "no
   * options match" under a read-only answer. React derives the same (0177).
   */
  protected readonly open = computed(() => this.opened() && !this.field.snapshot().disabled)
  /** The arrowed-over option by VALUE, not by index: the filtered list changes on
   *  every keystroke and an index would point at a different row after one. */
  protected readonly activeValue = signal<string | null>(null)

  /**
   * The option the form currently holds, looked up in what is OFFERED.
   *
   * `options()` is the document's list alone, and a field with `optionsSource` has
   * none — the schema forbids both — so looking there made `chosen` permanently
   * undefined for a sourced field, and the box showed an empty string over a stored
   * answer. React looked it up in the offered list from the start; this is the
   * divergence that made them two different controls.
   */
  protected readonly chosen = computed(() => {
    const value = this.field.snapshot().value
    return this.offered().find((option) => option.value === value)
  })

  /**
   * A source is the AUTHORITY on what matches: it was handed the query, and
   * re-folding its rows here would drop ones it matched on data the person cannot
   * see. A host wanting fetch-once-filter-locally composes `narrowOptionsByLabel` in
   * its own resolver, which is why that function lives in `@formancy/spec`. The document's
   * own options are narrowed from what is offered, so one an `offered` rule withdraws is
   * not found by typing either (0262).
   */
  protected readonly matches = computed(() => (this.remote.sourced() ? this.offered() : narrowOptionsByLabel(this.offered(), this.query() ?? '')))

  /** Collapsed whenever there is nothing on the screen, so `aria-expanded` never
   *  claims a popup a person cannot see. */
  protected readonly expanded = computed(() => this.open() && this.matches().length > 0)

  protected readonly text = computed(() => this.query() ?? this.chosen()?.label ?? '')

  protected readonly listboxId = computed(() => `${this.control().id}:listbox`)

  private readonly words = injectFormText()

  protected readonly popupLabel = computed(() => this.words('options.suggestions', { label: this.context.label }))

  private readonly activeIndex = computed(() => this.matches().findIndex((option) => option.value === this.activeValue()))

  private readonly listbox = viewChild.required<ElementRef<HTMLUListElement>>('listbox')

  /**
   * The row arrowed to is scrolled to, only as far as it takes: a theme draws the list shorter
   * than a page of options, and DOM focus stays in the box, so the browser moves nothing itself.
   * After the render, when the row is in the list. Optional because jsdom has no
   * scrollIntoView, and a host's own tests run this in it.
   */
  private readonly scrollToActive = afterRenderEffect(() => {
    const index = this.activeIndex()
    if (this.expanded() && index !== -1) this.listbox().nativeElement.children[index]?.scrollIntoView?.({ block: 'nearest' })
  })

  /** Absent rather than empty when nothing is active: an empty IDREF is a broken
   *  reference, not a way of saying "nothing". Angular omits an attribute bound to
   *  null, which is exactly that. */
  protected readonly activeId = computed(() => {
    const index = this.activeIndex()
    if (!this.expanded() || index === -1) return null
    return this.optionId(this.matches()[index]!.value)
  })

  /**
   * What the source's state comes to, decided by `optionsStatus` as the plain select's is
   * (0177): a failure and too few characters whenever they stand, because typing fixes
   * them; what the list leaves out, and Searching…, only while the list is open, since
   * under a closed one there is nothing to act on; nothing while the field is disabled.
   * Empty for a field that lists its own options.
   */
  private readonly sourceStatus = computed(() =>
    optionsStatus(this.words, {
      control: 'typeahead',
      open: this.open(),
      disabled: this.field.snapshot().disabled,
      failed: this.remote.failed(),
      busy: this.remote.busy(),
      needs: this.remote.needs(),
      query: this.sourceQuery(),
      completeness: this.remote.completeness(),
    }),
  )

  /**
   * A source's own words win over "no options match": while a request is in flight,
   * "nothing matched" is not yet true.
   */
  protected readonly statusMessage = computed(() => {
    const fromSource = this.sourceStatus()
    if (fromSource !== '') return fromSource
    return this.open() && this.matches().length === 0 && !this.remote.busy() ? this.words('options.noMatch') : ''
  })

  /** What the region is saying, as a word a theme can select on. */
  protected readonly statusState = computed(() => {
    if (this.remote.busy()) return 'busy'
    if (this.remote.failed()) return 'failed'
    if (this.sourceStatus() !== '') return 'hint'
    return this.open() && this.matches().length === 0 ? 'empty' : null
  })

  /** One option's element id, in the shape the radio group already uses. */
  protected optionId(value: string): string {
    return `${this.control().id}:option:${value}`
  }

  /**
   * The one place the query changes, because it is two facts that must never disagree:
   * what the box shows, and what the source is asked for.
   *
   * They were separate signals and only typing wrote the second, so after choosing a
   * row or leaving the field the source kept answering the abandoned query while the
   * box showed the answer — and the popup on the next click held rows for a word
   * nobody had typed. React derives both from one piece of state, which is why it
   * never had this.
   */
  private setQuery(next: string | null): void {
    this.query.set(next)
    this.sourceQuery.set(next ?? '')
  }

  protected onInput(event: Event): void {
    this.setQuery((event.target as HTMLInputElement).value)
    this.opened.set(true)
    // Nothing is active on a keystroke: aria-activedescendant is ABSENT rather
    // than pointing at a row the person has not moved to.
    this.activeValue.set(null)
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const matches = this.matches()

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!this.open()) {
        this.opened.set(true)
        // Opens ON the answer when there is one, so Down then Enter cannot
        // quietly change an answer somebody only wanted to look at.
        const fallback = event.key === 'ArrowDown' ? matches[0] : matches[matches.length - 1]
        this.activeValue.set(this.chosen()?.value ?? fallback?.value ?? null)
        return
      }
      this.moveActive(event.key === 'ArrowDown' ? 1 : -1)
      return
    }

    if ((event.key === 'Home' || event.key === 'End') && this.expanded()) {
      // The popup's keys while it is open. Left to the caret, a long list is
      // reachable only by holding Down.
      event.preventDefault()
      this.activeValue.set((event.key === 'Home' ? matches[0]! : matches[matches.length - 1]!).value)
      return
    }

    if (event.key === 'Enter') {
      if (!this.expanded()) {
        // Enter belongs to the form where the box shows the answer, and a control that swallowed it
        // would break submitting from the keyboard. Emptied, the answer is none. Text that is no
        // answer yet would be sent as the one before it, so its list is shown again instead (0325).
        const typed = this.query()
        if (typed === null) return
        if (typed.trim() === '') {
          this.field.setValue(null)
          this.setQuery(null)
          return
        }
        event.preventDefault()
        this.opened.set(true)
        return
      }
      event.preventDefault()
      // A row of the search before is on the screen until the source has answered, and is for another text than the one typed (0327).
      // Where nothing is typed, there is nothing the rows could be wrong for.
      if (this.remote.sourced() && !this.remote.isCurrent() && (this.query() ?? '').trim() !== '') return
      const meant = matches[this.activeIndex()] ?? optionByLabel(matches, this.query() ?? '')
      if (meant === undefined) this.opened.set(false)
      else this.choose(meant.value)
      return
    }

    if (event.key === 'Escape') {
      if (!this.open() && this.query() === null) return
      event.preventDefault()
      // "Never mind about this list", not "delete what I chose earlier": the query
      // is abandoned and the ANSWER is untouched.
      this.opened.set(false)
      this.activeValue.set(null)
      this.setQuery(null)
    }
  }

  protected choose(value: string): void {
    this.field.setValue(value)
    this.setQuery(null)
    this.opened.set(false)
    this.activeValue.set(null)
  }

  protected onBlur(): void {
    this.opened.set(false)
    this.activeValue.set(null)
    const typed = this.query()
    if (typed !== null) {
      // An emptied box is the empty option, and the only route to null. Anything
      // else typed is abandoned - it was never an answer.
      if (typed.trim() === '') this.field.setValue(null)
      this.setQuery(null)
    }
    this.field.touch()
  }

  private moveActive(delta: number): void {
    const matches = this.matches()
    if (matches.length === 0) return
    const index = this.activeIndex()
    const from = index === -1 ? (delta > 0 ? -1 : matches.length) : index
    // Clamped, not wrapped: Down means further down the list, and a list that
    // jumps back to the top moves somebody past the end without saying so.
    const next = Math.min(Math.max(from + delta, 0), matches.length - 1)
    this.activeValue.set(matches[next]!.value)
  }
}
