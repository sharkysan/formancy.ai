<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/vue

The Vue binding for formancy: composables over the engine's snapshot protocol, plus
unstyled components you can keep or replace entirely.

Requires Vue 3.5.2 or later 3. A renderer and no builder: a form made in the React or the
Angular builder, or by hand, is drawn here as it is.

## Use

```vue
<script setup lang="ts">
import { ErrorSummary, FormancyForm, FormancyProvider } from '@formancy/vue'
import type { SubmitOutcome } from '@formancy/vue'
import { engine } from './engine'

const sent = (outcome: SubmitOutcome): void => {
  if (outcome.ok) console.log(outcome.data)
}
</script>

<template>
  <FormancyProvider :engine="engine">
    <ErrorSummary />
    <FormancyForm @submit="sent" />
  </FormancyProvider>
</template>
```

`FormancyForm` draws pages, lists of rows and a submit from the document. Swap any control
through its `registry`: an entry for a path comes before one for a type, and that before the
built-in control. Content of your own goes into the slots `field-addition`, under a field, and
`field-beside`, beside its box. Where a file goes, what a scanner reads and what a list from
elsewhere holds is provided under `uploaderKey`, `scannerKey` and `optionsSourcesKey`.

## Three decisions

**Typing in one field does not draw its neighbours again.** `useField` is a ref that changes
when that field's snapshot does; a test counts the drawings.

**The markup is yours.** The engine composes every id and ARIA attribute, so a control of your
own is as correct as the built-in one:

```vue
<script setup lang="ts">
import { useField } from '@formancy/vue'

const { field, setValue, touch } = useField('email')
</script>

<template>
  <label v-bind="field.props.label">Email</label>
  <input
    v-bind="field.props.control"
    :value="field.value ?? ''"
    @input="setValue(($event.target as HTMLInputElement).value)"
    @blur="touch"
  />
</template>
```

**Nothing is compiled in the page.** The templates are compiled before the package is
published, so it runs under a content security policy that makes no code from text.

Also exported: `useRepeater`, `useWizard`, `useSubmit` (which moves focus to the first problem,
or leaves it to a mounted `ErrorSummary`), `useAnswers`, `useGoToField`, `useFormText`, `ResumeNotice`,
`RichText` and `TypedTemporalInput`.

It passes the shared conformance suite and every case beside it, as the React and the Angular
renderer do. A form drawn on a server is taken over in the browser as it is. Not tried: Nuxt.

Docs: `apps/docs` (Quickstart: Vue).
