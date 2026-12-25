<script setup lang="ts">
import { computed } from 'vue'
import type { FieldSnapshot } from '@formancy/core'
import { FieldAddition } from '../host-content.js'
import ErrorText from './error-text.vue'
import FieldDescription from './field-description.vue'
import RequiredHint from './required-hint.vue'

/**
 * What a question answered by several controls stands in: a real group, named by its legend and described by its hint, its help and its error.
 *
 * It carries the field's own id, since a link of the error summary and a refused submit go there, and a fieldset takes no focus, so `focusControl` moves on to
 * the first control inside (0186).
 */
const props = defineProps<{
  path: string
  field: FieldSnapshot
  label: string
  /** Whether the group itself is disabled, and with it all inside, where nothing inside is to be reached while it is. */
  disabled?: boolean
}>()
const invalid = computed(() => props.field.touched && props.field.errors.length > 0)
</script>

<template>
  <fieldset
    :id="field.ids.control"
    data-formancy-part="field"
    :data-formancy-field-path="path"
    :data-state="invalid ? 'invalid' : 'valid'"
    :aria-describedby="field.props.control['aria-describedby']"
    :disabled
  >
    <legend data-formancy-part="label">{{ label }}</legend>
    <RequiredHint :field />
    <FieldDescription :field />
    <slot />
    <ErrorText v-if="invalid" :field />
    <FieldAddition :path />
  </fieldset>
</template>
