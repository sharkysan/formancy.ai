<script setup lang="ts">
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import { putBack } from './put-back.js'
import type { FieldComponentProps } from './registry.js'

/** One tick: yes, or no. */
const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)

const tick = (event: Event): void => {
  const box = event.target as HTMLInputElement
  setValue(box.checked)
  putBack(() => (box.checked = field.value.value === true))
}
</script>

<template>
  <FieldShell :path :field :label>
    <!--
      `widget: "toggle"` is a part's name and NOT `role="switch"`. ARIA's switch means a control that takes effect when it is operated, and a
      field sets a value submitted later or never. A role is not paint either: the switch is the theme's, and this stays a checkbox.
    -->
    <input
      type="checkbox"
      v-bind="field.props.control"
      :data-formancy-part="field.def.widget === 'toggle' ? 'toggle' : undefined"
      :checked="field.value === true"
      @change="tick"
      @blur="touch"
    />
  </FieldShell>
</template>
