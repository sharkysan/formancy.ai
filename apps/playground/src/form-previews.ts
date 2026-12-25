import { useMemo, useState } from 'react'
import { createFormEngine } from '@formancy/core'
import type { CapabilitySource, FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { VIEWERS } from './demo-capabilities.js'
import type { Viewer } from './demo-capabilities.js'
import { PLAYGROUND_CHECKS } from './demo-checks.js'

/**
 * The form pane's engine with the capabilities it was built with. One value, because the
 * engine does not hand its capabilities out, and a rules tab handed its own would explain another
 * viewer's form beside this one (0261).
 */
export interface FormPreview {
  readonly engine: FormEngine
  readonly capabilities: CapabilitySource
}

/** The form's engine, which whatever draws it is handed (0308), or what the engine said when it refused the document. */
export type BuiltPreview = (FormPreview & { readonly engineError?: undefined }) | { readonly engineError: string; readonly engine?: undefined }

/** What an engine is opened with: to be looked at or to edit (0258), and the answers it starts from. */
interface Opening {
  readonly readOnly: boolean
  readonly answers: unknown
}

export interface FormPreviews {
  /** Nothing while there is no valid document to build. */
  readonly built: BuiltPreview | undefined
  readonly viewer: Viewer
  readonly readOnly: boolean
  /** Opens the form again with what it holds, to be looked at or to edit (0258). */
  readonly openReadOnly: (readOnly: boolean) => void
  /** Opens the form again with what it holds, for somebody else (0265). */
  readonly viewAs: (next: Viewer) => void
}

/**
 * How the form pane's form is opened: over which document, in which language, for which
 * viewer, read-only or not, and with which answers. One hook because those change together and for
 * one reason, and so that what a reopening carries can be held to a test without the whole page.
 */
export function useFormPreviews(schema: FormSchema | undefined, locale: string): FormPreviews {
  const [opening, setOpening] = useState<Opening | undefined>(undefined)
  /*
   * Who is filling the form in, for the engine and the rules tab alike, so a rule asking for a role
   * (0261) is explained by the viewer the form beside it was built for. Opened as nobody.
   */
  const [viewer, setViewer] = useState<Viewer>(VIEWERS[0])

  /*
   * What a reopening carries is for the engine it opens, and no other: the answers are the ones
   * held when it was asked for, and replayed into a later build they would come back over whatever
   * was typed since. So it goes when the document or the language moves, reset here as the page
   * renders rather than in an effect, which would draw the stale form first. Another document is a
   * new form, to edit (0258), even the same text opened again. Another language empties a form being
   * filled in, as the Language switch always has, and keeps a record opened to be looked at, into
   * which nothing can have been typed.
   */
  const [openedOver, setOpenedOver] = useState({ schema, locale })
  const moved = openedOver.schema !== schema || openedOver.locale !== locale
  const opened = moved && (openedOver.schema !== schema || opening?.readOnly !== true) ? undefined : opening
  if (moved) {
    setOpenedOver({ schema, locale })
    setOpening(opened)
  }

  // A fresh engine per valid schema: the playground shows what a consumer
  // gets, and a consumer gets a new engine when the schema changes.
  const built = useMemo((): BuiltPreview | undefined => {
    if (schema === undefined) return undefined
    try {
      const engine = createFormEngine({
        schema,
        // Not the document's own, under which the Translations tab draws it beside this one: an id found twice on a
        // page takes the name from the second control (0095). Made of it, so that no document can have the same.
        formId: `${schema.id}.played`,
        // Fixed for the engine's lifetime, so switching locale rebuilds it —
        // which is exactly what the spec says must happen, because snapshots
        // are identity-stable and a locale moving under them would leave
        // every cached one stale.
        locale,
        capabilities: viewer.capabilities,
        // This tab is the deployment. A `check` names a validator and carries no
        // expression, so with nothing here a document naming one fails CLOSED:
        // the field shows an error the visitor cannot clear and nothing says that
        // the deployment, not the answer, is what is missing.
        checks: PLAYGROUND_CHECKS,
        ...(opened === undefined ? {} : { readOnly: opened.readOnly, initialValue: opened.answers }),
      })
      // With what it was built with, which the rules tab explains by: read from here, it cannot
      // explain one viewer's form beside another's.
      return { engine, capabilities: viewer.capabilities }
    } catch (error) {
      // validateSchema passed but the engine refused: an expression error or a
      // dependency cycle. Exactly what a form author needs to see verbatim.
      return { engineError: error instanceof Error ? error.message : String(error) }
    }
  }, [schema, locale, opened, viewer])

  const openReadOnly = (readOnly: boolean): void => {
    if (built?.engine === undefined) return
    setOpening({ readOnly, answers: built.engine.value() })
  }

  /*
   * Another viewer is another engine, opened with what the form held, as Read-only is.
   * An engine draws the roles once a pass and is never told they changed: a host builds a new engine
   * when the viewer changes (0261), and a `roles()` reading this state would leave the form showing
   * the last viewer's until somebody typed.
   */
  const viewAs = (next: Viewer): void => {
    openReadOnly(opened?.readOnly === true)
    setViewer(next)
  }

  return { built, viewer, readOnly: opened?.readOnly === true, openReadOnly, viewAs }
}
