import { Component, provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen, fireEvent } from '@testing-library/angular'
import { afterEach, describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyErrorSummary, FormancyForm, injectField, injectSubmit, provideFormancy } from './index'

type Outcome = { ok: boolean; errors: Record<string, string[]> }

// Testing-library's auto-cleanup hooks into a global afterEach, which vitest
// only provides with globals: true; we keep globals off, so reset explicitly.
afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

const schema: FormSchema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact',
  model: { fields: [{ key: 'email', type: 'text', label: 'Email', required: true }] },
}

@Component({
  selector: 'formancy-test-submit',
  template: `
    <input [id]="field.snapshot().ids.control" aria-label="Email" />
    <button type="button" (click)="outcome = submit()">Go</button>
  `,
})
class SubmitHost {
  readonly field = injectField('email')
  readonly submit = injectSubmit()
  outcome: Outcome | undefined
}

@Component({
  selector: 'formancy-test-submit-with-summary',
  imports: [FormancyErrorSummary],
  template: `
    <formancy-error-summary />
    <input [id]="field.snapshot().ids.control" aria-label="Email" />
    <button type="button" (click)="outcome = submit()">Go</button>
  `,
})
class SubmitHostWithSummary {
  readonly field = injectField('email')
  readonly submit = injectSubmit()
  outcome: Outcome | undefined
}

@Component({
  selector: 'formancy-test-own-button',
  imports: [FormancyForm],
  template: `
    <formancy-form hideSubmit />
    <button type="button" (click)="submit()">Save</button>
  `,
})
class OwnButtonHost {
  readonly submit = injectSubmit()
}

test('from a button of the host’s own a refused form goes to the page of the first problem, as it does from ours', async () => {
  // Pressed on the last page, which is right, it did nothing anybody could see: only our own button knew to change the page.
  const page = (key: string, required: boolean) => ({
    key,
    type: 'page',
    label: key,
    fields: [{ key: `${key}_name`, type: 'text', label: `Name ${key}`, required }],
  })
  const engine = createFormEngine({
    schema: { specVersion: '1', id: 'two', title: 'Two', model: { fields: [page('one', true), page('two', false)] } } as FormSchema,
  })
  engine.wizard()?.goTo(1)
  const view = await render(OwnButtonHost, { providers: [provideZonelessChangeDetection(), provideFormancy(engine)] })
  await view.fixture.whenStable()
  expect(screen.queryByRole('textbox', { name: /Name one/ })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await view.fixture.whenStable()
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /Name one/ }))
})

async function renderHost(component: typeof SubmitHost | typeof SubmitHostWithSummary, engine: FormEngine) {
  const view = await render(component, {
    providers: [provideZonelessChangeDetection(), provideFormancy(engine)],
  })
  return view
}

describe('injectSubmit', () => {
  test('a failed submit reports the errors and focuses the first invalid control', async () => {
    const view = await renderHost(SubmitHost, createFormEngine({ schema }))

    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    await view.fixture.whenStable()

    const host = view.fixture.componentInstance
    expect(host.outcome).toMatchObject({ ok: false, errors: { email: ['required'] } })
    expect(document.activeElement).toBe(screen.getByLabelText('Email'))
  })

  test('an error summary takes precedence: it focuses itself, so submit must not steal focus', async () => {
    const view = await renderHost(SubmitHostWithSummary, createFormEngine({ schema }))

    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    await view.fixture.whenStable()

    expect(document.activeElement).toBe(document.querySelector('[data-formancy-part="error-summary"]'))
  })

  test('a valid form submits ok', async () => {
    const view = await renderHost(SubmitHost, createFormEngine({ schema, initialValue: { email: 'ada@example.com' } }))

    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    await view.fixture.whenStable()

    const host = view.fixture.componentInstance
    expect(host.outcome).toMatchObject({ ok: true })
  })
})
