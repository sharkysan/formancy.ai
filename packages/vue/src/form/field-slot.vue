<script setup lang="ts">
import { computed, inject } from 'vue'
import { hasReadOnlyControl } from '@formancy/core'
import { DEFAULT_COMPONENTS } from '../fields.js'
import ComputedAnswerField from '../fields/computed-answer-field.vue'
import { FORM_OPTIONS } from '../fields/registry.js'
import { useField } from '../use-field.js'

/** One field, drawn by the component that is for it, and nothing at all while it is hidden. */
const props = defineProps<{ path: string }>()
const options = inject(FORM_OPTIONS, {})
const { field } = useField(() => props.path)

const component = computed(() => {
  const { type, readOnly, def } = field.value
  return (
    options.registry?.byPath?.[props.path] ??
    // What is read and not operated is drawn as its answer in words where its control has no read-only state, whoever gives the control for its type; a
    // host's control for this one path still comes first (0216).
    (readOnly && !hasReadOnlyControl(def) ? ComputedAnswerField : undefined) ??
    options.registry?.byType?.[type] ??
    DEFAULT_COMPONENTS[type] ??
    null
  )
})
// The model's own words first, then the host's — a row's field by its template, `items[].name` — and the path as the last resort, which is at least honest.
const label = computed(() => field.value.label ?? options.labels?.[props.path.replace(/\[\d+\]/, '[]')] ?? options.labels?.[props.path] ?? props.path)
</script>

<template>
  <!-- Out of the document, and not `display: none`: that would still ship the markup, and leak its label to whatever reads the page aloud. -->
  <component :is="component" v-if="field.visible && component !== null" :path :label />
</template>
