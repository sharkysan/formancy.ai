<script setup lang="ts">
import type { FieldSnapshot } from '@formancy/core'

/** A field's help under its question (0194), at the id the control's `aria-describedby` names, so it is read out with the control and never as its name. */
defineProps<{ field: FieldSnapshot }>()
</script>

<template>
  <p v-if="field.description !== undefined" :id="field.props.description.id" data-formancy-part="description">{{ field.description }}</p>
</template>
