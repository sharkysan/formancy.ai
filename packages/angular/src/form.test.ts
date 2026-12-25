import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen } from '@testing-library/angular'
import { afterEach, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyForm, injectFieldContext, provideFormancy, provideFormancyRegistry } from './index'

// Testing-library's auto-cleanup hooks into a global afterEach, which vitest
// only provides with globals: true; we keep globals off, so reset explicitly.
afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * A host's own component in place of a field's, by its type or by its path. What a form draws without one is in
 * `packages/renderer-suite/src/behaviours/drawn-fields.ts`.
 */
const schema: FormSchema = {
  specVersion: '1',
  id: 'test',
  title: 'Test',
  model: {
    fields: [
      { key: 'first', type: 'text', label: 'First' },
      { key: 'second', type: 'text', label: 'Second' },
    ],
  },
}

test('the registry resolves per-path over per-type over the defaults', async () => {
  @Component({
    selector: 'formancy-test-by-type',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<p>by-type {{ context.path }}</p>`,
  })
  class ByType {
    protected readonly context = injectFieldContext()
  }

  @Component({
    selector: 'formancy-test-by-path',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<p>by-path {{ context.path }}</p>`,
  })
  class ByPath {
    protected readonly context = injectFieldContext()
  }

  const view = await render(FormancyForm, {
    providers: [
      provideZonelessChangeDetection(),
      provideFormancy(createFormEngine({ schema })),
      provideFormancyRegistry({ byType: { text: ByType }, byPath: { first: ByPath } }),
    ],
  })
  await view.fixture.whenStable()

  expect(screen.getByText('by-path first')).toBeTruthy()
  expect(screen.getByText('by-type second')).toBeTruthy()
})
