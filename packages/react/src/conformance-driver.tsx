import { act, cleanup, render } from '@testing-library/react'
import type { RendererDriver } from '@formancy/conformance'
import { createPageDriver } from '@formancy/renderer-suite'
import { FormancyForm, FormancyProvider } from './index.js'

/** The React renderer, driven by the shared suite: how it draws a form, and how one waits for React. */
export function createReactDriver(): RendererDriver {
  const settle = async (action: () => void): Promise<void> => {
    await act(async () => {
      action()
      // Let wizard promises and effects run before the step asserts.
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  return createPageDriver({
    settle,
    clear: cleanup,
    draw: ({ engine, layout, onSubmit }) =>
      settle(() => {
        render(
          <FormancyProvider engine={engine}>
            <FormancyForm onSubmit={onSubmit} {...(layout === undefined ? {} : { layout })} />
          </FormancyProvider>,
        )
      }),
  })
}
