import type { Scenario } from '@formancy/core/authoring'
import type { BuilderTab } from './angular-builder-host.js'
import { useMemo } from 'react'
import Editor from '@monaco-editor/react'
import type { BuilderBlock, BuilderSession, Relay } from '@formancy/builder-core'
import type { ModelRuns } from './angular-builder-host.js'
import { FoldPane } from './panes.js'
import { BuilderBody } from './builder-pane.js'
import type { FormPreview } from './form-previews.js'
import { ThemePane } from './theme-pane.js'
import type { Suggestion } from './suggestions.js'

/**
 * What the theme needs of Monaco. `@monaco-editor/react`'s own `Monaco` is `typeof` a module its
 * types do not resolve from here, so it reads as `any` and every call on it goes unchecked.
 */
type ThemeHost = { editor: { defineTheme: (name: string, theme: object) => void } }

/**
 * The editor pane: three ways to change the document in front of you.
 *
 * Its own file for the seam `app.tsx` has used five times -- one pane per file --
 * and because a third mode pushed that file past its ceiling again. The budget
 * was pointing at something real both times: the pane owns a mode, three bodies
 * and a Monaco palette, none of which the page around it reads.
 *
 * **Build, Schema and Theme, and all three stay mounted.** `hidden` rather than
 * conditional, for the reason folding a pane is: Monaco holds a scroll position
 * and an undo stack, the builder holds a selection, and the theme editor holds
 * the overrides somebody is in the middle of. A switch that threw those away is
 * a switch nobody uses twice.
 */
export type EditorMode = 'build' | 'schema' | 'theme'

export function EditorPane({
  mode,
  onMode,
  folded,
  onFold,
  source,
  onSource,
  session,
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
  themeHost,
  density,
  overrides,
  onThemeChange,
}: {
  mode: EditorMode
  onMode: (mode: EditorMode) => void
  folded: boolean
  onFold: () => void
  source: string
  onSource: (source: string) => void
  session: BuilderSession | null
  tab: BuilderTab
  onTab: (tab: BuilderTab) => void
  /** The page's blocks, which both builders offer, and where a saved one goes. */
  blocks: readonly BuilderBlock[]
  onSaveBlock: (block: BuilderBlock) => void
  /** The page's examples, which both builders run, and where a shorter list goes. */
  scenarios: readonly Scenario[]
  /** Where every example starts: the form's fictional sample, if it has examples. */
  sample: Readonly<Record<string, unknown>> | undefined
  onScenarios: (next: readonly Scenario[]) => void
  /** The form pane's engine, whose answers the rules tab explains, for the viewer it was built for. */
  preview: FormPreview | undefined
  /** The page's model: a person carrying each turn, for both builders' prompt panes. */
  relay: Relay
  /** The model runs, held by the page so they outlive the Build view (0163, 0164). */
  runs: ModelRuns
  /** What to try with the model on the open demo, or none. */
  suggestions: readonly Suggestion[] | undefined
  theme: string
  themeHost: HTMLElement | null
  density: string | undefined
  overrides: Readonly<Record<string, string>>
  onThemeChange: (overrides: Record<string, string>) => void
}) {
  /*
   * Monaco's options object identity decides whether it reconfigures, and a
   * fresh literal per render makes it do so on every keystroke.
   *
   * This was memoised and then **not used**: the extraction left an inline
   * literal on the editor and nothing read this, so the memo was dead and the
   * reconfiguration was happening anyway. Found by reading the coverage report
   * rather than by any test — an unused local is not a failure, which is exactly
   * why it survived a green suite.
   */
  const options = useMemo(
    () => ({
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fontSize: 13,
      fontFamily: "'IBM Plex Mono', ui-monospace, Consolas, monospace",
      tabSize: 2,
    }),
    [],
  )

  return (
    <section className="pane editor" id="pane-editor" aria-label="Editor" data-folded={folded ? 'true' : undefined}>
      <h2>
        <FoldPane pane="Editor" folded={folded} onToggle={() => onFold()} />
        {(['build', 'schema', 'theme'] as const).map((candidate) => (
          <button key={candidate} className="mode" aria-pressed={mode === candidate} onClick={() => onMode(candidate)}>
            {candidate === 'build' ? 'Build' : candidate === 'schema' ? 'Schema' : 'Theme'}
          </button>
        ))}
      </h2>
      <div className="body" hidden={mode !== 'build'}>
        {mode !== 'build' ? null : session === null ? (
          <p className="empty" style={{ padding: '1rem' }}>
            This schema cannot be opened in the builder yet. Fix it under Schema and come back.
          </p>
        ) : (
          <BuilderBody
            session={session}
            onChange={onSource}
            tab={tab}
            onTab={onTab}
            blocks={blocks}
            onSaveBlock={onSaveBlock}
            scenarios={scenarios}
            sample={sample}
            onScenarios={onScenarios}
            preview={preview}
            relay={relay}
            runs={runs}
            suggestions={suggestions}
          />
        )}
      </div>
      <div className="body theme" hidden={mode !== 'theme'}>
        {mode !== 'theme' ? null : (
          <ThemePane theme={theme} host={themeHost} density={density} overrides={overrides} onChange={(next) => onThemeChange(next)} />
        )}
      </div>
      <div className="body schema" hidden={mode !== 'schema'}>
        <Editor
          language="json"
          value={source}
          onChange={(next) => onSource(next ?? '')}
          beforeMount={defineNightTheme}
          theme="formancy-night"
          options={options}
        />
      </div>
    </section>
  )
}

/**
 * The JSON editor, in the page's colours.
 *
 * Monaco draws its own surface, so a dark workbench around the stock light
 * editor reads as two products glued together. Keys, strings and literals
 * take the same three colours the landing page gives them.
 */
export function defineNightTheme(monaco: ThemeHost): void {
  monaco.editor.defineTheme('formancy-night', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'string.key.json', foreground: 'c3b9ff' },
      { token: 'string.value.json', foreground: '9ee8c9' },
      { token: 'number', foreground: 'ff9ecf' },
      { token: 'keyword.json', foreground: 'ff9ecf' },
    ],
    colors: {
      'editor.background': '#0b0f18',
      'editor.lineHighlightBackground': '#141a29',
      // 4.86:1 on the background, from 1.97:1: readable (1.4.3), and still below the line
      // the cursor is on and every colour code is drawn in, which `editor-pane.test.tsx` holds.
      'editorLineNumber.foreground': '#76809a',
      'editorLineNumber.activeForeground': '#95a0b4',
      'editorIndentGuide.background1': '#1b2233',
      'editor.selectionBackground': '#3b3470',
      'editorCursor.foreground': '#3fe0d5',
    },
  })
}
