<script setup lang="ts">
import { computed } from 'vue'
import { useFormEngine } from '../context.js'
import { useField } from '../use-field.js'
import GroupShell from './group-shell.vue'
import { putBack } from './put-back.js'
import type { FieldComponentProps } from './registry.js'
import { useResolvedOptions } from './resolved-options.js'

/** One question asked of several things: a group of radios for each row, each named by its row, and no table, which would name none of them. */
const props = defineProps<FieldComponentProps>()
const engine = useFormEngine()
const { field, setValue, touch } = useField(() => props.path)
const columns = useResolvedOptions(field)
const rows = computed(() => (field.value.def.rows ?? []).map(({ value, label }) => ({ value, label: engine.text(label) ?? value })))
const answers = computed<Readonly<Record<string, unknown>>>(() => {
  const { value } = field.value
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
})
const idOf = (row: string, column: string): string => `${field.value.ids.control}:${row}:${column}`

const choose = (event: Event, row: string, column: string): void => {
  const group = (event.target as HTMLElement).closest('fieldset')
  setValue({ ...answers.value, [row]: column })
  putBack(() => group?.querySelectorAll('input').forEach((radio) => (radio.checked = radio.value === answers.value[row])))
}
</script>

<template>
  <GroupShell :path :field :label :disabled="field.disabled">
    <div data-formancy-part="matrix" :data-columns="columns.length">
      <fieldset v-for="row in rows" :key="row.value" data-formancy-part="matrix-row">
        <legend data-formancy-part="matrix-row-label">{{ row.label }}</legend>
        <span v-for="column in columns" :key="column.value" data-formancy-part="matrix-option">
          <input
            :id="idOf(row.value, column.value)"
            type="radio"
            :name="`${field.props.control.name}.${row.value}`"
            :value="column.value"
            :checked="answers[row.value] === column.value"
            @change="choose($event, row.value, column.value)"
            @blur="touch"
          />
          <label :for="idOf(row.value, column.value)">{{ column.label }}</label>
        </span>
      </fieldset>
    </div>
  </GroupShell>
</template>
