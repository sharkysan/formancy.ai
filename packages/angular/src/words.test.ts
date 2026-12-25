import { provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen } from '@testing-library/angular'
import { afterEach, expect, test } from 'vitest'
import { FORM_WORDS } from '@formancy/core/words'
import { FormancyResumeNotice } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * The renderer's own words where nothing provides a form to take a language from: a host may show the notice of a changed draft
 * before it has an engine (0171). An injection that required one would throw there, and the person would not be told. What a
 * form says in its own language is in `packages/renderer-suite/src/behaviours/words.ts` and `words-announced.ts`.
 */
test('a notice outside `provideFormancy` speaks English', async () => {
  const view = await render(FormancyResumeNotice, {
    componentInputs: { migration: { severity: 'breaking', changes: [] } },
    providers: [provideZonelessChangeDetection()],
  })
  await view.fixture.whenStable()

  expect(screen.getByRole('region', { name: FORM_WORDS['resume.heading'] })).toBeTruthy()
})
