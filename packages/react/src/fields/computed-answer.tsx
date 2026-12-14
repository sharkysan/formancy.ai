import { answerInWords } from '@formancy/core/words'
import { useFormEngine, useFormText } from '../context.js'
import { useField } from '../use-field.js'
import { useSourcedOptions } from '../use-sourced-options.js'
import { FieldShell } from './internals.js'
import type { FieldComponentProps } from './internals.js'

/**
 * A field a computed rule writes, where its own control has no read-only state: its answer in
 * words, in a read-only box (0216).
 *
 * A computed value is the engine's, and is read rather than operated (0181). A tick box, a
 * choice, a list, a ranking, a matrix, a rating or a signature drawn as itself took a change the
 * engine refused. `readOnly`, never `disabled`, as a computed number's box is: it stays in the
 * tab order and is not greyed out. The words are a submission read back's, so this box says what
 * the review and the admin say of the same answer. The Angular binding draws the same box.
 *
 * A field of a form opened read-only is drawn so too where its control has no read-only state
 * (0258) — never static text or a hidden field, which are drawn by their type — and a choice from
 * a source is said by the source's name for what is stored: asked for once, as the live chooser
 * asks it, and never searched, since nobody can open a list here. A key the source does not name
 * is said as stored, as an option the document does not list is.
 */
export function ComputedAnswerField({ path, label }: FieldComponentProps) {
  const field = useField(path)
  const engine = useFormEngine()
  const text = useFormText()
  const sourced = useSourcedOptions({ ...field, path, disabled: true }, '')
  const def = sourced.remote === null ? field.def : { ...field.def, options: [...sourced.options] }
  return (
    <FieldShell path={path} field={field} label={label}>
      <input type="text" readOnly {...field.controlProps} value={answerInWords(engine.schema(), def, field.value, text, engine.locale())} />
    </FieldShell>
  )
}
