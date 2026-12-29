---
title: "Quickstart: Vue"
description: Render a working formancy form in Vue with createFormEngine, FormancyProvider and FormancyForm.
---

## Install

```bash
npm install @formancy/vue @formancy/core @formancy/spec @formancy/themes
```

`@formancy/vue` is on npm from `0.18.0` on. Vue 3.5.2 or later is a peer dependency. The packages are ESM-only, so Node 22.19 or
newer and any bundler from the last few years.

:::note[Beta]
The packages are published with provenance — `npm audit signatures` will tell you
which workflow run built one — and their APIs will change before 1.0. The *document
format* is frozen and stays frozen: every spec version is, and each later version only
adds. A reader **refuses** a document from a version it does not know
rather than ignoring the part it cannot read, so the version a release speaks is worth
checking against the version a document declares — `MIGRATIONS.md` lists both.
:::

This is the renderer. **There is no builder for Vue**: a form is made in the
[playground](https://formancy.ai/playground/), in the admin of the self-hosted server, or in the
React or the Angular builder, and is the same document in each. What it does with a form is held
to the same tests as the other two renderers.

## A minimal form

A form is a plain JSON document: a `model` (what the form collects) and optional `logic` (how it
behaves). Display text rides on the model as `label`, either as a literal string or as a reference
into the form's [`i18n` catalogue](/docs/concepts/schema/#words-i18n).

```vue
<script setup lang="ts">
import { createFormEngine } from '@formancy/core'
import { ErrorSummary, FormancyForm, FormancyProvider } from '@formancy/vue'
import type { SubmitOutcome } from '@formancy/vue'
import type { FormSchema } from '@formancy/spec'
import '@formancy/themes/blueprint.css'

const schema: FormSchema = {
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
}

// One engine for each form on the page, made once.
const engine = createFormEngine({
  schema,
  capabilities: {
    now: () => Date.now(),
    today: () => new Date().toISOString().slice(0, 10),
    random: () => Math.random(),
  },
})

const sent = (outcome: SubmitOutcome): void => {
  if (outcome.ok) console.log('answers to send', outcome.data)
}
</script>

<template>
  <div data-formancy-theme="blueprint">
    <FormancyProvider :engine="engine">
      <ErrorSummary />
      <FormancyForm @submit="sent" />
    </FormancyProvider>
  </div>
</template>
```

`FormancyForm` draws every field with a control that brings no style. Blueprint is one of four
[themes](https://github.com/sharkysan/formancy.ai/tree/main/packages/themes): the stylesheet and the attribute round the form are all
it takes, and without them you see bare boxes to style by their `data-formancy-part`. The form hides `invoiceNumber` until
the reason is `"invoice"`. When a rule hides a field, its answer is removed from the value by
default (`clearOnHide`), so a hidden branch cannot smuggle data into the submission.

`ErrorSummary` draws nothing until a submit is refused. Then it takes the focus and names each
problem, with a link to its field. Without one, a refused submit focuses the first field that is wrong.

**Where is `v-model`?** On fields of your own state, and not on the form's. The answers are in the engine, which works out the
rules with each of them. Read one with `useField` and all of them with `useAnswers()`, and set one with the `setValue` that
`useField` gives you ([the composables](#the-composables)). `engine.value()` in a template is asked once and never again.

**Why the engine wants `capabilities`**: a rule may ask what day it is, and the server works every
rule out again when the form arrives. A clock read inside the engine could not be asked for the same
answer twice, so it is handed in. A rule that asks who is filling the form in is given `roles` there.
[Logic](/docs/concepts/logic/#who-is-filling-the-form-in) has the whole of it.

### Another form in the same place

An engine is one form. Give `FormancyProvider` another and all inside it is drawn anew, your own
components in it included: what was half typed in a box belonged to the form before. So nothing
below the provider has to ask whether it is still the same one, and `useField` and the others take the
engine once, in `setup`.

It may come from a `ref` or a store. The provider takes the engine itself out of what Vue wraps it in. **What you hand the
engine is another matter**: `initialValue: draft.value` gives it your `ref`'s own object, and a later `draft.value.tags.push('b')`
changes an answer without the engine hearing of it. Give it a copy, `structuredClone(toRaw(draft.value))`.

### Checking the answers before sending

`<FormancyForm review />` puts a step between the last question and sending. It offers **Check your
answers**, shows every answer in words under its question, each with a **Change** that returns to it,
and sends from there
([0204](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0204-answers-can-be-checked-before-they-are-sent.md)).

### Enter sends it, in a `<form>`

formancy draws no `<form>` of its own. Put one round it, and Enter in a box does what the button does: it goes to the next page, opens the check, or sends. The page is not left
([0325](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). From the release after `0.20.0`.

```vue
<form novalidate @submit.prevent>
  <FormancyForm />
</form>
```

Stop the browser's own sending on it, as here. Our buttons do, but a form without one, read-only or with your own button outside, is sent by the browser where it has a single box: the page is left,
and the answer stands in its address.

Leave the `<form>` out where codes are read in with a scanner that types them and ends with Enter: it would send the form.

### A button of your own that sends it

Where the form stands in a page that saves it, a record with a toolbar for one, leave our button out and send the form with yours. `hide-submit` is there
from `0.19.0`, and from then on `useSubmit()` changes the page.

```vue
<!-- save-button.vue -->
<script setup lang="ts">
import { useFormEngine, useSubmit } from '@formancy/vue'

const emit = defineEmits<{ save: [answers: unknown] }>()
const engine = useFormEngine()
const submit = useSubmit()
const press = () => {
  if (submit().ok) emit('save', engine.value())
}
</script>

<template>
  <button type="button" @click="press">Save</button>
</template>
```

```vue
<FormancyProvider :engine="engine">
  <SaveButton @save="store" />
  <FormancyForm hide-submit />
</FormancyProvider>
```

It stands inside the provider and does what ours does: every question is checked, and a refused form goes to the page of the first
problem and puts the focus there, or on the error summary where you have one. What becomes of the answers is yours. On a form with several pages it can be
pressed on any of them. With `review`, **Check your answers** stays, and nothing follows the answers. As with our button, a check
that is still running is not waited for: `await engine.settle()` first where its word matters ([checks](/docs/concepts/logic/#asking-somebody-else-check)).

### Showing a record, read-only

Open the engine with `readOnly: true` over the answers, and the form shows them: every field read-only,
no submit, and nothing written into the record by opening it.

```ts
const engine = createFormEngine({ schema, initialValue: record, readOnly: true, capabilities })
```

It is a view and not access control: anybody who can open the form can open it without the flag, so
your server decides who may read the record and refuses a write it did not authorise
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

## Content of your own, in a slot

`field-addition` draws something of yours **under** a field: a summary of the record a lookup points to,
a link that opens it. `field-beside` draws something **beside the box** of a select or a typeahead, on its
line: a button that clears it. Both are given the field's path, a row's field by its own. Neither is drawn for text that is no question, a
list as a whole, or a field that a control of your own draws.

```vue
<FormancyForm @submit="sent">
  <template #field-addition="{ path }">
    <CustomerSummary v-if="path === 'customer'" :path="path" />
  </template>
  <template #field-beside="{ path }">
    <ClearButton v-if="path === 'country'" :path="path" label="Clear the country" />
  </template>
</FormancyForm>
```

Where a slot draws nothing for a path, nothing is wrapped and the field is drawn as without it. What you
draw stands inside the form, so it reads the field with `useField`:

```vue
<!-- clear-button.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useField } from '@formancy/vue'

const props = defineProps<{ path: string; label: string }>()
const { field, setValue } = useField(() => props.path)
const unavailable = computed(() => field.value.value == null || field.value.disabled)
const clear = (): void => {
  if (!unavailable.value) setValue(null)
}
</script>

<template>
  <button type="button" :aria-label="label" :aria-disabled="unavailable ? 'true' : undefined" @click="clear">
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" /></svg>
  </button>
</template>
```

It says `aria-disabled` rather than `disabled`: a button that is disabled while the keyboard is on it,
as this one is once pressed, drops the keyboard to the page. Neither slot adds a role or a name, and no
control is described by what is in it, so your links and buttons carry their own names
([0233](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0233-a-host-may-add-content-under-a-field.md),
[0237](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0237-a-host-may-add-content-beside-a-fields-control.md)).

Buttons under a field wear the theme's quiet dress. The one that matters says so with `data-formancy-action="main"`, and wears
what the button that sends wears
([0307](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0307-a-host-says-which-of-its-buttons-under-a-field-is-the-main-one.md)).

## Files, lists, scanning and formatted text

Where a file goes, what a code reader reads and what a list from elsewhere holds is your application's to
know. Each is a function you provide under its key, for one form in the component round it, or for every
form with `app.provide`:

```vue
<script setup lang="ts">
import { provide } from 'vue'
import { createRichTextEditor } from '@formancy/tiptap'
import { optionsSourcesKey, richTextEditorKey, scannerKey, uploaderKey } from '@formancy/vue'
import { upload } from './upload'
import { customers } from './customers'
import { scan } from './scan'

provide(uploaderKey, upload)
provide(optionsSourcesKey, { customers })
provide(scannerKey, scan)
provide(richTextEditorKey, createRichTextEditor)
</script>
```

| Key | For | Without it |
| --- | --- | --- |
| `uploaderKey` | a `file` field | the field says that files cannot be sent here |
| `optionsSourcesKey` | an `optionsSource` ([options from a source](/docs/concepts/options-sources/)) | the field names the source that is missing |
| `scannerKey` | the `scanner` widget ([scanning](/docs/concepts/scanning/)) | a plain text box, with no button |
| `richTextEditorKey` | a `richtext` field ([formatted text](/docs/concepts/rich-text/)) | a box with a toolbar, and the same answer |

What each function is given and returns is the same for all three renderers, and those pages describe it.

## The form's own words, in its language

The questions are yours. The words round them — Next, Back, Submit, a list's Add and Remove, what a field
says while a file is sent — are the renderer's, in the language the questions are read in: the engine's
locale where the document has a catalogue for it and the document's default where it has not, never the browser's. English, German and French ship.

```vue
<script setup lang="ts">
import { createFormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider } from '@formancy/vue'
import type { FormWordsByLocale } from '@formancy/vue'
import { capabilities, schema } from './contact-us'

const engine = createFormEngine({ schema, locale: 'de', capabilities })
const words: FormWordsByLocale = {
  it: { 'form.next': 'Avanti', 'form.back': 'Indietro', 'form.submit': 'Invia' },
  de: { 'form.submit': 'Senden' },
}
</script>

<template>
  <FormancyProvider :engine="engine" :words="words" :number-separators="{ group: '’', decimal: '.' }">
    <FormancyForm />
  </FormancyProvider>
</template>
```

`words` adds a language or changes a word, a message at a time. What you leave out of German or French is ours, and of a language
that does not ship, English.
`numberSeparators` is for readers who write numbers otherwise than the form's language does, and is used
by the boxes, the errors and the answers checked before sending alike. A component of your own reads the
same words with `useFormText()`.

## Bring your own markup

`useField` binds one field, and what it returns changes when that field does and never for its
neighbours. It carries the ids and the ARIA of the label, the control and the error, to be bound with
`v-bind`:

```vue
<!-- email-field.vue -->
<script setup lang="ts">
import { errorSentence } from '@formancy/core/words'
import { useField, useFormText } from '@formancy/vue'
import type { FieldComponentProps } from '@formancy/vue'

const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)
const text = useFormText()
</script>

<template>
  <div v-if="field.visible">
    <label v-bind="field.props.label">{{ label }}</label>
    <input
      v-bind="field.props.control"
      type="email"
      :readonly="field.readOnly"
      :value="field.value ?? ''"
      @input="setValue(($event.target as HTMLInputElement).value)"
      @blur="touch"
    />
    <p v-if="field.touched && field.errors.length > 0" v-bind="field.props.error">
      {{ field.errors.map((code) => errorSentence(text, field.def, code, field.messages)).join(' ') }}
    </p>
  </div>
</template>
```

Register it for a field, or for every field of a type, and `FormancyForm` draws with it:

```vue
<FormancyForm :registry="{ byPath: { email: EmailField } }" />
```

An entry for a path comes before one for a type, and that before the built-in control. Where a field takes no answer, a computed
tick box or a choice in a form opened read-only, an entry for its type is passed over and the answer is drawn in words; one for its
path is not. An error is a code, and `errorSentence` says it as the built-in controls do. A design system puts a whole registry there. What a control of your own owes the form:

- **Put the field's id on what you draw.** The summary's links and a refused submit bring people there by
  it. For a field answered by several controls, put `field.ids.control` on the group round them
  ([0186](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)).
- **Draw what is on offer now.** A rule can withdraw an option: `withoutWithdrawn(options, field)` from
  `@formancy/core` leaves those out, and keeps one already chosen
  ([0262](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).
- **Draw it read-only where `field.readOnly` is set**, for a computed field and in a form opened read-only.
  Nothing set on it takes, so a box that can be typed into would show what is not stored
  ([logic](/docs/concepts/logic/#a-computed-field-is-read-only)).

`TypedTemporalInput` is the box a time or an instant with a `precision` is typed into, without a form
round it, for a screen that keeps the answer itself:
`<TypedTemporalInput type="time" :precision="3" v-model="started" aria-label="Started" />`, where `started` is a
`ref<string | null>`, `null` while the box is empty.

### The composables

A page that lays everything out by itself asks for each part. All of them are called in `setup`, below a
`FormancyProvider`.

| | |
| --- | --- |
| `useField(path)` | `field`, a ref of all the engine says of it; `setValue`, `touch` |
| `useRepeater(path)` | `rows`, with a key for each row, and whether one may be added or removed; `addRow`, `removeRow`, `moveRow` |
| `useWizard()` | `position`, the page and whether there is one after and before it; `next`, `back`, `goTo`. It throws for a form with no pages |
| `useAnswers()` | a ref of all the answers, for a total or a draft that saves itself |
| `useSubmit()` | a function that checks every answer, returns `{ ok, errors }` and brings the person to the first problem. It sends nothing: the answers are `useFormEngine().value()` |
| `useGoToField()` | a function that brings the person to a question, on whichever page it is |
| `useFormEngine()` | the engine itself |
| `useFormText()` | the form's own words |

A path is a string, a path of the engine's, or a getter of one: `useField(() => props.path)` follows a prop.

## Two of the same form on one page

Element ids come from the form's `id`, so two engines over one document make the same ones, and every label
of the second form would name a control of the first. Give each a `formId`:

```ts
const first = createFormEngine({ schema, formId: 'applicant-1', capabilities })
const second = createFormEngine({ schema, formId: 'applicant-2', capabilities })
```

## `class`, a strict CSP and drawing on a server

- **`FormancyForm` takes no `class` and no `id`.** It draws several elements side by side and none round them,
  so there is none to put it on, and Vue says so in development. Put the form in an element of your own.
- **It runs under a strict content security policy.** Its templates are compiled before it is published, so
  Vue's compiler, which makes code from text, is not needed. A test runs it in Chromium with
  `script-src 'self'; style-src 'self'`.
- **It draws on a server, and the browser takes the page over as it is.** A test does so with every type of field and
  widget. A field whose options are shuffled is drawn anew, since each engine shuffles for itself, and an instant is read in the
  time zone of whoever draws it. Lists from a source are asked for in the browser alone. Nuxt is not tried.
