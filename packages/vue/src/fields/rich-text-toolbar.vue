<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import type { RichCommand } from '@formancy/spec'
import { useFormText } from '../context.js'

/**
 * The buttons over a box for formatted text. One stop for the Tab key and arrows between them: five stops would stand between somebody and the box they came to type in.
 *
 * Named with the field, since "toolbar" five times on a page says nothing about which question it formats.
 */
const props = defineProps<{ disabled: boolean; label: string }>()
const emit = defineEmits<{ command: [command: RichCommand, href?: string] }>()
const text = useFormText()
const toolbar = useTemplateRef<HTMLElement>('toolbar')
const active = ref(0)

const COMMANDS = [
  { command: 'strong', glyph: 'B' },
  { command: 'emphasis', glyph: 'I' },
  { command: 'link', glyph: '↗' },
  { command: 'bulletList', glyph: '•' },
  { command: 'orderedList', glyph: '1.' },
] as const satisfies readonly { command: RichCommand; glyph: string }[]

const press = (event: KeyboardEvent): void => {
  const last = COMMANDS.length - 1
  const to = {
    ArrowRight: active.value === last ? 0 : active.value + 1,
    ArrowLeft: active.value === 0 ? last : active.value - 1,
    Home: 0,
    End: last,
  }[event.key]
  if (to === undefined) return
  event.preventDefault()
  active.value = to
  ;(toolbar.value?.children[to] as HTMLElement | undefined)?.focus()
}
const run = (command: RichCommand): void => {
  if (command !== 'link') {
    emit('command', command)
    return
  }
  // A link needs an address, and this is the plain way to ask for one, without a dialog this package would own the accessibility of.
  const href = window.prompt(text('richtext.linkAddress'))
  if (href !== null && href !== '') emit('command', 'link', href)
}
</script>

<template>
  <div ref="toolbar" role="toolbar" :aria-label="text('richtext.toolbar', { label: props.label })" data-formancy-part="richtext-toolbar" @keydown="press">
    <button
      v-for="({ command, glyph }, index) in COMMANDS"
      :key="command"
      type="button"
      :disabled
      :tabindex="index === active ? 0 : -1"
      data-formancy-part="richtext-button"
      @focus="active = index"
      @click="run(command)"
    >
      <span aria-hidden="true">{{ glyph }}</span>
      <span data-formancy-part="visually-hidden">{{ text(`richtext.${command}`) }}</span>
    </button>
  </div>
</template>
