<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useFormText } from '../context.js'
import { useUploader } from '../uploads.js'
import type { StoredFile } from '../uploads.js'
import { useField } from '../use-field.js'
import { useFieldUploads } from '../use-field-uploads.js'
import FieldShell from './field-shell.vue'
import FileThumbnail from './file-thumbnail.vue'
import PendingFile from './pending-file.vue'
import type { FieldComponentProps } from './registry.js'

/**
 * Attached files. The control picks them, and something else sends them and reports what was stored: this package has no opinion about where bytes go, so the same field
 * works against a disk, an object store or a service of the host's own. Without an uploader it says so, and accepts nothing it has nowhere to put.
 *
 * Each file is its own upload. What happens to each is `@formancy/core`'s queue, which every renderer reads (0130).
 */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue } = useField(() => props.path)
const upload = useUploader()
const { queue, pending } = useFieldUploads(() => props.path)

const files = computed(() => (Array.isArray(field.value.value) ? (field.value.value as StoredFile[]) : []))
const over = ref(false)
/** Taken out of the answer and not forgotten yet, each with the place it had: put back on the end, it would be out of the order somebody numbered them in. */
const removed = shallowRef<readonly { at: number; file: StoredFile }[]>([])

const pick = (picked: FileList | null | undefined): void => {
  if (picked === null || picked === undefined || picked.length === 0 || upload === undefined) return
  queue.value.add(Array.from(picked))
}
const pickByHand = (event: Event): void => {
  const input = event.target as HTMLInputElement
  pick(input.files)
  // Or the same file picked again is no change, and nothing happens.
  input.value = ''
}
const drop = (event: DragEvent): void => {
  over.value = false
  if (!field.value.disabled) pick(event.dataTransfer?.files)
}
const move = (from: number, to: number): void => {
  const next = [...files.value]
  next.splice(to, 0, ...next.splice(from, 1))
  setValue(next)
}
const remove = (at: number, file: StoredFile): void => {
  // Out of the answer at once, so that a submit in between is right.
  removed.value = [...removed.value, { at, file }]
  setValue(files.value.filter((other) => other.id !== file.id))
}
const undo = (at: number, file: StoredFile): void => {
  removed.value = removed.value.filter((other) => other.file.id !== file.id)
  const next = [...files.value]
  next.splice(Math.min(at, next.length), 0, file)
  setValue(next)
}

/** What the status line says: the file being sent, or the files refused, by name. */
const status = computed(() => {
  const sending = pending.value.find(({ state }) => state === 'uploading')
  if (sending !== undefined) return text('file.status.uploading', { name: sending.name })
  const failed = pending.value.filter(({ state }) => state === 'failed')
  const [only] = failed
  if (only === undefined) return ''
  if (failed.length === 1) return text('file.status.failed', { name: only.name, reason: only.reason ?? '' })
  // As a list, which the sentence's own language joins: "a.pdf, b.pdf und c.pdf".
  return text('file.status.failedSeveral', { count: failed.length, names: failed.map(({ name }) => name) })
})
</script>

<template>
  <FieldShell :path :field :label>
    <!-- The control's id on the sentence in its place, so that a summary's link lands here (0221). -->
    <p v-if="upload === undefined" :id="field.props.control.id" data-formancy-part="file-unavailable" tabindex="-1">{{ text('file.unavailable') }}</p>
    <!--
      The picker inside what files can be dropped on, and not instead of it: dropping has no equivalent for the keyboard, so it is only ever a second route (WCAG 2.1.1). A
      `dragover` nobody prevents has the browser open the file in place of the form.
    -->
    <div
      v-else
      data-formancy-part="file-dropzone"
      :data-state="over ? 'over' : undefined"
      @dragover.prevent="over = !field.disabled"
      @dragleave="over = false"
      @drop.prevent="drop"
    >
      <!-- Open while files are being sent: a second one joins the queue. -->
      <input
        v-bind="field.props.control"
        type="file"
        :multiple="field.def.maxItems === undefined || field.def.maxItems > 1"
        :accept="field.def.accept?.join(',')"
        :disabled="field.disabled"
        @change="pickByHand"
      />
    </div>

    <ul v-if="files.length > 0 || pending.length > 0 || removed.length > 0" data-formancy-part="file-list">
      <!-- Each button names the file it is for, or somebody who hears the page hears "remove" six times over. Those that would do nothing are absent. -->
      <li v-for="(file, index) in files" :key="file.id" data-formancy-part="file-item">
        <FileThumbnail :source="queue.sourceOf(file.id)" />
        <span data-formancy-part="file-name">{{ file.name }}</span>
        <button v-if="index > 0" type="button" data-formancy-part="file-up" :disabled="field.disabled" @click="move(index, index - 1)">
          {{ text('file.up', { name: file.name, position: index + 1, count: files.length }) }}
        </button>
        <button v-if="index < files.length - 1" type="button" data-formancy-part="file-down" :disabled="field.disabled" @click="move(index, index + 1)">
          {{ text('file.down', { name: file.name, position: index + 1, count: files.length }) }}
        </button>
        <button type="button" :disabled="field.disabled" @click="remove(index, file)">{{ text('file.remove', { name: file.name }) }}</button>
      </li>
      <PendingFile
        v-for="entry in pending"
        :key="entry.key"
        :entry
        :disabled="field.disabled"
        @retry="queue.retry(entry.key)"
        @cancel="queue.cancel(entry.key)"
      />
      <!-- One taken out stays in sight with a way back: a press on the wrong row of six is the ordinary way to lose what somebody came to attach. -->
      <li v-for="{ at, file } in removed" :key="file.id" data-formancy-part="file-item" data-state="removed">
        <span data-formancy-part="file-name">{{ file.name }}</span>
        <button type="button" :disabled="field.disabled" @click="undo(at, file)">{{ text('file.undo', { name: file.name }) }}</button>
      </li>
    </ul>

    <!-- The uploads' own line, and not the field's error: an upload that failed is no wrong answer. -->
    <p role="status" data-formancy-part="file-status">{{ status }}</p>
  </FieldShell>
</template>
