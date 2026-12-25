import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { inOptionOrder } from '@formancy/core'
import type { FieldSnapshot } from '@formancy/core'
import { isImageSource } from '@formancy/spec'
import { useFormEngine } from '../context.js'

/** An option as a control draws it: its words resolved, and its picture if it has one. */
export interface ResolvedOption {
  readonly value: string
  readonly label: string
  /** `alt` is empty when the label says everything: the picture is then decoration. */
  readonly image?: { readonly src: string; readonly alt: string }
}

/**
 * A field's options in words, in the order the engine chose for a shuffled field and as written otherwise (0200). The stored value where an option has no
 * words, which keeps it to be chosen. A picture from somewhere the format does not allow is left out (0126).
 */
export function useResolvedOptions(field: { readonly value: FieldSnapshot }): ComputedRef<readonly ResolvedOption[]> {
  const engine = useFormEngine()
  return computed(() =>
    inOptionOrder(
      (field.value.def.options ?? []).map(({ value, label, image }) => ({
        value,
        label: engine.text(label) ?? value,
        ...(image !== undefined && isImageSource(image.src) ? { image: { src: image.src, alt: engine.text(image.alt) ?? '' } } : {}),
      })),
      field.value.optionOrder,
    ),
  )
}
