<script setup lang="ts">
import type { PendingUpload } from '@formancy/core'
import { useFormText } from '../context.js'

/** A file that is not in the answer yet: waiting, being sent, or refused with a reason and a way to try again. */
defineProps<{ entry: PendingUpload; disabled: boolean }>()
const emit = defineEmits<{ retry: []; cancel: [] }>()
const text = useFormText()
</script>

<template>
  <li data-formancy-part="file-item" :data-state="entry.state">
    <span data-formancy-part="file-name">{{ entry.name }}</span>
    <span v-if="entry.state === 'waiting'" data-formancy-part="file-waiting">{{ text('file.waiting') }}</span>
    <!-- Without a figure the bar says that something moves, which is the truth of an uploader that cannot measure, and not that it stands at nought. -->
    <progress
      v-else-if="entry.state === 'uploading'"
      data-formancy-part="file-progress"
      :aria-label="text('file.uploading', { name: entry.name })"
      v-bind="entry.total === undefined ? {} : { value: entry.sent, max: entry.total }"
    />
    <template v-else>
      <span data-formancy-part="file-error">{{ text('file.notAttached', { reason: entry.reason ?? '' }) }}</span>
      <button type="button" :disabled @click="emit('retry')">{{ text('file.retry', { name: entry.name }) }}</button>
    </template>
    <button type="button" :disabled @click="emit('cancel')">
      {{ text(entry.state === 'failed' ? 'file.dismiss' : 'file.cancel', { name: entry.name }) }}
    </button>
  </li>
</template>
