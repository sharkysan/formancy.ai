import { useMemo } from 'react'
import Editor from '@monaco-editor/react'
import { ErrorSummary } from '@formancy/react'
import { FormSheet, formOf } from './form-sheet.js'

/** The form's document as it is written, for whoever wants it, with the form it makes beside it. */
export function JsonPane({ source, onChange }: { source: string; onChange: (next: string) => void }) {
  const preview = useMemo(() => formOf(source), [source])

  return (
    <div className="wb-split">
      <div className="wb-split-source">
        <Editor
          language="json"
          value={source}
          onChange={(next) => onChange(next ?? '')}
          beforeMount={defineEditorTheme}
          onMount={(editor: EditorHost) => {
            // Its own greens and yellows for brackets are drawn for its own ground, and cannot be read on this.
            // On the model, which is made before the editor's options are read.
            editor.getModel()?.updateOptions({ bracketColorizationOptions: { enabled: false, independentColorPoolPerBracketType: false } })
          }}
          theme="formancy"
          options={{
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontSize: 13,
            fontFamily: "'IBM Plex Mono', ui-monospace, Consolas, monospace",
          }}
        />
      </div>
      <div className="wb-split-preview">
        {'problems' in preview ? (
          <ul className="wb-problems">
            {preview.problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        ) : (
          <FormSheet engine={preview.engine} key={source}>
            <ErrorSummary />
          </FormSheet>
        )}
      </div>
    </div>
  )
}

/**
 * What the theme needs of Monaco. `@monaco-editor/react`'s own `Monaco` is `typeof` a module its
 * types do not resolve from here, so it reads as `any` and every call on it goes unchecked.
 */
type EditorHost = { getModel: () => { updateOptions: (options: object) => void } | null }
type ThemeHost = { editor: { defineTheme: (name: string, theme: object) => void } }

/**
 * The JSON editor, in the admin's colours: Monaco draws its own surface, and a stock one inside
 * the admin reads as two products. It takes values and no variables, so these are the room's by hand.
 */
function defineEditorTheme(monaco: ThemeHost): void {
  monaco.editor.defineTheme('formancy', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'string.key.json', foreground: '5a43d6' },
      { token: 'string.value.json', foreground: '0b6470' },
      { token: 'number', foreground: '8a4b00' },
      { token: 'keyword.json', foreground: '8a4b00' },
      { token: 'delimiter', foreground: '1c1929' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.lineHighlightBackground': '#f7f6fb',
      'editorLineNumber.foreground': '#5f5b72',
      'editorLineNumber.activeForeground': '#1c1929',
      'editor.selectionBackground': '#d9d2fa',
      'editorCursor.foreground': '#5a43d6',
    },
  })
}
