import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyForm, FormancyProvider, useField } from './index.js'

afterEach(cleanup)

/**
 * A host's own component in place of a field's, by its type or by its path. What a form draws without one is in
 * `packages/renderer-suite/src/behaviours/drawn-fields.ts`.
 */
const schema: FormSchema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact',
  model: {
    fields: [
      { key: 'email', type: 'text' },
      { key: 'message', type: 'textarea' },
    ],
  },
}

const labels = { email: 'Email', message: 'Message' }

describe('the registry', () => {
  test('a per-type entry replaces the default renderer for that type', () => {
    function ShoutyText({ path }: { path: string }) {
      const field = useField(path)
      return <input aria-label={`SHOUTY ${path}`} {...field.controlProps} />
    }
    render(
      <FormancyProvider engine={createFormEngine({ schema })}>
        <FormancyForm labels={labels} registry={{ byType: { text: ShoutyText } }} />
      </FormancyProvider>,
    )

    expect(screen.getByLabelText('SHOUTY email')).toBeTruthy()
    // Non-text fields keep the default renderer.
    expect(screen.getByLabelText('Message')).toBeTruthy()
  })

  test('a per-path entry wins over a per-type entry', () => {
    function A({ path }: { path: string }) {
      const field = useField(path)
      return <input aria-label={`A ${path}`} {...field.controlProps} />
    }
    function B({ path }: { path: string }) {
      const field = useField(path)
      return <input aria-label={`B ${path}`} {...field.controlProps} />
    }
    render(
      <FormancyProvider engine={createFormEngine({ schema })}>
        <FormancyForm labels={labels} registry={{ byType: { text: A }, byPath: { email: B } }} />
      </FormancyProvider>,
    )

    expect(screen.getByLabelText('B email')).toBeTruthy()
    expect(screen.queryByLabelText('A email')).toBeNull()
  })
})
