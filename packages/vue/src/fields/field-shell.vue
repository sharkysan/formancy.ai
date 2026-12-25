<script setup lang="ts">
import { computed } from 'vue'
import type { FieldSnapshot } from '@formancy/core'
import { FieldAddition } from '../host-content.js'
import ErrorText from './error-text.vue'
import FieldDescription from './field-description.vue'

/** What every single control stands in: a real label, the help, the control, the error it is described by. No CSS; `data-formancy-part` is the styling hook. */
const props = defineProps<{ path: string; field: FieldSnapshot; label: string }>()
const invalid = computed(() => props.field.touched && props.field.errors.length > 0)
</script>

<template>
  <!-- The path is inert here, and read by tools outside the renderer: a builder's arrange surface has to know which field an element on screen is. -->
  <div data-formancy-part="field" :data-formancy-field-path="path" :data-state="invalid ? 'invalid' : 'valid'">
    <label data-formancy-part="label" v-bind="field.props.label">{{ label }}</label>
    <FieldDescription :field />
    <slot />
    <ErrorText v-if="invalid" :field />
    <FieldAddition :path />
  </div>
</template>
