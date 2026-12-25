<script setup lang="ts">
import type { FieldSnapshot } from '@formancy/core'
import { useFormText } from '../context.js'

/**
 * How a grouped field says it is required.
 *
 * A real element rather than an attribute, because the attribute that would mean this — `aria-required` — is not supported on
 * `role="group"`. The engine puts this element's id into the group's `aria-describedby`, so it is announced after the legend.
 * Visible as well: a requirement carried only by a red asterisk is one some people cannot perceive (WCAG 1.4.1).
 */
defineProps<{ field: FieldSnapshot }>()
const text = useFormText()
</script>

<template>
  <span v-if="field.required" :id="field.props.hint.id" data-formancy-part="required-hint">{{ text('form.required') }}</span>
</template>
