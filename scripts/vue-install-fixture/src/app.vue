<script setup lang="ts">
import { provide, ref } from 'vue'
import { createFormEngine } from '@formancy/core'
import { ErrorSummary, FormancyForm, FormancyProvider, uploaderKey } from '@formancy/vue'
import type { SubmitOutcome, Uploader } from '@formancy/vue'
import { schema } from './form'
import OwnBox from './own-box.vue'

const engine = createFormEngine({
  schema,
  // A rule may ask what day it is, so a form with rules is given a clock.
  capabilities: { now: () => Date.now(), today: () => new Date().toISOString().slice(0, 10), random: () => Math.random() },
})
const outcome = ref('')

const upload: Uploader = (file, { signal }) =>
  signal.aborted
    ? Promise.reject(new Error('stopped'))
    : Promise.resolve({ id: file.name, name: file.name, size: file.size, contentType: file.type, storageKey: file.name })
provide(uploaderKey, upload)

const sent = (result: SubmitOutcome): void => {
  if (result.ok) outcome.value = JSON.stringify(result.data)
}
</script>

<template>
  <FormancyProvider :engine>
    <ErrorSummary />
    <FormancyForm :registry="{ byPath: { nickname: OwnBox } }" @submit="sent">
      <template #field-addition="{ path }">
        <small :data-under="path.toUpperCase()">asked by {{ path }}</small>
      </template>
    </FormancyForm>
  </FormancyProvider>
  <output id="outcome">{{ outcome }}</output>
</template>
