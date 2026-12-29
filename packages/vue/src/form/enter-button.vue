<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'

/**
 * A button that sends the form, goes on, or opens the check: the one that Enter in a box presses, where the host has put the form in a `<form>` (0325). The browser presses
 * the first submit button of a form for that, and then sends the form itself, which would leave the page, so that is stopped.
 *
 * A key that is held down is pressed again and again, and each time counts for the browser: the same answers were sent three times. The press on the button does not say that
 * it was one of those, so the key is stopped before it.
 */
const emit = defineEmits<{
  /** With the form of the box Enter was pressed in, and nothing where the button itself was pressed. */
  press: [typedIn: HTMLFormElement | null]
}>()
const button = useTemplateRef<HTMLButtonElement>('button')
let form: HTMLFormElement | null = null

const once = (event: KeyboardEvent): void => {
  if (event.key === 'Enter' && event.repeat && (event.target as Element).matches('input, [type="submit"]')) event.preventDefault()
}
onMounted(() => {
  form = button.value?.form ?? null
  form?.addEventListener('keydown', once)
})
onBeforeUnmount(() => form?.removeEventListener('keydown', once))

const press = (event: Event): void => {
  const pressed = event.currentTarget as HTMLButtonElement
  const at = pressed.ownerDocument.activeElement
  emit('press', at !== pressed && pressed.form?.contains(at) === true ? pressed.form : null)
}
</script>

<template>
  <button ref="button" type="submit" @click.prevent="press"><slot /></button>
</template>
