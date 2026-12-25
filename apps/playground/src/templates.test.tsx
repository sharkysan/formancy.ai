import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { App } from './app.js'
import { DRAWN_WITH, drawWith, formOf } from './testing/drawn-with.js'

vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value?: string }) => <textarea readOnly aria-label="Schema" value={value ?? ''} />,
  useMonaco: () => null,
}))
afterEach(cleanup)

test('an imported template reaches every renderer, including its translated conditional, and the answers stay from one to the next', async () => {
  // A catalogue in the repository is not a demonstration. Loading it must replace
  // the actual document, and every renderer must observe the same rules and labels.
  const user = userEvent.setup()
  render(<App />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Demo' }), 'sales-lead-enquiry')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de')
  for (const name of DRAWN_WITH) {
    const form = within(await drawWith(name, 'Vor- und Nachname'))
    // The one before left it on the telephone, which is the answer this one starts from.
    if (name !== 'React') {
      expect(form.getByRole<HTMLInputElement>('radio', { name: 'Telefon' }).checked, name).toBe(true)
      expect(form.queryByRole('textbox', { name: 'Telefonnummer' }), name).not.toBeNull()
      await user.click(form.getByRole('radio', { name: 'E-Mail' }))
    }
    await waitFor(() => expect(form.queryByRole('textbox', { name: 'Telefonnummer' })).toBeNull())
    await user.click(form.getByRole('radio', { name: 'Telefon' }))
    await waitFor(() => expect(form.getByRole('textbox', { name: 'Telefonnummer' })).toBeTruthy())

    // Previewing must not turn Enter or an implicit submit into a page navigation.
    const event = new Event('submit', { bubbles: true, cancelable: true })
    formOf(name).dispatchEvent(event)
    expect(event.defaultPrevented, name).toBe(true)
  }
})

test('loading a template starts blank instead of submitting the example person', async () => {
  // Samples are documentation, never defaults in a form somebody might publish.
  const user = userEvent.setup()
  render(<App />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Demo' }), 'hr-job-application')
  const form = within(screen.getByRole('form', { name: 'React' }))
  await waitFor(() => expect(form.getByRole('textbox', { name: 'Full name' })).toBeTruthy())
  expect(form.getByRole<HTMLInputElement>('textbox', { name: 'Full name' }).value).toBe('')
  expect(screen.getAllByRole('option').some((option) => option.textContent === 'HR — Job application')).toBe(true)
})

test('a gallery link opens its template and language on first load', async () => {
  // Testing the query parser alone cannot catch an App that never calls it.
  const before = window.location.href
  window.history.replaceState({}, '', '?template=hr-job-application&locale=fr')
  try {
    render(<App />)
    const form = within(screen.getByRole('form', { name: 'React' }))
    await waitFor(() => expect(form.getByRole('textbox', { name: 'Prénom et nom' })).toBeTruthy())
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Demo' }).value).toBe('hr-job-application')
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' }).value).toBe('fr')
  } finally {
    window.history.replaceState({}, '', before)
  }
})
