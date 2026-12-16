import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { useMonaco } from '@monaco-editor/react'
import { createFormEngine } from '@formancy/core'
import type { Scenario } from '@formancy/core/authoring'
import { validateSchema } from '@formancy/spec/validate'
import formancySchemaJson from '@formancy/spec/schema.json'
import type { FormSchema } from '@formancy/spec'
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
import { DEMO_OPTIONS_SOURCES, DEMO_SCANNER, VIEWERS } from './demo-capabilities.js'
import type { Viewer } from './demo-capabilities.js'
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
import { AngularPane } from './angular-pane.js'
import { EngineInspector } from './engine-inspector.js'
import { FoldPane, PANES, PaneBoundary, usePaneLayout } from './panes.js'
import { EditorPane } from './editor-pane.js'
import type { EditorMode } from './editor-pane.js'
import type { BuilderTab, ModelRuns } from './angular-builder-host.js'
import type { PaneId } from './panes.js'
import { PLACEHOLDER_SESSION, builderTextFor } from './builder-pane.js'
import { DEMO_BLOCKS } from './demo-blocks.js'
import { PLAYGROUND_CHECKS } from './demo-checks.js'
import { Problem, SchemaProblems } from './problems.js'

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
  { id: 'dusk', label: 'Dusk — dark, rounded' },
  { id: 'pop', label: 'Pop — loud, playful' },
  { id: 'paper', label: 'Paper — quiet, editorial' },
] as const

type ThemeId = (typeof THEMES)[number]['id']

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

/**
 * The playground's stand-in for a camera.
 *
 * `widget: "scanner"` needs a host to supply the camera, the permission prompt and the
 * decoder, because no renderer may own any of the three
 * ([0071](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0071-a-scanner-is-supplied-not-built.md)).
 * This page has none of them and is not going to grow a decoder to demonstrate a
 * widget, so it supplies the honest version: a prompt, exactly as the rich-text link
 * button asks for an address rather than building a dialog this project would then own
 * the accessibility of.
 *
 * It demonstrates everything about the widget except the decoding — the button, its
 * name, the value landing in the engine, and the `pattern` refusing a scan the same way
 * it refuses typing. `window.prompt` even has the contract's own shape: a string, or
 * `null` when somebody cancels.
 */

export function App() {
  const [demo, setDemo] = useState(() => initialDemo(window.location.search).id)
  const [source, setSource] = useState(() => JSON.stringify(initialDemo(window.location.search).schema, null, 2))
  const [theme, setTheme] = useState<ThemeId>('blueprint')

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

  /*
   * The form opened again with what each renderer held, read-only or to edit (0258): a stored
   * record shown to be looked at is the same answers in a form that offers nothing to change. Kept
   * with the document it was opened over, so an edit to the JSON opens a new form, to edit, rather
   * than an empty record nobody can fill.
   */
  const [reopening, setReopening] = useState<{ source: string; readOnly: boolean; answers: Readonly<Record<string, unknown>> } | undefined>(undefined)
  const reopened = reopening?.source === source ? reopening : undefined
  /*
   * Who is filling the form in, for both engines and the rules tab alike, so a rule asking for a role
   * (0261) is explained by the viewer the form beside it was built for. Opened as nobody.
   */
  const [viewer, setViewer] = useState<Viewer>(VIEWERS[0])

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

  // A fresh engine per valid schema: the playground shows what a consumer
  // gets, and a consumer gets a new engine when the schema changes.
  const built = useMemo(() => {
    if (validated === undefined || !validated.valid) return undefined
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
    const forRenderer = (formId: string) =>
      createFormEngine({
        schema: validated.schema,
        formId,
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
        ...(reopened === undefined ? {} : { readOnly: reopened.readOnly, initialValue: reopened.answers[formId] }),
      })

    try {
      // With what both were built with, which the rules tab explains by: read from here, it cannot
      // explain one viewer's form beside another's.
      return { engine: forRenderer('react'), angular: forRenderer('angular'), capabilities: viewer.capabilities }
    } catch (error) {
      // validateSchema passed but the engine refused: an expression error or a
      // dependency cycle. Exactly what a form author needs to see verbatim.
      return { engineError: error instanceof Error ? error.message : String(error) }
    }
  }, [validated, locale, reopened, viewer])

  const reopen = (readOnly: boolean): void => {
    if (built?.engine === undefined) return
    setReopening({ source, readOnly, answers: { react: built.engine.value(), angular: built.angular.value() } })
  }

  /*
   * Another viewer is another pair of engines, opened with what each renderer held, as Read-only is.
   * An engine draws the roles once a pass and is never told they changed: a host builds a new engine
   * when the viewer changes (0261), and a `roles()` reading this state would leave the form showing
   * the last viewer's until somebody typed.
   */
  const viewAs = (next: Viewer): void => {
    reopen(reopened?.readOnly === true)
    setViewer(next)
  }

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
            <select value={theme} onChange={(event) => setTheme(event.target.value as ThemeId)}>
              {THEMES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <a className="repo" href={REPO} rel="noreferrer noopener">
          {/* Named, not an unlabelled icon: "GitHub" alone says which site,
              not which repository, and this page is the first thing anyone
              evaluating the project sees. On a phone the first two words are
              hidden visually and still read out. */}
          <span className="long">formancy.ai on </span>GitHub
        </a>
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
                <div className="form-switches">
                  <label className="read-only-switch">
                    <input type="checkbox" checked={reopened?.readOnly === true} onChange={(event) => reopen(event.target.checked)} />
                    Read-only
                  </label>
                  <label className="viewer-switch">
                    Viewing as
                    <select value={viewer.id} onChange={(event) => viewAs(VIEWERS.find(({ id }) => id === event.target.value) ?? VIEWERS[0])}>
                      {VIEWERS.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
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
                          the width written for one. */}
                            <section className="react-pane" aria-labelledby="renderer-react">
                              <h3 id="renderer-react">React</h3>
                              <form
                                className="sheet"
                                aria-label="React form preview"
                                onSubmit={(event) => event.preventDefault()}
                                noValidate
                                data-formancy-theme={theme}
                                ref={setThemeHost}
                                style={overrides}
                              >
                                <FormancyProvider engine={built.engine} key={`${source}:${String(reopened?.readOnly === true)}`}>
                                  <ErrorSummary />
                                  <FormancyForm layout="web" review fieldAddition={pickupPointAddition} fieldBeside={besideDemo} />
                                </FormancyProvider>
                              </form>
                            </section>
                            {/* The same document, under the other renderer. One engine
                          build, two framework-native bindings, side by side —
                          which is the project's central claim and was until now
                          only ever asserted. */}
                            <AngularPane engine={built.angular} theme={theme} />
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
            {built?.engine !== undefined ? <EngineInspector engine={built.engine} /> : <p className="empty">No engine — fix the schema first.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}

/**
 * The JSON editor, in the page's colours.
 *
 * Monaco draws its own surface, so a dark workbench around the stock light
 * editor reads as two products glued together. Keys, strings and literals
 * take the same three colours the landing page gives them.
 */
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
