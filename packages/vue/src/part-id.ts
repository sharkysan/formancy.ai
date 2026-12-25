import { parsePath } from '@formancy/core'
import { useFormEngine } from './context.js'

/**
 * Ids for what the renderer draws that is no field: a section's heading, a tab, the review's.
 *
 * From the form's own name in the page, as the engine makes a field's (0095), and by the part's place in the form. Vue's own `useId` counts within one application, so
 * two applications on a page both had a `v-0`, and a group was named by the heading of the other.
 */
export function usePartId(): (part: string) => string {
  const engine = useFormEngine()
  const [first] = engine.fieldPaths()
  const form = first === undefined ? engine.schema().id : engine.getFieldSnapshot(parsePath(first)).ids.control.split(':')[1]
  return (part) => `formancy:${form ?? ''}:${part}`
}
