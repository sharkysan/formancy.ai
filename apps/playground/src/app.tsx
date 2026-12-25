import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useMonaco } from '@monaco-editor/react'
import type { Scenario } from '@formancy/core/authoring'
import { validateSchema } from '@formancy/spec/validate'
import formancySchemaJson from '@formancy/spec/schema.json'
import type { FormSchema } from '@formancy/spec'
import { resolvedLocale } from '@formancy/spec'
import {
  ErrorSummary,
  FormancyForm,
  FormancyProvider,
  RichTextEditorProvider,
  OptionsSourcesProvider,
  ScannerProvider,
  UploaderProvider,
} from '@formancy/react'
import { createRichTextEditor } from '@formancy/tiptap'
import { playgroundUploader } from './demo-uploader.js'
import { DEMO_OPTIONS_SOURCES, DEMO_SCANNER } from './demo-capabilities.js'
import { pickupPointAddition } from './demo-addition.js'
import { besideDemo } from './demo-beside.js'
import { createBuilderSession, createDraftRun, createPromptRun, createRelay, createTranslationRun } from '@formancy/builder-core'
import type { BuilderBlock, BuilderSession } from '@formancy/builder-core'
import { FormancyArrangeSurface } from '@formancy/builder-react'
import '@formancy/themes/blueprint.css'
import '@formancy/themes/dusk.css'
import '@formancy/themes/pop.css'
import '@formancy/themes/paper.css'
import '@formancy/themes/workbench.css'
import './app.css'
import { DEMOS, initialDemo, initialLocale } from './demos.js'
import { EngineInspector } from './engine-inspector.js'
import { FoldPane, PANES, PaneBoundary, usePaneLayout } from './panes.js'
import { EditorPane } from './editor-pane.js'
import type { EditorMode } from './editor-pane.js'
import type { BuilderTab, ModelRuns } from './angular-builder-host.js'
import type { PaneId } from './panes.js'
import { PLACEHOLDER_SESSION, builderTextFor } from './builder-pane.js'
import { DEMO_BLOCKS } from './demo-blocks.js'
import { Problem, SchemaProblems } from './problems.js'
import { useFormPreviews } from './form-previews.js'
import { SecondPane } from './second-pane.js'
import { SECOND_RENDERERS, askedFor } from './second-renderers.js'
import type { SecondRenderer } from './second-renderers.js'
import { SentAnswers, useSentAnswers } from './sent-answers.js'
import { FormSwitches } from './form-switches.js'

/**
 * The playground: the whole thesis on one screen. A schema on the left, the
 * live rendered form in the middle, the engine's actual state on the right.
 *
 * The theme switcher is not decoration. The renderers ship no CSS, and the four
 * themes are scoped stylesheets over the same `data-formancy-part` hooks — so
 * switching between them, live, with no remount and no component change, is
 * the claim being demonstrated rather than asserted.
 */
const THEMES = [
  { id: 'blueprint', label: 'Blueprint — light, technical' },
  // The same theme in its other density (0299). A choice among the themes and not beside them: one more control
  // took the header a line of its own.
  { id: 'blueprint-compact', label: 'Blueprint, compact — all day' },
  { id: 'dusk', label: 'Dusk — dark, rounded' },
  { id: 'pop', label: 'Pop — loud, playful' },
  { id: 'paper', label: 'Paper — quiet, editorial' },
] as const

type ThemeId = (typeof THEMES)[number]['id']

/** Whether the device has a mouse or a touchpad. The compact density is for those, and does nothing on a phone. */
const POINTED = typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: fine)').matches

/**
 * The locales the starter schema carries. French is deliberately incomplete,
 * so switching to it shows the fallback doing its job: the labels nobody has
 * translated stay English rather than turning into message ids. The builder's
 * Translations tab marks which ones they are.
 */
const LOCALES = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
  { id: 'fr', label: 'Français' },
] as const

type LocaleId = (typeof LOCALES)[number]['id']

/** A form with no examples runs none; one constant, so its identity never changes. */
const NO_SCENARIOS: readonly Scenario[] = []

const REPO = 'https://github.com/sharkysan/formancy.ai'

/**
 * Where the landing page lives — the way back from here.
 *
 * One origin in production, where the site is at `/` and this app at
 * `/playground/`; two Vite servers in development, where a relative path would
 * land on the playground's own root. The same reasoning, mirrored, as the
 * site's link to this page.
 */
const SITE = import.meta.env.DEV ? 'http://localhost:4384/' : '/'

/** The documentation, for the same reason: `/docs/` in production, Astro's own server in development. */
const DOCS = import.meta.env.DEV ? 'http://localhost:4321/docs/' : '/docs/'

export function App() {
  const [demo, setDemo] = useState(() => initialDemo(window.location.search).id)
  const [source, setSource] = useState(() => JSON.stringify(initialDemo(window.location.search).schema, null, 2))
  const [chosen, setChosen] = useState<ThemeId>('blueprint')
  const theme = chosen === 'blueprint-compact' ? 'blueprint' : chosen
  const density = chosen === 'blueprint-compact' ? 'compact' : undefined

  /**
   * Theme tokens the visitor has changed, per theme.
   *
   * Kept per theme because the four declare different vocabularies: carrying one
   * map across a switch would apply `--fm-hair` to a theme that has never heard
   * of it, and silently drop the edits on the way back.
   *
   * Applied as custom properties on the themed host rather than as resolved
   * declarations -- the lesson from the pane template (0100): set the variable
   * and leave the declarations to the cascade.
   */
  const [themeEdits, setThemeEdits] = useState<Readonly<Record<string, Record<string, string>>>>({})
  const overrides = themeEdits[theme] ?? {}
  const [themeHost, setThemeHost] = useState<HTMLElement | null>(null)
  const [locale, setLocale] = useState<LocaleId>(() => initialLocale(window.location.search))
  const [pane, setPane] = useState<EditorMode>('build')
  /**
   * The builder session lives up here, not inside the Build pane, because the
   * PREVIEW is a drop target too and a drop has to reach the same session the
   * tree edits. Two sessions over one document would be two documents.
   */
  const [session, setSession] = useState<BuilderSession | null>(null)
  const [builderTab, setBuilderTab] = useState<BuilderTab>('fields')
  /**
   * The blocks both builders offer: a demo one, and whatever is saved this visit (0135).
   * Up here because a block outlives the form it was saved from — saved from one
   * template, it is offered in the next — and because the Build pane is unmounted when
   * somebody switches to Schema. A real host stores them; this page holds them in memory.
   */
  const [blocks, setBlocks] = useState<readonly BuilderBlock[]>(DEMO_BLOCKS)
  const keepBlock = useCallback((block: BuilderBlock) => {
    setBlocks((current) => [...current.filter((kept) => kept.id !== block.id), block])
  }, [])
  /**
   * The examples both builders check the form against (0111), kept up here for the
   * blocks' reasons: one list, so one removed in either builder is gone from the other,
   * and held in memory for this visit. The second is why it is here and not in the Build
   * pane, which is unmounted on the way to Schema and would start the list again.
   *
   * Per form, unlike the blocks: an example names its form's fields. What a visitor has
   * removed is kept by form id; a form not yet touched shows its own examples.
   */
  const [keptExamples, setKeptExamples] = useState<Readonly<Record<string, readonly Scenario[]>>>({})
  const opened = DEMOS.find((option) => option.id === demo)
  const examples = opened?.examples
  const scenarios = keptExamples[demo] ?? examples?.scenarios ?? NO_SCENARIOS
  const keepScenarios = useCallback((next: readonly Scenario[]) => setKeptExamples((current) => ({ ...current, [demo]: next })), [demo])
  /**
   * The model both builders' prompt panes ask: a person, carrying each turn to a chat of
   * their own and back (0160). One per page and up here, as the blocks are, because the
   * builder on screen can change while a turn waits and the Build pane is unmounted on
   * the way to Schema; a relay owned by either would be a second one.
   */
  const [relay] = useState(() => createRelay())
  /**
   * The model runs, held up here beside the relay for the same reason: a turn takes as long
   * as the visitor takes to carry it, and while it waits they may look at the JSON, another
   * tab or the other builder — each of which takes the pane that asked away. Held by the
   * pane, a run stopped with it and the answer pasted afterwards had nowhere to go: the
   * prompt pane's ([0163](../../../docs/decisions/0163-a-models-run-belongs-to-the-host.md)),
   * and the translations pane's and the drafting part's
   * ([0164](../../../docs/decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)).
   * One of each for both builders, so what one shows the other shows.
   */
  const [runs] = useState<ModelRuns>(() => ({
    prompt: createPromptRun(),
    translation: createTranslationRun(),
    drafting: createDraftRun(),
  }))
  const [shown, setShown] = useState<PaneId>('form')

  const panes = usePaneLayout()

  // Opened when the Build pane appears, from whatever the text says then, and
  // again when a different demo or language is chosen.
  //
  // Not re-opened as `source` changes in general: the builder writes it on every
  // edit, and re-opening would throw the undo stack away. A demo is a different
  // document, so throwing it away is right — without `demo` here the form followed
  // the picker and the structure tree did not. A language is fixed for a session's
  // lifetime, as an engine's locale is, so the Language switch, which the form
  // already follows, opens the same text again in the builder's new words (0114).
  useEffect(() => {
    if (pane !== 'build') {
      setSession(null)
      return
    }
    try {
      setSession(createBuilderSession(JSON.parse(source) as FormSchema, { text: builderTextFor(locale) }))
    } catch {
      // createBuilderSession refuses an invalid document on purpose, so a
      // half-typed schema sends you back to the text rather than into a
      // builder that cannot explain itself.
      setSession(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- source is read when the pane, demo or language changes, not on each edit the builder writes back to it
  }, [pane, demo, locale])

  const monaco = useMonaco()
  // Truthiness, not `!== null`: the type says `null` until Monaco loads, but once
  // `main.tsx` has configured the loader its first answer is `undefined` (0154).
  if (monaco) {
    // The loader's bundled types stub `languages.json` as deprecated; at
    // runtime the namespace is there. One structural cast at the boundary.
    const json = (
      monaco.languages as unknown as {
        json: { jsonDefaults: { setDiagnosticsOptions(options: object): void } }
      }
    ).json
    json.jsonDefaults.setDiagnosticsOptions({
      validate: true,
      schemas: [
        {
          uri: 'https://formancy.dev/schema/0/formancy.schema.json',
          fileMatch: ['*'],
          schema: formancySchemaJson,
        },
      ],
    })
  }

  const parsed = useMemo(() => {
    try {
      return { document: JSON.parse(source) as unknown }
    } catch (error) {
      return { parseError: error instanceof Error ? error.message : String(error) }
    }
  }, [source])

  const validated = useMemo(() => {
    if (parsed.document === undefined) return undefined
    return validateSchema(parsed.document)
  }, [parsed])

  const { built, viewer, readOnly, openReadOnly, viewAs } = useFormPreviews(validated?.valid === true ? validated.schema : undefined, locale)

  const [second, setSecond] = useState(() => askedFor(window.location.search) ?? SECOND_RENDERERS[0])
  const secondHeading = useRef<HTMLHeadingElement>(null)
  /** The form somebody is in or was in last, which the Engine pane shows. */
  const [used, setUsed] = useState<'react' | 'second'>('react')
  const { sent, onSubmit } = useSentAnswers(built?.engine)
  /** Whether somebody is on the way to the second form, which is there before it is drawn: an address that asks for one opens on it. */
  const onTheWay = useRef(askedFor(window.location.search) !== undefined)
  const goToSecond = (next: SecondRenderer): void => {
    setSecond(next)
    setUsed('second')
    // Where the two forms stand side by side somebody has it before them, and keeps the button to press the other.
    const heading = secondHeading.current
    if (heading === null || isInView(heading)) return
    bringTo(heading)
    onTheWay.current = next !== second
  }
  // And once more when it is drawn: until then the page may be too short to have it at the top, or grow over it.
  const secondDrawn = useCallback(() => {
    const heading = secondHeading.current
    if (!onTheWay.current || heading === null) return
    onTheWay.current = false
    setUsed('second')
    if (heading === document.activeElement || !isInView(heading)) bringTo(heading)
  }, [])

  return (
    <div className="app">
      <div className="glow" aria-hidden="true" />

      <header className="bar">
        <a className="home" href={SITE}>
          <Mark />
          formancy.ai
        </a>
        <span className="crumb" aria-hidden="true">
          /
        </span>
        <h1>Playground</h1>
        <span className="note">Edit the schema; the form and the engine follow.</span>

        <div className="ways-out">
          <a className="way-out" href={DOCS}>
            Documentation
          </a>
          <a className="way-out" href={REPO} rel="noreferrer noopener">
            {/* Named, not an unlabelled icon: "GitHub" alone says which site,
                not which repository, and this page is the first thing anyone
                evaluating the project sees. On a phone the first two words are
                hidden visually and still read out. */}
            <span className="long">formancy.ai on </span>GitHub
          </a>
        </div>

        <div className="controls">
          <label className="switcher">
            Demo
            <select
              value={demo}
              onChange={(event) => {
                const chosen = DEMOS.find((option) => option.id === event.target.value)
                if (chosen === undefined) return
                // Another form: every run asked about this one is ended and forgotten, rather
                // than left waiting above a builder showing something else (0163, 0164).
                runs.prompt.discard()
                runs.translation.discard()
                runs.drafting.discard()
                setDemo(chosen.id)
                // The text IS the document here — the builder writes it on every
                // edit and everything else reads it — so loading a demo is setting
                // the text, and nothing else has to be told.
                setSource(JSON.stringify(chosen.schema, null, 2))
              }}
            >
              {DEMOS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="switcher">
            Language
            <select value={locale} onChange={(event) => setLocale(event.target.value as LocaleId)}>
              {LOCALES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="switcher">
            Theme
            <select value={chosen} onChange={(event) => setChosen(event.target.value as ThemeId)}>
              {THEMES.filter(({ id }) => id !== 'blueprint-compact' || POINTED).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <nav className="show" aria-label="Pane">
        {PANES.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            aria-pressed={shown === candidate.id}
            aria-controls={`pane-${candidate.id}`}
            onClick={() => setShown(candidate.id)}
          >
            {candidate.label}
          </button>
        ))}
      </nav>

      <div
        className="panes"
        data-shown={shown}
        /*
         * A custom property, not `grid-template-columns` itself. An inline
         * declaration beats every rule in the stylesheet, including the
         * narrow-screen override that asks for a single column — which was
         * silently losing while this set the property directly.
         */
        style={{ '--pane-template': panes.template } as CSSProperties}
      >
        {/* A named region per pane, so the heading names it for a screen reader
            moving by landmark and for a test asking by role — the same reason
            the two renderers inside the form pane are named regions. */}
        <EditorPane
          mode={pane}
          onMode={setPane}
          folded={panes.folded.has('editor')}
          onFold={() => panes.foldPane('editor')}
          source={source}
          onSource={setSource}
          session={session}
          tab={builderTab}
          onTab={setBuilderTab}
          blocks={blocks}
          onSaveBlock={keepBlock}
          scenarios={scenarios}
          sample={examples?.sample}
          onScenarios={keepScenarios}
          preview={built?.engine === undefined ? undefined : built}
          relay={relay}
          runs={runs}
          suggestions={opened?.suggestions}
          theme={theme}
          themeHost={themeHost}
          density={density}
          overrides={overrides}
          onThemeChange={(next) => setThemeEdits((current) => ({ ...current, [theme]: next }))}
        />

        <PaneBoundary layout={panes} left="editor" right="form" />

        <section className="pane preview" id="pane-form" aria-label="Form" data-folded={panes.folded.has('form') ? 'true' : undefined}>
          <h2>
            <FoldPane pane="Form" folded={panes.folded.has('form')} onToggle={() => panes.foldPane('form')} />
            Form
          </h2>
          <div className="body">
            {parsed.parseError !== undefined ? (
              <Problem title="Not valid JSON yet" detail={parsed.parseError} />
            ) : validated !== undefined && !validated.valid ? (
              <SchemaProblems errors={validated.errors} text={builderTextFor(locale)} />
            ) : built?.engineError !== undefined ? (
              <Problem title="The engine refused this schema" detail={built.engineError} />
            ) : built?.engine !== undefined ? (
              // The same form, and — while the Arrangement tab is showing — a
              // drop target for it. Every drop goes through the same session
              // command the tree and the keyboard use, so the two views cannot
              // disagree: the drop edits the document, the document rewrites
              // the JSON, and the JSON rebuilds this engine.
              <>
                <FormSwitches
                  locale={locale}
                  readOnly={readOnly}
                  onReadOnly={openReadOnly}
                  viewer={viewer}
                  onViewer={viewAs}
                  second={second}
                  onSecond={goToSecond}
                />
                <FormancyArrangeSurface
                  session={session ?? PLACEHOLDER_SESSION}
                  layout="web"
                  enabled={session !== null && pane === 'build' && builderTab === 'arrangement'}
                >
                  <div className="renderers">
                    {/* The playground provides the editor, so the richtext
                      field here is the one a visitor would actually use rather
                      than the textarea fallback. `createRichTextEditor` matches
                      the factory interface exactly, which is the point of it
                      being an interface. */}
                    <RichTextEditorProvider value={createRichTextEditor}>
                      {/* And an uploader, and a scanner, for the same reason in both cases:
                        each control's real behaviour only exists where a host supplies the
                        capability, so a playground without them would show the fallback and
                        call it the feature. The uploader keeps the bytes in this tab and its
                        storage key says so. */}
                      <UploaderProvider value={playgroundUploader}>
                        <ScannerProvider value={DEMO_SCANNER}>
                          <OptionsSourcesProvider value={DEMO_OPTIONS_SOURCES}>
                            {/* A region with an accessible name, so a test — and a
                          screen reader moving by landmark — can say which
                          renderer it means. Two forms on one page otherwise give
                          every query two answers.

                          The themed sheet is per pane rather than around both:
                          the theme styles a FORM, and each renderer renders its
                          own. One sheet around the pair also capped the two at
                          the width written for one.

                          And marked with the language the form is drawn in, which
                          is the one chosen unless the document has no catalogue for
                          it: then its default, as the renderer's own words fall back
                          (WCAG 3.1.2). Named by the pane's heading, which is outside
                          the mark and so read in the page's English: a name written
                          on the sheet would be read in the form's language. */}
                            <section className="react-pane" aria-labelledby="renderer-react" onFocus={() => setUsed('react')}>
                              <h3 id="renderer-react">React</h3>
                              <form
                                className="sheet"
                                aria-labelledby="renderer-react"
                                lang={resolvedLocale(built.engine.schema(), built.engine.locale())}
                                onSubmit={(event) => event.preventDefault()}
                                noValidate
                                data-formancy-theme={theme}
                                data-formancy-density={density}
                                ref={setThemeHost}
                                style={overrides}
                              >
                                <FormancyProvider engine={built.engine} key={`${source}:${String(readOnly)}`}>
                                  <ErrorSummary />
                                  <FormancyForm layout="web" review fieldAddition={pickupPointAddition} fieldBeside={besideDemo} onSubmit={onSubmit} />
                                </FormancyProvider>
                              </form>
                              <SentAnswers answers={sent} />
                            </section>
                            {/* The same document, under the other renderer. One engine
                          build, two framework-native bindings, side by side —
                          which is the project's central claim and was until now
                          only ever asserted. */}
                            <SecondPane
                              engine={built.second}
                              theme={theme}
                              density={density}
                              drawnBy={second}
                              onDrawnBy={setSecond}
                              heading={secondHeading}
                              onUsed={() => setUsed('second')}
                              onDrawn={secondDrawn}
                            />
                          </OptionsSourcesProvider>
                        </ScannerProvider>
                      </UploaderProvider>
                    </RichTextEditorProvider>
                  </div>
                </FormancyArrangeSurface>
              </>
            ) : null}
          </div>
        </section>

        <PaneBoundary layout={panes} left="form" right="engine" />

        <section className="pane engine" id="pane-engine" aria-label="Engine" data-folded={panes.folded.has('engine') ? 'true' : undefined}>
          <h2>
            <FoldPane pane="Engine" folded={panes.folded.has('engine')} onToggle={() => panes.foldPane('engine')} />
            Engine
          </h2>
          <div className="body inspect">
            {built?.engine === undefined ? (
              <p className="empty">No engine — fix the schema first.</p>
            ) : (
              <EngineInspector engine={used === 'react' ? built.engine : built.second} drawnBy={used === 'react' ? 'React' : second.name} />
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

/** Whether somebody sees an element now: inside the window, and inside the pane that scrolls it. */
function isInView(element: HTMLElement): boolean {
  const { top } = element.getBoundingClientRect()
  const pane = element.closest('.body')?.getBoundingClientRect()
  return top >= Math.max(0, pane?.top ?? 0) && top <= Math.min(window.innerHeight, pane?.bottom ?? window.innerHeight)
}

/**
 * Takes the keyboard and the eye to a heading. The pane is scrolled where it can be, and the page where it cannot, as on a phone.
 * `scrollIntoView` scrolls each box round it that has room, the pane's own frame among them, and took the pane's heading away with it.
 */
function bringTo(heading: HTMLElement): void {
  heading.focus({ preventScroll: true })
  const { top } = heading.getBoundingClientRect()
  const pane = heading.closest('.body')
  if (pane !== null && pane.scrollHeight > pane.clientHeight) pane.scrollTop += top - pane.getBoundingClientRect().top - HEADING_MARGIN
  else window.scrollBy(0, top - HEADING_MARGIN)
}

/** What stays free over a heading somebody is brought to. */
const HEADING_MARGIN = 16

/**
 * The mark — the same one as the favicon and the landing page's bar. Hidden
 * from assistive technology: the link text beside it already says the name.
 */
function Mark() {
  return (
    <svg className="mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="18" fill="#0b0f18" />
      <rect className="stem" x="14" y="14" width="12" height="36" rx="6" />
      <rect className="arm" x="30" y="14" width="20" height="12" rx="6" />
      <rect className="arm" x="30" y="30" width="14" height="12" rx="6" />
    </svg>
  )
}
