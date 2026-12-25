<script setup lang="ts">
import { computed } from 'vue'
import { showsNumberDisplay } from '@formancy/spec'
import { useFormEngine } from '../context.js'
import { useField } from '../use-field.js'
import { vAnswer } from './answer-in-box.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'
import ShownNumberInput from './shown-number-input.vue'

/**
 * A number field's own box, for a field no widget draws as a scale: the browser's number box, unless the field says how its number is
 * shown — `grouping` or `decimals` (spec 7, 0254) — which that box cannot do.
 */
const props = defineProps<FieldComponentProps>()
const engine = useFormEngine()
const { field, setValue, touch } = useField(() => props.path)
const answer = computed(() => (typeof field.value.value === 'number' ? String(field.value.value) : ''))
const placeholder = computed(() => engine.text(field.value.def.placeholder))

const type = (event: Event): void => {
  const box = event.target as HTMLInputElement
  setValue(box.value === '' ? null : box.valueAsNumber)
}
</script>

<template>
  <FieldShell :path :field :label>
    <ShownNumberInput v-if="showsNumberDisplay(field.def)" :field :placeholder @answer="setValue" @leave="touch" />
    <input
      v-else
      v-answer="answer"
      type="number"
      v-bind="field.props.control"
      :placeholder
      :autocomplete="field.def.autocomplete"
      :readonly="field.readOnly"
      @input="type"
      @blur="touch"
    />
  </FieldShell>
</template>
