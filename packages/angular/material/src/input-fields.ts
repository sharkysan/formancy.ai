import { NgComponentOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed } from '@angular/core'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { showsNumberDisplay } from '@formancy/spec'
import { MaterialFieldBase } from './base.js'
import { FormancyBoxValue, FormancyCharacterCount, FormancyErrorText } from '@formancy/angular'

/**
 * The answers typed into a box, drawn in Material's form field: text, a paragraph, a
 * number, a date and a time.
 *
 * One file for the five because they change together: each is `<mat-form-field>` around
 * one `matInput`, and what Material's form field asks of its control is the same for all
 * of them. The value handling is the default controls', kept line for line — this file
 * changes how a field looks, never what it stores.
 *
 * A field a computed rule writes is read-only here as in the default controls, through
 * `matInput`'s own `readonly`, so Material draws it as a value to read rather than a box
 * to fill (0181).
 *
 * **Material's asterisk stays.** It is drawn by CSS on an empty `aria-hidden` element, so the
 * label's text and the control's accessible name are the field's name alone — the name
 * every renderer gives, and the one the conformance suite finds the control by — while a
 * sighted reader sees the marker Material's users expect. Measured on Material 22, after a
 * first draft hid it on the assumption that the star was text.
 */
@Component({
  selector: 'formancy-material-text-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyCharacterCount, FormancyErrorText, MatFormFieldModule, MatInputModule, NgComponentOutlet],
  template: `
    @if (plain()) {
      <mat-form-field [attr.data-formancy-field-path]="context.path">
        <mat-label>{{ context.label }}</mat-label>
        <input
          matInput
          type="text"
          [id]="control().id"
          [attr.name]="control().name"
          [attr.autocomplete]="field.snapshot().def.autocomplete ?? null"
          [attr.placeholder]="authoredPlaceholder()"
          [required]="field.snapshot().required"
          [disabled]="field.snapshot().disabled"
          [readonly]="field.snapshot().readOnly"
          [errorStateMatcher]="matcher"
          [aria-describedby]="describedBy() ?? ''"
          [attr.aria-busy]="control()['aria-busy']"
          [value]="text()"
          (input)="onInput($event)"
          (blur)="field.touch()"
        />
        <mat-error [id]="errorId()" [formancyErrorText]="field.snapshot()"></mat-error>
      </mat-form-field>
      <!-- The field's help text under the box, at the id the box's describedby names (0194),
           outside the form field as the count is: Material's own hint hides while an error
           shows, and the default control keeps both. Undrawn, the box pointed at nothing (0211). -->
      @if (field.snapshot().description; as said) {
        <p data-formancy-part="description" [id]="field.snapshot().ids.description">{{ said }}</p>
      }
      <!-- Outside the form field, as the default control draws it: Material's own hint would
           describe the box a second time, and the engine already names the count (0203). -->
      <formancy-character-count [snapshot]="field.snapshot()" />
    } @else {
      <ng-container *ngComponentOutlet="fallbackFor('text')" />
    }
  `,
})
export class FormancyMaterialTextField extends MaterialFieldBase {
  /** A mask or a scanner is the default control's: Material has neither. (A time's `precision` is the same case.) */
  protected readonly plain = computed(() => {
    const def = this.field.snapshot().def
    return def.mask === undefined && def.widget === undefined
  })

  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'string' ? value : ''
  })

  protected onInput(event: Event): void {
    this.field.setValue((event.target as HTMLInputElement).value)
  }
}

@Component({
  selector: 'formancy-material-textarea-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyCharacterCount, FormancyErrorText, MatFormFieldModule, MatInputModule],
  template: `
    <mat-form-field [attr.data-formancy-field-path]="context.path">
      <mat-label>{{ context.label }}</mat-label>
      <textarea
        matInput
        [id]="control().id"
        [attr.name]="control().name"
        [attr.autocomplete]="field.snapshot().def.autocomplete ?? null"
        [attr.placeholder]="authoredPlaceholder()"
        [required]="field.snapshot().required"
        [disabled]="field.snapshot().disabled"
        [readonly]="field.snapshot().readOnly"
        [errorStateMatcher]="matcher"
        [aria-describedby]="describedBy() ?? ''"
        [attr.aria-busy]="control()['aria-busy']"
        [value]="text()"
        (input)="onInput($event)"
        (blur)="field.touch()"
      ></textarea>
      <mat-error [id]="errorId()" [formancyErrorText]="field.snapshot()"></mat-error>
    </mat-form-field>
    <!-- The field's help text under the box, at the id the box's describedby names (0194),
         outside the form field as the count is: Material's own hint hides while an error
         shows, and the default control keeps both. Undrawn, the box pointed at nothing (0211). -->
    @if (field.snapshot().description; as said) {
      <p data-formancy-part="description" [id]="field.snapshot().ids.description">{{ said }}</p>
    }
    <formancy-character-count [snapshot]="field.snapshot()" />
  `,
})
export class FormancyMaterialTextareaField extends MaterialFieldBase {
  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'string' ? value : ''
  })

  protected onInput(event: Event): void {
    this.field.setValue((event.target as HTMLTextAreaElement).value)
  }
}

@Component({
  selector: 'formancy-material-number-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyBoxValue, FormancyErrorText, MatFormFieldModule, MatInputModule, NgComponentOutlet],
  template: `
    @if (plain()) {
      <mat-form-field [attr.data-formancy-field-path]="context.path">
        <mat-label>{{ context.label }}</mat-label>
        <input
          matInput
          type="number"
          [id]="control().id"
          [attr.name]="control().name"
          [attr.autocomplete]="field.snapshot().def.autocomplete ?? null"
          [attr.placeholder]="authoredPlaceholder()"
          [required]="field.snapshot().required"
          [disabled]="field.snapshot().disabled"
          [readonly]="field.snapshot().readOnly"
          [errorStateMatcher]="matcher"
          [aria-describedby]="describedBy() ?? ''"
          [attr.aria-busy]="control()['aria-busy']"
          [formancyBoxValue]="text()"
          (input)="onInput($event)"
          (blur)="field.touch()"
        />
        <mat-error [id]="errorId()" [formancyErrorText]="field.snapshot()"></mat-error>
      </mat-form-field>
      <!-- The field's help text under the box, at the id the box's describedby names (0194),
           outside the form field as the count is: Material's own hint hides while an error
           shows, and the default control keeps both. Undrawn, the box pointed at nothing (0211). -->
      @if (field.snapshot().description; as said) {
        <p data-formancy-part="description" [id]="field.snapshot().ids.description">{{ said }}</p>
      }
    } @else {
      <ng-container *ngComponentOutlet="fallbackFor('number')" />
    }
  `,
})
export class FormancyMaterialNumberField extends MaterialFieldBase {
  /**
   * A rating or a slider is the default control's, and so is a number shown grouped or with
   * places (0254): Material's number input is the browser's, which cannot show `1,234.50`, and
   * one box deciding what a grouped entry means is the default's, as a mask's is.
   */
  protected readonly plain = computed(() => {
    const def = this.field.snapshot().def
    return def.widget === undefined && !showsNumberDisplay(def)
  })

  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'number' ? String(value) : ''
  })

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value
    this.field.setValue(raw === '' ? null : Number(raw))
  }
}

/**
 * The platform's date input inside Material's field, not Material's datepicker: the
 * datepicker speaks `Date` objects through a `DateAdapter`, and a date answer is a
 * calendar day with no time zone — converting through a `Date` is how a day becomes the
 * day before in half the world.
 */
@Component({
  selector: 'formancy-material-date-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyBoxValue, FormancyErrorText, MatFormFieldModule, MatInputModule],
  template: `
    <mat-form-field [attr.data-formancy-field-path]="context.path">
      <mat-label>{{ context.label }}</mat-label>
      <input
        matInput
        type="date"
        [id]="control().id"
        [attr.name]="control().name"
        [attr.autocomplete]="field.snapshot().def.autocomplete ?? null"
        [required]="field.snapshot().required"
        [disabled]="field.snapshot().disabled"
        [readonly]="field.snapshot().readOnly"
        [errorStateMatcher]="matcher"
        [aria-describedby]="describedBy() ?? ''"
        [attr.aria-busy]="control()['aria-busy']"
        [formancyBoxValue]="text()"
        (input)="onInput($event)"
        (blur)="field.touch()"
      />
      <mat-error [id]="errorId()" [formancyErrorText]="field.snapshot()"></mat-error>
    </mat-form-field>
    <!-- The field's help text under the box, at the id the box's describedby names (0194),
         outside the form field as the count is: Material's own hint hides while an error
         shows, and the default control keeps both. Undrawn, the box pointed at nothing (0211). -->
    @if (field.snapshot().description; as said) {
      <p data-formancy-part="description" [id]="field.snapshot().ids.description">{{ said }}</p>
    }
  `,
})
export class FormancyMaterialDateField extends MaterialFieldBase {
  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'string' ? value : ''
  })

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value
    this.field.setValue(raw === '' ? null : raw)
  }
}

@Component({
  selector: 'formancy-material-time-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyBoxValue, FormancyErrorText, MatFormFieldModule, MatInputModule, NgComponentOutlet],
  template: `
    @if (plain()) {
      <mat-form-field [attr.data-formancy-field-path]="context.path">
        <mat-label>{{ context.label }}</mat-label>
        <input
          matInput
          type="time"
          [id]="control().id"
          [attr.name]="control().name"
          [attr.min]="earliest()"
          [attr.max]="latest()"
          [required]="field.snapshot().required"
          [disabled]="field.snapshot().disabled"
          [readonly]="field.snapshot().readOnly"
          [errorStateMatcher]="matcher"
          [aria-describedby]="describedBy() ?? ''"
          [attr.aria-busy]="control()['aria-busy']"
          [formancyBoxValue]="text()"
          (input)="onInput($event)"
          (blur)="field.touch()"
        />
        <mat-error [id]="errorId()" [formancyErrorText]="field.snapshot()"></mat-error>
      </mat-form-field>
      <!-- The field's help text under the box, at the id the box's describedby names (0194),
           outside the form field as the count is: Material's own hint hides while an error
           shows, and the default control keeps both. Undrawn, the box pointed at nothing (0211). -->
      @if (field.snapshot().description; as said) {
        <p data-formancy-part="description" [id]="field.snapshot().ids.description">{{ said }}</p>
      }
    } @else {
      <ng-container *ngComponentOutlet="fallbackFor('time')" />
    }
  `,
})
export class FormancyMaterialTimeField extends MaterialFieldBase {
  /** A `precision` is typed into its own shape, which no browser picker can hold: the default control's. */
  protected readonly plain = computed(() => typeof this.field.snapshot().def.precision !== 'number')

  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'string' ? value : ''
  })

  /* Bounds handed to the browser as in the default control; the engine's check is the truth. */
  protected readonly earliest = computed(() => {
    const bound = this.field.snapshot().def.earliest
    return typeof bound === 'string' ? bound : null
  })

  protected readonly latest = computed(() => {
    const bound = this.field.snapshot().def.latest
    return typeof bound === 'string' ? bound : null
  })

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value
    this.field.setValue(raw === '' ? null : raw)
  }
}
