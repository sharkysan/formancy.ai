<script setup lang="ts">
import type { FieldSnapshot } from '@formancy/core'
import { errorSentence } from '@formancy/core/words'
import { useFormText } from '../context.js'

/**
 * A field's errors, said: one sentence per code, in the form's language, with the field's own limit in it (0191).
 *
 * Each sentence is its own element carrying its code in `data-formancy-code`, so a tool reading the screen — the
 * conformance driver — reads the code where it is rather than parsing it out of prose.
 */
defineProps<{ field: FieldSnapshot }>()
const text = useFormText()
</script>

<template>
  <p data-formancy-part="error" v-bind="field.props.error">
    <template v-for="(code, index) in field.errors" :key="code">
      {{ index > 0 ? ' ' : '' }}<span :data-formancy-code="code">{{ errorSentence(text, field.def, code, field.messages) }}</span>
    </template>
  </p>
</template>
