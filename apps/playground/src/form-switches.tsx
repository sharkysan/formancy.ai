import { useId } from 'react'
import { VIEWERS } from './demo-capabilities.js'
import type { Viewer, ViewerId } from './demo-capabilities.js'
import { RendererChoice } from './renderer-choice.js'
import type { SecondRenderer } from './second-renderers.js'

/**
 * What the switches over the form say. In the form's language, as the Rules tab beside them speaks
 * it (0114): the hint says what the Rules tab will show, and a German explanation under an English
 * switch would be a row half translated. English for a language it has no words in, as the form
 * falls back.
 */
interface SwitchWords {
  readonly readOnly: string
  /** Over the choice of what draws the form beside React's. */
  readonly second: string
  readonly viewingAs: string
  readonly viewers: Readonly<Record<ViewerId, string>>
  /** Which panes follow the viewer, and which judge for nobody whoever is chosen (0261, 0265). */
  readonly follows: string
}

const ENGLISH: SwitchWords = {
  readOnly: 'Read-only',
  second: 'Second form, drawn with',
  viewingAs: 'Viewing as',
  viewers: { nobody: 'Nobody, with no role', reviewer: 'A reviewer' },
  follows: 'Form, Engine and Rules follow this; scenarios and translation previews still judge with no role.',
}

const WORDS: Readonly<Record<string, SwitchWords>> = {
  en: ENGLISH,
  de: {
    readOnly: 'Nur lesen',
    second: 'Zweites Formular, gezeichnet mit',
    viewingAs: 'Anzeigen als',
    viewers: { nobody: 'Niemand, ohne Rolle', reviewer: 'Jemand, der prüft' },
    follows: 'Form, Engine und Rules folgen dieser Wahl; Szenarien und Übersetzungsvorschauen urteilen weiter ohne Rolle.',
  },
}

/**
 * How the previews are opened, over the form they open: read-only or to edit (0258), and for whom
 * (0265). The hint is the viewer select's description, so it is heard with the select and not only
 * seen under it.
 */
export function FormSwitches({
  locale,
  readOnly,
  onReadOnly,
  viewer,
  onViewer,
  second,
  onSecond,
}: {
  locale: string
  readOnly: boolean
  onReadOnly: (readOnly: boolean) => void
  viewer: Viewer
  onViewer: (next: Viewer) => void
  second: SecondRenderer
  /** Somebody asks for the second form, by this renderer: it is drawn so, and brought to them. */
  onSecond: (next: SecondRenderer) => void
}) {
  // Marked with the language the words are in, which is English for one it has none in (WCAG 3.1.2).
  const spoken = Object.hasOwn(WORDS, locale) ? locale : 'en'
  const words = WORDS[spoken] ?? ENGLISH
  const hint = useId()
  return (
    <div className="form-switches" lang={spoken}>
      <label className="read-only-switch">
        <input type="checkbox" checked={readOnly} onChange={(event) => onReadOnly(event.target.checked)} />
        {words.readOnly}
      </label>
      <label className="viewer-switch">
        {words.viewingAs}
        <select value={viewer.id} aria-describedby={hint} onChange={(event) => onViewer(VIEWERS.find(({ id }) => id === event.target.value) ?? VIEWERS[0])}>
          {VIEWERS.map(({ id }) => (
            <option key={id} value={id}>
              {words.viewers[id]}
            </option>
          ))}
        </select>
      </label>
      <p id={hint} className="viewer-hint">
        {words.follows}
      </p>
      <RendererChoice label={words.second} chosen={second} onChoose={onSecond} />
    </div>
  )
}
