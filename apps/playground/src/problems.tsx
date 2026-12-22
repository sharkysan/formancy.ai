import type { BuilderText } from '@formancy/builder-core'
import type { SchemaError } from '@formancy/spec/validate'

/**
 * Why the form pane shows no form: JSON that does not parse, a document the validator
 * refuses, or one the engine does not build. Out of `app.tsx`, the composition root,
 * because they draw rather than compose.
 */
export function Problem({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="problem">
      <h3>{title}</h3>
      <pre>{detail}</pre>
    </div>
  )
}

export function SchemaProblems({ errors, text }: { errors: SchemaError[]; text: BuilderText }) {
  return (
    <div className="problem">
      <h3>{errors.length === 1 ? 'One thing to fix' : `${errors.length} things to fix`}</h3>
      {/* The heading is the page's English; each sentence is marked in the language it is in
          (WCAG 3.1.2). The catalogue says them in the language chosen, except where it passes the
          validator's own English through unchanged, as it does for a shape no sentence names:
          a sentence that comes back as the English one is English. */}
      <ul>
        {errors.map((error, index) => {
          const sentence = text.error(error)
          return (
            <li key={index} lang={sentence === error.message ? 'en' : text.locale}>
              <code>{error.path}</code> {sentence}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
