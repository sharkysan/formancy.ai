<script setup lang="ts">
import { computed } from 'vue'
import type { FieldDef } from '@formancy/spec'
import { useFormText } from '../context.js'
import type { RepeaterRows } from '../use-repeater.js'

/**
 * What a person can do with one row. Each button's NAME says which row it is for and where it goes, so somebody who hears the page knows without
 * walking the tree.
 *
 * Moving by button is the keyboard's route and so the first one: WCAG 2.5.7 asks for something other than a drag wherever there is one. A button
 * that would do nothing — up on the first row, down on the last, remove at the repeater's `minItems` — is absent and not disabled: disabled, it is
 * announced, and in some browsers still stopped at.
 *
 * The words stand in an element of their own so a theme can clip them and draw a mark instead. Clipped and never removed: a button whose text is
 * `display: none` is called nothing. The renderer draws no mark, which would be choosing one for every design system at once.
 */
// What it needs of the list's own state and not all of it: that is another object with every key typed into any row, and each row's buttons would be drawn again.
const props = defineProps<{ disabled: boolean; readOnly: boolean; def: FieldDef | undefined; label: string; index: number; rows: RepeaterRows }>()
const emit = defineEmits<{ remove: []; move: [to: number] }>()
const text = useFormText()
const count = computed(() => props.rows.ids.length)
const at = computed(() => ({ position: props.index + 1, count: count.value }))
</script>

<template>
  <button v-if="rows.canRemove" type="button" data-formancy-part="row-remove" :disabled @click="emit('remove')">
    <span
      data-formancy-part="row-action-text"
      >{{ text('repeater.removeRow', { remove: def?.removeLabel ?? text('repeater.remove', { label }), ...at }) }}</span
    >
  </button>
  <!-- Neither on a repeater a computed rule writes, whose rows are the rule's (0218). -->
  <button v-if="index > 0 && !readOnly" type="button" data-formancy-part="row-up" :disabled @click="emit('move', index - 1)">
    <span data-formancy-part="row-action-text">{{ text('repeater.moveUp', { label, ...at }) }}</span>
  </button>
  <button v-if="index < count - 1 && !readOnly" type="button" data-formancy-part="row-down" :disabled @click="emit('move', index + 1)">
    <span data-formancy-part="row-action-text">{{ text('repeater.moveDown', { label, ...at }) }}</span>
  </button>
</template>
