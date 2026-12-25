<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { parsePath } from '@formancy/core'
import { errorSentence } from '@formancy/core/words'
import { useFormEngine, useFormText } from './context.js'
import { fromEngine } from './from-engine.js'
import { summaryDrawn } from './own-summary.js'
import { useFocusWhen } from './use-focus-when.js'
import { useGoToField } from './use-go-to-field.js'

/**
 * The error summary a refused submit focuses.
 *
 * It takes focus by `tabindex="-1"`, and focusing it already makes a screen reader announce it, so `role="alert"` would announce it TWICE. Each
 * entry is a link to the control it is about, because links are what "take me to the problem" already means.
 */
const props = defineProps<{ labels?: Record<string, string> | undefined }>()
const engine = useFormEngine()
const text = useFormText()
const goToField = useGoToField()
const errors = fromEngine(
  () => engine,
  (now, onChange) => now.subscribe(onChange),
  (now) => now.visibleErrors(),
)

const entries = computed(() =>
  errors.value.map(({ path, codes }) => {
    const { label, ids, def, messages } = engine.getFieldSnapshot(parsePath(path))
    return {
      path,
      control: ids.control,
      said: text('errors.entry', {
        // The host's words first, then the field's own label in the form's language, and the path only for a field with neither.
        label: props.labels?.[path] ?? props.labels?.[path.replace(/\[\d+\]/, '[]')] ?? label ?? path,
        // Each code said as the field says it (0191); `codes` stays given for a host whose own wording of the entry used it.
        problems: codes.map((code) => errorSentence(text, def, code, messages)).join(' '),
        codes: codes.join(', '),
      }),
    }
  }),
)

// Each time the form is refused, and never because the list has changed: it does so while somebody types, and as they leave a field with a
// mistake in it for the next.
const refusals = fromEngine(
  () => engine,
  (now, onChange) => now.subscribe(onChange),
  (now) => now.refusals(),
)
let gone: (() => void) | undefined
onMounted(() => (gone = summaryDrawn(engine)))
onBeforeUnmount(() => gone?.())
const region = useTemplateRef<HTMLElement>('region')
useFocusWhen(region, () => refusals.value)
</script>

<template>
  <div v-if="entries.length > 0" ref="region" data-formancy-part="error-summary" tabindex="-1">
    <!-- Counted by the form's language, never by `=== 1` (0171). -->
    <h2 data-formancy-part="error-summary-heading">{{ text('errors.heading', { count: entries.length }) }}</h2>
    <ul>
      <li v-for="entry in entries" :key="entry.path">
        <!-- The hash alone scrolls and does not focus, and on a paged form its element may not be drawn (0205). -->
        <a :href="`#${entry.control}`" @click.prevent="goToField(entry.path)">{{ entry.said }}</a>
      </li>
    </ul>
  </div>
</template>
