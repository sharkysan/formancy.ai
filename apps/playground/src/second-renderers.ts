import type { FormEngine } from '@formancy/core'
import type { SubmitOutcome } from '@formancy/react'
import { mountAngularPreview } from './angular-bootstrap.js'

/** What puts a renderer's form into an element, over an engine, and how it is taken away again. */
type Mount = (host: HTMLElement, engine: FormEngine, onSubmit: (outcome: SubmitOutcome) => void) => Promise<() => void>

export interface SecondRenderer {
  readonly name: 'Angular' | 'Vue'
  readonly mount: Mount
}

/** The renderers the form beside React's can be drawn with. Vue comes when it is asked for: Angular is there from the start, and most visitors look at one. */
export const SECOND_RENDERERS: readonly [SecondRenderer, ...SecondRenderer[]] = [
  { name: 'Angular', mount: mountAngularPreview },
  { name: 'Vue', mount: async (host, engine, onSubmit) => (await import('./vue-preview.js')).mountVuePreview(host, engine, onSubmit) },
]

/** `?with=vue` opens the page on the form Vue draws, which is how the documentation shows it. Nothing for an address that asks for none. */
export function askedFor(search: string): SecondRenderer | undefined {
  const asked = new URLSearchParams(search).get('with')
  return SECOND_RENDERERS.find(({ name }) => name.toLowerCase() === asked)
}
