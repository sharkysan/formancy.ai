<script setup lang="ts">
import { computed } from 'vue'
import { withoutWithdrawn } from '@formancy/core'
import { useField } from '../use-field.js'
import GroupShell from './group-shell.vue'
import OptionLabel from './option-label.vue'
import { putBack } from './put-back.js'
import type { FieldComponentProps } from './registry.js'
import { useResolvedOptions } from './resolved-options.js'

/** One answer from a few, each to be seen: radios in a group. */
const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)
const all = useResolvedOptions(field)
// What can be newly chosen: an option an `offered` rule withdraws is not, unless it is the answer (0262).
const options = computed(() => withoutWithdrawn(all.value, field.value))

const choose = (event: Event, value: string): void => {
  const group = (event.target as HTMLElement).closest('fieldset')
  setValue(value)
  putBack(() => group?.querySelectorAll('input').forEach((radio) => (radio.checked = radio.value === field.value.value)))
}
</script>

<template>
  <GroupShell :path :field :label>
    <span v-for="option in options" :key="option.value" data-formancy-part="radio-option">
      <!-- Each radio is disabled by itself: the engine takes a value set on a disabled field, so the element is all that keeps a rule's `disabled` (0210). -->
      <input
        :id="`${field.ids.control}:${option.value}`"
        type="radio"
        :name="field.props.control.name"
        :value="option.value"
        :checked="field.value === option.value"
        :disabled="field.disabled"
        @change="choose($event, option.value)"
        @blur="touch"
      />
      <label :for="`${field.ids.control}:${option.value}`"><OptionLabel :option /></label>
    </span>
  </GroupShell>
</template>
