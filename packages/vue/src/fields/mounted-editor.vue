<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type { FieldSnapshot } from '@formancy/core'
import type { RichTextEditorFactory, RichTextEditorHandle, RichTextEditorState } from '../rich-text-editor.js'

/**
 * The host's editor, over the same value the plain box would have edited. Made once and fed afterwards: an editor made anew with every key loses the caret, the selection
 * and what can be undone. What crosses over is the stored grammar in both directions, and never markup (0061).
 */
const props = defineProps<{ field: FieldSnapshot; value: string; make: RichTextEditorFactory }>()
const emit = defineEmits<{ change: [value: string]; blur: []; ready: [editor: RichTextEditorHandle | undefined] }>()
const host = useTemplateRef<HTMLElement>('host')
let editor: RichTextEditorHandle | undefined

/**
 * What the engine composed for the field's control, for a surface that is none. All of it rather than each by its name, since `aria-invalid` and `aria-busy` come and go. By
 * `aria-labelledby`, since a label's `for` does not reach a div, and with `aria-disabled`, since a div has no `disabled`.
 */
const state = computed<RichTextEditorState>((before) => {
  const { control, label } = props.field.props
  const attributes: Record<string, string> = {
    id: control.id,
    'aria-labelledby': label.id,
    // Named here, so that a theme needs no class of the editor's own.
    'data-formancy-part': 'richtext-surface',
  }
  for (const [name, value] of Object.entries(control)) {
    if (name.startsWith('aria-') && value !== undefined) attributes[name] = String(value)
  }
  if (props.field.disabled) attributes['aria-disabled'] = 'true'
  const now = { editable: !props.field.disabled, attributes }
  // The same one until something in it is new, so that the editor is not told with every key: it works through its own document to take it on.
  return before !== undefined && JSON.stringify(before) === JSON.stringify(now) ? before : now
})

onMounted(() => {
  if (host.value === null) return
  editor = props.make({ element: host.value, value: props.value, onChange: (next) => emit('change', next), ...state.value })
  emit('ready', editor)
})
watch(state, (now) => editor?.update?.(now), { flush: 'post' })
onBeforeUnmount(() => {
  editor?.destroy()
  editor = undefined
  emit('ready', undefined)
})

watch(
  () => props.value,
  (value) => {
    // Only what came from elsewhere, a calculation or a draft. And never while somebody is in it: for a moment the answer is still the one before their command, which put
    // back un-bolds the word they have just made bold.
    if (editor === undefined || editor.value() === value || host.value?.contains(document.activeElement) === true) return
    editor.setValue(value)
  },
  { flush: 'post' },
)
</script>

<template>
  <div ref="host" data-formancy-part="richtext-editor" @focusout="emit('blur')" />
</template>
