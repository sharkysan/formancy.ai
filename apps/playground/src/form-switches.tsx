import { useId } from 'react'
import { VIEWERS } from './demo-capabilities.js'
import type { Viewer, ViewerId } from './demo-capabilities.js'

/**
 * What the switches over the form say. In the form's language, as the Rules tab beside them speaks
 * it (0114): the hint says what the Rules tab will show, and a German explanation under an English
 * switch would be a row half translated. English for a language it has no words in, as the form
 * falls back.
 */
interface SwitchWords {
  readonly arrange: string
  readonly readOnly: string
  readonly viewingAs: string
  readonly viewers: Readonly<Record<ViewerId, string>>
  /** Which panes follow the viewer, and which judge for nobody whoever is chosen (0261, 0265). */
  readonly follows: string
}

const ENGLISH: SwitchWords = {
  arrange: 'Arrange by dragging',
  readOnly: 'Read-only',
  viewingAs: 'Viewing as',
  viewers: { nobody: 'Nobody, with no role', reviewer: 'A reviewer' },
  follows: 'Form, Engine and Rules follow this; scenarios and translation previews still judge with no role.',
}

const WORDS: Readonly<Record<string, SwitchWords>> = {
  en: ENGLISH,
  de: {
    arrange: 'Durch Ziehen anordnen',
    readOnly: 'Nur lesen',
    viewingAs: 'Anzeigen als',
    viewers: { nobody: 'Niemand, ohne Rolle', reviewer: 'Jemand, der prüft' },
    follows: 'Form, Engine und Rules folgen dieser Wahl; Szenarien und Übersetzungsvorschauen urteilen weiter ohne Rolle.',
  },
}

/**
 * How the form is opened, over the form: read-only or to edit (0258), and for whom
 * (0265). The hint is the viewer select's description, so it is heard with the select and not only
 * seen under it.
 */
export function FormSwitches({
  locale,
  arranging,
  onArranging,
  readOnly,
  onReadOnly,
  viewer,
  onViewer,
}: {
  locale: string
  /** Whether its questions are dragged about, which is the Arrangement tab's; undefined where nothing arranges the form. */
  arranging: boolean | undefined
  onArranging: (arranging: boolean) => void
  readOnly: boolean
  onReadOnly: (readOnly: boolean) => void
  viewer: Viewer
  onViewer: (next: Viewer) => void
}) {
  // Marked with the language the words are in, which is English for one it has none in (WCAG 3.1.2).
  const spoken = Object.hasOwn(WORDS, locale) ? locale : 'en'
  const words = WORDS[spoken] ?? ENGLISH
  const hint = useId()
  return (
    <div className="form-switches" lang={spoken}>
      {/* Here too, and not only under a tab of the other pane: somebody who wants a question elsewhere pulls it on the form, and it gave them
          marked text (0319). */}
      {arranging === undefined ? null : (
        <label className="read-only-switch arrange-switch">
          <input type="checkbox" checked={arranging} onChange={(event) => onArranging(event.target.checked)} />
          {words.arrange}
        </label>
      )}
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
    </div>
  )
}
