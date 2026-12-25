<script setup lang="ts">
import type { FieldComponentProps } from './registry.js'

/**
 * Text the reader sees that collects nothing — a heading, an explanation, a notice.
 *
 * Not a `<label>`, because there is no control for one to label, and a label pointing at nothing is announced as an
 * orphan. Not a heading element either: the spec does not say what level it would be, and guessing produces an outline
 * that skips levels.
 */
defineProps<FieldComponentProps>()
</script>

<template>
  <p data-formancy-part="static" :data-formancy-field-path="path">{{ label }}</p>
</template>
