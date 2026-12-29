import { Component, effect, provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { fireEvent, render, screen } from '@testing-library/angular'
import { afterEach, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyForm, injectField, provideFormancy } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

const schema: FormSchema = { specVersion: '1', id: 'n', title: 'N', model: { fields: [{ key: 'amount', type: 'number', label: 'Amount' }] } }

/** A host that holds the amount to a hundred, as one written in Angular does it: in an effect. */
@Component({ selector: 'formancy-test-limit', imports: [FormancyForm], template: `<formancy-form />` })
class LimitHost {
  private readonly field = injectField('amount')

  constructor() {
    effect(() => {
      if (Number(this.field.snapshot().value) > 100) this.field.setValue(100)
    })
  }
}

// The effect runs before the box is drawn, so the binding sees the answer it had drawn last and writes nothing: the box said 1000, after it was
// left too, and 100 was stored.
test('a box shows what an effect of the host makes of the number typed', async () => {
  const engine = createFormEngine({ schema, initialValue: { amount: 100 } })
  const view = await render(LimitHost, { providers: [provideZonelessChangeDetection(), provideFormancy(engine)] })
  const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' })
  fireEvent.input(box, { target: { value: '1000' } })
  await view.fixture.whenStable()
  expect(engine.value()).toEqual({ amount: 100 })
  expect(box.value).toBe('100')
})
