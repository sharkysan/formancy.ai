import type { ReactElement, ReactNode } from 'react'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider } from '@formancy/react'
import type { FormancyFormProps } from '@formancy/react'
import type { FormSchema } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import { problemsIn } from './refusals.js'

/** What a form is built with where nobody is filling it in. Throws the engine's own sentence for a document it refuses. */
export function engineToLookAt(schema: FormSchema): FormEngine {
  return createFormEngine({
    schema,
    capabilities: {
      now: () => Date.now(),
      today: () => new Date().toISOString().slice(0, 10),
      random: () => Math.random(),
      // Nobody is filling a preview in: no role, the narrowest viewer, as every preview says (0261).
      // Left out, a document calling hasRole was refused here though a server publishes it (0263).
      roles: () => [],
    },
  })
}

/** What the spec has against a document as it is written, which may be no document at all while somebody types. */
export function problemsOf(source: string): readonly string[] {
  try {
    const checked = validateSchema(JSON.parse(source))
    return checked.valid ? [] : problemsIn(checked.errors)
  } catch (error) {
    return [`This is no JSON: ${error instanceof Error ? error.message : String(error)}`]
  }
}

/** The form that a document makes, or why it makes none. */
export function formOf(source: string): { engine: FormEngine } | { problems: readonly string[] } {
  const problems = problemsOf(source)
  if (problems.length > 0) return { problems }
  try {
    return { engine: engineToLookAt(JSON.parse(source) as FormSchema) }
  } catch (error) {
    return { problems: [error instanceof Error ? error.message : String(error)] }
  }
}

/**
 * A form on its sheet, in its theme and in its author's arrangement, wherever the admin draws one.
 *
 * One component, because each view drew its own: Build in the arrangement, Try it and JSON without it, so a form had its
 * headings in one and not in the others, and nothing to say which of them people would get.
 */
export function FormSheet({
  engine,
  onSubmit,
  children,
}: {
  engine: FormEngine
  onSubmit?: NonNullable<FormancyFormProps['onSubmit']>
  /** What stands over the form and belongs to it. */
  children?: ReactNode
}): ReactElement {
  const layout = engine.schema().layouts?.[0]?.name
  return (
    <div className="wb-sheet" data-formancy-theme="blueprint">
      <FormancyProvider engine={engine}>
        {children}
        {/* No `submitLabel`: the admin is English, and the form is what a respondent sees, in its own language — a
            German form's button is German (0171). */}
        <FormancyForm {...(onSubmit === undefined ? {} : { onSubmit })} {...(layout === undefined ? {} : { layout })} />
      </FormancyProvider>
    </div>
  )
}
