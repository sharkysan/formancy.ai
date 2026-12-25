<script setup lang="ts">
import { computed } from 'vue'
import type { TypedTemporalType } from '@formancy/spec'
import { useFormEngine } from '../context.js'
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'
import TypedTemporalInput from './typed-temporal-input.vue'

/** A time or an instant that declares a `precision`: the shell and the engine round the box itself, which a host may draw on its own. */
const props = defineProps<FieldComponentProps & { type: TypedTemporalType }>()
const engine = useFormEngine()
const { field, setValue, touch } = useField(() => props.path)
const answer = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
</script>

<template>
  <FieldShell :path :field :label>
    <TypedTemporalInput
      v-bind="field.props.control"
      :type
      :precision="field.def.precision ?? 0"
      :model-value="answer"
      :readonly="field.readOnly"
      :placeholder="engine.text(field.def.placeholder)"
      @update:model-value="setValue"
      @blur="touch"
    />
  </FieldShell>
</template>
