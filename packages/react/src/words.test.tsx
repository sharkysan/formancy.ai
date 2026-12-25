import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'

import { FORM_WORDS } from '@formancy/core/words'

import { ResumeNotice } from './index.js'

afterEach(cleanup)

/**
 * The renderer's own words where there is no form to take a language from: a host may show the notice of a changed draft
 * outside the form's provider, before it has an engine (0171). Thrown there, or drawn with no words, the person is not told.
 * What a form says in its own language is in `packages/renderer-suite/src/behaviours/words.ts` and `words-announced.ts`.
 */
test('a notice outside a provider speaks English', () => {
  render(<ResumeNotice migration={{ severity: 'breaking', changes: [] }} />)

  expect(screen.getByRole('region', { name: FORM_WORDS['resume.heading'] })).toBeTruthy()
})
