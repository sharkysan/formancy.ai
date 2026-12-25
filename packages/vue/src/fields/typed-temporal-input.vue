<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { formatMasked, maskIsNumeric, maskPlaceholder, pasteOutcome, storedFromTyped, temporalEntryMask, typedFromStored } from '@formancy/spec'
import type { TypedTemporalType } from '@formancy/spec'
import { applyMaskedEdit, applyMaskedText } from './masked-edit.js'

/**
 * The box a `time` or a `datetime` with a `precision` is typed into, bound to no form: the stored answer in, by `v-model`, and the stored
 * answer out, `null` where the box is empty. The form's field draws it inside its shell, and a host may draw it on its own.
 *
 * The browser's boxes hold minutes, or milliseconds at best. A seventh digit is typed instead, into the mask `@formancy/spec` derives from the
 * precision, which also says what the digits mean and what they are stored as. It says a new answer only for what a person typed, pasted or
 * dropped: an answer nobody touched is submitted as it was, whatever width it has.
 */
const props = defineProps<{
  type: TypedTemporalType
  /** The field's `precision`, 0 to 9. */
  precision: number
  readonly?: boolean | undefined
  placeholder?: string | undefined
}>()
const emit = defineEmits<{ blur: [] }>()
/** The stored answer: a time or an instant at the width, or the partial one that `storedFromTyped` holds, and `null` or an empty text for none. */
const model = defineModel<string | null>({ default: '' })

const mask = computed(() => temporalEntryMask(props.type, props.precision))
/**
 * The digits in the box: the stored answer's, and at once those of an edit. The answer comes back as a prop with the next drawing, and a second key or
 * a paste before that would be read against the text of the one before it: the first is lost, or taken for typed again.
 */
const typed = shallowRef('')
watch(
  () => typedFromStored(props.type, props.precision, model.value ?? ''),
  (digits) => {
    typed.value = digits
  },
  { immediate: true, flush: 'sync' },
)
const shown = computed(() => formatMasked(mask.value, typed.value))
const say = (digits: string): void => {
  typed.value = digits
  model.value = storedFromTyped(props.type, props.precision, digits)
}

const edit = (event: Event): void => say(applyMaskedEdit(event.target as HTMLInputElement, mask.value, typed.value, event))

/**
 * Text that a paste or a drop puts over what is shown from `start` to `end`. Whether it is an answer, typing or nothing is `@formancy/spec`'s, for
 * every control: read by the mask, an instant's `Z` was dropped and its digits stored as the person's own clock.
 */
const replace = (input: HTMLInputElement, pasted: string, start: number, end: number): void => {
  const before = shown.value.slice(0, start)
  const after = shown.value.slice(end)
  const caret = before.length + pasted.length
  const outcome = pasteOutcome(props.type, props.precision, { before, selected: shown.value.slice(start, end), pasted, after })
  if ('answer' in outcome) {
    // Where the answer shows as the text the box now holds, it is written and the caret placed before Vue draws, as typing leaves it.
    const digits = typedFromStored(props.type, props.precision, outcome.answer)
    const now = formatMasked(mask.value, digits)
    if (now === `${before}${pasted}${after}`) {
      input.value = now
      input.setSelectionRange(caret, caret)
      typed.value = digits
    }
    model.value = outcome.answer
  } else if ('typed' in outcome) say(applyMaskedText(input, mask.value, typed.value, outcome.typed, caret))
  // Ignored, nothing else happens, as for a key the mask cannot place.
}

// The engine takes no write to a read-only field, but the box would still show digits that are not stored.
const paste = (event: ClipboardEvent): void => {
  if (props.readonly) return
  const input = event.currentTarget as HTMLInputElement
  event.preventDefault()
  replace(input, event.clipboardData?.getData('text') ?? '', input.selectionStart ?? shown.value.length, input.selectionEnd ?? shown.value.length)
}
// A drop replaces the whole field. Where it lands is a pointer's place, and a fragment typed at a guessed caret would land where nobody dropped it.
const drop = (event: DragEvent): void => {
  if (props.readonly) return
  event.preventDefault()
  replace(event.currentTarget as HTMLInputElement, event.dataTransfer?.getData('text') ?? '', 0, shown.value.length)
}
</script>

<template>
  <input
    type="text"
    :readonly
    :value="shown"
    :placeholder="placeholder ?? maskPlaceholder(mask)"
    :inputmode="maskIsNumeric(mask) ? 'numeric' : undefined"
    @input="edit"
    @paste="paste"
    @drop="drop"
    @blur="emit('blur')"
  />
</template>
