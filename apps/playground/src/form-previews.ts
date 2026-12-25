import { useMemo, useState } from 'react'
import { createFormEngine } from '@formancy/core'
import type { CapabilitySource, FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { VIEWERS } from './demo-capabilities.js'
import type { Viewer } from './demo-capabilities.js'
import { PLAYGROUND_CHECKS } from './demo-checks.js'

/**
 * The form pane's React engine with the capabilities it was built with. One value, because the
 * engine does not hand its capabilities out, and a rules tab handed its own would explain another
 * viewer's form beside this one (0261).
 */
export interface FormPreview {
  readonly engine: FormEngine
  readonly capabilities: CapabilitySource
}

/** Both previews' engines, React's and the one beside it, which Angular or Vue draws, or what the engine said when it refused the document. */
export type BuiltPreviews =
  | (FormPreview & { readonly second: FormEngine; readonly engineError?: undefined })
  | { readonly engineError: string; readonly engine?: undefined; readonly second?: undefined }

/** What a pair of engines is opened with: to be looked at or to edit (0258), and each renderer's answers by form id. */
interface Opening {
  readonly readOnly: boolean
  readonly answers: Readonly<Record<string, unknown>>
}

export interface FormPreviews {
  /** Nothing while there is no valid document to build. */
  readonly built: BuiltPreviews | undefined
  readonly viewer: Viewer
  readonly readOnly: boolean
  /** Opens both previews again with what each holds, to be looked at or to edit (0258). */
  readonly openReadOnly: (readOnly: boolean) => void
  /** Opens both previews again with what each holds, for somebody else (0265). */
  readonly viewAs: (next: Viewer) => void
}

/**
 * How the form pane's two previews are opened: over which document, in which language, for which
 * viewer, read-only or not, and with which answers. One hook because those change together and for
 * one reason, and so that what a reopening carries can be held to a test without the whole page.
 */
export function useFormPreviews(schema: FormSchema | undefined, locale: string): FormPreviews {
  const [opening, setOpening] = useState<Opening | undefined>(undefined)
  /*
   * Who is filling the form in, for both engines and the rules tab alike, so a rule asking for a role
   * (0261) is explained by the viewer the form beside it was built for. Opened as nobody.
   */
  const [viewer, setViewer] = useState<Viewer>(VIEWERS[0])

  /*
   * What a reopening carries is for the engines it opens, and no others: the answers are the ones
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
  const built = useMemo((): BuiltPreviews | undefined => {
    if (schema === undefined) return undefined
    /*
     * One engine per renderer, from one schema, with its own id namespace.
     *
     * Not a shared instance, and not an oversight. Element ids are minted from
     * the form id — `f:everything:email:control` — so two renderers of one
     * schema on one page emit every id twice, and a duplicate id breaks exactly
     * the two things the engine mints them for: `<label for>` and
     * `aria-describedby` both resolve to the FIRST match in the document, which
     * here would be the other framework's. Each renderer is correct about its
     * own tree and neither can see the collision, which is why the engine takes
     * a `formId` rather than the renderers taking a prefix
     * ([0021](../../../docs/decisions/0021-engine-owns-aria.md)).
     *
     * The cost is that the two previews hold their own answers rather than
     * mirroring each other. That is the right trade for what this demonstrates:
     * the claim is that one engine build behaves identically under both
     * renderers, which is shown by filling the same field in each and getting
     * the same validation — not by one typing into the other.
     */
    const seed = Math.random()
    const forRenderer = (formId: string): FormEngine =>
      createFormEngine({
        schema,
        formId,
        // Fixed for the engine's lifetime, so switching locale rebuilds it —
        // which is exactly what the spec says must happen, because snapshots
        // are identity-stable and a locale moving under them would leave
        // every cached one stale.
        locale,
        // The same draws for both, or a question that shuffles its options differs just where the two are compared.
        capabilities: { ...viewer.capabilities, random: drawsFrom(seed) },
        // This tab is the deployment. A `check` names a validator and carries no
        // expression, so with nothing here a document naming one fails CLOSED:
        // the field shows an error the visitor cannot clear and nothing says that
        // the deployment, not the answer, is what is missing.
        checks: PLAYGROUND_CHECKS,
        ...(opened === undefined ? {} : { readOnly: opened.readOnly, initialValue: opened.answers[formId] }),
      })

    try {
      // With what both were built with, which the rules tab explains by: read from here, it cannot
      // explain one viewer's form beside another's.
      return { engine: forRenderer('react'), second: forRenderer('second'), capabilities: viewer.capabilities }
    } catch (error) {
      // validateSchema passed but the engine refused: an expression error or a
      // dependency cycle. Exactly what a form author needs to see verbatim.
      return { engineError: error instanceof Error ? error.message : String(error) }
    }
  }, [schema, locale, opened, viewer])

  const openReadOnly = (readOnly: boolean): void => {
    if (built?.engine === undefined) return
    setOpening({ readOnly, answers: { react: built.engine.value(), second: built.second.value() } })
  }

  /*
   * Another viewer is another pair of engines, opened with what each renderer held, as Read-only is.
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

/** Numbers between 0 and 1 that look drawn and are the same for the same start (mulberry32). */
function drawsFrom(start: number): () => number {
  let state = Math.floor(start * 0x1_0000_0000)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000
  }
}
