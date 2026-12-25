import { act, cleanup, render } from '@testing-library/react'
import type { RendererDriver } from '@formancy/conformance'
import { createPageDriver } from '@formancy/renderer-suite'
import type { PageRenderer } from '@formancy/renderer-suite'
import { FormancyForm, FormancyProvider, RichTextEditorProvider, ScannerProvider, UploaderProvider } from './index.js'

/** The React renderer as the shared tests drive it: how it draws a form, and how one waits for React. */
export function reactRenderer(): PageRenderer {
  const settle = async (action: () => void): Promise<void> => {
    await act(async () => {
      action()
      // Let wizard promises and effects run before the step asserts.
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  return {
    settle,
    clear: cleanup,
    draw: ({ engine, layout, onSubmit, uploader, scanner, richTextEditor }) =>
      settle(() => {
        let page = (
          <FormancyProvider engine={engine}>
            <FormancyForm onSubmit={onSubmit} {...(layout === undefined ? {} : { layout })} />
          </FormancyProvider>
        )
        // Round the form only where the host supplies the service, as a host has it: with an empty provider always there,
        // nothing would show that a control asks for one that most forms are drawn without.
        if (richTextEditor !== undefined) page = <RichTextEditorProvider value={richTextEditor}>{page}</RichTextEditorProvider>
        if (scanner !== undefined) page = <ScannerProvider value={scanner}>{page}</ScannerProvider>
        if (uploader !== undefined) page = <UploaderProvider value={uploader}>{page}</UploaderProvider>
        render(page)
      }),
  }
}

export const createReactDriver = (): RendererDriver => createPageDriver(reactRenderer())
