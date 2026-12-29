---
title: "Quickstart: Angular"
description: Render a working formancy form in Angular with provideFormancy, injectField and the FormancyForm component.
---

## Install

```bash
npm install @formancy/angular @formancy/core @formancy/spec
```

`@angular/core` and `@angular/common` are peer dependencies, and the binding
targets Angular 22. To work inside the monorepo instead, clone
[the repository](https://github.com/sharkysan/formancy.ai) and run
`pnpm install && pnpm build`.

:::note[Beta]
The packages are published with provenance, and their APIs will change before 1.0. The
*document format* is frozen and stays frozen: every spec version is, and each later
version only adds. A reader **refuses** a document from a version it does
not know rather than ignoring the part it cannot read, so the version a release speaks is
worth checking against the version a document declares — `MIGRATIONS.md` lists both.
:::

formancy's Angular binding targets **Angular 22** and is **zoneless**: it never
touches `zone.js` and never re-renders a whole
form. One signal per field, set exactly when the engine says that field changed.

## Provide an engine

`createFormEngine` comes from `@formancy/core` — the same engine the React
renderer uses, and the same one the server replays submissions through.

```ts
import { Component, provideZonelessChangeDetection } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { createFormEngine } from '@formancy/core'
import { FormancyForm, provideFormancy } from '@formancy/angular'
import type { FormSchema } from '@formancy/spec'

const schema: FormSchema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact us',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email', required: true },
      { key: 'message', type: 'textarea', label: 'Message' },
    ],
  },
}

const engine = createFormEngine({
  schema,
  capabilities: {
    now: () => Date.now(),
    today: () => new Date().toISOString().slice(0, 10),
    random: () => Math.random(),
  },
})

@Component({
  selector: 'app-root',
  imports: [FormancyForm],
  template: `<formancy-form />`,
})
export class AppComponent {}

void bootstrapApplication(AppComponent, {
  providers: [provideZonelessChangeDetection(), provideFormancy(engine)],
})
```

### Why the clock is a parameter

`capabilities` is not boilerplate you can skip. The engine never reads an
ambient clock, because the server has to replay the same submission later and
get **byte-identical** computed values. Injecting `now`, `today` and `random`
is what makes that replay possible — and it is why a schema carrying logic
rules refuses to build without them.

The viewer's roles are injected the same way, for a rule that asks
`hasRole("reviewer")`: add `roles: () => roles` beside the clock, closing over the
list `@formancy/server` handed out with the form as `roles` — the list its replay will
judge the response by — or, without that server, the one your session started with,
and build a new form when the viewer changes. The server hands `roles` out only with a
form that asks, so add it only when the reply has it,
`...(roles === undefined ? {} : { roles: () => roles })`: a `roles()` answering nothing
is refused. A schema calling `hasRole` refuses to build without `roles`, rather than guess who is
filling it in; with nobody to name, pass `roles: () => []` — see
[Who is filling the form in](/docs/concepts/logic/#who-is-filling-the-form-in).

### The form's own words, in its language

The questions are yours. The words around them — Next, Back, Submit, a repeater's Add and
Remove and which row a button acts on, the error summary's heading, and what a field
announces while a file is sent or a list is searched — are the renderer's, and they are in
the language the questions are read in: the engine's locale when the document has a catalogue
for it, and the document's default when it has not — never the browser's. Build the engine
with `locale: 'de'` and the buttons are German; English, German and French ship.

A language that does not ship, or a word you want said differently, is yours to give, by
locale, a message at a time. What you leave out of German or French is ours, and of a language that
does not ship, English. English is a language like the others: `en` changes it, on a form with no catalogue too.

```ts
provideFormancy(engine, {
  words: {
    it: { 'form.next': 'Avanti', 'form.back': 'Indietro', 'form.submit': 'Invia' },
    de: { 'form.submit': 'Senden' },
    en: { 'form.submit': 'Send' },
  },
})
```

A number field that groups or shows places (`grouping`, `decimals`) writes its number with the
separators of the locale the form is read in, `1.234,50` in German. Where your readers write
numbers otherwise — your printed records group with `'` — provide the two characters, beside the
application's other providers or the form's; the field's box, the error under it, the answers
checked before sending all use them
([0254](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)):

```ts
providers: [provideFormancyNumberSeparators({ group: "'", decimal: '.' }), provideFormancy(engine)]
```

Two that an entry could not tell apart, `.` for both, are refused with a `RangeError` when the
form's words are made.

Every id, with its English, is `FORM_WORDS` in `@formancy/core/words`; `FORM_WORDS_DE` and
`FORM_WORDS_FR` are the shipped translations. Your own words still win where you gave them:
`[submitLabel]` names the submit button, and a repeater's `addLabel` and `removeLabel` in
the document name its buttons. A component of your own — a registry's control, say — reads
the same words with `injectFormText()`, or in its template with the `formancyText` pipe,
`{{ 'form.next' | formancyText }}`, which Material's groups use too. `formancy-resume-notice`
speaks the form's language under the form's `provideFormancy`, and English outside it. A
field's errors are said in the same language — the engine's code `minLength` is shown as
"Enter at least 5 characters." — and a control of your own says them the same way with
`<p [formancyErrorText]="snapshot">` ([0191](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0191-an-error-is-said-not-coded.md)). One thing is not the renderer's to
translate: `addLabel` is a plain string in one language
([0171](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).

### Checking the answers before sending

`<formancy-form [review]="true" />` puts a step between the last question and sending: where
the form would send, it offers **Check your answers**, which validates the whole form as sending
would, goes to the problem if there is one, and otherwise shows every answer in words with a
**Change** back to its question, and every question asked and left unanswered as *Not answered*
([0214](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0214-the-review-names-a-question-left-unanswered.md)). The form is sent from there, through the same `(submitted)`
output. The React binding's `review` prop does the same, from the same list
([0204](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0204-answers-can-be-checked-before-they-are-sent.md)).

### Enter sends it, in a `<form>`

formancy draws no `<form>` of its own. Put one round it, and Enter in a box does what the button does: it goes to the next page, opens the check, or sends. The page is not left
([0325](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). From the release after `0.20.0`.

```html
<form novalidate (submit)="$event.preventDefault()">
  <formancy-form />
</form>
```

Stop the browser's own sending on it, as here. Our buttons do, but a form without one, read-only or with your own button outside, is sent by the browser where it has a single box: the page is left,
and the answer stands in its address.

Leave the `<form>` out where codes are read in with a scanner that types them and ends with Enter: it would send the form.

### A button of your own that sends it

Where the form stands in a page that saves it, a record with a toolbar for one, leave our button out and send the form with yours. `hideSubmit` is there
from `0.19.0`, and from then on `injectSubmit()` changes the page.

```ts
import { FormancyForm, injectEngine, injectSubmit } from '@formancy/angular'

@Component({
  selector: 'app-record',
  imports: [FormancyForm],
  template: `
    <button type="button" (click)="save()">Save</button>
    <formancy-form hideSubmit />
  `,
})
export class RecordComponent {
  private readonly engine = injectEngine()
  private readonly submit = injectSubmit()

  protected save(): void {
    if (this.submit().ok) this.records.store(this.engine.value())
  }
}
```

It stands inside the provider and does what ours does: every question is checked, and a refused form goes to the page of the first
problem and puts the focus there, or on the error summary where you have one. What becomes of the answers is yours. On a form with several pages it can be
pressed on any of them. With `review`, **Check your answers** stays, and nothing follows the answers. As with our button, a check
that is still running is not waited for: `await engine.settle()` first where its word matters ([checks](/docs/concepts/logic/#asking-somebody-else-check)).

### Showing a record, read-only

To show answers somebody sent to a person who may read them and not change them, build the engine
read-only over them and provide it as usual:

```ts
const engine = createFormEngine({ schema, initialValue: record, readOnly: true, capabilities })
```

Every field is read-only, a choice from a source is said by the source's name for what is stored,
static text is still its words and a hidden field still draws nothing, and `<formancy-form>` ends
in no submit and no **Check your answers**, even with `[review]`; a list has no add, remove or
move. It shows the record as stored: a computed field shows the value stored for it, since no
computed rule runs, and a record stored without its computed values shows them empty; the rules
that decide what is drawn still read the stored answers, with the viewer's clock where they ask for
one. Opening it writes nothing into the record — no computed value worked out again, no default, no
suggestion, no first or minimum rows, no answer cleared by a hiding. The one thing it adds is an id
for a list's row handed without one, past the ids the list holds: the row's identity, not an
answer, so a record a formancy engine wrote, whose rows carry theirs, is held as stored, and what
you save after showing it is what you opened, with those ids. A row that is not an object, or
whose `_id` is not a string, is replaced as any form replaces it, by an object with a minted id. No
error is shown, the wizard's
Next does not hold a page, and `engine.submit()` throws. The React binding draws the same
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)). It is a view, not access control: your server still decides who may read the record
and refuses a write it did not authorise.

Showing many records of one form, compile its rules once with `prepareForm(schema)` and hand
`prepared` to each engine, read-only or not
([compiled once for many engines](/docs/concepts/logic/#compiled-once-for-many-engines)).

### Content of your own under a field

`fieldAddition` draws a template of yours under a field, inside the form: a summary of the record
a lookup points to, a link that opens it. It is called with each field's path, a row's field by
its own (the path its wrapper carries in `data-formancy-field-path`), and the template it returns
is drawn as the last thing in that field's wrapper, after its label, help, control and error, in a
`data-formancy-part="field-addition"` the themes dress. Return nothing and nothing is drawn, not
even the wrapper. It is not asked about text that is no question, a list as a whole, a field that Material draws, or one that a
control of your own draws, unless that asks for it with `injectFieldAddition`. The template is given the path and the field's binding, since a component cannot
ask for a binding by a path that only arrives as its input ([0233](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0233-a-host-may-add-content-under-a-field.md)):

```ts
import { Component, viewChild } from '@angular/core'
import type { TemplateRef } from '@angular/core'
import { FormancyForm } from '@formancy/angular'
import type { FormancyFieldAddition, FormancyFieldAdditionContext } from '@formancy/angular'

@Component({
  selector: 'app-order',
  imports: [FormancyForm],
  template: `
    <formancy-form [fieldAddition]="addition" />
    <ng-template #customer let-field="field">
      @if (field.snapshot().value; as id) {
        <a [href]="'/customers/' + id">Open the customer</a>
      }
    </ng-template>
  `,
})
export class OrderComponent {
  private readonly customer = viewChild<TemplateRef<FormancyFieldAdditionContext>>('customer')
  protected readonly addition: FormancyFieldAddition = (path) => (path === 'customer' ? this.customer() : undefined)
}
```

Your buttons there wear the theme's quiet dress. The one that matters says so with
`data-formancy-action="main"`, and wears what the button that sends wears
([0307](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0307-a-host-says-which-of-its-buttons-under-a-field-is-the-main-one.md)).

It adds no role and no name, and no control is described by it: your links and buttons carry their
own names. In a matrix or a ranking, which are drawn as a fieldset disabled with its field, your
controls are disabled with the field. It is drawn in a form opened read-only too, and under a field
a rule computes, where the engine takes no answer: a control of yours that changes one reads the
binding's `readOnly` first and draws nothing then
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

### Content of your own beside a field's control

`fieldBeside` draws a template of yours beside a field's box, on the box's own line: a button that
opens the record a lookup points to, or one that clears the answer. It is called with the path of
each select and each typeahead, a row's by its own, and the template it returns is drawn after the
box, the two in a `data-formancy-part="field-control-row"` and yours in a
`data-formancy-part="field-beside"`. Every theme draws a button there with the box as one field;
anything else is laid out on the box's line and not dressed. The field's status and error stay under
the box. Return nothing and nothing is wrapped, so the field is drawn as without it. No other
control asks: a text field, a select whose source the deployment lacks, the fieldsets and Angular
Material's controls draw no row, and nor does a field drawn as its answer — one a rule computes, and
every select and typeahead of a form opened read-only — so nothing of yours is drawn beside a field
that takes no answer. The template is given the path and the field's binding, as the addition's is
([0237](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0237-a-host-may-add-content-beside-a-fields-control.md)):

```ts
import { Component, viewChild } from '@angular/core'
import type { TemplateRef } from '@angular/core'
import { FormancyForm } from '@formancy/angular'
import type { FieldBinding, FormancyFieldBeside, FormancyFieldBesideContext } from '@formancy/angular'

@Component({
  selector: 'app-order',
  imports: [FormancyForm],
  template: `
    <formancy-form [fieldBeside]="beside" />
    <ng-template #clear let-field="field">
      <button
        type="button"
        aria-label="Clear the country"
        title="Clear the country"
        [attr.aria-disabled]="unavailable(field) ? 'true' : null"
        (click)="clearIn(field)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path [attr.d]="cross" /></svg>
      </button>
    </ng-template>
  `,
})
export class OrderComponent {
  private readonly clear = viewChild<TemplateRef<FormancyFieldBesideContext>>('clear')
  protected readonly beside: FormancyFieldBeside = (path) => (path === 'country' ? this.clear() : undefined)
  protected readonly cross = 'M4.28 3.22 8 6.94l3.72-3.72 1.06 1.06L9.06 8l3.72 3.72-1.06 1.06L8 9.06l-3.72 3.72-1.06-1.06L6.94 8 3.22 4.28z'

  protected unavailable(field: FieldBinding): boolean {
    const { value, disabled } = field.snapshot()
    return value === null || value === undefined || disabled
  }

  protected clearIn(field: FieldBinding): void {
    if (!this.unavailable(field)) field.setValue(null)
  }
}
```

A button there is the box's height and at least 44px wide, and an `svg` in it is sized to the text
and filled in the button's colour, so an icon needs no styling of yours. The themes draw it
unavailable as `:disabled` and as `aria-disabled="true"`; the second keeps it in the keyboard's
order, so a button that becomes unavailable while the keyboard is on it, as a Clear does once
pressed, keeps the keyboard rather than dropping it to the page.

Give a template for a path or none, and keep to it: a template for a path that had none, or none for
one that had one, draws the box again, and a person in it loses the keyboard. To show nothing for a
while, give a template that draws nothing, which keeps the box, and whose empty place every theme
hides. It adds no role and no name and describes no control, and it disables nothing: beside a field
a rule disables your button stays operable, so one that changes the answer reads the binding's
`disabled` first, as the Clear above does.

## Drive one field yourself

`FormancyForm` is a convenience. Underneath, every field is a signal you can
bind however your design system wants:

```ts
import { Component } from '@angular/core'
import { injectField } from '@formancy/angular'

@Component({
  selector: 'app-email',
  template: `
    <label [attr.for]="field.snapshot().ids.control">Email</label>
    <input
      [id]="field.snapshot().ids.control"
      [value]="asText(field.snapshot().value)"
      [attr.aria-invalid]="field.snapshot().props.control['aria-invalid']"
      [attr.aria-describedby]="field.snapshot().props.control['aria-describedby']"
      (input)="field.setValue($any($event.target).value)"
      (blur)="field.touch()"
    />
    @if (field.snapshot().touched && field.snapshot().errors.length) {
      <p [id]="field.snapshot().ids.error">{{ field.snapshot().errors.join(', ') }}</p>
    }
  `,
})
export class EmailField {
  readonly field = injectField('email')
  asText(value: unknown): string {
    return typeof value === 'string' ? value : ''
  }
}
```

Note what you did **not** have to get right: the `id`, the `for`, the
`aria-describedby` chain, when `aria-invalid` may appear. The engine mints those
(`snapshot().ids`, `snapshot().props`) so that every renderer emits identical
accessibility wiring — the correctness lives in one place instead of three.

A field a `computed` rule writes has `snapshot().readOnly` set, and `setValue` on
it does nothing: its value is the rule's. Bind `[readOnly]` to it as the built-in
controls do, or the person types into a box that does not keep what they type
([logic](/docs/concepts/logic/#a-computed-field-is-read-only)). A control you register by type for
a type with no read-only box — a tick box, a choice, a list — is not mounted for such a field: the
renderer draws its answer in words instead. Register it for the field's path to draw it yourself.

In a form opened read-only every field has `snapshot().readOnly` set, and a control registered for a
field's path is mounted for it there too: draw it read-only, as the built-in controls are, since
nothing set on it takes. `snapshot().computed` says which of them a rule computes: round a number to
its places by it, as the built-in box does, so a person's answer keeps every digit, read-only or not
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

## A time or an instant of your own, at a precision

`FormancyTypedTemporalInput` is a directive for an `<input>` that a `time` or a `datetime` with a
`precision` is typed into, without the form around it: the control `formancy-form` draws for such a
field, for a host that keeps the answer itself. It takes the stored answer and reports the stored
answer, so what it emits is what you keep and what you pass in again.

```ts
import { Component, signal } from '@angular/core'
import { FormancyTypedTemporalInput } from '@formancy/angular'

@Component({
  selector: 'app-started',
  imports: [FormancyTypedTemporalInput],
  template: `
    <input
      formancyTypedTemporalInput="datetime"
      [precision]="3"
      [value]="answer()"
      (valueChange)="answer.set($event ?? '')"
      aria-label="Started"
    />
  `,
})
export class Started {
  protected readonly answer = signal('') // '' or an instant such as 2026-11-15T13:03:27.415Z
}
```

- `formancyTypedTemporalInput` is the type, `time` or `datetime`; `precision` is 0 to 9, the field's own.
- `value` is the stored answer, and `valueChange` emits the stored answer, or `null` when the box is
  emptied. A `datetime` is typed on the person's own clock and emitted as the UTC instant, its
  fraction copied digit for digit; an entry that stops short is emitted as the text typed, for a
  shape check to refuse, never completed.
- `readOnly` and `placeholder` are inputs; the placeholder is the mask unless you give one. The
  directive sets `type` (`text`), `value`, `readOnly`, `placeholder` and `inputmode` (`numeric`)
  on the element itself, from its inputs and the mask, so leave those to it, and it listens for
  `input`, `paste` and `drop`. Any other attribute you put on the element, its `id`, `name` and
  `aria-*` among them, is kept.
- It emits only what the person types, pastes or drops, never on mount.
- Each edit is read against the text the box shows, not against `value`, so a key pressed before
  your `value` comes back, a render later, is not lost. A `value` that differs from the last one you
  passed replaces what the box shows.

## The other inject helpers

| Helper | What it gives you |
| --- | --- |
| `injectField(path)` | `snapshot` signal, `setValue`, `touch` |
| `injectRepeater(path)` | `rowCount` signal, `addRow`, `removeRow`, and `canAdd` and `canRemove` signals for its `maxItems` and `minItems`, past which the two throw; on a repeater a computed rule writes, both say `false` and the commands do nothing ([0218](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md)). Drawing your own repeater, move focus yourself once a change is drawn: the shipped one takes it into a new row, into the row in a removed one's place, or to Add when none is left, and keeps it on a moved row's button ([0219](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0219-focus-follows-a-row-a-person-adds-removes-or-moves.md)) |
| `injectWizard()` | `page` signal, `pageCount`, `next`, `back`, `goTo` |
| `injectSubmit()` | submit, with focus moved to the first problem on failure |
| `injectGoToField()` | a function taking a field's path, `email` or `guests[1].name`, that takes the person there as the summary's links do: to its page, then into its control once drawn — a group's first option, past a tab a layout hides it behind ([0213](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0213-a-host-can-take-a-person-to-a-question.md)) |

`injectWizard()` throws on a form with no pages rather than pretending to be a
one-page wizard: a stepper over a flat form is a bug in the caller, and a loud
error at mount beats a component that silently renders nothing.

## Replacing the built-in components

The defaults ship **zero CSS**. Every part carries a `data-formancy-part`
attribute, and a field and a list a `data-state` too, so a design system can style them without
overrides. One exception, and it is the only one: a control sets the
CSS it needs in order to **work**, never how it looks — the signature surface
declares `touch-action: none` on the element, because a touch drag on a drawing
surface is otherwise resolved as a scroll by the browser before any handler runs.
Its height, border, background and cursor are still yours. When styling is not enough, provide your own components through the
registry token — per-path beats per-type beats the defaults:

```ts
import { FORMANCY_REGISTRY } from '@formancy/angular'

providers: [
  provideFormancy(engine),
  { provide: FORMANCY_REGISTRY, useValue: { byType: { text: MyTextField } } },
]
```

Put the field's id on what you draw. `snapshot().ids.control` is the engine's control id, and
the links in `FormancyErrorSummary`, and a submit through `injectSubmit()` that fails, move
focus by it. Put it on the control, or, for a field answered by several controls, as a radio
group or a set of tick boxes is, on the group around them: a group takes no focus, so focus
moves to the first control inside. A component that draws the id nowhere is a field the summary
names and cannot take anybody to. The built-in controls do the same, Material's among them — a
group carries it on its fieldset, and a signature on the box its name is typed into
([0186](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)).

A choice of your own draws what is on offer now. An `offered` rule can withdraw one of a field's
options while its condition is false: `snapshot().withdrawn` lists them, and `withoutWithdrawn(options, snapshot())`
from `@formancy/core` is what the shipped controls draw by — every option but the withdrawn ones,
except the field's own value, which stays listed, chosen. A control drawing `def.options` as they
are lets anybody choose what the rule withdraws
([0262](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

### With Angular Material

`@formancy/angular/material` is that registry, filled with Angular Material:

```bash
npm install @angular/material @angular/cdk
```

```ts
import { provideFormancyMaterial } from '@formancy/angular/material'

providers: [provideFormancy(engine), provideFormancyMaterial()]
```

Include a Material theme as you would for any Material component, and load the Roboto face its
type tokens name — they name it with no fallback, so without it every label is drawn in the
browser's serif. The adapter ships no CSS. The fieldset around a group of radios or ticks is the
adapter's own markup, and carries the same `data-formancy-part` hooks as the default group's, so
one stylesheet reaches both.
Text, paragraph, number, date and time are a `matInput` in `<mat-form-field>`; a list is the
platform's `<select>` under `matNativeControl`; ticks and radios are Material's. **What Material
has no equivalent for is drawn by the default control** — a mask, a scanner, a rating or a
slider, a typeahead, a tag picker, a list from a source, a picture on an option, a date-time, a
file, a signature — so no feature disappears. To keep some of your own controls as well, spread
`FORMANCY_MATERIAL_CONTROLS` into your own `byType`.

Two choices worth knowing. A list is the native `<select>`, not `mat-select`, which is a
different control with different keys. A date is the platform's date input inside Material's
field, not Material's datepicker, which converts a calendar day through a `Date` — how a day
becomes the day before in half the world. And one difference from the default controls that
is Material's own: an **empty** required field is never marked `aria-invalid`; the error is
still its description.

**Put the calendar button back.** Material's stylesheet hides Chromium's own calendar and clock
buttons on every `matInput`, because its datepicker brings a toggle of its own — so in Chrome
and Edge a date or a time drawn by this adapter can only be typed. Firefox keeps its button,
so the fix is to restore Chromium's rather than add one, in your stylesheet after Material's
theme:

```css
.mat-mdc-form-field input[type='date']::-webkit-calendar-picker-indicator,
.mat-mdc-form-field input[type='time']::-webkit-calendar-picker-indicator {
  display: block;
}
```

The starter below does, and `test:browser` checks that its date field shows the button
([0149](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0149-a-material-date-keeps-the-platforms-calendar-button.md)).

It is held to the same conformance fixtures as the default controls, through the same driver,
axe audit included ([0132](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0132-material-draws-what-it-has-an-equivalent-for.md)).

**A whole application to start from** is in the repository:
[`apps/angular-starter`](https://github.com/sharkysan/formancy.ai/tree/main/apps/angular-starter) —
the Angular builder and the form it builds side by side, drawn with Material, with the
document, the panels, the submit, the uploader and where the form is saved each in one file
of their own. Its stylesheet shows the rest of the page in Material's tokens: the builder
dressed by `@formancy/themes/workbench.css` with Material's colours, and the controls Material
does not draw — the submit button, a repeater, a file — dressed through their hooks. It saves the form being built and opens on it next time, and
[formancy.ai/angular-form-builder](https://formancy.ai/angular-form-builder/) runs it.

## Editing a form, from Angular

`@formancy/builder-angular` is the builder's structure tree over the same
session the React builder drives. Zoneless, `OnPush`, standalone — one signal
per session, changing exactly once per accepted command.

```bash
npm install @formancy/builder-angular @formancy/builder-core
```

```ts
import { Component, signal } from '@angular/core'
import { createBuilderSession } from '@formancy/builder-core'
import { FormancyBuilder } from '@formancy/builder-angular'

@Component({
  imports: [FormancyBuilder],
  template: `<formancy-builder [session]="session" (selected)="chosen.set($event)" />`,
})
export class Editor {
  protected readonly session = createBuilderSession(schema)
  /** The field that is selected, by its path. */
  protected readonly chosen = signal<readonly string[] | null>(null)
}
```

It is a **keyboard interface**: `↑` `↓` and `Home`/`End` to move about, `a` to add a
field, `m` to move one, `d` to duplicate one with the rules about it, `p` to add a page,
`u` to take a container away and keep what is inside, `Delete` to remove,
`Ctrl+Z`/`Ctrl+Y` to undo and redo. The property panel changes what kind of question a
field asks, keeping what still applies
([0192](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0192-a-field-can-be-copied-and-its-kind-changed.md)). The tree
is one tab stop rather than one per field, and every destination is offered as a
sentence rather than an index. The legend under the tree lists every key, so none
of this has to be told to anybody, and each command in it is a button as well: on a tablet,
choose a field and press what should happen to it
([0289](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0289-every-command-of-a-tree-has-a-button.md)).

**Style the parts, not the elements.** Each component's own element — `formancy-builder`,
`formancy-property-panel`, `formancy-translations-pane` and the rest — takes no part in layout,
so what it draws sits in your grid exactly as the React builder's markup does, and one
stylesheet, `@formancy/themes/workbench.css` or your own, places both. A margin or a grid
placement given to the element applies to nothing; give it to the part inside,
`[data-formancy-part='builder']`. It is set without a stylesheet, so a strict `style-src`
needs no nonce for it
([0174](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0174-the-builders-hosts-take-no-part-in-layout.md)).

### Blocks: a piece of a form, saved to use again

Bind `blocks` and the add palette offers them beside the field types, and `b` saves the
focused field — usually a group or a repeater — as a new one, handed to you through
`blockSaved`:

```ts
@Component({
  imports: [FormancyBuilder],
  template: `
    <formancy-builder
      [session]="session"
      [blocks]="blocks()"
      (blockSaved)="keep($event)"
    />
  `,
})
export class Editor {
  protected readonly session = createBuilderSession(schema)
  protected readonly blocks = signal<readonly BuilderBlock[]>([])

  protected keep(block: BuilderBlock): void {
    this.blocks.update((kept) => [...kept, block])
  }
}
```

A block is plain data — the field, the rules that read only inside it, and the words its
labels name — so keep it wherever you keep forms. **Storing them is yours**: binding the list
is how the builder knows you do, and without it `b` is not a command. In React it is the
same pair as props, `blocks` and `onSaveBlock`.

Inserting one is a rename and a move at once. A key the form already uses becomes
`country2`, a word id it says differently becomes `title2`, and every rule the block
carries follows its keys to where it lands — so an address's canton still shows only for
Switzerland. A rule that reads a field outside the block cannot travel, and saving says how
many stayed behind. A block is a copy, not a reference: changing it later changes no form
that used it
([0135](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0135-a-block-is-a-field-with-its-rules.md)).

What the two builders OFFER is decided once, in `@formancy/builder-core`: the
destination list, the palette, the condition compiler and the property list read
out of the spec's own JSON Schema. Two builders disagreeing about where a field
may go would be two products
([0091](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0091-a-second-builder-is-a-binding.md)).

So is the language it speaks to the person building. A session is opened in one, and
both builders read it from the session:

```ts
import {
  BUILDER_MESSAGES_DE,
  SCHEMA_ERRORS_DE,
  SCHEMA_WORDS_DE,
  createBuilderSession,
  createBuilderText,
} from '@formancy/builder-core'

const session = createBuilderSession(schema, {
  text: createBuilderText({
    locale: 'de',
    messages: BUILDER_MESSAGES_DE,
    schema: SCHEMA_WORDS_DE,
    errors: SCHEMA_ERRORS_DE,
  }),
})
```

Every surface of both builders is then German. A language has three parts: `messages`,
the builder's own words; `schema`, the spec's — a property's title and description, a
field type's name — keyed by the English the spec's JSON Schema writes
([0121](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0121-the-specs-words-are-translated-beside-it.md));
and `errors`, why the validator refused an edit, keyed by the code every validator error
carries beside its English
([0122](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0122-a-validator-error-has-a-code.md)).
French ships as well, as `…_FR`. A parser's message — JSON that does not parse — stays in
its package's words. Anything a language leaves out is English, one message at a time, so
a catalogue of your own can start small.
A session's language is fixed for its lifetime: to change it, open a session again over
the same document
([0114](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0114-the-builder-speaks-the-authors-language.md),
[0120](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0120-a-sessions-language-is-fixed-for-its-lifetime.md)).

Every pane the React builder has, this one has too: the arrangement tree and the drag
surface on the rendered form, the property and logic panels, the translations pane, and
the prompt and scenario panes. This page said otherwise for more than a week after they
shipped — and the arrangement pane offered less than React's until both read their offer
from `builder-core`: it could not place a field the arrangement leaves out, or add a code
([0117](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0117-the-arrangement-pane-offers-the-same-in-both-builders.md)).

### A model's edit, checked against your examples

Bind the prompt pane to the same examples as the scenario pane, and a model's answer is run
against them before anybody presses Apply:

```ts
@Component({
  imports: [FormancyPromptPane, FormancyScenarioPane],
  template: `
    <formancy-prompt-pane
      [session]="session"
      [ask]="ask"
      [scenarios]="examples"
      [initialValue]="sample"
    />
    <formancy-scenario-pane [session]="session" [scenarios]="examples" [initialValue]="sample" />
  `,
})
export class Editor {
  protected readonly session = createBuilderSession(schema)
  protected readonly ask = askModel
  // The form's examples and the sample they start from, kept wherever you keep the form.
  protected readonly examples: readonly Scenario[] = EXAMPLES
  protected readonly sample = SAMPLE
}
```

`scenarios`, `initialValue` and `mode` mean the same on both panes. The review's heading
names each example the answer would stop holding, and the status names those and any it
would make hold again. Apply stays enabled, because a rule changed on purpose stops its old
example holding. A rule no example pins gets no warning, and without `scenarios` the review
says nothing about examples. In React the same three are props on `PromptPane`
([0159](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0159-a-proposal-is-checked-against-the-forms-examples.md)).

A pane that is destroyed stops its run — under an `@if` for a tab, say. To keep a model's
turn going while the person looks elsewhere, hold the run where the pane's host lives with
`createPromptRun()` and bind it as `[run]`
([0163](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0163-a-models-run-belongs-to-the-host.md)).
The translations pane takes a `createTranslationRun()` as `[run]`, and the scenario pane a
`createDraftRun()` as `[drafting]`, for the same reason
([0164](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)).

### Examples, drafted from what you say the form should do

Bind a model to the scenario pane as well, with `removable` set and its output handled, and
it drafts examples for a form that has none:

```html
<formancy-scenario-pane
  [session]="session"
  [scenarios]="examples()"
  [initialValue]="sample"
  [removable]="true"
  [ask]="ask"
  (scenariosChange)="examples.set($event)"
/>
```

The model is shown the form's fields — paths, types, labels and options — the engine's error
codes and the person's words, and never a rule, a pattern, a bound or which fields are
required, because a model shown the rule writes the example the rule passes. Each draft is
shown with the engine's verdict on the form as it is now, run with the pane's `[initialValue]`
and `[mode]`, which is the one the list gives it once kept. Nothing is emitted until *Keep*. A
draft that does not hold can be kept, and a name already taken or a field the form does not
have cannot. A model that declines has its reason quoted. Through a relay the part tells the
person to start a new chat for the request, since a model that has already seen the form
there has seen its rules; and one relay asked from two panes carries one turn, so whichever
asks second is told another request is waiting. `formancy-scenario-drafts` is the part on its
own. In React the same is `ask` on `ScenarioPane`
([0162](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).

## Proof this is not a second implementation

The Angular renderer passes the **same conformance fixtures** as the React one,
driven only by accessible name and role. That suite is what keeps the two from
drifting apart — see [Conformance](/docs/concepts/conformance/).

And you can try it: the [playground](https://formancy.ai/playground/?with=angular) draws
one form over one engine, and a switch has React, Angular or Vue draw it. What you
typed stays where it is.

### Two of the same form on one page

Element ids come from the engine, minted from the form's `id`, which is what
makes them deterministic and stable under server rendering. So two engines built
from one schema mint **identical** ids — and a duplicate id does not merely
duplicate: `<label for>` resolves to the first match in the document, so every
control in the second form loses its accessible name.

Pass `formId` when a page shows the same form twice, whether that is two
renderers or two applicants:

```ts
const left = createFormEngine({ schema, formId: 'applicant-1', capabilities })
const right = createFormEngine({ schema, formId: 'applicant-2', capabilities })
```

It changes nothing about the document: the schema is the same schema, its hash is
the same hash, and a submission still binds to the version it was rendered
against. Leaving it out keeps the form's own `id`, which is right for the usual
case of one form on a page.
