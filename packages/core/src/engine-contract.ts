import type { FieldDef, FormSchema, Text } from '@formancy/spec'
import type { CapabilitySource } from '@formancy/expressions'
import type { Check } from './checks.js'
import type { ValidationReport } from './error-codes.js'
import type { Path } from './path.js'
import type { PreparedForm } from './prepared-form.js'
import type { FieldSnapshot } from './snapshot.js'
import type { Wizard } from './wizard.js'

/*
 * What a host hands the engine and what it gets back. Here, not in `engine.ts`, which is the
 * assembly: the contract changes when a host's needs do, the assembly when the document's
 * semantics do, and `snapshot.ts` already set this seam for the renderer's half of it.
 */
export interface FormEngineOptions {
  schema: FormSchema
  /**
   * The namespace for this engine's element ids. Defaults to `schema.id`.
   *
   * For rendering one schema twice on one page, which is otherwise not
   * expressible: two engines over one schema mint identical ids, and a
   * duplicate id breaks `<label for>` and `aria-describedby` silently — the
   * second form's controls lose their accessible names altogether
   * ([0095](../../../docs/decisions/0095-one-schema-two-renderers.md)).
   */
  formId?: string
  /**
   * The answers the form opens with: a resumed draft, a prefill, on the server the request body.
   * Anything but `undefined` — `{}` and `null` included — is a value handed over, and no field is
   * suggested into as the form opens: a `suggest` rule fills only a new form
   * ([0249](../../../docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
   * `null` still takes the fields' defaults, as `undefined` does; `{}` takes none (0197).
   */
  initialValue?: unknown
  /**
   * Where now()/today()/random() come from. Required when the schema has
   * logic rules: the engine never reads an ambient clock, because the server
   * must be able to replay a submission and get byte-identical results.
   */
  capabilities?: CapabilitySource
  /**
   * Which message catalogue to read. Defaults to the schema's own default
   * locale; an unknown locale falls back to it rather than showing message ids.
   */
  locale?: string
  /**
   * Which side this engine is. Decides which `runsOn` validation rules apply;
   * everything else behaves identically, because a replay that behaved
   * differently would not be a check.
   *
   * Defaults to `client`, since that is where a form is filled in.
   */
  mode?: 'client' | 'server'
  /**
   * Validators the deployment answers, by the name a `check` rule gives.
   *
   * The same shape `optionsSource` uses and for the same reasons: the document
   * names a check, the deployment says how to answer it, and nothing in this
   * package fetches anything. A check that is declared and not supplied fails the
   * field closed rather than passing it.
   */
  checks?: Record<string, Check>
  /**
   * Opens the form to be looked at and not answered: a stored record shown to somebody who may
   * read it and not change it
   * ([0258](../../../docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
   *
   * Every field is read-only; `setValue`, `touch` and the row commands do nothing, `canAddRow` and
   * `canRemoveRow` answer false, and `submit` throws. It holds what it is handed, a computed value
   * as stored: no computed rule runs, and nothing is written into the record but an id for a row
   * handed without one, and a row that is not an object or whose `_id` is not a string replaced as
   * the editable form replaces it — no value worked out again, no suggestion, no default, no first or minimum
   * rows for a list, no answer cleared by a hiding. The rules that decide what is drawn run over
   * the stored answers. Nothing is touched, so no error is drawn, and the wizard leaves a page
   * without judging it; `validate()` still answers for a host that asks. Opened with nothing, it is
   * an empty record, and a record stored without its computed values shows them empty.
   *
   * Any truthy value opens it so, failing closed for a flag read from somewhere untyped. Refused
   * with `mode: 'server'`: the server's replay clears what a hiding clears, and read-only would keep
   * it. A view, not access control: a server still refuses every write it did not authorise.
   */
  readOnly?: boolean
  /**
   * The document's rules compiled once, by `prepareForm(schema)`, for a host that builds many
   * engines over one document and would otherwise pay the compilation once per engine
   * ([0260](../../../docs/decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).
   * It must have been prepared from this `schema` object: another one throws, an equal copy
   * included. A document edited in place after it was prepared is not noticed, and runs the rules
   * it was prepared with; prepare it again. Without it, the engine prepares its own.
   */
  prepared?: PreparedForm
}

export interface FormEngine {
  /**
   * Whether this engine was opened read-only (`FormEngineOptions.readOnly`): a renderer then draws
   * no submit, no check-answers and no way to add, remove or move a row. Fixed when the engine is
   * built, so `readonly`: assigned, it would change what a renderer draws and nothing the engine does.
   */
  readonly readOnly: boolean
  /**
   * The document this engine was built from, frozen.
   *
   * Renderers need it for the parts of the spec that are presentation rather
   * than state: which `layouts` exist, and which locale the catalogues default
   * to. Exposing it is cheaper and more honest than mirroring those onto the
   * engine one at a time — but it is read-only, and nothing about the form's
   * behaviour should be recomputed from it rather than asked of the engine.
   */
  schema(): FormSchema
  /** Wire paths of every input field, in document order. */
  fieldPaths(): string[]
  /** Wire paths of every repeater, so renderers can give rows their own chrome. */
  repeaterPaths(): string[]
  /** Each repeater with its definition — add/remove labels ride on it. */
  repeaters(): ReadonlyArray<{ wire: string; def: FieldDef }>
  /** The wizard pages in order, with their definitions. Empty when unpaged. */
  /**
   * The wizard pages in order, each saying whether the answers walk past it.
   *
   * `skipped` rather than a filtered list: `page()` is an absolute index, so a
   * list with holes in it and an index that counts them differently is two
   * numbers that disagree about the same page.
   */
  pages(): ReadonlyArray<{ key: string; def: FieldDef; skipped: boolean }>
  /** The current answers: what a binding sends, what a draft keeps, and what the server replays and judges. */
  value(): unknown
  /**
   * What a response stores: `value()` without what a page the answers walk past holds, each field,
   * group and list whole unless its own `clearOnHide` is false. The rules judge `value()`, so the
   * server replays what the browser judged; this is what it keeps
   * ([0246](../../../docs/decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)).
   */
  submission(): unknown
  rowCount(path: Path): number
  /**
   * Add an empty row. Past the repeater's `maxItems` it throws, as a row index that is not a
   * row does (0184). On a repeater a computed rule writes, it does nothing, as `setValue` (0218), and
   * in a form opened read-only (0258).
   */
  addRow(path: Path): void
  /** Whether `addRow` would add one: what a renderer asks before offering the button. */
  canAddRow(path: Path): boolean
  /** Remove a row. Below `minItems` it throws, as `addRow` does; on a computed repeater, nothing. */
  removeRow(path: Path, index: number): void
  /** Whether `removeRow` would remove one, which is the same answer for every row. */
  canRemoveRow(path: Path): boolean
  /**
   * Move a row from one position to another, taking its state with it.
   *
   * Reordering is a VALUE change, so it notifies like any other and anything derived
   * from `items[0]` recomputes. Moving a row to where it already is changes nothing and
   * says nothing — a cancelled drag should not re-render every row of every subscriber.
   *
   * An index that is not a row throws, as `removeRow` does: a silent clamp would move a row
   * somewhere the caller did not ask for, as a drag ending off the list would. On a repeater
   * a computed rule writes, it does nothing, and the renderers offer no move (0218).
   */
  moveRow(path: Path, from: number, to: number): void
  /**
   * The stable identity of a row, which is NOT its position — removing a row
   * renumbers everything after it. Renderers key on this so that focus and
   * animation follow the row a person was working in.
   */
  rowId(path: Path, index: number): string
  pageOf(path: Path): number
  /** A field's state — or a repeater's, whose errors are its bounds' and its rules' (0184). */
  getFieldSnapshot(path: Path): FieldSnapshot
  /**
   * Not on a field a computed rule writes, or inside one: its value is the rule's (`readOnly`, 0181);
   * nor anywhere in a form opened read-only (0258).
   * A write at a suggested field, around it or at the root (`[]`) releases it for good, even with the
   * value the rule suggested and even with nothing: the rule no longer writes it (0249). Of a pair,
   * two suggestions reading each other, a write to one takes the other back, so it is filled from
   * the one written; a write holding both answers both (0250).
   *
   * A write here is a person's, and it clears, in the same change, an answer chosen from a list
   * whose source is told something else now — the canton, when the country its list reads changes
   * — and whatever was chosen from that in turn, unless the write holds the answer too. A rule's
   * write and `initialValue` clear nothing
   * ([0253](../../../docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
   * So a host prefilling field by field loses a choice it writes before the answer its list reads:
   * pass `initialValue`, write the answer read first, or write both in one write.
   */
  setValue(path: Path, value: unknown): void
  touch(path: Path): void
  subscribeField(path: Path, listener: () => void): () => void
  /** Hears every change: values, metadata, touch state and validation results. */
  subscribe(listener: () => void): () => void
  /** Errors a user should currently SEE — touched and invalid — in document
   *  order. Identity-stable until something changes, for useSyncExternalStore. */
  visibleErrors(): ReadonlyArray<{ path: string; codes: readonly string[] }>
  /**
   * How often the form has been refused: a submit that found something wrong, a page that is not left for it, what the server sent back.
   *
   * What a list of errors takes the focus by, and says itself by. By whether it has become one that is not empty, it took it from somebody
   * who had left a field on the second page, or was typing while a check answered, and did not take it when a submit was refused again.
   */
  refusals(): number
  /**
   * Resolves when no check is in flight.
   *
   * A host awaits this before submitting. Without it a form can be sent while a
   * verdict is still coming, and "it was valid when I pressed the button" is not
   * something the server will agree with.
   */
  settle(): Promise<void>
  validate(): ValidationReport
  /** Touches every field and validates them. Throws on a form opened read-only, which has nothing to send (0258). */
  submit(): { ok: boolean; errors: Record<string, string[]> }
  /** Present when the schema has pages; the same instance for the form's lifetime. */
  wizard(): Wizard | undefined
  /** Server verdicts render through the same path as local errors. Cleared per field on edit. */
  applyServerErrors(errors: Record<string, readonly string[]>): void
  /** First invalid field in document order — the error summary focuses it. Null when clean. */
  firstInvalid(): string | null
  /**
   * Resolve any other piece of schema text — option labels, repeater buttons,
   * page titles — in the same locale the snapshots used.
   */
  text(value: Text | undefined): string | undefined
  /**
   * The locale this engine resolves text in, which is fixed for its lifetime.
   *
   * Exposed because a renderer asking a deployment's own source for options has to
   * say which language to answer in, and the schema's `i18n.defaultLocale` is the
   * wrong answer whenever a host passed a `locale` of its own. It was computed here
   * and never handed out.
   */
  locale(): string
}
