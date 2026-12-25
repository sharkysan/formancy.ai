import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection, viewChild } from '@angular/core'
import type { TemplateRef } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen } from '@testing-library/angular'
import { afterEach, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, provideFormancy } from './index'
import type { FormancyFieldAddition, FormancyFieldAdditionContext } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * A form opened read-only (0258), where the case is Angular's own: a host's content handed over as a template. What it is in
 * any renderer is in `packages/renderer-suite/src/behaviours/read-only.ts`.
 */
const order: FormSchema = {
  specVersion: '2',
  id: 'order',
  title: 'An order',
  model: { fields: [{ key: 'customer', type: 'text', label: 'Customer' }] },
}

/** A host drawing a link under the customer, as the documentation's example does. */
@Component({
  imports: [FormancyForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <formancy-form [fieldAddition]="addition" />
    <ng-template #open><a href="/customers/ada">Open the customer</a></ng-template>
  `,
})
class WithAddition {
  private readonly open = viewChild<TemplateRef<FormancyFieldAdditionContext>>('open')
  protected readonly addition: FormancyFieldAddition = (path) => (path === 'customer' ? this.open() : undefined)
}

// A host's content under a field is drawn read-only too — a link to the record a lookup points
// to is a view — which is why the documentation tells a control in it to read the binding's
// `readOnly` before it changes an answer. A renderer that dropped it would take the link away.
test('a form opened read-only draws the host’s content under a field', async () => {
  const engine = createFormEngine({ schema: order, initialValue: { customer: 'Ada' }, readOnly: true })
  const rendered = await render(WithAddition, { providers: [provideZonelessChangeDetection(), provideFormancy(engine)] })
  await rendered.fixture.whenStable()

  expect(screen.getByRole('link', { name: 'Open the customer' })).toBeDefined()
})
