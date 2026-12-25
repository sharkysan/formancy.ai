import { editMasked, formatMasked } from '@formancy/spec'

/**
 * Puts `next` into a masked box and returns the answer it leaves: the one place a masked box's text and caret are written, for a text field and the
 * typed temporal box alike, so two controls cannot answer one keystroke differently (0125).
 *
 * Written before Vue draws, so the caret can be placed in the text it belongs to: Vue writes a box only where its text is another, and so leaves
 * this one and its caret alone.
 */
export function applyMaskedText(input: HTMLInputElement, mask: string, answer: string, next: string, caret: number | null, forward = false): string {
  const edit = editMasked(mask, answer, next, { caret, direction: forward ? 'forward' : 'backward' })
  input.value = formatMasked(mask, edit.answer)
  input.setSelectionRange(edit.caret, edit.caret)
  return edit.answer
}

/** What a key has done to a masked box. */
export function applyMaskedEdit(input: HTMLInputElement, mask: string, answer: string, event: Event): string {
  const forward = (event as InputEvent).inputType === 'deleteContentForward'
  return applyMaskedText(input, mask, answer, input.value, input.selectionStart, forward)
}
