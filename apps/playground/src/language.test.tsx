import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { App } from './app.js'

/**
 * What language the page says each part of it is in (WCAG 3.1.2).
 *
 * The page is English and says so on `<html>`. The Language switch puts the two previews, the
 * switches over them and the builder into another language, and nothing said so: with Deutsch
 * chosen the page was still `lang="en"` throughout, so a screen reader read "Vorname" and every
 * German sentence with English rules. Each part is marked with the language its words are
 * actually in, which is not always the one chosen — the switches have no French and stay
 * English, a form with no French catalogue is drawn in its own default, and the playground's own
 * words inside the builder's pane are English whatever the builder speaks.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value?: string }) => <textarea readOnly aria-label="Schema" value={value ?? ''} />,
  useMonaco: () => null,
}))

afterEach(cleanup)

/** The language an element is read in: the nearest `lang`, itself included. */
const languageOf = (element: Element): string => element.closest('[lang]')?.getAttribute('lang') ?? ''

const reactPane = (): HTMLElement => screen.getByRole('region', { name: 'React' })
const angularPane = (): HTMLElement => screen.getByRole('region', { name: 'Angular' })
const editor = (): HTMLElement => screen.getByRole('region', { name: 'Editor' })

/** The playground in one language, once both previews have drawn their first field in it. */
async function openIn(locale: 'de' | 'fr', firstName: string, demo?: string): Promise<void> {
  const user = userEvent.setup()
  render(<App />)
  const header = within(screen.getByRole('banner'))
  if (demo !== undefined) await user.selectOptions(header.getByRole('combobox', { name: 'Demo' }), demo)
  await user.selectOptions(header.getByRole('combobox', { name: 'Language' }), locale)
  await waitFor(
    () => {
      expect(within(reactPane()).queryByLabelText(firstName), 'the React preview never drew the field').not.toBeNull()
      expect(within(angularPane()).queryByLabelText(firstName), 'the Angular preview never drew the field').not.toBeNull()
    },
    { timeout: 15_000 },
  )
}

describe('the language each part of the page is marked in', () => {
  test('in German, both previews, the switches over them and the builder say they are German', async () => {
    // The defect: all of it German on screen and English to a screen reader.
    await openIn('de', 'Vorname')

    expect(languageOf(within(reactPane()).getByLabelText('Vorname')), 'the React preview').toBe('de')
    expect(languageOf(within(angularPane()).getByLabelText('Vorname')), 'the Angular preview').toBe('de')
    expect(languageOf(screen.getByRole('checkbox', { name: 'Nur lesen' })), 'the switches over the previews').toBe('de')
    expect(languageOf(within(editor()).getByRole('button', { name: 'Regel hinzufügen' })), 'the builder').toBe('de')
  })

  test('and the playground’s own words in the builder’s pane stay English', async () => {
    /*
     * Undo, the tabs, the builder chooser and the suggestions are the page's, in English in every
     * language. Marking the pane German and stopping there would have had them read as German,
     * which is the same mistake the other way round.
     */
    await openIn('de', 'Vorname')
    const pane = within(editor())

    expect(languageOf(pane.getByRole('button', { name: 'Undo' })), 'Undo').toBe('en')
    expect(languageOf(pane.getByRole('button', { name: 'Arrangement' })), 'a tab').toBe('en')
    expect(languageOf(pane.getByRole('combobox', { name: 'Builder' })), 'the builder chooser').toBe('en')
    expect(languageOf(pane.getByRole('list', { name: /^Try a change/ })), 'the suggestions').toBe('en')
  })

  test('in French, the switches, which have no French, are marked English while the rest is French', async () => {
    // The switches fall back to English as the form falls back; their mark has to follow the words.
    await openIn('fr', 'Prénom')

    expect(languageOf(within(reactPane()).getByLabelText('Prénom')), 'the React preview').toBe('fr')
    expect(languageOf(within(angularPane()).getByLabelText('Prénom')), 'the Angular preview').toBe('fr')
    expect(languageOf(screen.getByRole('checkbox', { name: 'Read-only' })), 'the switches over the previews').toBe('en')
    expect(languageOf(within(editor()).getByRole('button', { name: 'Ajouter une règle' })), 'the builder').toBe('fr')
  })

  test('and a form with no French is marked as the language it is drawn in, its own default', async () => {
    /*
     * The wizard carries English and German only. Chosen in French, the engine draws it in its
     * default, English, buttons included — so a preview marked with the language chosen rather
     * than the language drawn would have its English read as French.
     */
    await openIn('fr', 'Full name', 'wizard')

    expect(languageOf(within(reactPane()).getByLabelText('Full name')), 'the React preview').toBe('en')
    expect(languageOf(within(angularPane()).getByLabelText('Full name')), 'the Angular preview').toBe('en')
  })
})
