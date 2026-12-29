<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'

/**
 * A button that sends the form, goes on, or opens the check: the one that Enter in a box presses, where the host has put the form in a `<form>` (0325). The browser presses
 * the first submit button of a form for that, and then sends the form itself, which would leave the page, so that is stopped.
 *
 * A key that is held down is pressed again and again, and each time counts for the browser: the same answers were sent three times. The
 * press on the button does not say that it was one of those, so the key is stopped before it. And before whatever has the focus by then:
 * a page it turned puts the person in another question, where it would write empty lines.
 */
const emit = defineEmits<{
  /** Whether it was Enter in a box, and not a press on the button itself. */
  press: [inBox: boolean]
}>()
const button = useTemplateRef<HTMLButtonElement>('button')
let form: HTMLFormElement | null = null

// Where the key went down. Only a text of several lines, or a button of a list, has a use for it again.
let at: EventTarget | null = null
const once = (event: KeyboardEvent): void => {
  if (event.key !== 'Enter') return
  if (!event.repeat) at = event.target
  else if (event.target !== at || (event.target as Element).matches('input, [type="submit"]')) event.preventDefault()
}
onMounted(() => {
  form = button.value?.form ?? null
  form?.addEventListener('keydown', once)
})
onBeforeUnmount(() => form?.removeEventListener('keydown', once))

const press = (event: Event): void => {
  const pressed = event.currentTarget as HTMLButtonElement
  const focused = pressed.ownerDocument.activeElement
  emit('press', focused !== pressed && pressed.form?.contains(focused) === true)
}
</script>

<template>
  <button ref="button" type="submit" @click.prevent="press"><slot /></button>
</template>
