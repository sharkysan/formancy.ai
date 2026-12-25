import type { FormEngine } from '@formancy/core'
import type { SubmitOutcome } from '@formancy/react'

/** What puts a renderer's form into an element, over an engine, and how it is taken away again. */
type Mount = (host: HTMLElement, engine: FormEngine, onSubmit: (outcome: SubmitOutcome) => void) => Promise<() => void>

export interface Renderer {
  readonly name: 'React' | 'Angular' | 'Vue'
  /** None for React, which this page is written in: its form is a part of the page, as it is for whoever uses it. */
  readonly mount?: Mount
}

/** What the form can be drawn with, React first. The other two come when they are asked for: most visitors look at one. */
export const RENDERERS: readonly [Renderer, ...Renderer[]] = [
  { name: 'React' },
  { name: 'Angular', mount: async (...form) => (await import('./angular-bootstrap.js')).mountAngularPreview(...form) },
  { name: 'Vue', mount: async (...form) => (await import('./vue-preview.js')).mountVuePreview(...form) },
]

/** `?with=vue` opens the page on the form Vue draws, which is how the documentation shows it. An address that asks for none is React's. */
export function askedFor(search: string): Renderer {
  const asked = new URLSearchParams(search).get('with')
  return RENDERERS.find(({ name }) => name.toLowerCase() === asked) ?? RENDERERS[0]
}
