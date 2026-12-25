import { onMounted, watch } from 'vue'
import type { ShallowRef } from 'vue'

/**
 * Gives an element the focus whenever what it is there for comes to be, which is how it is read out: also where that is so from the start. A watcher told to run at once
 * runs before there is an element, whatever it is told to wait for.
 */
export function useFocusWhen(element: Readonly<ShallowRef<HTMLElement | null>>, when: () => unknown): void {
  const focus = (): void => {
    if (when()) element.value?.focus()
  }
  onMounted(focus)
  watch(when, focus, { flush: 'post' })
}
