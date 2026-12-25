<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useFormText } from '../context.js'
import { useField } from '../use-field.js'
import GroupShell from './group-shell.vue'
import type { FieldComponentProps } from './registry.js'
import { useResolvedOptions } from './resolved-options.js'

/**
 * Options put in order: a list of those ranked, each with buttons that move it, and those not ranked yet. By buttons and no drag, which nobody could do from the
 * keyboard. Focus stays with the option that was moved, since the button pressed is drawn elsewhere afterwards.
 */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue, touch } = useField(() => props.path)
const options = useResolvedOptions(field)

const order = computed(() => (Array.isArray(field.value.value) ? (field.value.value as unknown[]).map(String) : []))
// Only what is offered, in the order chosen: a stored value no option has any more is the engine's to refuse, and drawn it would be a button for nothing.
const ranked = computed(() => order.value.flatMap((value) => options.value.filter((option) => option.value === value)))
const unranked = computed(() => options.value.filter((option) => !order.value.includes(option.value)))

type Action = 'up' | 'down' | 'remove' | 'rank'
const buttonId = (action: Action, value: string): string => `${field.value.ids.control}:${action}:${value}`
const reorder = (next: string[], focus: string): void => {
  setValue(next)
  void nextTick(() => document.getElementById(focus)?.focus())
}
const move = (value: string, by: -1 | 1): void => {
  const from = order.value.indexOf(value)
  const other = order.value[from + by]
  if (from === -1 || other === undefined) return
  const next = [...order.value]
  next[from] = other
  next[from + by] = value
  reorder(next, buttonId(by === -1 ? 'up' : 'down', value))
}
const rank = (value: string): void => {
  const at = unranked.value.findIndex((option) => option.value === value)
  const following = unranked.value[at + 1] ?? unranked.value[at - 1]
  reorder([...order.value, value], following === undefined ? buttonId('up', value) : buttonId('rank', following.value))
}
const remove = (value: string): void =>
  reorder(
    order.value.filter((other) => other !== value),
    buttonId('rank', value),
  )
</script>

<template>
  <GroupShell :path :field :label :disabled="field.disabled">
    <ol v-if="ranked.length > 0" data-formancy-part="ranking-order" :aria-label="text('ranking.order', { label })">
      <li v-for="(option, index) in ranked" :key="option.value" data-formancy-part="ranking-item">
        <span data-formancy-part="ranking-label">{{ option.label }}</span>
        <!-- At the end of the list a button does nothing and can still be reached, so focus does not fall to the page when an option gets there. -->
        <button
          :id="buttonId('up', option.value)"
          type="button"
          data-formancy-part="ranking-up"
          :aria-label="text('ranking.up', { option: option.label })"
          :aria-disabled="index === 0 ? true : undefined"
          @click="move(option.value, -1)"
          @blur="touch"
        >
          ↑
        </button>
        <button
          :id="buttonId('down', option.value)"
          type="button"
          data-formancy-part="ranking-down"
          :aria-label="text('ranking.down', { option: option.label })"
          :aria-disabled="index === ranked.length - 1 ? true : undefined"
          @click="move(option.value, 1)"
          @blur="touch"
        >
          ↓
        </button>
        <button
          :id="buttonId('remove', option.value)"
          type="button"
          data-formancy-part="ranking-remove"
          :aria-label="text('ranking.remove', { option: option.label })"
          @click="remove(option.value)"
          @blur="touch"
        >
          ×
        </button>
      </li>
    </ol>
    <ul v-if="unranked.length > 0" data-formancy-part="ranking-pool" :aria-label="text('ranking.pool', { label })">
      <li v-for="option in unranked" :key="option.value" data-formancy-part="ranking-candidate">
        <button
          :id="buttonId('rank', option.value)"
          type="button"
          data-formancy-part="ranking-add"
          :aria-label="text('ranking.rank', { option: option.label })"
          @click="rank(option.value)"
          @blur="touch"
        >
          {{ option.label }}
        </button>
      </li>
    </ul>
  </GroupShell>
</template>
