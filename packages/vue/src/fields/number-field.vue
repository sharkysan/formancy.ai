<script setup lang="ts">
import { computed } from 'vue'
import { useFormEngine } from '../context.js'
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import NumberInput from './number-input.vue'
import type { FieldComponentProps } from './registry.js'

/**
 * A number field's own box, for a field no widget draws as a scale. A box of text, and not the browser's number input, which drops what it does not take
 * without saying so: an English Chrome stored 50050 for `500,50` (0325).
 */
const props = defineProps<FieldComponentProps>()
const engine = useFormEngine()
const { field, setValue, touch } = useField(() => props.path)
const placeholder = computed(() => engine.text(field.value.def.placeholder))
</script>

<template>
  <FieldShell :path :field :label>
    <NumberInput :field :placeholder @answer="setValue" @leave="touch" />
  </FieldShell>
</template>
