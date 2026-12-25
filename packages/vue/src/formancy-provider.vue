<script setup lang="ts">
import { computed, shallowRef, toRaw, watch } from 'vue'
import type { FormEngine } from '@formancy/core'
import type { FormWordsByLocale } from '@formancy/core/words'
import type { NumberSeparators } from '@formancy/spec'
import EngineScope from './engine-scope.vue'

const props = defineProps<{
  engine: FormEngine
  /**
   * Languages a host adds, and words it changes, by locale: `{ it: { 'form.next': 'Avanti' } }`, or
   * `{ en: { 'form.submit': 'Send' } }`. Read in the language the questions are, a word at a time, and English
   * for the rest. Words given later are read by what is already drawn.
   */
  words?: FormWordsByLocale | undefined
  /**
   * The separators a number field that groups or shows places is shown and typed with, and every number the
   * form's words say: `{ group: "'", decimal: '.' }`, where the host writes numbers other than the form's locale
   * does. The locale's when not given. Beside the words because both are the form's text: one value, so a field's
   * box and its error cannot write a number two ways (0254).
   */
  numberSeparators?: NumberSeparators | undefined
}>()

// The engine itself and not what Vue wraps it in where a host keeps it in a `ref` or a store. A wrapped one is another object: the
// uploads kept for one are not found by the other, and going from one to the other looked like another form.
const engine = computed(() => toRaw(props.engine))

// Another engine is another form: what somebody had half typed in a box, which page a review came from and which list was open
// belong to the one before. So all inside is drawn anew, what a host put there included, and may hold on to its engine.
const drawing = shallowRef(0)
watch(
  engine,
  () => {
    drawing.value += 1
  },
  { flush: 'sync' },
)
</script>

<template>
  <EngineScope :key="drawing" :engine :words :number-separators="numberSeparators">
    <slot />
  </EngineScope>
</template>
