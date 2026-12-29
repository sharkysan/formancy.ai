import type { ConformanceFieldDef, JsonValue } from '@formancy/conformance'
import { formatNumberForDisplay, parseNumberEntry } from '@formancy/spec'
import type { NumberSeparators } from '@formancy/spec'

/** How the driver writes an answer into a control and reads one off it, as a person does both. */

/** A value as a person would read it in a message or type it into a control; a string as it is. */
export function said(value: JsonValue): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

/**
 * What a person types for `value` into its control: a number in the form's separators (0254, 0325),
 * since `String(1.125)` can be another number in a German box, and as `said` writes it everywhere else.
 */
export function typedFor(def: ConformanceFieldDef | undefined, value: JsonValue, separators: NumberSeparators): string {
  if (value === null) return ''
  // A slider is the browser's own, and takes a number as it is stored.
  if (def?.type === 'number' && def.widget !== 'slider' && typeof value === 'number') return formatNumberForDisplay(value, {}, separators)
  return said(value)
}

/**
 * A number read off its box as a person reads it, in the form's separators, by the function every
 * box reads an entry with, and as typed where it is no number.
 */
export function numberShown(def: ConformanceFieldDef, raw: string, separators: NumberSeparators): JsonValue {
  if (raw === '') return null
  return parseNumberEntry(raw, def, separators) ?? raw
}
