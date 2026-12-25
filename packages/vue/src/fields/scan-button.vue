<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { useFormText } from '../context.js'
import type { Scanner } from '../scanning.js'

/** The button that has the host's camera read a code, and the line that says how that goes. What it read is handed on as typing it would have been. */
const props = defineProps<{
  scan: Scanner
  path: string
  label: string
  disabled: boolean
  /** Handed what was read. A function and no event: a host may draw its camera in the form's place, and Vue says no event of a component that is gone. */
  store: (text: string) => void
}>()
const text = useFormText()
const scanning = ref(false)
const trouble = shallowRef<{ reason?: string } | undefined>(undefined)

const read = async (): Promise<void> => {
  // A second press opens no second camera.
  if (scanning.value) return
  scanning.value = true
  trouble.value = undefined
  try {
    const said: unknown = await props.scan({ label: props.label, path: props.path })
    // `null` is a sheet somebody closed, which is nothing to apologise for. Anything else that is no text is a device that did not work.
    if (typeof said === 'string') props.store(said)
    else if (said !== null) trouble.value = {}
  } catch (error) {
    trouble.value = { reason: error instanceof Error ? error.message : String(error) }
  } finally {
    scanning.value = false
  }
}
</script>

<template>
  <!--
    Busy and never disabled while it reads: a browser takes the focus from a button that becomes disabled, and whoever pressed it is at the start of the page. The word that
    is seen comes first in the name, and the field's after it, so three of these are not all called "Scan" (WCAG 2.5.3).
  -->
  <button type="button" data-formancy-part="scanner-button" :disabled :aria-busy="scanning ? true : undefined" @click="read">
    {{ text('scanner.scan') }} <span data-formancy-part="visually-hidden">{{ label }}</span>
  </button>
  <!-- Not the field's error, which would call a camera that was refused a wrong answer. -->
  <p role="status" data-formancy-part="scanner-status">
    {{
      scanning
        ? text('scanner.scanning')
        : trouble === undefined
          ? ''
          : trouble.reason === undefined
            ? text('scanner.noText')
            : text('scanner.failed', { reason: trouble.reason })
    }}
  </p>
</template>
