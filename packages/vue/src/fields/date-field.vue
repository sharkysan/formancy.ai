<script setup lang="ts">
import { computed } from 'vue'
import { useField } from '../use-field.js'
import { vAnswer } from './answer-in-box.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'

/** A calendar day, `YYYY-MM-DD`. */
const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)
const answer = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
</script>

<template>
  <FieldShell :path :field :label>
    <input
      v-answer="answer"
      type="date"
      v-bind="field.props.control"
      :autocomplete="field.def.autocomplete"
      :readonly="field.readOnly"
      @input="setValue(($event.target as HTMLInputElement).value || null)"
      @blur="touch"
    />
  </FieldShell>
</template>
