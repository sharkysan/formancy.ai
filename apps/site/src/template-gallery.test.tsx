import { afterEach, beforeAll, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import catalog from '../../../templates/catalog.json'
import { TemplateGallery } from './template-gallery.js'

beforeAll(() => {
  // jsdom has no modal top layer; the real browser gate checks opening/closing.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterEach(cleanup)

test('the catalogue can be filtered and a template downloaded without entering the editor', async () => {
  // A landing page that sends every action to the playground is not a template library.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  await user.click(screen.getByRole('button', { name: 'People' }))
  expect(screen.getAllByRole('article')).toHaveLength(3)
  await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'leave')
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.getByRole('link', { name: 'Download Leave request JSON' }).getAttribute('download')).toBe('leave-request.form.json')
  expect(screen.getByRole('link', { name: 'Edit Leave request in playground' }).getAttribute('href')).toContain('template=hr-leave-request')
})

test('a card says how many steps a wizard has, read from the template', () => {
  // The job application is the gallery's wizard. A card that did not say so would hide the
  // one thing about it a person choosing between templates would want to know.
  render(<TemplateGallery />)
  const card = within(screen.getByRole('article', { name: 'Job application' }))

  expect(card.getByText('3 steps')).toBeTruthy()
  expect(card.getByText('3 languages')).toBeTruthy()
  expect(within(screen.getByRole('article', { name: 'Leave request' })).queryByText(/steps/)).toBeNull()
})

test('a preview of a wizard is a step at a time, in its layout', async () => {
  // The gallery draws every template with its `web` layout, so this is the case 0137 fixed:
  // a paged form with a layout showed every step's questions on the first.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  await user.click(screen.getByRole('button', { name: 'Preview Job application' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Job application' }))

  expect(dialog.getByRole('textbox', { name: 'Full name' })).toBeTruthy()
  expect(dialog.queryByRole('textbox', { name: 'Relevant experience' })).toBeNull()
  expect(dialog.getByRole('navigation', { name: 'Progress' }).textContent).toContain('Experience')
})

test('a preview is a real translated form, with conditional fields and no submission endpoint', async () => {
  // A screenshot would not reveal a hidden branch that cannot be completed.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Template language' }), 'de')
  await user.click(screen.getByRole('button', { name: 'Preview Verkaufsanfrage' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Verkaufsanfrage' }))
  expect(dialog.getByRole('textbox', { name: 'Vor- und Nachname' })).toBeTruthy()
  expect(dialog.queryByRole('textbox', { name: 'Telefonnummer' })).toBeNull()
  await user.click(dialog.getByRole('radio', { name: 'Telefon' }))
  expect(dialog.getByRole('textbox', { name: 'Telefonnummer' })).toBeTruthy()
  // Named for what it does here, where nothing is sent, and in the template's language:
  // "Check answers" under German questions was the one English word in the form.
  expect(dialog.queryByRole('button', { name: 'Check answers' })).toBeNull()
  await user.click(dialog.getByRole('button', { name: 'Antworten prüfen' }))
  // The gallery's own region, found by what it says: the form inside has live regions of its
  // own — a character count's, once a field has a limit (0203).
  expect(dialog.getByText(/Check the required fields/).getAttribute('role')).toBe('status')
  await user.click(dialog.getByRole('button', { name: 'Close preview' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('an empty search has a recovery action', async () => {
  // A filter that hides everything must not leave an unexplained blank page.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  await user.type(screen.getByRole('searchbox', { name: 'Search templates' }), 'no-such-template')
  expect(screen.getByText('No templates match your search.')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
})

test('an unexpected language value cannot break the gallery or alter editor parameters', async () => {
  // DOM values are untrusted even when the authored select has only three options.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Template language' })
  await user.selectOptions(select, 'de')
  const value = 'fr&template=unexpected'
  select.add(new Option('Unexpected', value))
  fireEvent.change(select, { target: { value } })
  expect(select.value).toBe('de')
  const link = screen.getByRole('link', { name: 'Edit Verkaufsanfrage in playground' })
  const url = new URL(link.getAttribute('href')!, 'https://formancy.ai')
  expect([...url.searchParams.entries()]).toEqual([
    ['template', 'sales-lead-enquiry'],
    ['locale', 'de'],
  ])
  await user.click(screen.getByRole('button', { name: 'Preview Verkaufsanfrage' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Verkaufsanfrage' }))
  expect(dialog.getByRole('link', { name: /Edit in playground/ }).getAttribute('href')).toBe(link.getAttribute('href'))
})

test('a template in German or French is marked as such, on its card and in its preview, and the gallery around it stays English', async () => {
  // WCAG 3.1.2: a screen reader says an unmarked German word as English, so "Verkaufsanfrage"
  // was read with English sounds on the card and in the dialog. The template's own words take
  // the template's language; the gallery's — its buttons, its notes, what it says after a
  // check — are the site's and stay English.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  await user.selectOptions(screen.getByRole('combobox', { name: 'Template language' }), 'de')
  const langOf = (element: Element): string | null | undefined => element.closest('[lang]')?.getAttribute('lang')

  const card = screen.getByRole('article', { name: 'Verkaufsanfrage' })
  expect(langOf(within(card).getByRole('heading', { name: 'Verkaufsanfrage' }))).toBe('de')
  const said = catalog.templates.find((entry) => entry.id === 'sales-lead-enquiry')?.description.de ?? ''
  expect(said, 'the catalogue has no German description to look for').not.toBe('')
  expect(langOf(within(card).getByText(said))).toBe('de')
  expect(langOf(within(card).getByText('Sales')), 'the area is the gallery’s word, not the template’s').not.toBe('de')
  expect(langOf(within(card).getByRole('link', { name: /Download/ }))).not.toBe('de')

  await user.click(screen.getByRole('button', { name: 'Preview Verkaufsanfrage' }))
  const dialog = screen.getByRole('dialog', { name: 'Verkaufsanfrage' })
  expect(langOf(within(dialog).getByRole('heading', { name: 'Verkaufsanfrage' }))).toBe('de')
  expect(langOf(within(dialog).getByRole('textbox', { name: 'Vor- und Nachname' }))).toBe('de')
  expect(langOf(within(dialog).getByRole('button', { name: 'Close preview' }))).not.toBe('de')
  expect(langOf(within(dialog).getByText('Try the questions and conditions. Answers stay in this tab.'))).not.toBe('de')

  // What is to do was in English, whatever language was chosen, and in one list with what is only good to know.
  const { toDo } = catalog.templates.find((entry) => entry.id === 'sales-lead-enquiry')!
  await user.click(within(dialog).getByText('What to do before you use it'))
  for (const { de } of toDo) expect(langOf(within(dialog).getByText(de))).toBe('de')
})

test('a template with nothing to do before it is used does not say there is', async () => {
  // It said "What to do before you use it" over what is only good to know, or over nothing.
  const user = userEvent.setup()
  render(<TemplateGallery />)
  const { title } = catalog.templates.find(({ toDo }) => toDo.length === 0)!
  await user.click(screen.getByRole('button', { name: `Preview ${title.en}` }))
  const dialog = screen.getByRole('dialog', { name: title.en })
  expect(within(dialog).queryByText('What to do before you use it')).toBeNull()
  expect(within(dialog).getByText('Good to know before you use it')).toBeTruthy()
})
