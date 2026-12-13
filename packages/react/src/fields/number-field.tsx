import { useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, SyntheticEvent } from 'react'
import { decimalKeypad, formatNumberForDisplay, parseNumberEntry, plainSelection, showsNumberDisplay } from '@formancy/spec'
import { useFormText } from '../context.js'
import { useField } from '../use-field.js'
import type { FieldBinding } from '../use-field.js'
import { FieldShell, usePlaceholder } from './internals.js'
import type { FieldComponentProps } from './internals.js'

/**
 * A `number` field's own box, for a field no widget draws as a scale.
 *
 * The browser's number input, as it always was, unless the field says how its number is shown
 * — `grouping` or `decimals` (spec 7, [0254](../../../../docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
 * A number input cannot show `1'234.50`: its value is the number's own text, so the field is a
 * text box then, with the keypad a browser offers for decimals.
 */
export function NumberField({ path, label }: FieldComponentProps) {
  const field = useField(path)
  const placeholder = usePlaceholder(field)
  return (
    <FieldShell path={path} field={field} label={label}>
      {showsNumberDisplay(field.def) ? (
        <ShownNumberInput field={field} placeholder={placeholder} />
      ) : (
        <input
          type="number"
          {...field.controlProps}
          placeholder={placeholder}
          // What the answer is, for a browser to fill (WCAG 1.3.5, 0195); absent, no attribute.
          autoComplete={field.def.autocomplete}
          // A computed number is read, not typed (0181).
          readOnly={field.readOnly}
          value={typeof field.value === 'number' ? field.value : ''}
          onChange={(event) => field.setValue(event.target.value === '' ? null : event.target.valueAsNumber)}
          onBlur={() => field.touch()}
        />
      )}
    </FieldShell>
  )
}

/**
 * What the box holds while it has focus: the text typed, the answer that text wrote, and, the
 * render it begins, where the selection the browser placed in the text shown goes in it.
 */
interface Draft {
  readonly text: string
  readonly wrote: unknown
  readonly selection?: readonly [number, number]
}

/**
 * The text box of a number shown grouped or with places.
 *
 * Blurred, the answer as the field shows it, with the form's separators; focused, the text the
 * person is typing, which is shaped only when they leave — a box rewritten on every keystroke
 * would turn `1.` into `1` and `1'234` into `1234`, and neither 1.05 nor 1'234'567 could be
 * typed. The draft stands only while the answer is the one it wrote: a value a rule, a reset or
 * the host writes into the focused box is shown over it.
 *
 * Taking focus rewrites the text, which moves the browser's selection to its end: a keyboard's
 * select-all would be lost, and a digit typed to replace the answer appended to it. So the draft
 * begins from where the selection was, a keyboard's at focus and a press's when it ends, and the
 * selection goes back between the same digits once the plain text is drawn.
 *
 * What the text means is `@formancy/spec`'s, as Angular's box reads it: a number in the form's
 * separators is stored as the number; an emptied box, or a sign or a decimal separator alone,
 * as no answer; and anything else as typed, for the engine to report as no number rather than
 * for the box to guess at. The decimal keypad only where `min` rules a negative out, since it is
 * reported to have no minus key on iOS.
 */
function ShownNumberInput({ field, placeholder }: { field: FieldBinding; placeholder: string | undefined }) {
  const { separators } = useFormText()
  const [draft, setDraft] = useState<Draft | null>(null)
  const box = useRef<HTMLInputElement>(null)
  // A press on the box before it has focus: the caret it places is the browser's to set once the
  // press is down, so the draft begins when it ends, from where the caret was put.
  const pressed = useRef(false)
  const value = field.value ?? null
  const plain = typeof value === 'number' ? formatNumberForDisplay(value, {}, separators) : typeof value === 'string' ? value : ''
  const shown =
    draft === null || field.readOnly
      ? typeof value === 'number'
        ? // A computed value is rounded to its places, focused too: its box shows what its words say.
          // Computed, not read-only: a person's answer in a form opened read-only keeps every digit.
          formatNumberForDisplay(value, field.def, separators, field.computed)
        : plain
      : draft.wrote === value
        ? draft.text
        : plain

  // The rewrite from the text shown to the plain one has moved the selection to the end; put
  // back where the browser had placed it, between the same digits (0254).
  useLayoutEffect(() => {
    if (draft?.selection !== undefined) box.current?.setSelectionRange(...draft.selection)
  }, [draft])

  const begin = (input: HTMLInputElement): void => {
    if (field.readOnly) return
    const selection = plainSelection(input.value, plain, [input.selectionStart ?? 0, input.selectionEnd ?? 0], separators)
    setDraft({ text: plain, wrote: value, selection })
  }

  return (
    <input
      ref={box}
      type="text"
      inputMode={decimalKeypad(field.def) ? 'decimal' : undefined}
      {...field.controlProps}
      placeholder={placeholder}
      autoComplete={field.def.autocomplete}
      readOnly={field.readOnly}
      value={shown}
      onMouseDown={(event: MouseEvent<HTMLInputElement>) => {
        pressed.current = event.currentTarget !== event.currentTarget.ownerDocument.activeElement
      }}
      onFocus={(event: SyntheticEvent<HTMLInputElement>) => {
        if (!pressed.current) begin(event.currentTarget)
      }}
      onMouseUp={(event: MouseEvent<HTMLInputElement>) => {
        if (!pressed.current) return
        pressed.current = false
        if (event.currentTarget === event.currentTarget.ownerDocument.activeElement) begin(event.currentTarget)
      }}
      onChange={(event) => {
        const text = event.target.value
        const answer = parseNumberEntry(text, field.def, separators)
        const wrote = answer === undefined ? text : answer
        setDraft({ text, wrote })
        field.setValue(wrote)
      }}
      onBlur={() => {
        pressed.current = false
        setDraft(null)
        field.touch()
      }}
    />
  )
}
