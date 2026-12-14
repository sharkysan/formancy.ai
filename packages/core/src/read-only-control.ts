import type { FieldDef } from '@formancy/spec'

/** The types whose default control is a box a person types into, which can be drawn `readonly`. */
const BOXES: ReadonlySet<string> = new Set(['text', 'textarea', 'number', 'date', 'time', 'datetime'])

/** The types with no answer a person operates: static text draws its words, a hidden field nothing. */
const INERT: ReadonlySet<string> = new Set(['static', 'hidden'])

/*
 * Whether a field's own control can show a computed value read-only (0181): a box a person types
 * into, drawn as its type's default. A widget draws something else that takes an answer — a
 * scanner's button, a rating's stars, a slider's thumb — and a choice, a tick, a list, a file,
 * rich text or a signature has no read-only state at all, so a field a computed rule writes with
 * one of those is drawn as its answer in words instead, decided here once for both renderers
 * (0216). Static text and a hidden field operate nothing, so read-only changes nothing about how
 * they are drawn: asked here, they drew as an answer box once every field of a form opened
 * read-only was read-only, and for a hidden field a rule computes — static text an empty box, a
 * hidden field a value the document never shows (0258). Block comment, with one JSDoc line below
 * for the declaration a host reads.
 */
/** Whether this field is drawn by its own control when read-only, rather than as its answer in words. */
export function hasReadOnlyControl(def: Pick<FieldDef, 'type' | 'widget'>): boolean {
  return INERT.has(def.type) || (BOXES.has(def.type) && def.widget === undefined)
}
