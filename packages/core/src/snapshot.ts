import type { FieldDef, FieldType } from '@formancy/spec'
import type { FieldIds } from './ids.js'
import type { FieldProps } from './props.js'

/**
 * What a renderer is handed about one field.
 *
 * Apart from the engine because it changes for the renderers' reasons — a description to
 * draw, a read-only state, a check in flight, a rule's message to say — and not when the
 * machinery that fills it does. It left `engine.ts` when the messages needed lines that file's
 * ceiling would not give (0198).
 *
 * Snapshots are identity-stable: a field's snapshot object is replaced only when something in
 * it changes, which is what lets `useSyncExternalStore` and `OnPush` work with no memoisation on
 * the consumer's side.
 */
export interface FieldSnapshot {
  value: unknown
  /** The model field type, so component registries can dispatch on it. */
  type: FieldType
  required: boolean
  visible: boolean
  disabled: boolean
  /**
   * Nothing a person does changes this field's value: a `computed` rule writes it, or the form was
   * opened read-only (`FormEngineOptions.readOnly`, 0258), and a value set on it does not take. A
   * control draws it read-only where it has a read-only state — never disabled, which would take
   * it out of the tab order and grey out a value meant to be read (0181).
   */
  readOnly: boolean
  /**
   * A `computed` rule writes this field, or the group or list it lies in, so its value is the
   * rule's (0181) — in a form opened read-only, the one stored, which runs no rule. Read-only too, as every field of a form opened read-only is, and not the same
   * thing: a number is rounded to its places where it is shown only when a rule computed it, and a
   * person's answer keeps every digit, read-only or not (0254). Asked of `readOnly`, a form opened
   * read-only showed a person's stored 12.345 as 12.35 (0258).
   */
  computed: boolean
  touched: boolean
  /**
   * A check about this answer is in flight.
   *
   * On the snapshot rather than left for a host to track, because a control that
   * looks finished and is not is one somebody submits — and the renderers say so
   * with `aria-busy`, never by disabling, which would move focus out from under
   * whoever is typing.
   */
  checking: boolean
  /**
   * Error CODES (e.g. "required"), the engine's vocabulary and a report's. What a person reads
   * is `errorSentence`'s: the renderers' catalogue for the engine's own codes, and `messages` for
   * the codes the field's rules give words to (0191, 0198).
   */
  errors: readonly string[]
  /**
   * The label already resolved to a string in the engine's locale.
   *
   * `def.label` may be a reference into the message catalogue, and resolving it
   * in the engine rather than in each renderer is what keeps React and Angular
   * from disagreeing about what a field is called — the same reasoning that put
   * ids and ARIA wiring here.
   *
   * Always present, undefined when the field declares no label at all — a
   * renderer then falls back to something of its own.
   */
  label: string | undefined
  /** The field's help text, resolved as `label` is; undefined when it has none (0194). */
  description: string | undefined
  /**
   * What the field's own `validate` rules say for their codes, resolved as `label` is: what a
   * renderer says for one of `errors` in place of the code, a verdict from the server included,
   * since the message is the document's and not the evaluation's (0198). Empty when they say
   * nothing.
   */
  messages: Readonly<Record<string, string>>
  /**
   * The order a shuffled field's options are shown in, chosen once from the engine's `random()`
   * and kept for its life; undefined for options shown as written (0200). Presentation only:
   * `inOptionOrder` applies it to what a renderer draws, and nothing stored follows it.
   */
  optionOrder: readonly string[] | undefined
  /**
   * The option values an `offered` rule withdraws now: not to be offered for choosing (0262). Never a
   * value to clear: a control still lists the field's own value when it is one of them, chosen, since
   * a record already holding a withdrawn option keeps it — `withoutWithdrawn` is what a control draws
   * by. One frozen empty list, shared, when nothing is withdrawn, and a list replaced only when what
   * it says changes, so the snapshot keeps its identity.
   */
  readonly withdrawn: readonly string[]
  /** The model definition, verbatim — renderers read options and extras from it. */
  def: FieldDef
  ids: FieldIds
  /** Ready-to-spread ARIA wiring; see props.ts for the rules it encodes. */
  props: FieldProps
}
