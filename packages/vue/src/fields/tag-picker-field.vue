<script setup lang="ts">
import { computed, ref } from 'vue'
import { ticked, withoutWithdrawn } from '@formancy/core'
import { optionsStatus } from '@formancy/core/words'
import { narrowOptionsByLabel, optionByLabel } from '@formancy/spec'
import { useFormText } from '../context.js'
import { useField } from '../use-field.js'
import { useSourcedOptions } from '../use-sourced-options.js'
import FieldShell from './field-shell.vue'
import OptionsUnavailable from './options-unavailable.vue'
import type { FieldComponentProps } from './registry.js'
import { useResolvedOptions } from './resolved-options.js'
import type { ResolvedOption } from './resolved-options.js'

/**
 * Several answers from many: one box to type in, and what is chosen beside it.
 *
 * A shell with a label and no group with a legend. A list of ticks is a group; this is one box, and a legend would name the group and leave the one control that
 * somebody types into without a name.
 */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue, touch } = useField(() => props.path)
const query = ref('')
const open = ref(false)

const written = useResolvedOptions(field)
const { options: sourced, remote } = useSourcedOptions({ path: () => props.path, field }, query)
const options = computed<readonly ResolvedOption[]>(() => (remote.value === null ? withoutWithdrawn(written.value, field.value) : sourced.value))
const chosen = computed(() => (Array.isArray(field.value.value) ? (field.value.value as unknown[]).map(String) : []))
const labelOf = (value: string): string => options.value.find((option) => option.value === value)?.label ?? value

// Not what is chosen already, which would be a way to do nothing. A source's rows are not narrowed again: it was handed what was typed.
const matches = computed(() => {
  const remaining = options.value.filter((option) => !chosen.value.includes(option.value))
  return remote.value === null ? narrowOptionsByLabel(remaining, query.value) : remaining
})
// A field that a rule disabled draws no list, whatever somebody had open: the engine takes a value set on a disabled field, so each element is its own guard.
const shows = computed(() => open.value && !field.value.disabled)
const expanded = computed(() => shows.value && matches.value.length > 0)
const said = computed(() =>
  remote.value === null
    ? ''
    : optionsStatus(text, { control: 'typeahead', open: shows.value, disabled: field.value.disabled, query: query.value, ...remote.value }),
)

const add = (value: string): void => {
  // One that is chosen already stays where it is among them.
  if (!chosen.value.includes(value)) setValue(ticked(field.value.def, chosen.value, value, true))
  query.value = ''
  open.value = false
}
const remove = (value: string): void => setValue(chosen.value.filter((other) => other !== value))
const type = (event: Event): void => {
  query.value = (event.target as HTMLInputElement).value
  open.value = true
}
const press = (event: KeyboardEvent): void => {
  const last = chosen.value.at(-1)
  if (event.key === 'Escape') open.value = false
  else if (event.key === 'Enter' && expanded.value) {
    event.preventDefault()
    // Rows of the search before are for another text, and there is nothing to take until its own are there (0327).
    if (remote.value?.isCurrent === false) return
    // The option whose name was typed in full, which may be chosen already and in no row, or the first.
    const meant = optionByLabel(options.value, query.value) ?? matches.value[0]
    if (meant !== undefined) add(meant.value)
  } else if (event.key === 'Enter' && query.value.trim() !== '') {
    // Text that is none of the answers would be left out of what Enter sends (0325).
    event.preventDefault()
    open.value = true
  } else if (event.key === 'Backspace' && query.value === '' && last !== undefined) remove(last)
}
const leave = (): void => {
  open.value = false
  touch()
}
</script>

<template>
  <FieldShell :path :field :label>
    <OptionsUnavailable v-if="remote?.unavailable === true" :id="field.props.control.id" :field />
    <div v-else data-formancy-part="tagpicker">
      <ul v-if="chosen.length > 0" data-formancy-part="tagpicker-chips" :aria-label="text('tagpicker.chosen', { label })">
        <li v-for="value in chosen" :key="value" data-formancy-part="tagpicker-chip">
          <!-- Named after the answer: a row of buttons called "Remove" is one a screen reader cannot tell apart. -->
          {{ labelOf(value)
          }}<button
            type="button"
            data-formancy-part="tagpicker-remove"
            :aria-label="text('tagpicker.remove', { option: labelOf(value) })"
            :disabled="field.disabled"
            @click="remove(value)"
          >
            ×
          </button>
        </li>
      </ul>
      <div data-formancy-part="tagpicker-anchor">
        <input
          type="text"
          role="combobox"
          v-bind="field.props.control"
          data-formancy-part="tagpicker-input"
          autocomplete="off"
          :aria-expanded="expanded"
          :aria-controls="`${field.ids.control}:listbox`"
          aria-autocomplete="list"
          :aria-busy="remote?.busy === true ? true : field.props.control['aria-busy']"
          :value="query"
          @input="type"
          @click="open = true"
          @keydown="press"
          @blur="leave"
        />
        <ul
          :id="`${field.ids.control}:listbox`"
          role="listbox"
          :aria-label="text('options.suggestions', { label })"
          data-formancy-part="tagpicker-listbox"
          :hidden="!expanded"
        >
          <!-- `mousedown` keeps the focus in the box: without that the blur runs before the click, which lands on a list that has gone. -->
          <li
            v-for="option in matches"
            :key="option.value"
            role="option"
            data-formancy-part="tagpicker-option"
            aria-selected="false"
            @mousedown.prevent
            @click="add(option.value)"
          >
            {{ option.label }}
          </li>
        </ul>
      </div>
      <p v-if="remote !== null" role="status" data-formancy-part="tagpicker-status" :data-state="remote.failed ? 'failed' : undefined">{{ said }}</p>
    </div>
  </FieldShell>
</template>
