import type { BuilderTab } from './builder-tabs.js'
import { computed, ChangeDetectionStrategy, Component, InjectionToken, inject, signal } from '@angular/core'
import type { WritableSignal } from '@angular/core'
import {
  FormancyBuilder,
  FormancyLayoutPane,
  FormancyLayoutPropertyPanel,
  FormancyLogicPanel,
  FormancyPromptPane,
  FormancyPropertyPanel,
  FormancyRelayPane,
  FormancyRulesOverview,
  FormancyTranslationsPane,
  FormancyScenarioPane,
  injectBuilderView,
} from '@formancy/builder-angular'
import type { BuilderBlock, BuilderSession, Capabilities, DraftRun, PromptRun, Relay, TranslationRun } from '@formancy/builder-core'
import type { Scenario } from '@formancy/core/authoring'
import { RELAY_CHAT } from './demo-capabilities.js'
import { PlaygroundSuggestionsList } from './angular-suggestions-list.js'
import type { Suggestion } from './suggestions.js'

/** Which tab the page is on. The React pane owns this. */
export type { BuilderTab }

/** What the form pane's preview holds, for the rules tab to explain (0128). */
export interface PreviewState {
  answers: Readonly<Record<string, unknown>>
  capabilities: Capabilities
}

/**
 * The page's three model runs, held beside its relay so that each outlives the panes that
 * draw it: the prompt pane's ([0163](../../../docs/decisions/0163-a-models-run-belongs-to-the-host.md)),
 * and the translations pane's and the drafting part's
 * ([0164](../../../docs/decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)).
 * One object because they travel the same path from the page to both builders and end
 * together when another demo is chosen; each is drawn only by its own pane.
 */
export interface ModelRuns {
  readonly prompt: PromptRun
  readonly translation: TranslationRun
  readonly drafting: DraftRun
}

/**
 * What the playground hands the Angular builder, through the injector.
 *
 * Through the injector rather than as `input()`s, and that is forced rather than
 * stylistic: `bootstrapApplication` runs change detection before returning, so
 * a template reading an `input.required` that nothing has set yet throws during
 * the bootstrap. Provided values exist from the moment the injector does.
 *
 * `tab` is a signal so the React pane can retune the live application instead of
 * tearing it down — re-bootstrapping on every tab click would throw away the
 * Angular tree's focus and scroll position for nothing.
 */
export interface PlaygroundBuilder {
  readonly session: BuilderSession
  readonly tab: WritableSignal<BuilderTab>
  /** Pushed in by the React pane as the preview changes, so the Angular tree is not rebuilt. */
  readonly preview: WritableSignal<PreviewState | undefined>
  /** The page's blocks, pushed in the same way: one list both builders offer (0135). */
  readonly blocks: WritableSignal<readonly BuilderBlock[]>
  /** Hands a block saved here back to the page, which keeps it for both builders. */
  readonly keep: (block: BuilderBlock) => void
  /** The page's examples, pushed in like the blocks: one list both builders run (0111). */
  readonly scenarios: WritableSignal<readonly Scenario[]>
  /** Where every example starts: the form's sample, pushed in with the list it belongs to. */
  readonly sample: WritableSignal<Readonly<Record<string, unknown>> | undefined>
  /** Hands the shorter list back after a Remove here, for the page to keep for both. */
  readonly keepScenarios: (next: readonly Scenario[]) => void
  /**
   * The page's model: a person carrying each turn (0160). Not a signal: it is the page's
   * for its whole life, and the one the React builder asks too.
   */
  readonly relay: Relay
  /**
   * The page's model runs, for its whole life, as the relay is: a turn asked in either
   * builder is the one both builders' panes draw, and it outlives this application (0163,
   * 0164).
   */
  readonly runs: ModelRuns
  /**
   * What to try with the model on the open demo, or none: the list the React builder draws.
   * Not a signal: it is the demo's, and another demo is another session, which this
   * application is never kept for.
   */
  readonly suggestions: readonly Suggestion[] | undefined
  /** The theme chosen for the form, pushed in like the preview: a translation is previewed in it. */
  readonly theme: WritableSignal<string>
  /** Shows the arrangement, which is the page's tab. */
  readonly onArrange: () => void
}

/** What this builder hands back to the page, which keeps both lists for both builders. */
export type ToThePage = Pick<PlaygroundBuilder, 'keep' | 'keepScenarios'>

/**
 * What the page holds when the builder mounts, drawn on the first render.
 *
 * Given at construction rather than pushed in after the bootstrap: the application renders
 * before `bootstrapApplication` returns, so a list that arrived afterwards was drawn empty
 * first — and the examples' status is a live region, so every switch to Angular could
 * announce "No scenarios." before the page's own.
 */
export interface FromThePage {
  readonly preview: PreviewState | undefined
  readonly blocks: readonly BuilderBlock[]
  readonly scenarios: readonly Scenario[]
  readonly sample: Readonly<Record<string, unknown>> | undefined
  readonly relay: Relay
  readonly runs: ModelRuns
  readonly suggestions: readonly Suggestion[] | undefined
  readonly theme: string
  /** Shows the arrangement, which is the page's tab. */
  readonly onArrange: () => void
}

export const PLAYGROUND_BUILDER = new InjectionToken<PlaygroundBuilder>('playground builder')

/** Make one, for the bootstrap to provide. */
export function playgroundBuilder(session: BuilderSession, tab: BuilderTab, from: FromThePage, back: ToThePage): PlaygroundBuilder {
  return {
    session,
    tab: signal(tab),
    preview: signal(from.preview),
    blocks: signal(from.blocks),
    scenarios: signal(from.scenarios),
    sample: signal(from.sample),
    relay: from.relay,
    runs: from.runs,
    suggestions: from.suggestions,
    theme: signal(from.theme),
    onArrange: from.onArrange,
    ...back,
  }
}

/**
 * The Angular builder, over the session the React builder is already editing.
 *
 * One session, two builders. That is the demonstration, and it is stronger than
 * the renderers' one: `BuilderSession` is framework-neutral and takes more than
 * one subscriber, so an edit made here appears in the React tree, in the JSON,
 * and in the form — without either builder knowing the other exists.
 * Switching between them keeps the document *and* the undo stack, because there
 * is only one of each.
 *
 * `@formancy/builder-angular` was complete, published and mounted by no
 * application; everything about its parity with the React builder was a jsdom
 * result ([0094](../../../docs/decisions/0094-the-second-builder-reaches-parity.md)
 * recorded that debt).
 *
 * Which panels appear mirrors the React pane rather than being this host's own
 * idea: the same tabs, the same panels under each, so a difference on screen is a
 * difference of builder. That was said here while two panels were missing, so it is
 * checked now — `two-builders.test.tsx` compares what each builder draws on every tab.
 */
@Component({
  selector: 'formancy-playground-angular-builder',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormancyBuilder,
    FormancyLayoutPane,
    FormancyLayoutPropertyPanel,
    FormancyLogicPanel,
    FormancyPromptPane,
    FormancyPropertyPanel,
    FormancyRelayPane,
    FormancyRulesOverview,
    FormancyTranslationsPane,
    FormancyScenarioPane,
    PlaygroundSuggestionsList,
  ],
  template: `
    <!-- The turn a person is carrying to a model, above the tabs as in the React pane:
         the same relay, and the chat this deployment names (0160). Nothing while nothing
         waits. -->
    <formancy-relay-pane [session]="host.session" [relay]="host.relay" [chat]="chat" />
    @if (host.tab() === 'arrangement') {
      <formancy-layout-pane
        [session]="host.session"
        layout="web"
        (selected)="arranging.set($event)"
      />
      <!-- The node the layout pane is on, and what can be set on it: a table's columns,
           a section's label, a span. Any path, the root's [] included, is a node. -->
      @if (arranging(); as path) {
        <formancy-layout-property-panel
          [session]="host.session"
          [address]="{ layout: 'web', path }"
        />
      }
    } @else if (host.tab() === 'rules') {
      <formancy-rules-overview
        [session]="host.session"
        [answers]="host.preview()?.answers"
        [capabilities]="host.preview()?.capabilities"
      />
    } @else if (host.tab() === 'translations') {
      <!-- Asking the page's relay for what a language is missing, as the React pane does:
           the turn is drawn above, and the answer reviewed before it lands (0161). The run
           is the page's, so a translation asked in React is drawn here, on its language, and
           one asked here outlives this builder (0164). Opened again when a suggestion asks
           for a language, so it is drawn on that one, as the React pane is keyed; a one-item
           loop is how a template says it. -->
      <formancy-playground-suggestions
        feature="translation"
        [from]="host"
        (tried)="openTranslations()"
      />
      @for (opened of [translationsOpened()]; track opened) {
        <formancy-translations-pane
          [session]="host.session"
          [ask]="host.relay.ask"
          [run]="host.runs.translation"
          [previewTheme]="host.theme()"
        />
      }
    } @else {
      <!-- Describing a change in words, asking the page's relay as the React pane does:
           the person carries the turn, and everything after the paste is real (0109) —
           run against the page's examples before it lands, as the React pane's is (0159).
           The run is the page's, so a turn asked in React is drawn here, and one asked here
           outlives this builder (0163). What to ask is suggested above it, on the starter. -->
      <formancy-playground-suggestions feature="prompt" [from]="host" />
      <formancy-prompt-pane
        [session]="host.session"
        [ask]="host.relay.ask"
        [run]="host.runs.prompt"
        [scenarios]="host.scenarios()"
        [initialValue]="host.sample()"
      />
      <formancy-builder
        [session]="host.session"
        [blocks]="host.blocks()"
        (blockSaved)="host.keep($event)"
        [onArrange]="arranged() ? host.onArrange : undefined"
        (selected)="selected.set($event)"
      />
      <!-- The page's examples, drawn from its list and handed back to it on Remove,
           so one taken away here is gone from the React builder too — and drafted with
           the page's relay, a kept draft going back the same way (0162). The drafting is
           the page's, for this form, so drafts asked for in either builder wait in both
           (0164). -->
      <formancy-scenario-pane
        [session]="host.session"
        [scenarios]="host.scenarios()"
        [initialValue]="host.sample()"
        [removable]="true"
        [ask]="host.relay.ask"
        [drafting]="host.runs.drafting"
        (scenariosChange)="host.keepScenarios($event)"
      />
      <!-- A sentence of intent to draft from, on the starter, below the box it fills. -->
      <formancy-playground-suggestions feature="drafting" [from]="host" />
      @if (selected(); as keyPath) {
        <formancy-property-panel [session]="host.session" [keyPath]="keyPath" />
        <formancy-logic-panel [session]="host.session" [keyPath]="keyPath" />
      }
    }
  `,
})
export class AngularBuilderHost {
  protected readonly host = inject(PLAYGROUND_BUILDER)

  /**
   * The field this builder's tree reports it is on.
   *
   * Kept here rather than pushed back to React: the selection belongs to *this*
   * tree, and the two trees have their own cursors. The document they edit is
   * shared; where somebody happens to be looking is not.
   */
  protected readonly selected = signal<readonly string[] | null>(null)

  /** The layout node this builder's arrangement pane is on; its own cursor, like `selected`. */
  protected readonly arranging = signal<readonly number[] | null>(null)

  /** Where the relay pane sends a person with the request: the page's one named chat. */
  protected readonly chat = RELAY_CHAT

  /**
   * How many times the translations pane has been opened by a suggestion, as the React
   * builder counts it: a pane opens on the language of the translation the page holds, and
   * from then on the language is the visitor's (0164).
   */
  protected readonly translationsOpened = signal(0)

  /** Whether the form has the arrangement the tab shows, as the React pane asks: in one without there is nothing there to lead to. */
  private readonly view = injectBuilderView(signal(this.host.session))
  protected readonly arranged = computed(() => this.view().document.layouts?.some(({ name }) => name === 'web') === true)

  protected openTranslations(): void {
    this.translationsOpened.update((opened) => opened + 1)
  }
}
