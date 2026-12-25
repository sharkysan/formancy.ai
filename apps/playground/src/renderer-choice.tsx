import type { ReactElement } from 'react'
import { SECOND_RENDERERS } from './second-renderers.js'
import type { SecondRenderer } from './second-renderers.js'

/**
 * Which renderer draws the second form: over both forms, where somebody finds it, and at the form itself.
 *
 * Under React's form alone it stood four thousand pixels down the page on any screen the two do not fit on side by side, and nobody
 * who came to see Vue saw that word.
 */
export function RendererChoice({ label, chosen, onChoose }: { label: string; chosen: SecondRenderer; onChoose: (next: SecondRenderer) => void }): ReactElement {
  return (
    <span className="renderer-choice" role="group" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      {SECOND_RENDERERS.map((renderer) => (
        <button key={renderer.name} type="button" className="mode" aria-pressed={renderer === chosen} onClick={() => onChoose(renderer)}>
          {renderer.name}
        </button>
      ))}
    </span>
  )
}
