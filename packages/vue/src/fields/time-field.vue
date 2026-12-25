<script setup lang="ts">
import { computed } from 'vue'
import { useField } from '../use-field.js'
import { vAnswer } from './answer-in-box.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'
import TypedTemporalField from './typed-temporal-field.vue'

/**
 * A time of day, as `HH:MM`; with a `precision` it is typed into its own shape, since no box of the browser's holds a seventh digit.
 *
 * The browser's own box shows a twelve-hour clock where the reader expects one, and hands out `HH:MM` whatever it shows. No `step`, so it offers no
 * seconds, which the answer has none of. The bounds are handed to it as well as checked by the engine, whose check is the truth: this lets the
 * platform grey out what it will not take.
 */
const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)
const answer = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
const bound = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)
</script>

<template>
  <TypedTemporalField v-if="typeof field.def.precision === 'number'" :path :label type="time" />
  <FieldShell v-else :path :field :label>
    <input
      v-answer="answer"
      type="time"
      v-bind="field.props.control"
      :readonly="field.readOnly"
      :min="bound(field.def.earliest)"
      :max="bound(field.def.latest)"
      @input="setValue(($event.target as HTMLInputElement).value || null)"
      @blur="touch"
    />
  </FieldShell>
</template>
