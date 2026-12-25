import { afterEach, vi } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { HostServices } from '../host-services.js'
import type { FormToDraw, PageRenderer } from '../page-driver.js'

/** What a form is drawn with, beside the document it is. */
export interface Given extends HostServices {
  readonly initialValue?: Record<string, unknown>
  readonly layout?: string
  readonly onSubmit?: FormToDraw['onSubmit']
}

/** A renderer as a case uses it: a form drawn from a document, and what is done to the page waited for. */
export interface Page {
  readonly draw: (schema: FormSchema, given?: Given) => Promise<FormEngine>
  readonly settle: PageRenderer['settle']
  readonly clear: () => void
}

/** Takes the form and what stood in for the browser away after each case. */
export function pageOf(renderer: PageRenderer): Page {
  const clear = (): void => {
    renderer.clear()
    document.body.innerHTML = ''
  }
  afterEach(() => {
    clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  return {
    clear,
    settle: renderer.settle,
    draw: async (schema, { initialValue, layout, onSubmit = () => undefined, ...services } = {}) => {
      const engine = createFormEngine({
        schema,
        ...(initialValue === undefined ? {} : { initialValue }),
        capabilities: { now: () => 0, today: () => '2026-10-09', random: () => 0.5 },
      })
      await renderer.draw({ engine, layout, onSubmit, ...services })
      await renderer.settle(() => undefined)
      return engine
    },
  }
}

/** Every element a part of the form is drawn as, in the order of the page. */
export const parts = (name: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-formancy-part="${name}"]`)]
