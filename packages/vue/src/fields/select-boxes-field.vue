<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { ticked, withoutWithdrawn } from '@formancy/core'
import { optionsStatus } from '@formancy/core/words'
import { useFormText } from '../context.js'
import { useField } from '../use-field.js'
import { useSourcedOptions } from '../use-sourced-options.js'
import GroupShell from './group-shell.vue'
import OptionLabel from './option-label.vue'
import OptionsUnavailable from './options-unavailable.vue'
import type { FieldComponentProps } from './registry.js'
import { useResolvedOptions } from './resolved-options.js'
import type { ResolvedOption } from './resolved-options.js'

/** Several answers from a few, each to be seen: a tick for each, in a group. */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue, touch } = useField(() => props.path)
const written = useResolvedOptions(field)
// A source is asked with nothing typed, since nobody types into a list of ticks (0215).
const { options: sourced, remote, retry } = useSourcedOptions({ path: () => props.path, field }, '')
const options = computed<readonly ResolvedOption[]>(() => (remote.value === null ? withoutWithdrawn(written.value, field.value) : sourced.value))
const chosen = computed(() => (Array.isArray(field.value.value) ? (field.value.value as unknown[]) : []))
const said = computed(() =>
  remote.value === null ? '' : optionsStatus(text, { control: 'ticks', open: true, disabled: field.value.disabled, query: '', ...remote.value }),
)

const group = useTemplateRef<InstanceType<typeof GroupShell>>('group')
const again = useTemplateRef<HTMLButtonElement>('again')
const fieldset = (): HTMLFieldSetElement | undefined => group.value?.$el as HTMLFieldSetElement | undefined
const boxOf = (value: string): HTMLElement | null => document.getElementById(`${field.value.ids.control}:${value}`)

const toggle = async (event: Event, value: string): Promise<void> => {
  const on = (event.target as HTMLInputElement).checked
  const at = options.value.findIndex((option) => option.value === value)
  const beside = (options.value[at + 1] ?? options.value[at - 1])?.value
  // In the options' own order, and an exclusive one alone (0199): the core's one function, so no control stores what the engine refuses.
  setValue(ticked(field.value.def, chosen.value, value, on))
  await nextTick()
  fieldset()
    ?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
    .forEach((box) => (box.checked = chosen.value.includes(box.value)))
  // Unticked, one that nobody may newly tick is drawn no more, and focus on an element that goes falls to the page. So the one beside it has it, or the group.
  if (!on && boxOf(value) === null && (document.activeElement === null || document.activeElement === document.body)) {
    ;(beside === undefined ? fieldset() : boxOf(beside))?.focus()
  }
}

/*
 * Asking again from the button keeps the button until the source answers. It goes with the failure, and focus on an element that goes falls to the page, where
 * nothing is said, since success is not announced. Answered, focus moves to the first box if it was still on the button; failed again, it stays there.
 */
const retrying = ref(false)
const askAgain = (): void => {
  retrying.value = true
  retry()
}
watch(
  () => retrying.value && remote.value !== null && !remote.value.busy && !remote.value.failed,
  async (answered) => {
    if (!answered) return
    const wasThere = document.activeElement === again.value
    retrying.value = false
    await nextTick()
    if (wasThere) fieldset()?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus()
  },
)
</script>

<template>
  <!-- To be focused while it holds no box, out of the Tab key's way: it is where focus goes from the last box that went. -->
  <GroupShell
    ref="group"
    :path
    :field
    :label
    :aria-busy="remote?.busy === true ? true : undefined"
    :tabindex="options.length === 0 && remote?.unavailable !== true ? -1 : undefined"
  >
    <OptionsUnavailable v-if="remote?.unavailable === true" :field />
    <span v-for="option in options" :key="option.value" data-formancy-part="checkbox-option">
      <input
        :id="`${field.ids.control}:${option.value}`"
        type="checkbox"
        :name="field.props.control.name"
        :value="option.value"
        :checked="chosen.includes(option.value)"
        :disabled="field.disabled"
        @change="toggle($event, option.value)"
        @blur="touch"
      />
      <label :for="`${field.ids.control}:${option.value}`"><OptionLabel :option /></label>
    </span>
    <template v-if="remote !== null && !remote.unavailable">
      <!-- Never the error's place, which has the engine's verdict: a source that is down is no wrong answer. -->
      <p role="status" data-formancy-part="checkbox-status" :data-state="remote.failed ? 'failed' : undefined">{{ said }}</p>
      <!-- A way to ask again, since a list that did not arrive may have no box to move to. -->
      <button v-if="(remote.failed || retrying) && !field.disabled" ref="again" type="button" data-formancy-part="checkbox-retry" @click="askAgain">
        {{ text('options.retry') }}
      </button>
    </template>
  </GroupShell>
</template>
