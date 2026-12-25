import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { formatPath, parsePath } from '@formancy/core'
import type { Path } from '@formancy/core'
import { useFormEngine } from './context.js'
import { fromEngine } from './from-engine.js'

/** A repeater's rows as they are now. */
export interface RepeaterRows {
  /** A key for each row that stays with it, in row order. Never key a row by its index. */
  readonly ids: readonly string[]
  /** Whether the engine would add a row: under the repeater's `maxItems`, or the most rows any list holds. */
  readonly canAdd: boolean
  /** Whether the engine would remove a row: above the repeater's `minItems`. */
  readonly canRemove: boolean
}

export interface RepeaterBinding {
  readonly rows: Readonly<Ref<RepeaterRows>>
  addRow(this: void): void
  removeRow(this: void, index: number): void
  /** Move a row. The keyboard route to reordering; a drag is a second route to this. */
  moveRow(this: void, from: number, to: number): void
}

/** A repeater's live rows. The engine treats the repeater's own path as one to subscribe to, and calls when rows are added, removed, moved or edited. */
export function useRepeater(path: MaybeRefOrGetter<string | Path>): RepeaterBinding {
  const engine = useFormEngine()
  const wire = computed(() => {
    const at = toValue(path)
    return typeof at === 'string' ? at : formatPath(at)
  })
  const at = computed(() => parsePath(wire.value))

  return {
    rows: fromEngine(
      () => at.value,
      (now, onChange) => engine.subscribeField(now, onChange),
      (now) => ({
        ids: Array.from({ length: engine.rowCount(now) }, (_, index) => engine.rowId(now, index)),
        // Asked of the engine rather than worked out from the count and the definition, so the button a renderer offers
        // is the row the engine would add (0184).
        canAdd: engine.canAddRow(now),
        canRemove: engine.canRemoveRow(now),
      }),
      // The engine calls for a letter typed into a row as well, which changes nothing here.
      (before, now) => before.canAdd === now.canAdd && before.canRemove === now.canRemove && before.ids.join(' ') === now.ids.join(' '),
    ),
    addRow: () => engine.addRow(at.value),
    removeRow: (index) => engine.removeRow(at.value, index),
    moveRow: (from, to) => engine.moveRow(at.value, from, to),
  }
}
