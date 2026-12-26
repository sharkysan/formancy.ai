<script setup lang="ts">
import { onBeforeUpdate, provide, ref, shallowReactive } from 'vue'
import { useFormEngine } from './context.js'
import { FORM_OPTIONS } from './fields/registry.js'
import type { Registry, SubmitOutcome } from './fields/registry.js'
import FieldList from './form/field-list.vue'
import FormEnd from './form/form-end.vue'
import PagedForm from './form/paged-form.vue'
import ReviewAnswers from './form/review-answers.vue'
import SubmitButton from './form/submit-button.vue'
import { HOST_CONTENT } from './host-content.js'
import type { HostContent } from './host-content.js'
import { useGoToField } from './use-go-to-field.js'

/** The whole form, from the engine: a control for each field, and a button that sends it. */
const props = defineProps<{
  /** What a field is called where the model does not say, by its path; a row's field by its template, `items[].name`. */
  labels?: Record<string, string> | undefined
  registry?: Registry | undefined
  /**
   * An entry of the document's `layouts` to draw instead of the order of the model: `"web"`, `"print"`, whatever it has. One it does not have is a mistake in the host, and the
   * form is drawn in the order of the model rather than not at all.
   */
  layout?: string | undefined
  submitLabel?: string | undefined
  /**
   * Whether no button is drawn that sends the form, for a host that sends it with one of its own: `useSubmit` does what ours does, the focus and the page of the
   * first problem included. "Check your answers" stays where it is asked for, and nothing follows the answers.
   */
  hideSubmit?: boolean
  /** Whether the answers are shown in words before they are sent, each with a way back to its question (0204). */
  review?: boolean
}>()
const emit = defineEmits<{ submit: [outcome: SubmitOutcome] }>()
const slots = defineSlots<{
  /** The host's own content under a field, by the field's path: in the field's wrapper, after all it says of itself (0233). */
  'field-addition'?: (at: { path: string }) => unknown
  /** The host's own content beside the box of a select or a typeahead, on its line (0237). */
  'field-beside'?: (at: { path: string }) => unknown
}>()

const engine = useFormEngine()
provide(FORM_OPTIONS, props)

const paged = engine.wizard() !== undefined
const reviewing = ref(false)
const goToField = useGoToField()
const change = (field: string): void => {
  reviewing.value = false
  goToField(field)
}
// A submit that is refused from the review is refused for something on a page, which has to be shown for the problem to be there to see.
const failed = (page: number): void => {
  reviewing.value = false
  engine.wizard()?.goTo(page)
}

// Vue changes the slots in place when the host draws again and tells nobody below: a slot under a `v-if` never appeared, and
// one in a `v-for` kept the row it was first drawn for. A copy does tell, and only where a slot is another function.
const host = shallowReactive<HostContent>({})
const follow = (): void => {
  host['field-addition'] = slots['field-addition'] as HostContent['field-addition']
  host['field-beside'] = slots['field-beside'] as HostContent['field-beside']
}
follow()
onBeforeUpdate(follow)
provide(HOST_CONTENT, host)
</script>

<template>
  <ReviewAnswers v-if="reviewing" @change="change">
    <SubmitButton v-if="!hideSubmit" :label="submitLabel" @submit="(outcome) => emit('submit', outcome)" @failed="failed" />
  </ReviewAnswers>
  <PagedForm
    v-else-if="paged"
    :layout
    :review
    :hide-submit
    :submit-label="submitLabel"
    @submit="(outcome) => emit('submit', outcome)"
    @review="reviewing = true"
  />
  <template v-else>
    <FieldList :layout />
    <FormEnd :review :hide-submit :submit-label="submitLabel" @submit="(outcome) => emit('submit', outcome)" @review="reviewing = true" />
  </template>
</template>
