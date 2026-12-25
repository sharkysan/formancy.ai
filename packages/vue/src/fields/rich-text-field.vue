<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue'
import { applyRichCommand } from '@formancy/spec'
import type { RichCommand } from '@formancy/spec'
import { RichText } from '../rich-text.js'
import { useRichTextEditorFactory } from '../rich-text-editor.js'
import type { RichTextEditorHandle } from '../rich-text-editor.js'
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import MountedEditor from './mounted-editor.vue'
import type { FieldComponentProps } from './registry.js'
import RichTextToolbar from './rich-text-toolbar.vue'

/**
 * Formatted text, written in the small markup the spec defines: a plain box with buttons over it, which works with everything that reads a page, or the editor a host
 * supplies. The one toolbar drives either, so the two cannot offer different things.
 *
 * What somebody types is never markup to anything. It is parsed into a tree and drawn as elements.
 */
const props = defineProps<FieldComponentProps>()
const { field, setValue, touch } = useField(() => props.path)
const value = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''))
const box = useTemplateRef<HTMLTextAreaElement>('box')
const make = useRichTextEditorFactory()
const editor = shallowRef<RichTextEditorHandle | undefined>(undefined)

/** A command on what is selected, with the caret put back once the box has the new text: at the end of it nobody can format a second word. */
const run = (command: RichCommand, href?: string): void => {
  if (make !== undefined) {
    editor.value?.run(command, href)
    return
  }
  const element = box.value
  if (element === null) return
  const next = applyRichCommand(command, { value: value.value, start: element.selectionStart, end: element.selectionEnd }, href === undefined ? {} : { href })
  setValue(next.value)
  void nextTick(() => {
    element.focus()
    element.setSelectionRange(next.start, next.end)
  })
}
/** The two shortcuts every editor has, and no other. */
const press = (event: KeyboardEvent): void => {
  if (!event.ctrlKey && !event.metaKey) return
  const command = ({ b: 'strong', i: 'emphasis' } as const)[event.key.toLowerCase() as 'b' | 'i'] as RichCommand | undefined
  if (command === undefined) return
  event.preventDefault()
  run(command)
}
</script>

<template>
  <FieldShell :path :field :label>
    <RichTextToolbar :disabled="field.disabled" :label @command="run" />
    <!-- With an editor there is no preview: what it shows is one. -->
    <MountedEditor v-if="make !== undefined" :field :value :make @change="setValue" @blur="touch" @ready="(ready) => (editor = ready)" />
    <template v-else>
      <textarea
        v-bind="field.props.control"
        ref="box"
        rows="5"
        :value
        @keydown="press"
        @input="setValue(($event.target as HTMLTextAreaElement).value)"
        @blur="touch"
      />
      <!-- What the answer will look like, from the parser that shows it: the markup is small enough to be learnt from this. -->
      <div data-formancy-part="richtext-preview" aria-live="off"><RichText :source="value" /></div>
    </template>
  </FieldShell>
</template>
