import { fireEvent } from '@testing-library/dom'
import { afterEach, vi } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { HostServices } from '../host-services.js'
import type { FormProps, FormToDraw, PageRenderer } from '../page-driver.js'

/** For an engine a case makes itself: the same moment and the same chance each time. */
export const CLOCK = { now: () => 0, today: () => '2026-10-09', random: () => 0.5 }

/** What a form is drawn with, beside its engine. */
export interface Shown extends HostServices, FormProps {
  readonly layout?: string
  readonly summary?: boolean
  readonly inForm?: boolean
  readonly notice?: NonNullable<FormToDraw['notice']>
  readonly onSubmit?: FormToDraw['onSubmit']
}

/** And beside the document it is. */
export interface Given extends Shown {
  readonly initialValue?: Record<string, unknown>
}

/** A renderer as a case uses it: a form drawn from a document, and what is done to the page waited for. */
export interface Page {
  readonly draw: (schema: FormSchema, given?: Given) => Promise<FormEngine>
  /** The same for an engine the case has made. */
  readonly show: (engine: FormEngine, shown?: Shown) => Promise<void>
  readonly settle: PageRenderer['settle']
  readonly clear: () => void
  /** Something else in a box, or another entry of a list, told as a browser tells it. */
  readonly enter: (control: Element, value: string) => Promise<void>
  /** Into a control, which is two events. */
  readonly arrive: (control: Element) => Promise<void>
  /** Out of a control, which is two as well. */
  readonly leave: (control: Element) => Promise<void>
}

/** Takes the form and what stood in for the browser away after each case. */
export function pageOf(renderer: PageRenderer): Page {
  const clear = (): void => {
    renderer.clear()
    document.body.innerHTML = ''
  }
  afterEach(() => {
    vi.useRealTimers()
    clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const show = async (engine: FormEngine, { layout, onSubmit = () => undefined, ...rest }: Shown = {}): Promise<void> => {
    await renderer.draw({ engine, layout, onSubmit, ...rest })
    await renderer.settle(() => undefined)
  }
  return {
    clear,
    settle: renderer.settle,
    enter: (control, value) =>
      renderer.settle(() => {
        fireEvent.input(control, { target: { value } })
        fireEvent.change(control)
      }),
    arrive: (control) =>
      renderer.settle(() => {
        fireEvent.focus(control)
        fireEvent.focusIn(control)
      }),
    leave: (control) =>
      renderer.settle(() => {
        fireEvent.blur(control)
        fireEvent.focusOut(control)
      }),
    show,
    draw: async (schema, { initialValue, ...shown } = {}) => {
      const engine = createFormEngine({
        schema,
        ...(initialValue === undefined ? {} : { initialValue }),
        capabilities: CLOCK,
      })
      await show(engine, shown)
      return engine
    },
  }
}

/**
 * A box's text as a browser writes it: through the setter every input has, and past the one a framework may have put on this
 * one to know what it wrote itself.
 */
export function write(box: HTMLInputElement, text: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, text)
}

/** Keys as a browser presses them, one straight after the other: the text at the caret changes, the caret moves on, and an event says how. */
export function keys(box: HTMLInputElement, text: string): void {
  for (const key of text) {
    const at = box.selectionStart ?? box.value.length
    write(box, box.value.slice(0, at) + key + box.value.slice(at))
    box.setSelectionRange(at + 1, at + 1)
    box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: key }))
  }
}

/** The key that takes the character before the caret away. */
export function backspace(box: HTMLInputElement): void {
  const at = box.selectionStart ?? box.value.length
  write(box, box.value.slice(0, at - 1) + box.value.slice(at))
  box.setSelectionRange(at - 1, at - 1)
  box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }))
}

/** Every element a part of the form is drawn as, in the order of the page. */
export const parts = (name: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-formancy-part="${name}"]`)]

/** What an element says, without the space a template leaves at its ends, which a block of the page does not show. */
export const said = (element: Element | null | undefined): string => (element?.textContent ?? '').trim()

/** By the machine's own clock, for what a form does after a pause: some frameworks wait on a timer themselves and stand still under one of the case's. */
export const passing = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
