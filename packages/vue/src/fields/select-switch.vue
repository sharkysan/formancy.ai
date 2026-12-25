<script setup lang="ts">
import { useField } from '../use-field.js'
import type { FieldComponentProps } from './registry.js'
import SelectField from './select-field.vue'
import TypeaheadField from './typeahead-field.vue'

/** One answer from a list is the browser's own, or a box that narrows it by typing where the author asked for one. */
const props = defineProps<FieldComponentProps>()
const { field } = useField(() => props.path)
</script>

<template>
  <TypeaheadField v-if="field.def.widget === 'typeahead'" :path :label />
  <SelectField v-else :path :label />
</template>
