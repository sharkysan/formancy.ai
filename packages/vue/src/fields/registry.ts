import type { Component, InjectionKey } from 'vue'
import type { FieldType } from '@formancy/spec'

/** What every control is given: which field it is, and what the field is called. All else it asks of `useField`. */
export interface FieldComponentProps {
  path: string
  label: string
}

/**
 * A component that draws a field. It is given `path` and `label`, and may leave either undeclared.
 *
 * Any component to the type checker. What it would have to check is that a component asks for no more than it is given, and Vue's
 * types check the other way round: they refused one that declares `path` alone and took one that needs a third prop.
 */
export type FieldComponent = Component

/**
 * Which component draws a field — a design system's own in place of a built-in one. The schema decides WHAT a field is;
 * this decides what draws it, an entry for a path before one for a type before the built-in control.
 */
export interface Registry {
  byType?: Partial<Record<FieldType, FieldComponent>>
  byPath?: Record<string, FieldComponent>
}

export interface SubmitOutcome {
  ok: boolean
  errors: Record<string, string[]>
  /** The canonical value, present when accepted. */
  data?: unknown
}

/** What a form is asked for that whatever draws a field needs, wherever in the form that is. */
export interface FormOptions {
  readonly labels?: Record<string, string> | undefined
  readonly registry?: Registry | undefined
}

export const FORM_OPTIONS: InjectionKey<FormOptions> = Symbol('formancy-form-options')
