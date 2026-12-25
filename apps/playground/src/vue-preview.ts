import { createApp, defineComponent, h } from 'vue'
import type { App } from 'vue'
import type { FormEngine } from '@formancy/core'
import { createRichTextEditor } from '@formancy/tiptap'
import {
  ErrorSummary,
  FormancyForm,
  FormancyProvider,
  optionsSourcesKey,
  richTextEditorKey,
  scannerKey,
  uploaderKey,
  useField,
  useFormEngine,
} from '@formancy/vue'
import type { SubmitOutcome } from '@formancy/vue'
import { besideWords } from './demo-beside-words.js'
import { DEMO_OPTIONS_SOURCES, DEMO_SCANNER, PICKUP_POINTS } from './demo-capabilities.js'
import { CLEAR_GLYPH, OPEN_GLYPH } from './demo-glyphs.js'
import { playgroundUploader } from './demo-uploader.js'

/**
 * The Vue renderer, over the same engine as the others and with the same host: the same services, the same content under the
 * pickup point and beside it and the country, by the same words.
 *
 * Its three small components are written as functions and not as `.vue` files, which this app does not compile: two frameworks'
 * plugins read its sources already, and each claims files the other must not touch. What a Vue application writes is on the
 * documentation's page.
 */
const pointOf = (value: unknown) => PICKUP_POINTS.find((point) => point.value === value)

const glyph = (path: string) => h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' }, h('path', { d: path }))

/* eslint-disable react-hooks/rules-of-hooks -- `useField` and the others here are Vue's composables, called in `setup`, which is where Vue has them called */

/** Under the pickup point, the point the answer holds (0233). It takes the keyboard from the Open beside the field, and not from Tab. */
const ChosenPoint = defineComponent({
  props: { path: { type: String, required: true } },
  setup(props) {
    const { field } = useField(() => props.path)
    return () => {
      const point = pointOf(field.value.value)
      return point === undefined ? null : h('span', { class: 'chosen-point', tabindex: -1 }, [`${point.label} · `, h('code', point.value)])
    }
  },
})

/** Beside the pickup point: brings the keyboard to the point drawn under it, and is there and unavailable while none is chosen (0237). */
const OpenPoint = defineComponent({
  props: { path: { type: String, required: true } },
  setup(props) {
    const { field } = useField(() => props.path)
    const words = besideWords(useFormEngine().locale())
    const open = (event: MouseEvent): void => {
      if (pointOf(field.value.value) === undefined || !(event.currentTarget instanceof HTMLElement)) return
      event.currentTarget.closest('[data-formancy-part="field"]')?.querySelector<HTMLElement>('.chosen-point')?.focus()
    }
    return () => {
      const point = pointOf(field.value.value)
      const name = words.open(point?.label)
      return h(
        'button',
        { type: 'button', 'aria-label': name, title: name, 'aria-disabled': point === undefined ? 'true' : undefined, onClick: open },
        glyph(OPEN_GLYPH),
      )
    }
  },
})

/** Beside the country: takes the answer away. Unavailable while there is none, and while a rule disables the country (0237). */
const ClearCountry = defineComponent({
  props: { path: { type: String, required: true } },
  setup(props) {
    const { field, setValue } = useField(() => props.path)
    const { clear: name } = besideWords(useFormEngine().locale())
    const unavailable = (): boolean => {
      const { value, disabled } = field.value
      return value === null || value === undefined || value === '' || disabled
    }
    const clear = (): void => {
      if (!unavailable()) setValue(null)
    }
    return () =>
      h('button', { type: 'button', 'aria-label': name, title: name, 'aria-disabled': unavailable() ? 'true' : undefined, onClick: clear }, glyph(CLEAR_GLYPH))
  },
})

/* eslint-enable react-hooks/rules-of-hooks -- what follows is no component of Vue's */

/** Put the Vue renderer in `host`, over `engine`, and return how to remove it. */
export function mountVuePreview(host: HTMLElement, engine: FormEngine, onSubmit: (outcome: SubmitOutcome) => void): () => void {
  const app: App = createApp({
    render: () =>
      h(FormancyProvider, { engine }, () => [
        h(ErrorSummary),
        h(
          FormancyForm,
          { layout: 'web', review: true, onSubmit },
          {
            'field-addition': ({ path }: { path: string }) => (path === 'deliveryPoint' ? h(ChosenPoint, { path }) : []),
            'field-beside': ({ path }: { path: string }) =>
              path === 'deliveryPoint' ? h(OpenPoint, { path }) : path === 'country' ? h(ClearCountry, { path }) : [],
          },
        ),
      ]),
  })
  app.provide(optionsSourcesKey, DEMO_OPTIONS_SOURCES)
  app.provide(scannerKey, DEMO_SCANNER)
  app.provide(uploaderKey, playgroundUploader)
  app.provide(richTextEditorKey, createRichTextEditor)

  // A place of its own, as the Angular application has: Vue empties what it is mounted into, which is React's here.
  const root = document.createElement('div')
  host.append(root)
  try {
    app.mount(root)
  } catch (error) {
    root.remove()
    throw error
  }
  return () => {
    app.unmount()
    root.remove()
  }
}
