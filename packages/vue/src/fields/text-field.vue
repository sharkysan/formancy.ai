<script setup lang="ts">
import { computed } from 'vue'
import { answerFromText, formatMasked, maskIsNumeric, maskPlaceholder } from '@formancy/spec'
import { useFormEngine } from '../context.js'
import { useScanner } from '../scanning.js'
import { useField } from '../use-field.js'
import CharacterCount from './character-count.vue'
import FieldShell from './field-shell.vue'
import { applyMaskedEdit } from './masked-edit.js'
import type { FieldComponentProps } from './registry.js'
import ScanButton from './scan-button.vue'

/** A single-line answer. */
const props = defineProps<FieldComponentProps>()
const engine = useFormEngine()
const { field, setValue, touch } = useField(() => props.path)

/*
 * With a mask, the control shows the answer in its shape and the answer holds only what was typed into the positions.
 * Where a typed, deleted or pasted character lands is `editMasked`'s, in `@formancy/spec`, which every binding calls — two
 * answers to one keystroke would be the drift 0091 exists to prevent (0125).
 */
const mask = computed(() => field.value.def.mask)
const answer = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
const shown = computed(() => (mask.value === undefined ? answer.value : formatMasked(mask.value, answer.value)))

const type = (event: Event): void => {
  const input = event.target as HTMLInputElement
  setValue(mask.value === undefined ? input.value : applyMaskedEdit(input, mask.value, answer.value, event))
}

const scan = useScanner()
// Stored as typing it would be, and then touched, so that one the field's pattern refuses says why: left out, it would look as though nothing had been read. A mask reads it
// as it reads what is pasted. Without its line breaks, which a code can hold and a box of one line takes out of everything typed or pasted.
const scanned = (text: string): void => {
  setValue(mask.value === undefined ? text.replace(/[\r\n]/g, '') : answerFromText(mask.value, text))
  touch()
}
</script>

<template>
  <FieldShell :path :field :label>
    <!--
      `autocomplete` is what the answer is, for a browser to fill (WCAG 1.3.5, 0195). `readonly` and never disabled for a
      computed field, whose value is the engine's: it is still reached and read (0181). The placeholder is the author's
      example when there is one (0196), else the mask's shape, and a keypad when every position takes a digit.
    -->
    <input
      type="text"
      v-bind="field.props.control"
      :autocomplete="field.def.autocomplete"
      :readonly="field.readOnly"
      :value="shown"
      :placeholder="engine.text(field.def.placeholder) ?? (mask === undefined ? undefined : maskPlaceholder(mask))"
      :inputmode="mask !== undefined && maskIsNumeric(mask) ? 'numeric' : undefined"
      @input="type"
      @blur="touch"
    />
    <ScanButton v-if="field.def.widget === 'scanner' && scan !== undefined" :scan :path :label :disabled="field.disabled" :store="scanned" />
    <CharacterCount :field />
  </FieldShell>
</template>
