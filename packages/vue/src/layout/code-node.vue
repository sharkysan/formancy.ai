<script setup lang="ts">
import { computed } from 'vue'
import type { LayoutNode } from '@formancy/spec'
import { encode } from 'uqr'
import { useFormEngine } from '../context.js'
import { usePartId } from '../part-id.js'
import { useField } from '../use-field.js'

/**
 * An answer as a code to scan, and as text beside it for whoever cannot see the one or wants to copy the other.
 *
 * The drawing is decoration to a screen reader, and has no colours of its own: the dark parts are drawn in the text's colour and the light ones are not drawn. No answer is
 * no code: a picture of nothing can be scanned.
 */
const props = defineProps<{ node: Extract<LayoutNode, { kind: 'qrcode' }>; at: readonly number[] }>()
const engine = useFormEngine()
const partId = usePartId()
const { field } = useField(() => props.node.path)
const label = computed(() => engine.text(props.node.label))
const labelId = computed(() => partId(`layout:${props.at.join('.')}:label`))
const value = computed(() => {
  const answer = field.value.value
  return typeof answer === 'string' || typeof answer === 'number' || typeof answer === 'boolean' ? String(answer) : ''
})
const code = computed(() => {
  if (value.value === '') return undefined
  const { size, data } = encode(value.value)
  return { size, dark: data.flatMap((cells, y) => cells.flatMap((dark, x) => (dark ? [{ x, y }] : []))) }
})
</script>

<template>
  <div data-formancy-part="code" :data-state="code === undefined ? 'empty' : 'ready'">
    <span v-if="label !== undefined" :id="labelId" data-formancy-part="code-label">{{ label }}</span>
    <svg
      v-if="code !== undefined"
      data-formancy-part="code-drawing"
      :viewBox="`0 0 ${code.size} ${code.size}`"
      aria-hidden="true"
      focusable="false"
      shape-rendering="crispEdges"
    >
      <rect v-for="{ x, y } in code.dark" :key="`${x}.${y}`" :x :y width="1" height="1" fill="currentColor" />
    </svg>
    <!-- `<output>` is read out when it changes, which is right for a second view of an answer, and is why it has to have a name. -->
    <output data-formancy-part="code-value" :aria-labelledby="label === undefined ? undefined : labelId">{{ value }}</output>
  </div>
</template>
