import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { summariseAnswers } from '@formancy/core/summary'
import { createFormText } from '@formancy/core/words'
import type { FormSchema } from '@formancy/spec'
import { ResponsesSummary } from './responses-summary.js'

/**
 * A number's range and mean, as the admin shows a form's responses together (0206, 0254).
 *
 * They were printed as `String` writes a double and the mean rounded on the double, `Math.round
 * (mean * 100) / 100`: a lowest of 1e-7 read "1e-7", a mean of 1.005 read "1" because the double
 * nearest 1.005 lies below it, and one of 1e21 read "999999999999999900000". Every other place a
 * person reads a number says it by one function, every digit of an answer and a computed value
 * rounded on its decimal text, in the separators of the document's language, as the read-back
 * does. A summary is read in the same words.
 */
afterEach(cleanup)

const doses: FormSchema = {
  specVersion: '7',
  id: 'doses',
  title: 'Doses',
  i18n: { defaultLocale: 'de', messages: { de: {} } },
  model: {
    fields: [
      { key: 'amount', type: 'number', label: 'Betrag' },
      { key: 'concentration', type: 'number', label: 'Konzentration', decimals: 3 },
    ],
  },
}

function shown(submissions: readonly unknown[]): (label: string) => string {
  const questions = summariseAnswers(doses, submissions, createFormText({ locale: 'de' }))
  render(<ResponsesSummary summary={{ version: 1, responses: submissions.length, questions }} />)
  return (label) => screen.getByRole('heading', { name: label }).parentElement?.textContent ?? ''
}

describe("a number question's range and mean", () => {
  // The mean is worked out, so it is rounded — on its decimal text, half away from zero, so 1.005
  // at two places is 1.01 and not the 1 the double gives.
  test('the mean is rounded on its digits, to two places where the field shows none', () => {
    const line = shown([{ amount: 1.005 }])
    expect(line('Betrag')).toContain('Lowest 1,005, highest 1,005, mean 1,01')
  })

  // An answer is shown with every digit, as its field shows it, and never in exponent notation;
  // the mean at the field's own places.
  test("the range is every digit of the answers, and the mean at the field's places", () => {
    const line = shown([{ concentration: 1e-7 }, { concentration: 1e21 }])
    expect(line('Konzentration')).toContain('Lowest 0,0000001, highest 1000000000000000000000,000, mean 500000000000000000000,000')
  })

  // A field that says nothing is grouped, as every sentence groups a number: 1e21 in German.
  test("a field that says nothing is grouped in the document's separators", () => {
    const line = shown([{ amount: 1e21 }])
    expect(line('Betrag')).toContain('Lowest 1.000.000.000.000.000.000.000, highest 1.000.000.000.000.000.000.000, mean 1.000.000.000.000.000.000.000,00')
  })
})

// "Your name: 14 answered" is no more than the number over it, and a page of them stood before what can be
// counted.
test('questions with nothing to count are named in a line at the end', () => {
  const questions = [
    { kind: 'answered', field: 'name', label: 'Your name', answered: 14 },
    { kind: 'choices', field: 'how', label: 'How do you travel?', answered: 14, counts: [{ value: 'train', label: 'Train', count: 14 }] },
    { kind: 'answered', field: 'why', label: 'Why not by train?', answered: 2 },
  ] as const
  render(<ResponsesSummary summary={{ version: 1, responses: 14, questions: [...questions] }} />)
  expect(screen.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent)).toEqual(['How do you travel?'])
  const last = screen.getByRole('region').lastElementChild
  expect(last?.textContent).toBe('Answered, with nothing to count: Your name (14), Why not by train? (2).')
})

// "14 responses", and under it "14 responses to version 1.": said once where there is one version to say it of.
test('how many answered a version is said where there is another', () => {
  const summary = { version: 1, responses: 14, questions: [] }
  const { rerender } = render(<ResponsesSummary summary={summary} />)
  expect(screen.getByText('14 responses to version 1.')).toBeTruthy()
  rerender(<ResponsesSummary summary={summary} alone />)
  expect(screen.queryByText(/14 responses/)).toBeNull()
})
