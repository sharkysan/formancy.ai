<script setup lang="ts">
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import { putBack } from './put-back.js'
import type { FieldComponentProps } from './registry.js'
import { stepsOf } from './scale.js'
import type { Scale } from './scale.js'

/**
 * A scale to press on: radios, and so one place for the Tab key and the arrows between, where a row of buttons would be one place each.
 *
 * The group carries the field's wiring, and is named by the label's id: a label's `for` names a control and a group is none. The help and the error are the
 * group's as well, or they would be read eleven times.
 */
const props = defineProps<FieldComponentProps & { scale: Scale }>()
const { field, setValue, touch } = useField(() => props.path)

const choose = (event: Event, value: number): void => {
  const group = (event.target as HTMLElement).closest('[role="radiogroup"]')
  setValue(value)
  putBack(() => group?.querySelectorAll('input').forEach((radio) => (radio.checked = Number(radio.value) === field.value.value)))
}
</script>

<template>
  <FieldShell :path :field :label>
    <!-- Never busy: a group that is may not be read out until it is not. -->
    <div v-bind="field.props.control" :aria-busy="undefined" role="radiogroup" :aria-labelledby="field.ids.label" data-formancy-part="rating">
      <label v-for="value in stepsOf(scale)" :key="value" data-formancy-part="rating-step" :data-chosen="value === field.value ? 'true' : undefined">
        <!-- Disabled each by itself: on the group it is an attribute a div does not have (0210). -->
        <input
          type="radio"
          :name="field.props.control.id"
          :value="value"
          :checked="value === field.value"
          :disabled="field.disabled"
          @change="choose($event, value)"
          @blur="touch"
        />
        <!-- The number is what the radio is called. A star with no name is one that cannot be told from the next by ear. -->
        <span data-formancy-part="rating-label">{{ value }}</span>
      </label>
    </div>
  </FieldShell>
</template>
