<script setup lang="ts">
import { parsePath } from '@formancy/core'
import { useFormEngine, useFormText } from '../context.js'
import type { SubmitOutcome } from '../fields/registry.js'
import { useSubmit } from '../use-submit.js'
import EnterButton from './enter-button.vue'
import SubmitButton from './submit-button.vue'

/** The last thing in a form: what sends it, or, where the answers are to be checked first, what opens that once nothing is wrong. One opened read-only ends in neither (0258). */
defineProps<{ review: boolean; hideSubmit: boolean; submitLabel?: string | undefined }>()
const emit = defineEmits<{ submit: [outcome: SubmitOutcome]; failed: [page: number]; review: [] }>()
const engine = useFormEngine()
const text = useFormText()
const submit = useSubmit()

const check = (): void => {
  if (submit().ok) {
    emit('review')
    return
  }
  const firstInvalid = engine.firstInvalid()
  if (firstInvalid !== null) emit('failed', engine.pageOf(parsePath(firstInvalid)))
}
</script>

<template>
  <template v-if="!engine.readOnly">
    <EnterButton v-if="review" data-formancy-part="check-answers" @press="check">{{ text('review.open') }}</EnterButton>
    <SubmitButton v-else-if="!hideSubmit" :label="submitLabel" @submit="(outcome) => emit('submit', outcome)" @failed="(page) => emit('failed', page)" />
  </template>
</template>
