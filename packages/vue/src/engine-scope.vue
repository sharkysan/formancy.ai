<script setup lang="ts">
import { computed, onScopeDispose, provide } from 'vue'
import { cancelUploads } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import { createFormText } from '@formancy/core/words'
import type { FormText, FormWordsByLocale } from '@formancy/core/words'
import { resolvedLocale } from '@formancy/spec'
import type { NumberSeparators } from '@formancy/spec'
import { ENGINE, TEXT } from './context.js'

/** One engine and its words, for as long as this is drawn. Apart from the provider, which draws another for another. */
const { engine, words, numberSeparators } = defineProps<{
  engine: FormEngine
  words?: FormWordsByLocale | undefined
  numberSeparators?: NumberSeparators | undefined
}>()

const now = computed(() =>
  // In the catalogue the document is read in, not the engine's locale as asked: a French reader of a form with no French reads
  // English questions, and read French buttons under them.
  createFormText({
    locale: resolvedLocale(engine.schema(), engine.locale()),
    ...(words === undefined ? {} : { words }),
    ...(numberSeparators === undefined ? {} : { separators: numberSeparators }),
  }),
)
// One function for the form's whole life that asks for the words as they are, so a language a host loads late is read by
// whatever is already drawn.
const text = Object.defineProperties((...asked: Parameters<FormText>) => now.value(...asked), {
  locale: { get: () => now.value.locale },
  separators: { get: () => now.value.separators },
}) as FormText

provide(ENGINE, engine)
provide(TEXT, text)

// A form that goes away stops its uploads. Here rather than in the file field: the field is drawn anew whenever its row moves,
// and its uploads have to survive that (0130).
onScopeDispose(() => cancelUploads(engine))
</script>

<template>
  <slot />
</template>
