import { useEffect, useRef, useState } from 'react'
import type { ReactElement, Ref } from 'react'
import type { FormEngine } from '@formancy/core'
import { resolvedLocale } from '@formancy/spec'
import { RendererChoice } from './renderer-choice.js'
import type { SecondRenderer } from './second-renderers.js'
import { SentAnswers, useSentAnswers } from './sent-answers.js'

/**
 * The same document under another renderer, as a React component: Angular's or Vue's.
 *
 * Two frameworks on one page, which is the only honest way to show that the
 * engine is framework-neutral. A screenshot of two tabs proves nothing: the
 * interesting claim is that the renderers bind to the *same* protocol, and the
 * way to demonstrate it is to put them next to each other over one document.
 *
 * Going from one to the other keeps the engine, and so the answers: what was typed into Angular's box stands in Vue's.
 *
 * React owns the element and nothing else. The other framework mounts into a
 * child of it, and one is taken down before the next is put there. A new engine
 * means a new application in Angular, whose engine arrives through its injector
 * ([`angular-preview.ts`](./angular-preview.ts) has the reasoning), and so in both.
 */
export function SecondPane({
  engine,
  theme,
  density,
  drawnBy,
  onDrawnBy,
  heading,
  onUsed,
  onDrawn,
}: {
  engine: FormEngine | undefined
  /** The same theme the React pane wears, so a difference on screen is the renderer. */
  theme: string
  density: string | undefined
  drawnBy: SecondRenderer
  onDrawnBy: (next: SecondRenderer) => void
  /** Its heading, which takes the focus when somebody is brought here from the choice over both forms. */
  heading: Ref<HTMLHeadingElement>
  /** Somebody is in this form. */
  onUsed: () => void
  /** Its form is there. */
  onDrawn: () => void
}): ReactElement {
  const host = useRef<HTMLFormElement | null>(null)
  const [state, setState] = useState<'loading' | 'drawn' | { readonly problem: string }>('loading')
  /** Counts the tries, so that asking for one more is one. */
  const [tried, setTried] = useState(0)
  const { sent, onSubmit } = useSentAnswers(engine)

  useEffect(() => {
    const element = host.current
    if (element === null || engine === undefined) return undefined

    /*
     * Mounting is asynchronous and effects are not, so a fast typist can
     * start a second mount before the first finishes. `cancelled` makes the
     * late one tear itself down instead of leaving an orphan: without it, the
     * host ends up with two applications over two engines, one of them
     * for a document nobody is editing any more.
     */
    let cancelled = false
    let unmount: (() => void) | undefined

    setState('loading')
    void drawnBy
      .mount(element, engine, onSubmit)
      .then((teardown) => {
        if (cancelled) return teardown()
        unmount = teardown
        setState('drawn')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        // Shown rather than logged. A blank half of the page is the failure
        // mode this whole pane exists to make impossible, so a renderer that
        // does not start has to say so where the form would have been.
        setState({ problem: error instanceof Error ? error.message : String(error) })
      })

    return () => {
      cancelled = true
      unmount?.()
    }
  }, [engine, drawnBy, onSubmit, tried])

  useEffect(() => {
    if (state === 'drawn') onDrawn()
  }, [state, onDrawn])

  return (
    // A named region, matching the React pane: two forms on one page otherwise
    // give every query two answers, and a landmark is how somebody using a
    // screen reader chooses which renderer to read.
    <section className="second-pane" aria-labelledby="renderer-second" onFocus={onUsed}>
      <div className="second-head">
        <h3 id="renderer-second" ref={heading} tabIndex={-1}>
          {drawnBy.name}
        </h3>
        <RendererChoice label="Drawn with" chosen={drawnBy} onChoose={onDrawnBy} />
      </div>
      {state === 'loading' ? (
        <p role="status" className="loading">
          Loading {drawnBy.name}…
        </p>
      ) : state === 'drawn' ? null : (
        <div role="alert" className="problem">
          <p>{drawnBy.name}’s form could not be drawn.</p>
          <button type="button" className="mode" onClick={() => setTried((times) => times + 1)}>
            Try again
          </button>
          <p className="detail">{state.problem}</p>
        </div>
      )}
      {/* Radios are grouped by their native form owner as well as their name.
          Separate owners prevent the two renderers from sharing a radio group.
          Marked, as the React sheet is, with the language the form is drawn in, and named,
          as it is, by the heading outside the mark. */}
      <form
        className="sheet"
        aria-labelledby="renderer-second"
        lang={engine === undefined ? undefined : resolvedLocale(engine.schema(), engine.locale())}
        noValidate
        onSubmit={(event) => event.preventDefault()}
        data-formancy-theme={theme}
        data-formancy-density={density}
        data-state={state === 'drawn' ? undefined : state === 'loading' ? 'loading' : 'failed'}
        ref={host}
      />
      <SentAnswers answers={sent} />
    </section>
  )
}
