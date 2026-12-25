<script setup lang="ts">
import { computed } from 'vue'
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'
import type { Scale } from './scale.js'

/** A scale to slide along. */
const props = defineProps<FieldComponentProps & { scale: Scale }>()
const { field, setValue, touch } = useField(() => props.path)
// With no answer the thumb stands in the middle, as the browser puts it. The engine is told nothing of that, so `required` still asks.
const shown = computed(() => (typeof field.value.value === 'number' ? field.value.value : props.scale.min + (props.scale.max - props.scale.min) / 2))
</script>

<template>
  <FieldShell :path :field :label>
    <div data-formancy-part="slider">
      <input
        type="range"
        v-bind="field.props.control"
        :min="scale.min"
        :max="scale.max"
        :step="scale.step"
        :value="shown"
        @input="setValue(($event.target as HTMLInputElement).valueAsNumber)"
        @blur="touch"
      />
      <!-- A span and no `<output>`, which is a live region: every step of a drag would be announced on top of what the slider says itself. -->
      <span data-formancy-part="slider-value" aria-hidden="true">{{ shown }}</span>
    </div>
  </FieldShell>
</template>
