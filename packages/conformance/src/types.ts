/**
 * The fixture format: a conformance case expressed as data, never as code.
 *
 * A behaviour is specified ONCE here and then executed against every driver —
 * the engine in Node, the engine in a browser, the React renderer, the Angular
 * renderer, the server's revalidation endpoint. That is only possible while a
 * fixture stays declarative JSON: the moment a case may contain a callback it
 * can only run where that callback runs, and the renderers are free to drift.
 */

import type { FieldDef, FieldOption, FormSchema } from '@formancy/spec'

/** JSON, and nothing but JSON. A fixture must survive a file round-trip unchanged. */
export type JsonValue = string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue }

/**
 * A field as a fixture declares it.
 *
 * Everything a fixture says about a field now comes straight from `FieldDef`
 * in @formancy/spec — the spec landed labels, options and repeater chrome as
 * its version-0 presentation-lite, which is exactly the moment this interface
 * promised to shrink to an import. What remains is the readonly deepening of
 * `fields` (a fixture is data, never mutated) and `readOnly`, which nothing
 * reads. A field is read-only because a computed rule writes it, which the
 * engine derives from the rules (0181); the property stays so that a fixture
 * written with it still type-checks, and no shipped fixture carries it.
 */
export interface ConformanceFieldDef extends Omit<FieldDef, 'fields'> {
  /** The fields held inside a `group`, a `page` or a repeater. */
  readonly fields?: readonly ConformanceFieldDef[]
  readonly readOnly?: boolean
}

/** One choice of a select or radio field; the spec's own option shape. */
export type ConformanceOption = FieldOption

/**
 * The schema a fixture ships. Only `model` deviates from `FormSchema`, and only
 * to deepen its fields into `ConformanceFieldDef`; `logic` is inherited from
 * the spec verbatim, so a fixture's rules are exactly what an engine consumes.
 */
export interface ConformanceSchema extends Omit<FormSchema, 'model'> {
  readonly model: { readonly fields: readonly ConformanceFieldDef[] }
}

/** Set one or more values, in the order written. */
export interface SetStep {
  readonly set: Readonly<Record<string, JsonValue>>
}

export interface ExpectVisibleStep {
  readonly expectVisible: readonly string[]
}

export interface ExpectHiddenStep {
  readonly expectHidden: readonly string[]
}

export interface ExpectValueStep {
  readonly expectValue: Readonly<Record<string, JsonValue>>
}

/**
 * The text each listed control shows, exactly: a number field that groups or shows places shows
 * `1'234.50` for 1234.5, and `expectValue` reads the number back and cannot tell the two looks
 * apart (0254). Read by `RendererDriver.shownOf`.
 */
export interface ExpectShownStep {
  readonly expectShown: Readonly<Record<string, string>>
}

/**
 * The exact set of message codes on each listed path, order-insensitive.
 * An empty array asserts the path carries no message at all, which is how a
 * fixture pins the difference between "not validated" and "valid".
 */
export interface ExpectErrorsStep {
  readonly expectErrors: Readonly<Record<string, readonly string[]>>
}

/** `true` asserts the whole form is clean; a list asserts only those paths are. */
export interface ExpectNoErrorsStep {
  readonly expectNoErrors: true | readonly string[]
}

/**
 * Whether a person can find the control each command path names — `#submit`, `#next`, `#back`,
 * `contacts#add`, `contacts[0]#remove` — by its role and accessible name: `true` that it is drawn,
 * `false` that it is not. A form opened read-only draws no submit and no row controls (0258), and
 * the same form opened to edit draws them, which is what shows a `false` is the renderer's and not
 * a name the driver looked for wrongly. Read by `RendererDriver.offers`.
 */
export interface ExpectOfferedStep {
  readonly expectOffered: Readonly<Record<string, boolean>>
}

/**
 * Whether the control at each path takes no answer from a person — drawn `readonly` or
 * `aria-readonly` — `true`, or takes one, `false`. A computed field's is read-only in every form
 * (0181), every field's in a form opened read-only (0258). Read by `RendererDriver.readOnlyOf`.
 */
export interface ExpectReadOnlyStep {
  readonly expectReadOnly: Readonly<Record<string, boolean>>
}

/**
 * The option values a person can choose from in each listed control — a select, a radio group, a
 * list of ticks — exactly and in the order drawn. An option an `offered` rule withdraws is not
 * among them, and one the field already holds stays (0262). Read by `RendererDriver.optionsOf`.
 */
export interface ExpectOptionsStep {
  readonly expectOptions: Readonly<Record<string, readonly string[]>>
}

export interface SubmitStep {
  readonly submit: true
}

export interface ExpectSubmitStep {
  readonly expectSubmit: {
    readonly status: SubmitStatus
    /** Deep-equality against the accepted payload. Omit rather than over-specify. */
    readonly data?: JsonValue
  }
}

/** Activate a control: a command path such as `contacts#add`, or a field path. */
export interface ActivateStep {
  readonly activate: string
}

export interface AddItemStep {
  readonly addItem: string
}

export interface RemoveItemStep {
  readonly removeItem: {
    readonly path: string
    readonly index: number
  }
}

export interface NextStep {
  readonly next: true
}

export interface BackStep {
  readonly back: true
}

export interface ExpectPageStep {
  readonly expectPage: string
}

/**
 * A step, discriminated by its single key rather than by a `type` field.
 *
 * Narrow with the `in` operator (`if ('set' in step)`). The shape is chosen so
 * a fixture reads as a transcript of what a person did and what they then saw,
 * which is what makes a failure legible to someone debugging a renderer they
 * did not write.
 */
export type FixtureStep =
  | SetStep
  | ExpectVisibleStep
  | ExpectHiddenStep
  | ExpectValueStep
  | ExpectShownStep
  | ExpectOfferedStep
  | ExpectReadOnlyStep
  | ExpectOptionsStep
  | ExpectErrorsStep
  | ExpectNoErrorsStep
  | SubmitStep
  | ExpectSubmitStep
  | ActivateStep
  | AddItemStep
  | RemoveItemStep
  | NextStep
  | BackStep
  | ExpectPageStep

/** The key that discriminates a step. Keep in step with `FixtureStep`. */
export type StepKind =
  | 'set'
  | 'activate'
  | 'addItem'
  | 'removeItem'
  | 'next'
  | 'back'
  | 'submit'
  | 'expectVisible'
  | 'expectHidden'
  | 'expectValue'
  | 'expectShown'
  | 'expectOffered'
  | 'expectReadOnly'
  | 'expectOptions'
  | 'expectErrors'
  | 'expectNoErrors'
  | 'expectSubmit'
  | 'expectPage'

export type SubmitStatus = 'accepted' | 'rejected'

export interface Fixture {
  /** Unique within a suite: it is the test name and the failure headline. */
  readonly name: string
  /** Why the behaviour is correct, for the renderer author who fails it. */
  readonly description?: string
  readonly tags?: readonly string[]
  readonly schema: ConformanceSchema
  readonly initialValues?: Readonly<Record<string, JsonValue>>
  /**
   * The locale to mount in. Defaults to the document's own `defaultLocale`.
   *
   * The only way this suite can hold a renderer to translating anything:
   * mounted in the default locale, a form in which nothing is translated looks
   * exactly like one in which everything is. The validator refuses a locale
   * the document has no catalogue for, because `resolveText` would fall back
   * and every lookup would succeed against the source language.
   *
   * A driver that renders one language may not ignore this. Two did, which is
   * how section headings came to render in the wrong language in both
   * renderers at once.
   */
  readonly locale?: string
  /**
   * The named layout to draw the form with. Absent, the form is drawn in model order.
   *
   * The validator refuses a name the document does not have, because a renderer falls back
   * to model order for one, and a case about how a layout is drawn would then pass against
   * no layout. A driver may not ignore it, for the reason it may not ignore `locale`.
   */
  readonly layout?: string
  /**
   * Open the form read-only, `FormEngineOptions.readOnly` (0258): a stored record shown to be looked
   * at. A driver may not ignore it, for the reason it may not ignore `locale`. The validator refuses
   * a step that presses a control such a form does not draw — `submit`, `addItem`, `removeItem`.
   */
  readonly readOnly?: boolean
  readonly steps: readonly FixtureStep[]
}
