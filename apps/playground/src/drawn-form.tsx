import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentProps, CSSProperties, ReactElement, RefObject } from 'react'
import type { FormEngine } from '@formancy/core'
import {
  ErrorSummary,
  FormancyForm,
  FormancyProvider,
  OptionsSourcesProvider,
  RichTextEditorProvider,
  ScannerProvider,
  UploaderProvider,
} from '@formancy/react'
import type { SubmitOutcome } from '@formancy/react'
import { resolvedLocale } from '@formancy/spec'
import { createRichTextEditor } from '@formancy/tiptap'
import { pickupPointAddition } from './demo-addition.js'
import { besideDemo } from './demo-beside.js'
import { DEMO_OPTIONS_SOURCES, DEMO_SCANNER } from './demo-capabilities.js'
import { playgroundUploader } from './demo-uploader.js'
import { nameOf } from './renderer-choice.js'
import type { Renderer } from './renderers.js'
import { SentAnswers, useSentAnswers } from './sent-answers.js'

/** What became of a form that another framework draws: on its way, there, or why it is not. */
type Drawing = 'loading' | 'drawn' | { readonly problem: string }

/**
 * The form on its sheet, drawn by one of the renderers over the one engine.
 *
 * One engine and one form at a time. Going from one renderer to another takes the form down and has the next draw it from the same
 * engine, so what was typed stands there, with what is wrong with it. That is the claim this page is for, and nothing shows it as well
 * as one's own answer staying where it is.
 *
 * Whoever does that is in the middle of the form, and stays there: the sheet keeps the height of the form that was on it until the
 * next is drawn, since a pane with nothing in it scrolls to its top.
 */
export function DrawnForm({
  engine,
  opening,
  drawnBy,
  theme,
  density,
  overrides,
  onSheet,
}: {
  engine: FormEngine
  /** Another form each time this is: another document, or the same one opened to be looked at (0258). */
  opening: string
  drawnBy: Renderer
  theme: string
  density: string | undefined
  /** The theme's tokens somebody has changed. */
  overrides: CSSProperties
  /** The sheet, which the theme editor reads the theme from. */
  onSheet: (sheet: HTMLElement | null) => void
}): ReactElement {
  const { sent, onSubmit } = useSentAnswers(engine)
  const [drawing, setDrawing] = useState<Drawing>('drawn')
  /** Counts the tries, so that asking for one more is one. */
  const [tried, setTried] = useState(0)
  /** How high the last form that was drawn is. */
  const stood = useRef(0)
  const sheet: Sheet = {
    className: 'sheet',
    // Named outside the mark, and so read in the page's English: a name written on the sheet would be read in the form's language.
    'aria-labelledby': nameOf(drawnBy),
    /*
     * Marked with the language the form is drawn in, which is the one chosen unless the document has no catalogue for it: then its
     * default, as the renderer's own words fall back (WCAG 3.1.2).
     */
    lang: resolvedLocale(engine.schema(), engine.locale()),
    noValidate: true,
    onSubmit: (event) => event.preventDefault(),
    style: overrides,
    'data-formancy-theme': theme,
    'data-formancy-density': density,
  }
  return (
    <>
      {/* There from the start and empty, or what comes into it is not read out. */}
      <p role="status" className="loading">
        {drawing === 'loading' ? <span>Loading {drawnBy.name}…</span> : null}
      </p>
      {typeof drawing === 'string' ? null : (
        <div className="undrawn">
          <div role="alert" className="problem">
            <p>{drawnBy.name}’s form could not be drawn.</p>
            <button
              type="button"
              className="mode"
              onClick={() => {
                // This button goes, and the keyboard with it: to the one that says what is being fetched.
                document.getElementById(nameOf(drawnBy))?.focus()
                setTried((times) => times + 1)
              }}
            >
              Try again
            </button>
            <p className="detail">{drawing.problem}</p>
          </div>
        </div>
      )}
      {drawnBy.mount === undefined ? (
        <DrawnByReact key={opening} engine={engine} onSubmit={onSubmit} sheet={sheet} stood={stood} onSheet={onSheet} />
      ) : (
        <Mounted
          mount={drawnBy.mount}
          engine={engine}
          onSubmit={onSubmit}
          tried={tried}
          sheet={{ ...sheet, 'data-state': drawing === 'drawn' ? undefined : drawing === 'loading' ? 'loading' : 'failed' }}
          stood={stood}
          onSheet={onSheet}
          onDrawing={setDrawing}
        />
      )}
      <SentAnswers answers={sent} />
    </>
  )
}

/** What the form's element has, whoever draws in it. */
type Sheet = ComponentProps<'form'> & Partial<Record<`data-${string}`, string | undefined>>

/**
 * Has a form drawn that was refused before, with its list of what is wrong, and without the list taking the keyboard.
 *
 * A list takes it as it comes, which is right for a host that puts one there because of a mistake. Here it would take whoever goes from
 * one renderer to another to the top of the form with each press. What is inert cannot be given the keyboard. Returns what ends it.
 */
function quietly(sheet: HTMLElement, engine: FormEngine): () => void {
  if (engine.refusals() === 0) return () => undefined
  sheet.inert = true
  return () => {
    sheet.inert = false
  }
}

/**
 * React's form, with what this page supplies as a host: an editor for the rich text, an uploader, a scanner and the lists from a source.
 * Each control's real behaviour only exists where a host supplies the capability, so a playground without them would show the fallback
 * and call it the feature. The uploader keeps the bytes in this tab and its storage key says so. Angular and Vue are handed the same
 * four (`angular-bootstrap.ts`, `vue-preview.ts`).
 */
function DrawnByReact({
  engine,
  onSubmit,
  sheet,
  stood,
  onSheet,
}: {
  engine: FormEngine
  onSubmit: (outcome: SubmitOutcome) => void
  sheet: Sheet
  stood: RefObject<number>
  onSheet: (sheet: HTMLElement | null) => void
}): ReactElement {
  const host = useRef<HTMLFormElement>(null)
  const loud = useRef<() => void>(undefined)
  useLayoutEffect(() => {
    const element = host.current
    if (element === null) return undefined
    onSheet(element)
    loud.current = quietly(element, engine)
    return () => {
      stood.current = element.offsetHeight
      onSheet(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as this form is put there and taken away: the engine is asked whether it was refused before
  }, [stood, onSheet])
  // After the effects of what is in it, and so after the list has asked for the keyboard.
  useEffect(() => loud.current?.(), [])

  return (
    <form {...sheet} ref={host}>
      <RichTextEditorProvider value={createRichTextEditor}>
        <UploaderProvider value={playgroundUploader}>
          <ScannerProvider value={DEMO_SCANNER}>
            <OptionsSourcesProvider value={DEMO_OPTIONS_SOURCES}>
              <FormancyProvider engine={engine}>
                <ErrorSummary />
                <FormancyForm layout="web" review fieldAddition={pickupPointAddition} fieldBeside={besideDemo} onSubmit={onSubmit} />
              </FormancyProvider>
            </OptionsSourcesProvider>
          </ScannerProvider>
        </UploaderProvider>
      </RichTextEditorProvider>
    </form>
  )
}

/**
 * Another framework's form, as a React component: Angular's or Vue's.
 *
 * React owns the element and nothing in it. The other framework mounts into it, and is taken down before the next is put there. A new
 * engine means a new application in Angular, whose engine arrives through its injector ([`angular-preview.ts`](./angular-preview.ts)
 * has the reasoning), and so in both.
 */
function Mounted({
  mount,
  engine,
  onSubmit,
  tried,
  sheet,
  stood,
  onSheet,
  onDrawing,
}: {
  mount: NonNullable<Renderer['mount']>
  engine: FormEngine
  onSubmit: (outcome: SubmitOutcome) => void
  tried: number
  sheet: Sheet
  stood: RefObject<number>
  onSheet: (sheet: HTMLElement | null) => void
  onDrawing: (drawing: Drawing) => void
}): ReactElement {
  const host = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    onSheet(host.current)
    return () => onSheet(null)
  }, [onSheet])

  // Before the browser paints, or it paints a sheet without its form once and has scrolled up by then.
  useLayoutEffect(() => {
    const element = host.current
    if (element === null) return undefined

    /*
     * Mounting is asynchronous and effects are not, so a fast typist can
     * start a second mount before the first finishes. `cancelled` makes the
     * late one tear itself down instead of leaving an orphan: without it, the
     * host ends up with two applications over two engines, one of them
     * for a document nobody is editing any more.
     */
    let cancelled = false
    let unmount: (() => void) | undefined
    let frame = 0

    onDrawing('loading')
    if (stood.current > 0) element.style.minHeight = `${String(stood.current)}px`
    const loud = quietly(element, engine)
    void mount(element, engine, onSubmit)
      .then((teardown) => {
        if (cancelled) return teardown()
        unmount = teardown
        element.style.minHeight = ''
        onDrawing('drawn')
        // Its list asks for the keyboard once it has been drawn, which each framework does in its own time and before the next frame.
        frame = requestAnimationFrame(loud)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        loud()
        // Shown rather than logged: a renderer that does not start has to say so where the form would have been.
        onDrawing({ problem: error instanceof Error ? error.message : String(error) })
      })

    return () => {
      cancelled = true
      // The next form in this element may be drawn quietly by then, and this one's frame would end that.
      cancelAnimationFrame(frame)
      if (unmount !== undefined) {
        stood.current = element.offsetHeight
        element.style.minHeight = `${String(stood.current)}px`
        unmount()
      }
      loud()
      onDrawing('drawn')
    }
  }, [engine, mount, onSubmit, tried, stood, onDrawing])

  return <form {...sheet} ref={host} />
}
