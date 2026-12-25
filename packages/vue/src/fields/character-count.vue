<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FieldSnapshot } from '@formancy/core'
import { countSentence } from '@formancy/core/words'
import { useFormText } from '../context.js'

/**
 * A character count under a box with a `maxLength` (0203): the limit, then what is left, shown at once and read with the
 * control through `aria-describedby`; and said in a polite live region once typing pauses, so a screen reader hears it
 * without hearing every keystroke. Nothing is spoken until the person types — a page whose every counted field spoke its
 * limit on load would talk over them.
 */
const props = defineProps<{ field: FieldSnapshot }>()

/* How long typing pauses before the count is spoken: long enough not to talk over a word. */
const PAUSE_MS = 1000

const text = useFormText()
const said = computed(() => countSentence(text, props.field.def, props.field.value))
const spoken = ref('')
watch(said, (now, _before, onCleanup) => {
  if (now === undefined) return
  const timer = setTimeout(() => {
    spoken.value = now
  }, PAUSE_MS)
  onCleanup(() => clearTimeout(timer))
})
</script>

<template>
  <template v-if="said !== undefined">
    <p :id="field.props.count.id" data-formancy-part="count">{{ said }}</p>
    <p role="status" data-formancy-part="visually-hidden">{{ spoken }}</p>
  </template>
</template>
