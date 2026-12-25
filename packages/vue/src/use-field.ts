import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { formatPath, parsePath } from '@formancy/core'
import type { FieldSnapshot, Path } from '@formancy/core'
import { useFormEngine } from './context.js'
import { fromEngine } from './from-engine.js'

export interface FieldBinding {
  /**
   * The field as it is now. In a template bind `field.props.control` to the control, `field.props.label` to its label and
   * `field.props.error` to its error, with `v-bind`.
   */
  readonly field: Readonly<Ref<FieldSnapshot>>
  setValue(this: void, value: unknown): void
  touch(this: void): void
}

/**
 * One field's live state, changing exactly when that field's snapshot does and never for its siblings.
 *
 * The path may be a getter, `() => props.path`, and is followed where a host draws one component for whichever path is chosen.
 * The form itself draws a row's controls anew when the row moves (0068).
 */
export function useField(path: MaybeRefOrGetter<string | Path>): FieldBinding {
  const engine = useFormEngine()
  // By what it is written as, since a caller may hand over a new array that says the same.
  const wire = computed(() => {
    const at = toValue(path)
    return typeof at === 'string' ? at : formatPath(at)
  })
  const at = computed(() => parsePath(wire.value))

  return {
    field: fromEngine(
      () => at.value,
      (now, onChange) => engine.subscribeField(now, onChange),
      (now) => engine.getFieldSnapshot(now),
    ),
    setValue: (value) => engine.setValue(at.value, value),
    touch: () => engine.touch(at.value),
  }
}
