<script setup lang="ts">
import { useField } from '@formancy/vue'

/** A control of the project's own, over the engine's ids and the binding the package gives it. */
const props = defineProps<{ path: string; label: string }>()
const { field, setValue, touch } = useField(() => props.path)
</script>

<template>
  <label v-bind="field.props.label">{{ label }}</label>
  <input v-bind="field.props.control" data-own :value="field.value ?? ''" @input="setValue(($event.target as HTMLInputElement).value)" @blur="touch" />
</template>
