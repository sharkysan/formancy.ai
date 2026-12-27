import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  FormancyBuilder,
  FormancyLayoutPane,
  LayoutPropertyPanel,
  LogicPanel,
  PromptPane,
  PropertyPanel,
  RelayPane,
  RulesOverview,
  ScenarioPane,
  TranslationsPane,
  useBuilder,
} from '@formancy/builder-react'
import {
  BUILDER_MESSAGES_DE,
  BUILDER_MESSAGES_FR,
  SCHEMA_ERRORS_DE,
  SCHEMA_ERRORS_FR,
  SCHEMA_WORDS_DE,
  SCHEMA_WORDS_FR,
  captureCapabilities,
  createBuilderSession,
  createBuilderText,
} from '@formancy/builder-core'
import type { Scenario } from '@formancy/core/authoring'
import type { BuilderBlock, BuilderSession, BuilderText, Relay } from '@formancy/builder-core'
import { AngularBuilderPane } from './angular-builder-pane.js'
import type { BuilderTab, ModelRuns, PreviewState } from './angular-builder-host.js'
import { TABS } from './builder-tabs.js'
import { RELAY_CHAT } from './demo-capabilities.js'
import { SuggestionsList } from './suggestions-list.js'
import type { Suggestion } from './suggestions.js'
import type { FormPreview } from './form-previews.js'

/**
 * The builder pane: two trees over one document, in either framework.
 *
 * Its own file because `app.tsx`'s size budget names the seam as one pane per
 * file, and this is the pane that grew: the Angular builder arrived beside the
 * React one, over the same session, and with it a chooser for which is on
 * screen.
 *
 * The chooser switches the INTERFACE and not the document. There is one
 * `BuilderSession` — one undo stack, one selection the JSON shows, one pair of
 * rendered forms — and both builders subscribe to it without knowing the other
 * exists ([0096](../../../docs/decisions/0096-two-builders-one-session.md)).
 */
/**
 * The same builder the admin uses, over the same document the JSON editor
 * edits. Switching panes is not switching tools: the session is opened from
 * the current text and every edit writes it back, so the JSON is always what
 * the builder built and the builder always shows what the JSON says.
 */
/**
 * The builder's language for the page's Language switch, so the one control
 * says the builder speaks the author's language as well as the form speaking the
 * reader's ([0114](../../../docs/decisions/0114-the-builder-speaks-the-authors-language.md)).
 *
 * Both catalogues the builder ships, and English for anything else. The FORM's
 * French is deliberately incomplete, to show its fallback; the builder's is not,
 * because a shipped catalogue is a complete one.
 */
export function builderTextFor(locale: string): BuilderText {
  if (locale === 'de') {
    return createBuilderText({
      locale,
      messages: BUILDER_MESSAGES_DE,
      schema: SCHEMA_WORDS_DE,
      errors: SCHEMA_ERRORS_DE,
    })
  }
  if (locale === 'fr') {
    return createBuilderText({
      locale,
      messages: BUILDER_MESSAGES_FR,
      schema: SCHEMA_WORDS_FR,
      errors: SCHEMA_ERRORS_FR,
    })
  }
  return createBuilderText({ locale, messages: {} })
}

/**
 * A session that exists only so the preview's drop surface has one to hold
 * while the document is unopenable. It is never enabled, so nothing reaches
 * it — and a component whose props go optional for one edge case grows two
 * code paths for the rest of its life.
 */
export const PLACEHOLDER_SESSION: BuilderSession = createBuilderSession({
  specVersion: '1',
  id: 'placeholder',
  title: 'No form',
  model: { fields: [] },
})

export function BuilderBody({
  session,
  onChange,
  tab,
  onTab,
  blocks,
  onSaveBlock,
  scenarios,
  sample,
  onScenarios,
  preview,
  relay,
  runs,
  suggestions,
  theme,
}: {
  session: BuilderSession
  /** The theme chosen for the form, in which a translation is previewed. */
  theme: string
  onChange: (next: string) => void
  tab: BuilderTab
  onTab: (next: BuilderTab) => void
  /**
   * One list for both builders, kept by the page: a block saved in either is offered by
   * the other, as an edit made in either is in the other's tree (0135).
   */
  blocks: readonly BuilderBlock[]
  onSaveBlock: (block: BuilderBlock) => void
  /**
   * The examples, kept by the page the same way: one list both builders run, so one
   * removed in either is gone from the other (0111).
   */
  scenarios: readonly Scenario[]
  /** Where every example starts: the form's fictional sample (0110). */
  sample: Readonly<Record<string, unknown>> | undefined
  onScenarios: (next: readonly Scenario[]) => void
  /** The form pane's engine, whose answers the rules tab explains (0128), for the viewer it was built for. */
  preview: FormPreview | undefined
  /**
   * The model both builders' prompt and translations panes ask: a person carrying each
   * turn (0160). The page's, so a turn asked from either builder is the one relay's.
   */
  relay: Relay
  /**
   * The model runs, the page's: each goes on when this body, a tab or a builder goes, and
   * either builder's pane draws it — the prompt pane's (0163), the translations pane's and
   * the drafting part's (0164).
   */
  runs: ModelRuns
  /** What to try with the model on the open demo, drawn beside each pane it is for; or none. */
  suggestions: readonly Suggestion[] | undefined
}) {
  const view = useBuilder(session)
  const explained = usePreviewState(preview)
  const [selected, setSelected] = useState<readonly string[] | null>(null)
  /** Which node the arrangement pane is on, so its property panel has something to show. */
  const [arranging, setArranging] = useState<readonly number[] | null>(null)
  /**
   * Which builder is on screen.
   *
   * Both edit the SAME session, so this switches the interface and not the
   * document: the undo stack, the selection the JSON shows and both rendered
   * forms are untouched by it. That is the demonstration — a builder is a
   * binding ([0091](../../../docs/decisions/0091-a-second-builder-is-a-binding.md)),
   * and the way to show it is to swap one for the other mid-edit.
   */
  const [builtWith, setBuiltWith] = useState<'react' | 'angular'>('react')
  /**
   * How many times the translations pane has been opened by a suggestion. A pane opens on the
   * language of the translation the page holds, and from then on the language is the visitor's
   * (0164) — so the French suggested from under English is shown by opening the pane again.
   */
  const [translationsOpened, setTranslationsOpened] = useState(0)
  const suggesting = { suggestions, runs, relay, session }

  useEffect(() => {
    onChange(JSON.stringify(view.document, null, 2))
  }, [view.document, onChange])

  const editing = selected ?? view.nodes[0]?.keyPath ?? null
  // The form can be dragged about under Arrangement, and nobody who has not been there knows.
  const [arrangeAsked, setArrangeAsked] = useState(0)
  const arrange = useCallback(() => {
    onTab('arrangement')
    setArrangeAsked((times) => times + 1)
  }, [onTab])
  // The button goes with the list it stands over, and the keyboard with it, to the top of the page: it goes on in the arrangement. A frame later,
  // since the Angular builder draws its own tab in a turn of its own.
  const surface = useRef<HTMLDivElement | null>(null)
  // The form pane draws the arrangement called "web", and so does the tab: in a form without one there is nothing there to lead to.
  const arranged = view.document.layouts?.some(({ name }) => name === 'web') === true
  useEffect(() => {
    if (arrangeAsked === 0) return undefined
    const frame = requestAnimationFrame(() => surface.current?.querySelector<HTMLElement>(ARRANGEMENT)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [arrangeAsked])

  /*
   * Not marked with a language, though the builder's own words are in the one chosen: its parts
   * hold the document's words beside them — a field's name, a choice's label, in the document's
   * default — and the relay's request, in English, and only the builder knows which is which. A
   * mark here would have every field name in an English form read as German. Each part marking
   * its own is the builders' to do, and is in arc42 §11 until it is done.
   */
  return (
    <div ref={surface} className="builder-pane">
      <div className="builder-tools">
        <button onClick={() => session.undo()} disabled={!view.canUndo}>
          Undo
        </button>
        <button onClick={() => session.redo()} disabled={!view.canRedo}>
          Redo
        </button>
        {/* A labelled chooser rather than a second row of pressed buttons: this
            picks which PRODUCT you are looking at, where the tabs pick which
            part of one. Before the tabs, which take the row below it: read and
            reached in the order it is drawn. */}
        <label className="built-with">
          Builder
          <select value={builtWith} onChange={(event) => setBuiltWith(event.target.value as 'react' | 'angular')}>
            <option value="react">React</option>
            <option value="angular">Angular</option>
          </select>
        </label>
        <span className="builder-tabs">
          {TABS.map((candidate) => (
            <button key={candidate} aria-pressed={tab === candidate} onClick={() => onTab(candidate)}>
              {TAB_NAMES[candidate]}
            </button>
          ))}
        </span>
      </div>

      {builtWith === 'angular' ? (
        /* The other builder, over the same session. An edit here moves the JSON
           and both rendered forms, which is the whole point of it being the same
           session rather than a second one. It draws its own relay pane, at its top. */
        <AngularBuilderPane
          session={session}
          tab={tab}
          preview={explained}
          blocks={blocks}
          onSaveBlock={onSaveBlock}
          scenarios={scenarios}
          sample={sample}
          onScenarios={onScenarios}
          relay={relay}
          runs={runs}
          suggestions={suggestions}
          theme={theme}
          onArrange={arranged ? arrange : undefined}
        />
      ) : (
        <>
          {/* The turn a person is carrying to a model, above the tabs rather than inside
              one: it belongs to the run, not to a tab's layout. Nothing while nothing
              waits. Every run is the page's, so a turn stays here under any tab, in either
              builder, and after the Schema view — a model's edit (0163), a translation or
              drafts (0164). The chat is this deployment's choice, named in
              `demo-capabilities.ts` and nowhere else (0160). */}
          <RelayPane session={session} relay={relay} chat={RELAY_CHAT} />
          {tab === 'rules' ? (
            /* Every rule in the form, and — from the answers typed into the form pane —
               why each field is shown, hidden or required now. Type into the form and
               watch a verdict change; that is the demonstration. */
            <RulesOverview session={session} answers={explained?.answers} capabilities={explained?.capabilities} />
          ) : tab === 'translations' ? (
            /* The starter's French is half-finished on purpose. The form pane shows the
               fallback; this shows the other half — choose French and every message
               nobody has translated is marked, beside the English it stands in for. And
               asks the page's relay for them: the turn is drawn above, as the prompt
               pane's is, and the answer is reviewed message by message before it lands
               (0161). The run is the page's: asked for French and left, the tab opens on
               French again, waiting or with its answer, in either builder (0164). */
            <>
              <SuggestionsList feature="translation" {...suggesting} onTried={() => setTranslationsOpened((opened) => opened + 1)} />
              <TranslationsPane key={translationsOpened} session={session} ask={relay.ask} run={runs.translation} previewTheme={theme} />
            </>
          ) : tab === 'arrangement' ? (
            <>
              <FormancyLayoutPane session={session} layout="web" onSelect={setArranging} />

              {/* Until this existed, NO property of a layout node could be set from the
                  builder at all: a table's `columns` and a section's `label` since the
                  day layouts existed, and `span` from the moment the format grew it.
                  The panel is generated from the JSON Schema, so the next one arrives
                  with an editor rather than needing somebody to remember. */}
              {arranging === null ? null : <LayoutPropertyPanel session={session} address={{ layout: 'web', path: arranging }} />}
            </>
          ) : (
            <>
              {/* The tree reports which field it is on, rather than this app reading its
                  DOM. What was here before took the focused row's POSITION among its
                  siblings and indexed the flattened node list with it — right only while
                  those two lists agree about nesting, which they stop doing the moment a
                  container is collapsed. */}
              {/* Describing a change in words, and reviewing what it did before it
                  lands. The model is the relay: the request is shown above, the visitor
                  carries it to a chat of their own and pastes the answer back, because
                  this site asks no other site for anything (0154, 0160). Everything
                  after the paste is real: parsed, validated, compiled, type-checked,
                  diffed and held for review
                  ([0109](../../../docs/decisions/0109-an-ai-edit-is-reviewed-before-it-lands.md))
                  — and run against the form's examples, the list the scenario pane runs,
                  before it lands (0159). What to ask is suggested above it, on the starter. */}
              <SuggestionsList feature="prompt" {...suggesting} />
              <PromptPane session={session} ask={relay.ask} run={runs.prompt} scenarios={scenarios} initialValue={sample} />

              <FormancyBuilder
                session={session}
                onSelect={setSelected}
                blocks={blocks}
                onSaveBlock={onSaveBlock}
                {...(arranged ? { onArrange: arrange } : {})}
              />

              {/* What this form is supposed to do, rerun after every edit. The
                  check nothing else can make: a condition compiles whichever way
                  round it is written, and only an example with its answer written
                  down tells the two apart
                  ([0110](../../../docs/decisions/0110-a-form-is-checked-against-examples.md)).
                  The scenarios are the host's — here, the page's list, started from a
                  file beside the starter. Without `onChange` the pane draws no Remove
                  button, and it had none. With the relay as well, it drafts examples from
                  what the visitor says the form should do, and one kept goes into the
                  page's list for this form (0162). The drafting is the page's, for this
                  form: the drafts wait through the Schema view and the other builder (0164). */}
              <ScenarioPane session={session} scenarios={scenarios} onChange={onScenarios} initialValue={sample} ask={relay.ask} drafting={runs.drafting} />
              {/* A sentence of intent to draft from, on the starter, below the box it fills. */}
              <SuggestionsList feature="drafting" {...suggesting} />

              {editing === null ? null : (
                <>
                  <PropertyPanel session={session} keyPath={editing} />
                  <LogicPanel session={session} keyPath={editing} />
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

/** The item the keyboard is on in the arrangement, or the arrangement itself while it holds nothing. */
const ARRANGEMENT = ':is([data-formancy-part="layout-node"], [data-formancy-part="layout-tree"])[tabindex="0"]'

/** What the tabs are called; exported so a test can visit every one, not a list of its own. */
export const TAB_NAMES: Readonly<Record<BuilderTab, string>> = {
  fields: 'Fields',
  arrangement: 'Arrangement',
  rules: 'Rules',
  translations: 'Translations',
}

/**
 * What the form pane's preview holds, for the rules tab to explain: its answers, and the
 * capabilities the preview's engine reads, so a rule about today's date is explained by the
 * date the preview used, and a rule about a role by the viewer it has.
 */
function usePreviewState(preview: FormPreview | undefined): PreviewState | undefined {
  const engine = preview?.engine
  const source = preview?.capabilities
  // One subscription per engine: a function made afresh each render is a new subscription each render.
  const subscribe = useCallback((listener: () => void) => (engine === undefined ? () => undefined : engine.subscribe(listener)), [engine])
  const answers = useSyncExternalStore(subscribe, () => engine?.value())
  return useMemo(
    () =>
      source === undefined || answers === undefined || answers === null || typeof answers !== 'object'
        ? undefined
        : {
            answers: answers as Readonly<Record<string, unknown>>,
            capabilities: captureCapabilities(source),
          },
    [answers, source],
  )
}
