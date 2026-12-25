import { nextTick } from 'vue'
import { parsePath } from '@formancy/core'
import { useFormEngine } from './context.js'
import { focusControl } from './focus-control.js'

/**
 * Take the person to a question: to its page first, on a paged form, and to its control once that page is drawn — into a
 * group's first option, since a fieldset takes no focus, and past a tab a layout hides it behind (0213). What the error
 * summary's links and the review's Change do, one function for both and for a host's own list of questions. A path no field
 * has throws, as the engine does for one.
 */
export function useGoToField(): (path: string) => void {
  const engine = useFormEngine()
  return (path) => {
    const at = parsePath(path)
    const wizard = engine.wizard()
    const page = engine.pageOf(at)
    if (wizard !== undefined && wizard.page() !== page) wizard.goTo(page)
    const { control } = engine.getFieldSnapshot(at).ids
    // A control on another page is drawn only once the wizard is there (0205).
    void nextTick(() => focusControl(document.getElementById(control)))
  }
}
