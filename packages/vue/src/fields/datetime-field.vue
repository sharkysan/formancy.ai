<script setup lang="ts">
import { computed } from 'vue'
import { useField } from '../use-field.js'
import { vAnswer } from './answer-in-box.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'
import { instantAsLocal, localAsInstant } from './temporal.js'
import TypedTemporalField from './typed-temporal-field.vue'

/**
 * An instant, stored in UTC and shown and typed on the reader's own clock, because no browser has a box for a date and time with a zone. The
 * reader's zone is known at the moment they type, and at no other.
 */
const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)
const answer = computed(() => (typeof field.value.value === 'string' ? instantAsLocal(field.value.value) : ''))
</script>

<template>
  <TypedTemporalField v-if="typeof field.def.precision === 'number'" :path :label type="datetime" />
  <FieldShell v-else :path :field :label>
    <input
      v-answer="answer"
      type="datetime-local"
      v-bind="field.props.control"
      :readonly="field.readOnly"
      @input="setValue(localAsInstant(($event.target as HTMLInputElement).value))"
      @blur="touch"
    />
  </FieldShell>
</template>
