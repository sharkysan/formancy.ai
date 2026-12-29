import { act, cleanup, render } from '@testing-library/react'
import type { RendererDriver } from '@formancy/conformance'
import { createPageDriver, nextTask } from '@formancy/renderer-suite'
import type { PageRenderer } from '@formancy/renderer-suite'
import { focusControl } from './focus-control.js'
import {
  ErrorSummary,
  FormancyForm,
  FormancyProvider,
  ResumeNotice,
  OptionsSourcesProvider,
  RichTextEditorProvider,
  ScannerProvider,
  UploaderProvider,
} from './index.js'

/** The React renderer as the shared tests drive it: how it draws a form, and how one waits for React. */
export function reactRenderer(): PageRenderer {
  const settle = async (action: () => unknown): Promise<void> => {
    await act(async () => {
      await action()
      // Let wizard promises and effects run before the step asserts.
      await nextTask()
    })
  }
  return {
    settle,
    clear: cleanup,
    focusControl,
    draw: ({
      engine,
      onSubmit,
      layout,
      labels,
      submitLabel,
      review,
      hideSubmit,
      summary,
      uploader,
      scanner,
      richTextEditor,
      optionsSources,
      numberSeparators,
      words,
      notice,
      inForm,
    }) =>
      settle(() => {
        let page = (
          <FormancyProvider engine={engine} {...(numberSeparators === undefined ? {} : { numberSeparators })} {...(words === undefined ? {} : { words })}>
            <ResumeNotice migration={notice} {...(labels === undefined ? {} : { labels })} />
            {summary === true ? <ErrorSummary {...(labels === undefined ? {} : { labels })} /> : null}
            <FormancyForm
              onSubmit={onSubmit}
              {...(layout === undefined ? {} : { layout })}
              {...(labels === undefined ? {} : { labels })}
              {...(submitLabel === undefined ? {} : { submitLabel })}
              {...(review === undefined ? {} : { review })}
              {...(hideSubmit === undefined ? {} : { hideSubmit })}
            />
          </FormancyProvider>
        )
        // Round the form only where the host supplies the service, as a host has it: with an empty provider always there,
        // nothing would show that a control asks for one that most forms are drawn without.
        if (optionsSources !== undefined) page = <OptionsSourcesProvider value={optionsSources}>{page}</OptionsSourcesProvider>
        if (richTextEditor !== undefined) page = <RichTextEditorProvider value={richTextEditor}>{page}</RichTextEditorProvider>
        if (scanner !== undefined) page = <ScannerProvider value={scanner}>{page}</ScannerProvider>
        if (uploader !== undefined) page = <UploaderProvider value={uploader}>{page}</UploaderProvider>
        render(inForm === true ? <form>{page}</form> : page)
      }),
  }
}

export const createReactDriver = (): RendererDriver => createPageDriver(reactRenderer())
