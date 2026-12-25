<script setup lang="ts">
import { computed } from 'vue'
import { optionsStatus } from '@formancy/core/words'
import { useFormText } from '../context.js'
import { FieldControlRow } from '../host-content.js'
import { useField } from '../use-field.js'
import { useSourcedOptions } from '../use-sourced-options.js'
import FieldShell from './field-shell.vue'
import OptionsUnavailable from './options-unavailable.vue'
import { putBack } from './put-back.js'
import type { FieldComponentProps } from './registry.js'

/** One answer from a list, in the browser's own. */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue, touch } = useField(() => props.path)
// Asked with nothing typed, since there is nowhere to type: the list is whatever the source answers to that, and the line below says what it leaves out.
const { options, remote, retry } = useSourcedOptions({ path: () => props.path, field }, '')
const chosen = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
const said = computed(() =>
  remote.value === null
    ? ''
    : // Open whenever it is enabled, as far as the sentence goes: the browser's list says nothing when it opens (0177).
      optionsStatus(text, { control: 'select', open: true, disabled: field.value.disabled, query: '', ...remote.value }),
)

const choose = (event: Event): void => {
  const list = event.target as HTMLSelectElement
  setValue(list.value === '' ? null : list.value)
  putBack(() => (list.value = chosen.value))
}
// A source that failed is asked again as the person moves to the field: their own act, and no timer that speaks up on a schedule.
const enter = (): void => {
  if (remote.value?.failed === true) retry()
}
</script>

<template>
  <FieldShell :path :field :label>
    <OptionsUnavailable v-if="remote?.unavailable === true" :id="field.props.control.id" :field />
    <template v-else>
      <FieldControlRow :path>
        <select v-bind="field.props.control" :autocomplete="field.def.autocomplete" :value="chosen" @change="choose" @focus="enter" @blur="touch">
          <!-- No answer yet. Without it the browser chooses the first option by itself, which the engine never heard of. -->
          <option value="" />
          <!-- Marked as chosen here too: a server knows no list's value, and its page would show each answered one empty. -->
          <option v-for="option in options" :key="option.value" :value="option.value" :selected="option.value === chosen">{{ option.label }}</option>
        </select>
      </FieldControlRow>
      <!-- Never the error's place, which has the engine's verdict: a source that is down is no wrong answer. -->
      <p v-if="remote !== null" role="status" data-formancy-part="select-status">{{ said }}</p>
    </template>
  </FieldShell>
</template>
