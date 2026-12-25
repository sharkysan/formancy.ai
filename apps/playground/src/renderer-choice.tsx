import type { ReactElement } from 'react'
import { RENDERERS } from './renderers.js'
import type { Renderer } from './renderers.js'

/** The name of the form on the page, which is the button that is pressed: English as the page is, whatever language the form is in. */
export const nameOf = ({ name }: Renderer): string => `drawn-with-${name}`

/**
 * What draws the form, in the pane's heading as the editor's modes are in theirs. The heading does not scroll, so somebody in the
 * middle of a long form can change it there and compare that very question.
 */
export function RendererChoice({ chosen, onChoose }: { chosen: Renderer; onChoose: (next: Renderer) => void }): ReactElement {
  return (
    <span className="renderer-choice" role="group" aria-label="Drawn with">
      {RENDERERS.map((renderer) => (
        <button
          key={renderer.name}
          id={nameOf(renderer)}
          type="button"
          className="mode"
          aria-pressed={renderer === chosen}
          onClick={() => {
            if (renderer !== chosen) onChoose(renderer)
          }}
        >
          {renderer.name}
        </button>
      ))}
    </span>
  )
}
