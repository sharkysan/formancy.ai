<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import type { FieldSnapshot } from '@formancy/core'
import { decimalKeypad, formatNumberForDisplay, parseNumberEntry, plainSelection } from '@formancy/spec'
import { useFormText } from '../context.js'

/**
 * The text box of a number shown grouped or with places (0254).
 *
 * Left alone, the answer as the field shows it, with the form's separators; with somebody in it, the text they are typing, which is shaped only
 * when they leave — a box rewritten at every key would turn `1.` into `1` and `1'234` into `1234`. The draft stands only while the answer is the
 * one it wrote: a value a rule, a reset or the host writes meanwhile is shown over it.
 *
 * Going in rewrites the text, which moves the browser's selection to its end: a digit typed to replace the answer would be appended to it. So the
 * draft begins from where the selection was, a keyboard's as it arrives and a press's when it ends, and the selection goes back between the same
 * digits once the plain text is drawn.
 *
 * What the text means is `@formancy/spec`'s, as every renderer's box reads it.
 */
interface Draft {
  readonly text: string
  readonly wrote: unknown
  readonly selection?: readonly [number, number]
}

const props = defineProps<{ field: FieldSnapshot; placeholder: string | undefined }>()
const emit = defineEmits<{ answer: [value: unknown]; leave: [] }>()
const text = useFormText()
const draft = shallowRef<Draft | null>(null)
const box = useTemplateRef<HTMLInputElement>('box')

const value = computed(() => props.field.value ?? null)
const plain = computed(() =>
  typeof value.value === 'number' ? formatNumberForDisplay(value.value, {}, text.separators) : typeof value.value === 'string' ? value.value : '',
)
const shown = computed(() => {
  if (draft.value !== null && !props.field.readOnly) return draft.value.wrote === value.value ? draft.value.text : plain.value
  // A computed value is rounded to its places, with somebody in it too: its box shows what its words say. Computed, and not read-only: a person's
  // answer in a form opened read-only keeps every digit.
  return typeof value.value === 'number' ? formatNumberForDisplay(value.value, props.field.def, text.separators, props.field.computed) : plain.value
})

watch(
  draft,
  (now) => {
    if (now?.selection !== undefined) box.value?.setSelectionRange(...now.selection)
  },
  { flush: 'post' },
)

const begin = (input: HTMLInputElement): void => {
  if (props.field.readOnly) return
  const selection = plainSelection(input.value, plain.value, [input.selectionStart ?? 0, input.selectionEnd ?? 0], text.separators)
  draft.value = { text: plain.value, wrote: value.value, selection }
}

// A press on the box before anybody is in it: the caret it places is the browser's to set once the press is down, so the draft begins when it ends.
let pressed = false
const isIn = (event: Event): boolean => event.currentTarget === (event.currentTarget as HTMLInputElement).ownerDocument.activeElement
const press = (event: Event): void => {
  pressed = !isIn(event)
}
const enter = (event: Event): void => {
  if (!pressed) begin(event.currentTarget as HTMLInputElement)
}
const release = (event: Event): void => {
  if (!pressed) return
  pressed = false
  if (isIn(event)) begin(event.currentTarget as HTMLInputElement)
}
const type = (event: Event): void => {
  const typed = (event.target as HTMLInputElement).value
  const answer = parseNumberEntry(typed, props.field.def, text.separators)
  const wrote = answer === undefined ? typed : answer
  draft.value = { text: typed, wrote }
  emit('answer', wrote)
}
const leave = (): void => {
  pressed = false
  draft.value = null
  emit('leave')
}
</script>

<template>
  <input
    ref="box"
    type="text"
    :inputmode="decimalKeypad(field.def) ? 'decimal' : undefined"
    v-bind="field.props.control"
    :placeholder
    :autocomplete="field.def.autocomplete"
    :readonly="field.readOnly"
    :value="shown"
    @mousedown="press"
    @focus="enter"
    @mouseup="release"
    @input="type"
    @blur="leave"
  />
</template>
