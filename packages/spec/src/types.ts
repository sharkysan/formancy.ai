import type { AutocompleteToken } from './autocomplete.js'
import { temporalShape } from './temporal.js'
import type { FieldWidget } from './widgets.js'
/**
 * The formancy form schema.
 *
 * Four separate sections: `model` is the data contract, `logic` is behaviour, `layout`
 * is presentation, `i18n` is text. Keeping them apart is what lets one model have two
 * presentations.
 */
import type { FormLogic } from './rules.js'
import type { FormLayout } from './layout.js'

export interface FormSchema {
  /**
   * Which version of the document format this form is written against.
   * Independent of package versions, and the thing a reader checks before
   * deciding whether it understands the document at all.
   */
  specVersion: SpecVersion
  id: string
  title: string
  model: FormModel
  logic?: FormLogic
  /** Message catalogues. Optional: a form may carry plain strings instead. */
  i18n?: FormI18n
  /** Named arrangements of the same model. Optional: model order is the default. */
  layouts?: FormLayout[]
}

/**
 * The document format versions a reader of this package understands.
 *
 * Version 1 is frozen and stays readable forever. Version 2 is a superset: it
 * adds field types and layout kinds and removes nothing, so every spec 1
 * document is also a valid spec 2 document and `upgradeSpecVersion` is a
 * one-line change.
 *
 * The line is drawn by what a READER must understand, not by what a document
 * happens to contain. A `selectboxes` field is meaningless to an
 * implementation that has never heard of it — it would silently drop the
 * answer — so a document using one is not a spec 1 document, however
 * compatible the rest of it looks
 * ([0051](../../../docs/decisions/0051-spec-2-adds-types.md)).
 */
export const SPEC_VERSIONS = ['1', '2', '3', '4', '5', '6', '7'] as const

export type SpecVersion = (typeof SPEC_VERSIONS)[number]

/** What a document gets when nothing says otherwise: the newest this package speaks. */
export const CURRENT_SPEC_VERSION: SpecVersion = '7'

/** Field types version 1 defines. Everything else needs `specVersion: "2"`. */
export const SPEC_1_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'checkbox',
  'select',
  'radio',
  'date',
  'hidden',
  'static',
  'group',
  'page',
  'repeater',
] as const satisfies readonly FieldType[]

/** A reference into the message catalogue, in place of a literal string. */
export interface MessageRef {
  $t: string
}

/** Anything a person reads: a literal, or a reference to a translation. */
export type Text = string | MessageRef

export interface FormI18n {
  /** The locale every reference must resolve in, and the fallback for the rest. */
  defaultLocale: string
  /** locale -> message id -> text. Non-default locales may be partial. */
  messages: Record<string, Record<string, string>>
}

export interface FormModel {
  fields: FieldDef[]
}

/**
 * The key under which a repeater row carries its identity.
 *
 * Rows need an identity that is not their position, because position is not
 * stable: removing a row renumbers every row after it. It lives IN the row
 * rather than beside it so that a stored submission is self-describing — an
 * export or an audit read years later can still say which row an answer
 * belonged to, without the engine that wrote it.
 *
 * The cost of that choice is this: `_id` is reserved, and no field may use it
 * as a key. `validateSchema` refuses one that tries.
 */
export const ROW_ID = '_id'

/** The most rows a list holds: the most its `maxItems` can say, and what one that says nothing holds. */
export const MOST_ROWS = 1_000

/** Minted ids are this prefix followed by a per-repeater counter. */
export const ROW_ID_PREFIX = 'r'

/**
 * The one name no answer can be stored under: not a field's key, and not a matrix row's
 * value, which is a key of its answer. Assigned, `__proto__` replaces an object's prototype
 * instead of adding a member, so an answer written there is lost. Every other name an object
 * inherits, `constructor` among them, is a key like any other, read as the value's own (0185).
 */
export const UNSTORABLE_KEY = '__proto__'

/**
 * Every field type this package understands, across both spec versions.
 *
 * `SPEC_1_FIELD_TYPES` says which of them version 1 allows; the rest need
 * `specVersion: "2"`, and `validateSchema` refuses one in a version 1 document
 * by name rather than by a schema error nobody can read.
 *
 * Still reserved, unimplemented: multiselect, combobox, address. (`signature` became a
 * type in version 3 and `ranking` in version 4; `rating` and `slider` became widgets.)
 *
 * Four things that arrived as requests for types are NOT here and will not be:
 * toggle, datagrid, autocomplete and the scanning half of qrcode. None of them
 * changes what a field collects, so each is a `widget` on an existing type
 * ([0065](../../../docs/decisions/0065-a-widget-is-authored-not-registered.md)).
 *
 * A list rather than a bare union because formancy.schema.json has to offer
 * the same values, and a test can only compare two lists.
 */
/**
 * Field types version 2 defines: version 1's, plus the five it added.
 *
 * Named rather than derived by subtraction, because the question each of these
 * lists answers is "may a document declaring version N use this", and an answer
 * computed from two other lists is one nobody can read off the page.
 */
export const SPEC_2_FIELD_TYPES = [...SPEC_1_FIELD_TYPES, 'selectboxes', 'time', 'datetime', 'file', 'richtext'] as const

/** Field types version 3 defines: version 2's, plus the signature. */
export const SPEC_3_FIELD_TYPES = [...SPEC_2_FIELD_TYPES, 'signature'] as const

/**
 * Field types version 4 defines: version 3's, plus the two survey types (0138, 0139). Version
 * 4 is frozen (0140), so this list is the whole vocabulary: a type added to `FIELD_TYPES` and
 * not here fails `spec-version.test.ts`, and adding one means opening version 5 first.
 */
export const SPEC_4_FIELD_TYPES = [...SPEC_3_FIELD_TYPES, 'ranking', 'matrix'] as const

export const FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'checkbox',
  'select',
  'radio',
  'selectboxes',
  'ranking',
  'matrix',
  'date',
  'time',
  'datetime',
  'file',
  'richtext',
  'signature',
  'hidden',
  'static',
  'group',
  'page',
  'repeater',
] as const

export type FieldType = (typeof FIELD_TYPES)[number]

/**
 * The field types that hold other fields. Every other type collects one answer
 * and has no children.
 */
export const CONTAINER_FIELD_TYPES = ['group', 'page', 'repeater'] as const satisfies readonly FieldType[]

export type ContainerFieldType = (typeof CONTAINER_FIELD_TYPES)[number]

/**
 * The field types whose answer is a list.
 *
 * Empty for these is `[]`, never null: a selectboxes field with nothing ticked
 * has an answer, and it is the empty list. The distinction is not pedantry
 * — `'a' in topics` is false against `[]` and an ERROR against null, so a
 * reader that gets this wrong makes every rule reading an untouched list field
 * fail, and a visibility rule that fails shows the field it was meant to hide.
 *
 * Here rather than in an implementation because it is a property of the
 * format: anything reading a formancy document has to agree about it, or two
 * readers disagree about whether a form is showing a field.
 */
export const LIST_VALUED_FIELD_TYPES = ['selectboxes', 'ranking', 'file', 'repeater'] as const satisfies readonly FieldType[]

export type ListValuedFieldType = (typeof LIST_VALUED_FIELD_TYPES)[number]

/**
 * The exact shape each temporal answer takes, as a regular-expression source.
 *
 * A property of the FORMAT, not of an engine: a renderer writing an answer, a validator
 * bounding one and a consumer reading a submission years later all have to agree on the
 * shape, and that agreement is what makes a string comparison a chronological one.
 *
 * **Fixed width, zero-padded, big-endian, no abbreviation.** `'9:30' < '10:00'` is false
 * while `'09:30' < '10:00'` is true, and
 * `'2026-09-19T10:00:00+03:00' < '2026-09-19T08:00:00Z'` is false although the first
 * instant is earlier — which is why `datetime` stores `Z` and never a numeric offset.
 *
 * **A `time` is a wall clock and not an instant**: no zone, so it cannot be compared
 * with `now()`. A `datetime` is the opposite. **`date` and `datetime` are not
 * comparable** either: `'2026-09-19' < '2026-09-19T00:00:00Z'` is true, because the
 * shorter string is a prefix ([0067](../../../docs/decisions/0067-a-temporal-answer-is-one-fixed-width-string.md)).
 *
 * Sources rather than compiled patterns, so `formancy.schema.json` can carry the
 * identical string and a test can compare the two.
 */
export const TEMPORAL_SHAPES = {
  /** `YYYY-MM-DD`, ten characters. Unchanged — version 1 fixed it. */
  date: temporalShape('date'),
  /** `HH:MM`, five characters, 24-hour. No seconds, no zone, no `24:00`. */
  time: temporalShape('time'),
  /** `YYYY-MM-DDTHH:MM:SSZ`, twenty characters. Seconds and `Z` mandatory. */
  datetime: temporalShape('datetime'),
} as const satisfies Partial<Record<FieldType, string>>

/** The field types whose answer is one of the shapes above. */
export const TEMPORAL_FIELD_TYPES = ['date', 'time', 'datetime'] as const satisfies readonly FieldType[]

export type TemporalFieldType = (typeof TEMPORAL_FIELD_TYPES)[number]

/**
 * One column of a repeater arranged as a grid.
 *
 * Configuration on a widget rather than a second field type, so there stays **one row
 * model and one type** ([0066](../../../docs/decisions/0066-a-widget-may-be-configured.md)).
 *
 * **None of this changes what is collected.** Columns decide which answers are shown
 * where, never which answers exist: a field left out of the list is still collected and
 * still shown, after the configured ones. A grid's rows are also flat — a column may not
 * name a group ([0078](../../../docs/decisions/0078-a-grid-row-is-flat.md)).
 */
export interface DataGridColumn {
  /** The key of one of this grid's own child fields. */
  field: string
  /**
   * How much of the available width this column takes, relative to the others. A
   * ratio, not a measurement, and greater than zero.
   *
   * **Not a CSS length, deliberately.** `width: "12rem"` in a document is the format
   * deciding the consumer's design system for them, which is the thing this project
   * exists to avoid — and a fixed length is one no renderer can honour on a narrow
   * screen. A unitless weight is a ratio a renderer spends however it likes, or
   * ignores entirely when it stacks the rows instead.
   *
   * Zero is refused rather than treated as hidden: a column nobody can see holds a
   * field that is still collected and still required-checked, which is the same harm
   * as a field left out of the only layout a form uses.
   */
  width?: number
  /** Which edge the values line up against. Numbers usually want `end`. */
  align?: 'start' | 'center' | 'end'
  /**
   * A shorter heading for the column when the field's own label is too long to sit
   * above it.
   *
   * The field's label is still what a screen reader announces for the control in the
   * cell, so this shortens the heading without renaming the question — which is the
   * distinction that keeps a visible column heading from becoming the accessible
   * name of every answer beneath it.
   */
  header?: Text
}

/**
 * What a `signature` field collects: a mark, or a name.
 *
 * **Points, never a picture.** Points scale, survive a re-render, diff against
 * the previous answer and mean something to a reader that is not a browser. A
 * PNG does none of that, and a data URI in a submission is a megabyte of base64
 * nobody can read.
 *
 * **Integers, in the field's own box.** Floats drift, and the canonical hash a
 * submission is bound to must not depend on how a browser rounded a pointer
 * event.
 *
 * **Either drawn or typed, never both.** Typing your name is not a lesser
 * fallback for somebody who cannot draw with a pointer — it is how most people
 * sign most things, and it is the only route available from a keyboard. A field
 * that offered drawing alone would be a WCAG failure with a legal signature
 * attached to it.
 *
 * **No timing.** Stroke velocity is what makes a signature biometric, and
 * biometric data is a category (GDPR Article 9) nothing in this product is
 * equipped to hold. A signature here is a mark somebody made, not evidence
 * about their body.
 */
export type SignatureAnswer = { drawn: Array<Array<[number, number]>>; typed?: never } | { typed: string; drawn?: never }

export interface FieldDef {
  /**
   * The field's identity, forever. Renaming a key is a data migration, not an
   * edit: declare `renamedFrom` so a diff can map old submissions across.
   */
  key: string
  type: FieldType
  /**
   * Presentation only, and only the widgets `WIDGETS_BY_FIELD_TYPE` allows for
   * this type. Absent means the renderer's default control.
   */
  widget?: FieldWidget
  required?: boolean
  renamedFrom?: string
  /**
   * The fields held inside a group, a page or a repeater. Absent on every
   * other type: they collect an answer rather than holding children.
   */
  fields?: FieldDef[]
  /**
   * What happens to the answer when a rule hides this field. Default true:
   * the value is pruned, so a hidden branch cannot carry data into the
   * submission. Lives in the model rather than in logic because it decides
   * the data shape.
   */
  clearOnHide?: boolean
  /**
   * Version 0 presentation-lite, superseded by the i18n and layout sections at
   * spec v1: one language of display text, options for choice fields, and
   * repeater chrome. They live here because a form without labels is unusable
   * and inventing a side-channel would be worse than carrying them openly.
   */
  label?: Text
  /**
   * Help text under the question, read out with the control — `aria-describedby`, not its
   * name — so the label stays a label and the explanation does not become every control's
   * accessible name. On a container it describes the whole set. Spec version 5 (0194).
   */
  description?: Text
  /**
   * What the answer is, for a browser to fill and assistive technology to mark — the input
   * purpose WCAG 1.3.5 asks a form to say. Text, long text, number, date and choice fields.
   * Spec version 5 (0195).
   */
  autocomplete?: AutocompleteToken
  /**
   * An example of the answer in the empty box, never instead of the label — it disappears with
   * the first keystroke and many readers never announce it. Text, long text and number fields;
   * on a masked field it replaces the shape the control shows. Spec version 5 (0196).
   */
  placeholder?: Text
  /**
   * The answer a fresh form starts with: a new form, a new row, a field shown again after its
   * hiding cleared it — never a draft, a prefill or the server's replay, which start as handed
   * in. Of the field's own answer type; the engine refuses to open a document with one the
   * field would refuse. Spec version 5 (0197).
   */
  default?: string | number | boolean | string[]
  options?: FieldOption[]
  /**
   * `radio`, `selectboxes` and `ranking`: show the options in an order of the engine's choosing,
   * fixed for the form's life, with the ones that `keepPlace` where they are written.
   * Presentation only. Spec version 5 (0200).
   */
  shuffle?: boolean
  /**
   * `matrix` fields: the things the one question is asked of, each a value and a label like
   * an option, sharing the field's `options` as their columns (0139).
   */
  rows?: MatrixRow[]
  /**
   * The NAME of a list the deployment resolves, for a `select` with too many answers
   * to write down or answers that change too often.
   *
   * **A name and never an address.** A URL here would be a deployment detail in a
   * portable format, frozen forever in a published version, and an SSRF surface on an
   * instance inside a private network. The document says *which* list, the deployment
   * says *where*, and nothing in `@formancy/spec` or `@formancy/core` fetches anything
   * ([0077](../../../docs/decisions/0077-options-may-come-from-a-named-source.md)).
   *
   * **Mutually exclusive with `options`.** A field offers a list or names a source;
   * both would be two answers to "what may be chosen" with no rule for which wins.
   *
   * **It weakens a guarantee.** A sourced answer's legal set is not in the frozen
   * document, so `schemaHash` no longer determines what a valid answer was and a stored
   * submission cannot be re-judged later. Naming it in the document is what makes that
   * trade enumerable per published version.
   */
  optionsSource?: string
  /**
   * Other fields whose answers the source is told, so it can narrow its list: a canton by the
   * country chosen, a room by the building in the same row. Each is a data path written as a
   * rule's `target` is — `country`, `address.country`, `addresses[].country` — and a `[]` names
   * the reader's own row. Only beside `optionsSource`; since version 7
   * ([0252](../../../docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
   *
   * **The document says which answers, never what the source does with them.** Every request
   * carries them as `answers`, keyed by each entry as written here, and the server's `members`
   * is asked with the same object, worked out by `optionsAnswers` on both sides.
   */
  optionsReads?: string[]
  minItems?: number
  maxItems?: number
  addLabel?: string
  removeLabel?: string
  /**
   * `widget: "datagrid"` only: which child fields become columns, in which order.
   *
   * Optional — leaving it out arranges every child field in model order, which is
   * what the repeater already does. Refused without the widget, because columns
   * nothing will apply are an author who believes they configured an arrangement.
   */
  columns?: DataGridColumn[]
  /**
   * `file` fields: which files may be attached, and how many.
   *
   * `accept` holds media types or extensions in the same grammar the HTML
   * `accept` attribute uses, so the picker filters and the server checks the
   * same list — a client-side filter alone is a suggestion, not a rule.
   * `maxFileSize` is in bytes. `minItems`/`maxItems` bound the count, the same
   * two properties a repeater uses.
   */
  accept?: string[]
  maxFileSize?: number
  /**
   * `signature` fields: the space the mark is drawn in, and how much ink it may
   * hold.
   *
   * `box` is `[width, height]` in the coordinate space the points are recorded
   * in — not pixels on anybody's screen. It travels with the FIELD rather than
   * with each answer, so two signatures on one form are comparable and a stored
   * answer can be redrawn at any size: a point at `x: 300` means nothing without
   * the width it was drawn in, and a picture that scales is exactly what storing
   * points buys.
   *
   * `maxPoints` caps one answer's total across all strokes. An unbounded point
   * list is a payload amplifier, like every other unbounded thing here.
   */
  box?: [number, number]
  maxPoints?: number
  /**
   * `date`, `time` and `datetime`: the earliest and latest answer allowed,
   * inclusive, written in exactly the form that type's answer takes.
   *
   * A LITERAL, never an expression and never the clock. `now()` inside a bound
   * would let the same submission pass in the browser and fail on the server by the
   * width of the trip — so "must be in the future" stays a `validate` rule, where
   * the race belongs to the author and is visible to them.
   *
   * Not `min`/`max`: those are `number` and gated to number fields, and widening
   * them would let TypeScript accept `min: "5"` on a field the schema refuses. One
   * pair per meaning is the habit here — `minLength`/`maxLength`,
   * `minItems`/`maxItems`.
   */
  earliest?: string
  latest?: string
  /**
   * `time` and `datetime`: how many digits follow the seconds in the answer, 0 to 9 — a
   * database's own word (`timestamp(p)`). Absent keeps the shape of version 5; `0` and up
   * give a typed control, and every width is fixed, never abbreviated. Spec version 6.
   */
  precision?: number
  /** number fields: the valid range. */
  min?: number
  max?: number
  /**
   * The granularity of a numeric answer, and the distance a slider moves.
   *
   * A **field** property rather than widget configuration, which is the whole
   * argument: a slider is unusable without one — 0 to 1 in steps of 1 is a
   * two-position switch — but what the property says is which values count as
   * valid, and that is the field's business and the server's. In the widget it
   * would have been presentation, and a value the client accepted and the server
   * refused is the drift this project exists to prevent.
   *
   * Counted from `min` when there is one, and from zero when there is not. Must be greater
   * than zero: a step of 0 makes every answer invalid and a negative one reads as a direction.
   */
  step?: number
  /**
   * number fields: write the whole part in groups of three, with the host's separators or the
   * reader's locale's. How the answer is shown and typed, never what is stored (0254). Spec
   * version 7.
   */
  grouping?: boolean
  /**
   * number fields: how many places, 0 to 20, the answer is shown with. A person's answer is padded
   * to them and never cut; only a value a computed rule writes is rounded to them, and only where
   * it is shown — the engine keeps, sends and computes with the full value (0254). Spec version 7.
   */
  decimals?: number
  /** text fields: bounds, a whole-match pattern, a named format, and an input mask (`mask.ts`). */
  minLength?: number
  maxLength?: number
  pattern?: string
  format?: FieldFormat
  mask?: string
}

/** A closed list on purpose: each entry is one well-tested check, not a
 *  per-form regular expression. */
export type FieldFormat = 'email' | 'url' | 'uuid'

/** A row of a matrix: what it stores the answer under, and what it says. No picture. */
export interface MatrixRow {
  value: string
  label: Text
}

export interface FieldOption {
  /** Stored in the submission; stable like a field key. */
  value: string
  label: Text
  /**
   * A picture shown with the option — on radio buttons and checkboxes only, since a
   * dropdown or a chip cannot show one and the document is refused if it asks.
   * Presentation: the answer is still `value`. Spec version 4.
   */
  image?: OptionImage
  /**
   * `selectboxes` only: chosen alone or not at all — "None of these". The engine refuses an
   * answer holding it with anything else, and a control ticking it clears the rest. Spec
   * version 5 (0199).
   */
  exclusive?: boolean
  /** When the field's options are shuffled, this one stays where it is written. Spec version 5 (0200). */
  keepPlace?: boolean
}

/** A picture beside an option's label (0126). */
export interface OptionImage {
  /** `https://…`, a path from the site's root, or the picture as a `data:image/` address. */
  src: string
  /**
   * What the picture shows, for someone who cannot see it. Absent when the label says
   * everything the picture does: the picture is then decoration.
   */
  alt?: Text
}

/**
 * How a change affects data already collected under the previous version.
 *
 * - `compatible` — existing drafts and submissions rebind silently.
 * - `lossy`      — they rebind, but some data no longer has a home.
 * - `breaking`   — they cannot rebind at all.
 */
export type ChangeSeverity = 'compatible' | 'lossy' | 'breaking'

export interface Change {
  severity: ChangeSeverity
  /** Stable machine-readable discriminator, e.g. `field.added`. */
  kind: string
  /** Path into the schema the change applies to, e.g. `model.fields.email`. */
  path: string
  detail: string
}
