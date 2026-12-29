---
title: "Quickstart: React"
description: Render a working formancy form in React with createFormEngine, FormancyProvider and FormancyForm.
---

## Install

```bash
npm install @formancy/react @formancy/core @formancy/spec
```

React 19 is a peer dependency. The packages are ESM-only, so Node 22.19 or
newer and any bundler from the last few years.

:::note[Beta]
The packages are published with provenance — `npm audit signatures` will tell you
which workflow run built one — and their APIs will change before 1.0. The *document
format* is frozen and stays frozen: every spec version is, and each later version only
adds. A reader **refuses** a document from a version it does not know
rather than ignoring the part it cannot read, so the version a release speaks is worth
checking against the version a document declares — `MIGRATIONS.md` lists both.
:::

### Or from the repository

The playground app is the fastest place to poke at a live form, and the whole
builder is in it. `@formancy/builder-react` is published, so embedding it in
your own application needs no clone — this is the faster way to try it. Build it with
the Node 26 that `.github/node-version` names or a later 26, as CI does; the packages
themselves need 22.19.

```bash
git clone https://github.com/sharkysan/formancy.ai.git
cd formancy.ai
npm install --global --allow-scripts=pnpm pnpm
pnpm install
pnpm build
pnpm --filter @formancy/playground dev
```

## A minimal form

A form is a plain JSON document: a `model` (what the form collects) and
optional `logic` (how it behaves). Display text rides on the model as `label`,
either as a literal string or as a reference into the form's [`i18n`
catalogue](/docs/concepts/schema/#words-i18n).

```tsx
import { useState } from 'react'
import { createFormEngine } from '@formancy/core'
import { FormancyProvider, FormancyForm } from '@formancy/react'
import type { FormSchema } from '@formancy/spec'

const schema = {
  specVersion: '1',
  id: 'contact-us',
  title: 'Contact us',
  model: {
    fields: [
      { key: 'name', type: 'text', label: 'Your name', required: true },
      { key: 'email', type: 'text', label: 'Email address', format: 'email', required: true },
      {
        key: 'reason',
        type: 'select',
        label: 'Reason for contact',
        options: [
          { value: 'question', label: 'A question' },
          { value: 'invoice', label: 'A problem with an invoice' },
        ],
      },
      { key: 'invoiceNumber', type: 'text', label: 'Invoice number' },
    ],
  },
  logic: {
    rules: [{ target: 'invoiceNumber', kind: 'visible', cel: 'reason == "invoice"' }],
  },
} satisfies FormSchema

export function ContactForm() {
  // One engine per form instance, created once and kept for its lifetime.
  const [engine] = useState(() =>
    createFormEngine({
      schema,
      capabilities: {
        now: () => Date.now(),
        today: () => new Date().toISOString().slice(0, 10),
        random: () => Math.random(),
      },
    }),
  )

  return (
    <FormancyProvider engine={engine}>
      <FormancyForm
        onSubmit={(outcome) => {
          if (outcome.ok) console.log('answers to send', outcome.data)
        }}
      />
    </FormancyProvider>
  )
}
```

`FormancyForm` renders every field through unstyled built-in components (zero
CSS; style them via the `data-formancy-part` attributes), shows validation
errors from the first press on Submit or Next on, and hides `invoiceNumber` until the
reason is `"invoice"`. When a rule hides a field, its answer is removed from
the value by default (`clearOnHide`), so a hidden branch cannot smuggle data
into the submission.

One exception, and it is the only one: a control sets the CSS it needs in order
to **work**, never how it looks. The signature surface declares
`touch-action: none` on the element, because a touch drag on a drawing surface is
otherwise resolved as a scroll by the browser before any handler runs — so a
signature drawn with a finger would pan the page instead. Its height, border,
background and cursor are still yours.

### Checking the answers before sending

`<FormancyForm review />` puts a step between the last question and sending: where the form
would send, it offers **Check your answers**. Pressing it validates the whole form as sending
would; with a problem it goes to the problem, and without one it shows every answer in words
under its question — an option by its label, a date as the reader writes one — each with a
**Change** that returns to that question's page and focuses it. The form is sent from there
([0204](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0204-answers-can-be-checked-before-they-are-sent.md)).
A question the form asks and nobody answered is listed too, as *Not answered*, so one skipped by
mistake is seen; one a rule hides or disables is not asked and has no line
([0214](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0214-the-review-names-a-question-left-unanswered.md)).

### Enter sends it, in a `<form>`

formancy draws no `<form>` of its own. Put one round it, and Enter in a box does what the button does: it goes to the next page, opens the check, or sends. The page is not left
([0325](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). From the release after `0.20.0`.

```tsx
<form noValidate onSubmit={(event) => event.preventDefault()}>
  <FormancyForm />
</form>
```

Stop the browser's own sending on it, as here. Our buttons do, but a form without one, read-only or with your own button outside, is sent by the browser where it has a single box: the page is left,
and the answer stands in its address.

Leave the `<form>` out where codes are read in with a scanner that types them and ends with Enter: it would send the form.

### A button of your own that sends it

Where the form stands in a page that saves it, a record with a toolbar for one, leave our button out and send the form with yours. `hideSubmit` is there
from `0.19.0`, and from then on `useSubmit()` changes the page.

```tsx
import { FormancyForm, useFormEngine, useSubmit } from '@formancy/react'

function SaveButton() {
  const engine = useFormEngine()
  const submit = useSubmit()
  return (
    <button type="button" onClick={() => { if (submit().ok) save(engine.value()) }}>
      Save
    </button>
  )
}

<FormancyProvider engine={engine}>
  <SaveButton />
  <FormancyForm hideSubmit />
</FormancyProvider>
```

It stands inside the provider and does what ours does: every question is checked, and a refused form goes to the page of the first
problem and puts the focus there, or on the error summary where you have one. What becomes of the answers is yours. On a form with several pages it can be
pressed on any of them. With `review`, **Check your answers** stays, and nothing follows the answers. As with our button, a check
that is still running is not waited for: `await engine.settle()` first where its word matters ([checks](/docs/concepts/logic/#asking-somebody-else-check)).

### Showing a record, read-only

To show answers somebody sent to a person who may read them and not change them, open the engine
read-only over them:

```tsx
const engine = createFormEngine({ schema, initialValue: record, readOnly: true, capabilities })
```

Every field is read-only — a box carries `readonly`, a choice is said in words, a choice from a
source by the source's name for what is stored, while static text is still its words and a hidden
field still draws nothing — and the form ends in no submit and no
**Check your answers**, even with `review`; a list has no add, remove or move. A wizard's Next and
Back still move between pages. It shows the record as stored: a computed field shows the value
stored for it, since no computed rule runs, so a total is the one worked out when the record was
saved and a date written as `today()` the day it was, and a record stored without its computed
values shows them empty. The rules that decide what is drawn still read the stored answers, with
the viewer's clock where they ask for one. Opening it writes nothing into the record: no computed
value worked out again, no default, no suggestion, no first or minimum rows for a list, and no
answer cleared by a rule that hides its field. The one thing it adds is an id for a list's row
handed without one, past the ids the list holds: the row's identity, not an answer, so a record a
formancy engine wrote, whose rows carry theirs, is held as stored, and what you save after showing
it is what you opened, with those ids. A row that is not an object, or whose `_id` is not a string,
is replaced as any form replaces it, by an object with a minted id. Nothing is touched, so no error
is shown;
`engine.validate()` still answers if you ask. Opened with nothing, it is an empty record rather
than a new form, and `engine.submit()` throws
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

It is a view, not access control: anybody able to open the form can open it without the flag, so
your server still decides who may read the record and refuses a write it did not authorise.

Showing many records of one form, compile its rules once with `prepareForm(schema)` and hand
`prepared` to each engine, read-only or not
([compiled once for many engines](/docs/concepts/logic/#compiled-once-for-many-engines)).

### Content of your own under a field

`fieldAddition` draws something of yours under a field, inside the form: a summary of the record a
lookup points to, a link that opens it. It is called with each field's path, a row's field by its
own (the path its wrapper carries in `data-formancy-field-path`), and what it returns is drawn as
the last thing in that field's wrapper, after its label, help, control and error, in a
`data-formancy-part="field-addition"` the themes dress. Return nothing and nothing is drawn, not
even the wrapper. It is not asked about text that is no question, a list as a whole, or a field
that a control of your own draws. The content renders inside the form, so it reads the field with `useField`
([0233](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0233-a-host-may-add-content-under-a-field.md)):

```tsx
function Customer({ path }: { path: string }) {
  const field = useField(path)
  return field.value == null ? null : <a href={`/customers/${String(field.value)}`}>Open the customer</a>
}

const addition = (path: string) => (path === 'customer' ? <Customer path={path} /> : null)

<FormancyForm fieldAddition={addition} />
```

Your buttons there wear the theme's quiet dress. The one that matters says so with
`data-formancy-action="main"`, and wears what the button that sends wears
([0307](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0307-a-host-says-which-of-its-buttons-under-a-field-is-the-main-one.md)).

Keep the function a constant, outside the component or in `useCallback`: a new one on every render
redraws every field's addition. It adds no role and no name, and no control is described by it:
your links and buttons carry their own names. In a matrix or a ranking, which are drawn as a
fieldset disabled with its field, your controls are disabled with the field. It is drawn in a form
opened read-only too, and under a field a rule computes, where the engine takes no answer: a control
of yours that changes one reads `field.readOnly` first and draws nothing then
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

### Content of your own beside a field's control

`fieldBeside` draws something of yours beside a field's box, on the box's own line: a button that
opens the record a lookup points to, or one that clears the answer. It is called with the path of
each select and each typeahead, a row's by its own, and what it returns is drawn after the box, the
two in a `data-formancy-part="field-control-row"` and yours in a
`data-formancy-part="field-beside"`. Every theme draws a button there with the box as one field;
anything else is laid out on the box's line and not dressed. The field's status and error stay under
the box. Return nothing and nothing is wrapped, so the field is drawn as without it. No other
control asks: a text field, a select whose source the deployment lacks and the fieldsets draw no row,
and nor does a field drawn as its answer — one a rule computes, and every select and typeahead of a
form opened read-only — so nothing of yours is drawn beside a field that takes no answer
([0237](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0237-a-host-may-add-content-beside-a-fields-control.md)):

```tsx
const CROSS = 'M4.28 3.22 8 6.94l3.72-3.72 1.06 1.06L9.06 8l3.72 3.72-1.06 1.06L8 9.06l-3.72 3.72-1.06-1.06L6.94 8 3.22 4.28z'

function Clear({ path }: { path: string }) {
  const field = useField(path)
  const unavailable = field.value == null || field.disabled
  return (
    <button
      type="button"
      aria-label="Clear the country"
      title="Clear the country"
      aria-disabled={unavailable ? 'true' : undefined}
      onClick={() => {
        if (!unavailable) field.setValue(null)
      }}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d={CROSS} />
      </svg>
    </button>
  )
}

const beside = (path: string) => (path === 'country' ? <Clear path={path} /> : null)

<FormancyForm fieldBeside={beside} />
```

A button there is the box's height and at least 44px wide, and an `svg` in it is sized to the text
and filled in the button's colour, so an icon needs no styling of yours. The themes draw it
unavailable as `:disabled` and as `aria-disabled="true"`; the second keeps it in the keyboard's
order, so a button that becomes unavailable while the keyboard is on it, as a Clear does once
pressed, keeps the keyboard rather than dropping it to the page.

Give content for a path or nothing, and keep to it: content for a path that had none, or none for
one that had some, draws the box again, and a person in it loses the keyboard. To show nothing for a
while, give a component that draws nothing, which keeps the box, and whose empty place every theme
hides. Keep the function a constant, as for `fieldAddition`. It adds no role and no name and
describes no control, and it disables nothing: beside a field a rule disables your button stays
operable, so one that changes the answer reads `field.disabled` first, as the Clear above does.

## The form's own words, in its language

The questions are yours. The words around them — Next, Back, Submit, a repeater's Add and
Remove and which row a button acts on, the error summary's heading, and what a field
announces while a file is sent or a list is searched — are the renderer's, and they are in
the language the questions are read in: the engine's locale when the document has a catalogue
for it, and the document's default when it has not — never the browser's. Build the engine in
German and the buttons are German; English, German and French ship.

```tsx
const engine = createFormEngine({ schema, locale: 'de', capabilities })

<FormancyProvider engine={engine}>
  <FormancyForm />   {/* "Weiter", "Zurück", "Absenden" */}
</FormancyProvider>
```

A language that does not ship, or a word you want said differently, is yours to give, by
locale, a message at a time. What you leave out of German or French is ours, and of a language that
does not ship, English. English is a language like the others: `en` changes it, on a form with no catalogue too.

```tsx
import type { FormWordsByLocale } from '@formancy/react'

// A constant: a new object on every render is a new language for every control below.
const WORDS: FormWordsByLocale = {
  it: { 'form.next': 'Avanti', 'form.back': 'Indietro', 'form.submit': 'Invia' },
  de: { 'form.submit': 'Senden' },
  en: { 'form.submit': 'Send' },
}

<FormancyProvider engine={engine} words={WORDS}>
```

A number field that groups or shows places (`grouping`, `decimals`) writes its number with the
separators of the locale the form is read in, `1.234,50` in German. Where your readers write
numbers otherwise — your printed records group with `'` — give the two characters once, for the
whole form; the field's box, the error under it, the answers checked before sending all use them
([0254](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)):

```tsx
import type { NumberSeparators } from '@formancy/react'

// A constant, as the words are.
const SEPARATORS: NumberSeparators = { group: "'", decimal: '.' }

<FormancyProvider engine={engine} numberSeparators={SEPARATORS}>
```

Two that an entry could not tell apart, `.` for both, are refused with a `RangeError`.

Every id, with its English, is `FORM_WORDS` in `@formancy/core/words`; `FORM_WORDS_DE` and
`FORM_WORDS_FR` are the shipped translations. Your own words still win where you gave them:
`submitLabel` names the submit button, and a repeater's `addLabel` and `removeLabel` in the
document name its buttons. A component of your own reads the same words with `useFormText()`.
`ResumeNotice` speaks the form's language inside the form's `FormancyProvider`, and English
outside it. A field's errors are said in the same language: the engine reports a code, such
as `minLength`, and the field shows "Enter at least 5 characters." with its own limit in it —
`error.minLength` among those ids, changed like any other word
([0191](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0191-an-error-is-said-not-coded.md)). One thing is not the renderer's to translate: `addLabel` is a plain string in
one language
([0171](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).

## Two of the same form on one page

Element ids come from the engine, minted from the form's `id` — which is what
makes them deterministic and stable under server rendering. Two engines built
from one schema therefore mint **identical** ids, and a duplicate id does not
merely duplicate: `<label for>` resolves to the first match in the document, so
every control in the second form loses its accessible name.

Pass `formId` when one page shows the same form twice:

```ts
const first = createFormEngine({ schema, formId: 'applicant-1', capabilities })
const second = createFormEngine({ schema, formId: 'applicant-2', capabilities })
```

It changes nothing about the document — same schema, same hash, and a submission
still binds to the version it was rendered against. Leave it out for the usual
case of one form on a page and the form's own `id` is used.

The [playground](https://formancy.ai/playground/) does exactly this: beside the form it draws a second one, of
the translation somebody is writing, under an id of its own.

## Why `capabilities` is required

The engine never reads an ambient clock or random source. `now()`, `today()`
and `random()` in expressions are **injected** through the `capabilities`
option, and the engine refuses to start without one when the schema has logic
rules.

This is not ceremony. The server replays every submission through the same
engine to recompute calculated values and strip hidden branches — and a replay
is only meaningful if the same expression over the same values produces the
same result, byte for byte. A clock read inside the engine would make that
impossible, so the clock is handed in from outside: `Date.now` in the browser,
one pinned clock per request on the server. Each capability is drawn **once per
evaluation pass** and frozen, so a form with fifty computed fields agrees with
itself about what time it is.

Who is filling the form in arrives the same way. A rule may ask `hasRole("reviewer")`,
and the host answers with `roles`, a function returning the viewer's roles as a list
of strings:

```tsx
const roles = form.roles // what GET /f/:path handed out, only for a form that asks
const engine = createFormEngine({
  schema,
  capabilities: {
    now: () => Date.now(),
    today: () => new Date().toISOString().slice(0, 10),
    random: () => Math.random(),
    // Absent for a form that does not ask: a roles() answering nothing is refused.
    ...(roles === undefined ? {} : { roles: () => roles }),
  },
})
```

A form whose rules call `hasRole` refuses to start without `roles`, because a
`disabled` rule that fails leaves its field enabled: `!hasRole("reviewer")` over a
viewer nobody named would unlock the field it was written to lock. A preview with
nobody signed in passes `roles: () => []`. The list is believed as it is handed. For
a form served by `@formancy/server`, take it from the `roles` its read of the form
returns — the list its replay will judge the response by, which a deployment names
with `senderRoles`; a host of its own takes it from wherever it already knows who is
signed in. Keep it answering for the engine's life, and build a new engine when the
viewer changes — see [Who is filling the form in](/docs/concepts/logic/#who-is-filling-the-form-in).

## Bring your own markup

`useField` binds one field and re-renders exactly when that field's snapshot
changes — the engine's snapshots are identity-stable, which is what lets
`useSyncExternalStore` work without memoisation. The binding carries prop
getters with all the ARIA wiring precomputed:

```tsx
import { useField } from '@formancy/react'

function EmailField({ path, label }: { path: string; label: string }) {
  const field = useField(path)
  if (!field.visible) return null
  return (
    <div>
      <label {...field.labelProps}>{label}</label>
      <input
        type="email"
        {...field.controlProps}
        value={typeof field.value === 'string' ? field.value : ''}
        onChange={(event) => field.setValue(event.target.value)}
        onBlur={() => field.touch()}
      />
      {field.touched && field.errors.length > 0 ? (
        <p {...field.errorProps}>{field.errors.join(', ')}</p>
      ) : null}
    </div>
  )
}
```

Register it for one path — or for a whole type — and `FormancyForm` will use it
instead of the default:

```tsx
<FormancyForm registry={{ byPath: { email: EmailField } }} />
```

Per-path entries beat per-type entries beat the built-in defaults. A design
system replaces the entire visual layer by handing in a registry, without
forking anything.

Put the field's id on what you draw. `controlProps.id` is the engine's control id, and the
links in `<ErrorSummary />`, and a submit through `useSubmit()` that fails, move focus by it.
Spread it on the control, or, for a field answered by several controls, as a radio group or a
set of tick boxes is, put `field.ids.control` on the group around them: a group takes no focus,
so focus moves to the first control inside. A component that draws the id nowhere is a field
the summary names and cannot take anybody to. The built-in controls do the same — a group
carries it on its fieldset, and a signature on the box its name is typed into
([0186](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)).

A choice of your own draws what is on offer now. An `offered` rule can withdraw one of a field's
options while its condition is false: `field.withdrawn` lists them, and `withoutWithdrawn(options, field)`
from `@formancy/core` is what the shipped controls draw by — every option but the withdrawn ones,
except the field's own value, which stays listed, chosen. A control drawing `def.options` as they
are lets anybody choose what the rule withdraws
([0262](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

A field a `computed` rule writes has `field.readOnly` set, and `setValue` on it
does nothing: its value is the rule's. Draw it with `readOnly` as the built-in
controls do, or the person types into a box that does not keep what they type
([logic](/docs/concepts/logic/#a-computed-field-is-read-only)). A control you register by type for
a type with no read-only box — a tick box, a choice, a list — is not mounted for such a field: the
renderer draws its answer in words instead. Register it for the field's path to draw it yourself.

In a form opened read-only every field has `field.readOnly` set, and a control registered for a
field's path is mounted for it there too: draw it read-only, as the built-in controls are, since
nothing set on it takes. `field.computed` says which of them a rule computes: round a number to
its places by it, as the built-in box does, so a person's answer keeps every digit, read-only or not
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

## A time or an instant of your own, at a precision

`TypedTemporalInput` is the box a `time` or a `datetime` with a `precision` is typed into, without
the form around it: the control `FormancyForm` draws for such a field, for a host that keeps the
answer itself, in a form library or a settings screen of its own. It takes the stored answer and
reports the stored answer, so what it hands back is what you keep and what you pass in again.

```tsx
import { TypedTemporalInput } from '@formancy/react'

<TypedTemporalInput
  type="datetime"
  precision={3}
  value={answer} // '' or an instant such as 2026-11-15T13:03:27.415Z
  onChange={(next) => setAnswer(next ?? '')} // null when it is emptied
  aria-label="Started"
/>
```

- `type` is `time` or `datetime`, and `precision` is 0 to 9, the field's own.
- `value` is the stored answer, and `onChange` receives the stored answer, or `null` when the box is
  emptied. A `datetime` is typed on the person's own clock and reported as the UTC instant, its
  fraction copied digit for digit; an entry that stops short is reported as the text typed, for a
  shape check to refuse, never completed.
- `readOnly`, `placeholder`, `ref` and the other props of an `input` — `id`, `name`, `aria-*`,
  `onBlur` — are passed to the box. Its placeholder is the mask unless you give one. The props
  type leaves out the ones the control decides: `type`, always `text`; `inputMode`, `numeric`;
  `value` and `defaultValue`, which `value` above replaces; and `onChange`, `onPaste` and
  `onDrop`, through which it reads what is typed, pasted and dropped.
- It reports only what the person types, pastes or drops, never on mount.

## The rest of the hook family

- `useRepeater(path)` — row count, `addRow`, `removeRow` for a repeater, and `canAdd` and
  `canRemove`, which say whether its `maxItems` and `minItems` allow one more or one fewer;
  past either, `addRow` and `removeRow` throw. On a repeater a computed rule writes, both say
  `false` and the commands do nothing
  ([0218](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md)).
  Drawing your own repeater from it, move focus yourself once a row's change is drawn. The
  shipped one takes it into a new row, into the row now in a removed one's place, or to Add when
  none is left, and keeps it on a moved row's button
  ([0219](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0219-focus-follows-a-row-a-person-adds-removes-or-moves.md)).
- `useWizard()` — page state and `next`/`back`/`goTo` for a paged form; `next`
  validates only the current page, submit validates everything.
- `useSubmit()` — returns a submit function producing `{ ok, errors }`.
- `useGoToField()` — returns a function that takes a field's path, `email` or `guests[1].name`,
  and takes the person there as the error summary's links do: to the field's page on a paged
  form, then into its control once that page is drawn — a group's first option, and past a tab
  a layout hides it behind. For a list of your own, of what is still missing, say
  ([0213](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0213-a-host-can-take-a-person-to-a-question.md)).
- `<ErrorSummary />` — the errors a user should currently see (touched and
  invalid), in document order.

Note that `errors` on a field are **codes** (`"required"`, `"minLength"`,
`"pattern"`…), not sentences: they are the engine's vocabulary, and what the API returns.
What a person reads is `errorSentence(text, def, code)` from `@formancy/core/words`, which
the shipped controls call and a control of your own can too ([0191](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0191-an-error-is-said-not-coded.md)).

## A model's edit, checked against your examples

`@formancy/builder-react` is the builder. Two of its panes belong together: `ScenarioPane`
runs a form's examples after every edit, and `PromptPane` asks your model for a change and
holds the answer for review ([agents](/docs/start/agents/)). Give them the same examples:

```tsx
import { PromptPane, ScenarioPane } from '@formancy/builder-react'

<>
  <PromptPane session={session} ask={askModel} scenarios={scenarios} initialValue={sample} />
  <ScenarioPane
    session={session}
    scenarios={scenarios}
    onChange={setScenarios}
    initialValue={sample}
  />
</>
```

`scenarios`, `initialValue` and `mode` mean the same on both. With them the prompt pane runs
the examples against the form as it is and as the answer would leave it, before anybody
presses Apply. The review's heading names each example that would stop holding, and the
status names those and any that would hold again. Apply stays enabled, because a rule
changed on purpose stops its old example holding. A rule no example pins gets no warning,
and without `scenarios` the review says nothing about examples
([0159](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0159-a-proposal-is-checked-against-the-forms-examples.md)).

A pane drawn under a tab stops its run when the tab changes. To keep a model's turn going
while the person looks elsewhere, hold the run above the tabs with `createPromptRun()` and
pass it as `run` ([agents](/docs/start/agents/)). The translations pane takes a
`createTranslationRun()` as `run`, and the scenario pane a `createDraftRun()` as `drafting`, for
the same reason
([0164](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)).

## Examples, drafted from what you say the form should do

A form with no examples gets nothing from either pane. Give `ScenarioPane` a model as well as
`onChange`, and it drafts some:

```tsx
<ScenarioPane
  session={session}
  scenarios={scenarios}
  onChange={setScenarios}
  initialValue={sample}
  ask={askModel}
/>
```

The person says what the form should do, in their own words, and presses *Draft examples*.
The model is shown the form's fields — the path an example names each one by, its type, its
label and its options — the error codes the engine reports, where examples start and those
words. It is never shown a rule, a pattern, a bound or which fields are required: a model
shown the rule writes the example the rule passes, and that example agrees with the rule
whether it is right or wrong.

Each draft is listed with what it sets and expects, and with the engine's verdict on the form
as it is now — run with the pane's own `initialValue` and `mode`, so it is the verdict the
list gives it once kept, recomputed when the form changes.
Nothing reaches `onChange` until *Keep*. A draft that does not hold can be kept: that is the
person saying the example is right and the form is not. A name already in the list, or a
field the form does not have, cannot be kept. Items of the answer that are not examples are
listed with why, and do not cost the rest; a model that declines has its reason quoted. With
a relay as `ask`, the request is carried by hand like the prompt pane's
([agents](/docs/start/agents/)), and the part tells the person to start a new chat for it: a
model that has already seen the form there has seen its rules. One relay for both panes
carries one turn, so whichever asks second is told another request is waiting.
`ScenarioDrafts` is the part on its own, for a host that places it elsewhere
([0162](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).

Next: [self-host the backend](/docs/start/self-hosting/) and post the form's
submissions to it, or read [how the schema is structured](/docs/concepts/schema/).
