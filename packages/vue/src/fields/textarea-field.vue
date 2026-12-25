<script setup lang="ts">
import { computed } from 'vue'
import { useFormEngine } from '../context.js'
import { useField } from '../use-field.js'
import CharacterCount from './character-count.vue'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'

const props = defineProps<FieldComponentProps>()
const engine = useFormEngine()
const { field, setValue, touch } = useField(() => props.path)
const shown = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
</script>

<template>
  <FieldShell :path :field :label>
    <!-- What the answer is, for a browser to fill (WCAG 1.3.5, 0195); absent, no attribute. -->
    <textarea
      v-bind="field.props.control"
      :placeholder="engine.text(field.def.placeholder)"
      :autocomplete="field.def.autocomplete"
      :readonly="field.readOnly"
      :value="shown"
      @input="setValue(($event.target as HTMLTextAreaElement).value)"
      @blur="touch"
    />
    <CharacterCount :field />
  </FieldShell>
</template>
