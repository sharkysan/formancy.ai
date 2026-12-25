import { computed, toValue, watchEffect } from 'vue'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import { fieldUploads } from '@formancy/core'
import type { PendingUpload, UploadQueue } from '@formancy/core'
import { useFormEngine } from './context.js'
import { fromEngine } from './from-engine.js'
import { useUploader } from './uploads.js'
import type { StoredFile } from './uploads.js'

/**
 * The field's upload queue — the form's, found by the row this control is drawn for, so a row that moves keeps its uploads (0130).
 *
 * This supplies only the sending: the host's uploader, given an `AbortSignal` for the queue's cancel, which `@formancy/core` has no type for.
 */
export function useFieldUploads(path: MaybeRefOrGetter<string>): { queue: ComputedRef<UploadQueue<File>>; pending: ComputedRef<readonly PendingUpload[]> } {
  const engine = useFormEngine()
  const upload = useUploader()
  const uploads = computed(() => fieldUploads<File, StoredFile>(engine, toValue(path)))
  watchEffect(() => {
    uploads.value.sender =
      upload === undefined
        ? undefined
        : (file, attempt, field) => {
            const controller = new AbortController()
            attempt.onCancel(() => controller.abort())
            return upload(file, { field, signal: controller.signal, onProgress: (sent, total) => attempt.progress(sent, total) })
          }
  })
  const queue = computed(() => uploads.value.queue)
  const pending = fromEngine(
    () => queue.value,
    (of, onChange) => of.subscribe(onChange),
    (of) => of.pending(),
  )
  return { queue, pending }
}
