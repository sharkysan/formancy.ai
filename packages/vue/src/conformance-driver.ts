import { createApp, h, nextTick } from 'vue'
import type { App } from 'vue'
import type { RendererDriver } from '@formancy/conformance'
import { createPageDriver, nextTask } from '@formancy/renderer-suite'
import type { PageRenderer } from '@formancy/renderer-suite'
import { focusControl } from './focus-control.js'
import { ErrorSummary, FormancyForm, FormancyProvider, ResumeNotice, optionsSourcesKey, richTextEditorKey, scannerKey, uploaderKey } from './index.js'

/** The Vue renderer as the shared tests drive it: how it draws a form, and how one waits for Vue. */
export function vueRenderer(): PageRenderer {
  let app: App | undefined
  return {
    settle: async (action) => {
      await action()
      // Let wizard promises run, and what they change be drawn, before the step asserts.
      await nextTask()
      await nextTick()
    },
    focusControl,
    clear: () => {
      app?.unmount()
      app = undefined
    },
    draw: ({
      engine,
      onSubmit,
      layout,
      labels,
      submitLabel,
      review = false,
      hideSubmit = false,
      summary,
      uploader,
      scanner,
      richTextEditor,
      optionsSources,
      numberSeparators,
      words,
      notice,
      inForm,
    }) => {
      const page = () =>
        h(FormancyProvider, { engine, numberSeparators, words }, () => [
          h(ResumeNotice, { migration: notice, labels }),
          summary === true ? h(ErrorSummary, { labels }) : undefined,
          h(FormancyForm, { onSubmit, layout, labels, submitLabel, review, hideSubmit }),
        ])
      app = createApp({ render: () => (inForm === true ? h('form', [page()]) : page()) })
      // A warning of Vue's is a fault of the renderer's: a prop nobody declared, a key used twice.
      app.config.warnHandler = (message) => {
        throw new Error(`Vue warns: ${message}`)
      }
      if (optionsSources !== undefined) app.provide(optionsSourcesKey, optionsSources)
      if (uploader !== undefined) app.provide(uploaderKey, uploader)
      if (scanner !== undefined) app.provide(scannerKey, scanner)
      if (richTextEditor !== undefined) app.provide(richTextEditorKey, richTextEditor)
      app.mount(document.body.appendChild(document.createElement('div')))
    },
  }
}

export const createVueDriver = (): RendererDriver => createPageDriver(vueRenderer())
