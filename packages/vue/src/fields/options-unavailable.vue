<script setup lang="ts">
import type { FieldSnapshot } from '@formancy/core'
import { useFormText } from '../context.js'

/**
 * A source this deployment does not have costs the whole field: a list with nothing in it collects nothing, so it says so where the control would be. A control that
 * looked as though it worked would say that nothing matches, which is another thing. The control's id is on the sentence, so a link of the error summary lands
 * there (0221).
 */
defineProps<{ field: FieldSnapshot; id?: string }>()
const text = useFormText()
</script>

<template>
  <p :id data-formancy-part="options-unavailable" tabindex="-1">{{ text('options.unavailable', { source: field.def.optionsSource ?? '' }) }}</p>
</template>
