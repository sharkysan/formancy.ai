import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider, RichTextEditorProvider } from './index.js'
import type { RichTextEditorFactory, RichTextEditorMount } from './index.js'

afterEach(cleanup)

/**
 * React's alone: a host may hand the provider another function while the form is on the page, and one written in a component's
 * body is another with every render. The other renderers are given theirs once.
 */
test('another editor in place of the first opens with the answer as it is, not as it was at the start', () => {
  // It opened with the text the form had come with, and the next key in it wrote that over everything typed since.
  const engine = createFormEngine({
    schema: { specVersion: '2', id: 'notes', title: 'Notes', model: { fields: [{ key: 'notes', type: 'richtext', label: 'Notes' }] } },
    initialValue: { notes: 'as it came' },
  })
  const mounts: RichTextEditorMount[] = []
  const factory = (): RichTextEditorFactory => (mount) => {
    let held = mount.value
    mounts.push({ ...mount, onChange: (value) => mount.onChange((held = value)) })
    return { value: () => held, setValue: (value) => (held = value), run: () => undefined, isActive: () => false, destroy: () => undefined }
  }
  const form = (make: RichTextEditorFactory) => (
    <RichTextEditorProvider value={make}>
      <FormancyProvider engine={engine}>
        <FormancyForm />
      </FormancyProvider>
    </RichTextEditorProvider>
  )

  const { rerender } = render(form(factory()))
  act(() => mounts[0]!.onChange('typed since'))
  rerender(form(factory()))

  expect(mounts.map(({ value }) => value)).toEqual(['as it came', 'typed since'])
  expect(engine.value()).toEqual({ notes: 'typed since' })
})
