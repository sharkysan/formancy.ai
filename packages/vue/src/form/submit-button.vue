<script setup lang="ts">
import { parsePath } from '@formancy/core'
import { useFormEngine, useFormText } from '../context.js'
import type { SubmitOutcome } from '../fields/registry.js'
import { useSubmit } from '../use-submit.js'

defineProps<{ label?: string | undefined }>()
const emit = defineEmits<{
  submit: [outcome: SubmitOutcome]
  /** A refused submit's first problem is on this page, which a paged form may not be showing. */
  failed: [page: number]
}>()
const engine = useFormEngine()
const text = useFormText()
const submit = useSubmit()

const send = (): void => {
  const { ok, errors } = submit()
  const firstInvalid = ok ? null : engine.firstInvalid()
  if (firstInvalid !== null) emit('failed', engine.pageOf(parsePath(firstInvalid)))
  emit('submit', ok ? { ok, errors, data: engine.value() } : { ok, errors })
}
</script>

<template>
  <!-- The host's word when it gave one, and the form's language's otherwise (0171). -->
  <!-- Enter in a box of the host's <form> presses the first submit button. The browser's own sending, which would leave the page, is stopped (0325). -->
  <button type="submit" data-formancy-part="submit" @click.prevent="send">{{ label ?? text('form.submit') }}</button>
</template>
