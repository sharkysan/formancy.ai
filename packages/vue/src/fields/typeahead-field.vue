<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { optionsStatus } from '@formancy/core/words'
import { narrowOptionsByLabel, optionByLabel } from '@formancy/spec'
import { useFormText } from '../context.js'
import { FieldControlRow } from '../host-content.js'
import { useField } from '../use-field.js'
import { useSourcedOptions } from '../use-sourced-options.js'
import FieldShell from './field-shell.vue'
import OptionsUnavailable from './options-unavailable.vue'
import type { FieldComponentProps } from './registry.js'

/**
 * `widget: "typeahead"`: the same select, narrowed by typing.
 *
 * An ARIA 1.2 editable combobox over a listbox. Focus never leaves the box, so the option arrowed to is named by `aria-activedescendant`. The list exists while it is
 * closed, since `aria-controls` may not name an element that is not there. `aria-selected` is on the option CHOSEN and on no other: following the arrow keys with it
 * tells a screen reader that the answer changed with every row.
 *
 * It cannot store what somebody typed. `setValue` is called with an option's own value or with `null`, so nothing gets into the form that a plain select could not have
 * put there (0065). Emptying the box and leaving clears the answer, as a select's empty option does.
 */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue, touch } = useField(() => props.path)

// What is in the box while somebody types, or null while it shows the answer. Emptied by them and empty for want of an answer are two things, and only the first
// clears the answer on the way out.
const query = ref<string | null>(null)
const opened = ref(false)
// A field that a rule disabled while its list was showing has no list.
const open = computed(() => opened.value && !field.value.disabled)
// The option arrowed to, by its value: the list changes with every key, and a number would point at another row.
const active = ref<string | null>(null)

const { options, remote } = useSourcedOptions({ path: () => props.path, field }, () => query.value ?? '')
const chosen = computed(() => options.value.find((option) => option.value === field.value.value))
// A source says itself what matches: it was handed what was typed, and narrowing its rows again would drop what it matched by something nobody sees.
const matches = computed(() => (remote.value === null ? narrowOptionsByLabel(options.value, query.value ?? '') : options.value))
const expanded = computed(() => open.value && matches.value.length > 0)
const activeIndex = computed(() => matches.value.findIndex((option) => option.value === active.value))
const listId = computed(() => `${field.value.ids.control}:listbox`)
const optionId = (value: string): string => `${field.value.ids.control}:option:${value}`

const said = computed(() =>
  remote.value === null
    ? ''
    : optionsStatus(text, { control: 'typeahead', open: open.value, disabled: field.value.disabled, query: query.value ?? '', ...remote.value }),
)
const nothing = computed(() => open.value && matches.value.length === 0)
/** What the line below is saying, as a word a theme can go by, and not the sentence, which is in some language. */
const state = computed(() => {
  if (remote.value?.busy === true) return 'busy'
  if (remote.value?.failed === true) return 'failed'
  if (said.value !== '') return 'hint'
  return nothing.value ? 'empty' : undefined
})

// The row arrowed to is scrolled to, and only as far as it takes. Not there in jsdom, in which a host's own tests run this.
const list = useTemplateRef<HTMLUListElement>('list')
watch(
  () => (expanded.value ? activeIndex.value : -1),
  (at) => {
    if (at !== -1) list.value?.children[at]?.scrollIntoView?.({ block: 'nearest' })
  },
  { flush: 'post' },
)

const close = (): void => {
  opened.value = false
  active.value = null
  query.value = null
}
const choose = (value: string): void => {
  setValue(value)
  close()
}
const type = (event: Event): void => {
  query.value = (event.target as HTMLInputElement).value
  opened.value = true
  active.value = null
}
const arrow = (by: 1 | -1): void => {
  const all = matches.value
  if (!open.value) {
    opened.value = true
    // On the answer where there is one, so Down and then Enter does not change an answer somebody only wanted to look at.
    active.value = (chosen.value ?? (by === 1 ? all[0] : all.at(-1)))?.value ?? null
    return
  }
  if (all.length === 0) return
  // It stops at the end: a list that jumps back to its top takes somebody past the end without saying so.
  const from = activeIndex.value === -1 && by === -1 ? all.length : activeIndex.value
  active.value = all[Math.min(Math.max(from + by, 0), all.length - 1)]!.value
}
const press = (event: KeyboardEvent): void => {
  const { key } = event
  if (key === 'ArrowDown' || key === 'ArrowUp') arrow(key === 'ArrowDown' ? 1 : -1)
  // The list's keys while it is open, and otherwise the caret's, and the form's.
  else if ((key === 'Home' || key === 'End') && expanded.value) active.value = (key === 'Home' ? matches.value[0]! : matches.value.at(-1)!).value
  else if (key === 'Enter' && expanded.value) {
    // A row of the search before is on the screen until the source has answered, and is for another text than the one typed (0327).
    // Where nothing is typed, there is nothing the rows could be wrong for.
    if (remote.value?.isCurrent !== false || (query.value ?? '').trim() === '') {
      const row = matches.value[activeIndex.value] ?? optionByLabel(matches.value, query.value ?? '')
      if (row === undefined) opened.value = false
      else choose(row.value)
    }
  }
  // Text that is no answer yet would be sent as the one before it, so its list is shown again. Emptied, the answer is none, and Enter is the form's (0325).
  else if (key === 'Enter' && query.value !== null) {
    if (query.value.trim() === '') {
      setValue(null)
      query.value = null
      return
    }
    opened.value = true
  }
  // "Never mind this list", and not "delete what I chose": what was typed goes, and the answer stays.
  else if (key === 'Escape' && (open.value || query.value !== null)) close()
  else return
  event.preventDefault()
}
const leave = (): void => {
  if (query.value !== null && query.value.trim() === '') setValue(null)
  close()
  touch()
}
</script>

<template>
  <FieldShell :path :field :label>
    <OptionsUnavailable v-if="remote?.unavailable === true" :id="field.props.control.id" :field />
    <template v-else>
      <FieldControlRow :path>
        <!-- What the list is placed against: the box and nothing else. Placed against the field, it opened over its own label in every theme. -->
        <div data-formancy-part="typeahead-anchor">
          <input
            type="text"
            role="combobox"
            v-bind="field.props.control"
            data-formancy-part="typeahead"
            autocomplete="off"
            :aria-expanded="expanded"
            :aria-controls="listId"
            aria-autocomplete="list"
            :aria-busy="remote?.busy === true ? true : field.props.control['aria-busy']"
            :aria-activedescendant="expanded && activeIndex !== -1 ? optionId(matches[activeIndex]!.value) : undefined"
            :value="query ?? chosen?.label ?? ''"
            @input="type"
            @click="opened = true"
            @keydown="press"
            @blur="leave"
          />
          <!-- Named, which its role asks for, and not by the field's own name: two things of one name make "the control called X" mean either. -->
          <ul
            :id="listId"
            ref="list"
            role="listbox"
            :aria-label="text('options.suggestions', { label })"
            data-formancy-part="typeahead-listbox"
            :hidden="!expanded"
          >
            <!-- `mousedown` keeps the focus in the box: without that the blur runs before the click, which lands on a list that has gone. -->
            <li
              v-for="option in matches"
              :id="optionId(option.value)"
              :key="option.value"
              role="option"
              data-formancy-part="typeahead-option"
              :data-active="option.value === active ? 'true' : undefined"
              :aria-selected="chosen?.value === option.value ? true : undefined"
              @mousedown.prevent
              @click="choose(option.value)"
            >
              {{ option.label }}
            </li>
          </ul>
        </div>
      </FieldControlRow>
      <!--
        There from the start and empty until there is something to say: a live region made at the moment it gets its words is one several screen readers never
        announce. Never the error's place, which has the engine's verdict. A source's own words come first: while it is asked, nothing matching is not yet true.
      -->
      <p role="status" data-formancy-part="typeahead-status" :data-state="state">
        {{ said !== '' ? said : nothing && remote?.busy !== true ? text('options.noMatch') : '' }}
      </p>
    </template>
  </FieldShell>
</template>
