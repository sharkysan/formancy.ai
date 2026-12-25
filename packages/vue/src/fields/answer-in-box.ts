import type { ObjectDirective } from 'vue'
import { boxSays } from '@formancy/spec'

/**
 * `v-answer`: the answer in a box of the browser's own — a number, a date, a time — in place of `:value`.
 *
 * Every key in such a box makes another answer, and `:value` writes the box with it before the next key. "-0" is on the way to
 * "-0.5" and is written "0", so 0.5 was stored; a date with its month taken out is no answer, and the rest of it was emptied.
 * So a box is written only where it does not already say the answer, by the rule every renderer shares.
 */
export const vAnswer: ObjectDirective<HTMLInputElement, string> = {
  beforeMount: (box, { value }) => {
    if (!boxSays(box.value, value)) box.value = value
  },
  updated: (box, { value }) => {
    if (!boxSays(box.value, value)) box.value = value
  },
  getSSRProps: ({ value }) => ({ value }),
}
