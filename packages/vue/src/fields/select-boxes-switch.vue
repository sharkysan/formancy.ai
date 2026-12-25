<script setup lang="ts">
import { useField } from '../use-field.js'
import type { FieldComponentProps } from './registry.js'
import SelectBoxesField from './select-boxes-field.vue'
import TagPickerField from './tag-picker-field.vue'

/** Several answers are ticks, or chips where the author asked for them. */
const props = defineProps<FieldComponentProps>()
const { field } = useField(() => props.path)
</script>

<template>
  <TagPickerField v-if="field.def.widget === 'tagpicker'" :path :label />
  <SelectBoxesField v-else :path :label />
</template>
