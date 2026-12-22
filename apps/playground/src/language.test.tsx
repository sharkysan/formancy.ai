import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { validateSchema } from '@formancy/spec/validate'
import { App } from './app.js'
import { builderTextFor } from './builder-pane.js'
import { SchemaProblems } from './problems.js'

/**
 * What language the page says each part of it is in (WCAG 3.1.2).
 *
 * The page is English and says so on `<html>`. The Language switch puts the two previews, the
 * switches over them and the builder into another language, and nothing said so: with Deutsch
 * chosen the page was still `lang="en"` throughout, so a screen reader read "Vorname" and every
 * German sentence with English rules. Each part is marked with the language its words are
 * actually in, which is not always the one chosen — the switches have no French and stay
 * English, a form with no French catalogue is drawn in its own default.
 *
 * And nothing is marked that is not all in one language: the builder holds its own words, in the
 * language chosen, beside the document's, in the document's default, so it is left in the page's
 * until each of its parts can mark its own. These cases read the elements they name; a word of the
 * starter's French left untranslated, drawn in English inside a sheet marked French, is not one.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value?: string }) => <textarea readOnly aria-label="Schema" value={value ?? ''} />,
  useMonaco: () => null,
}))

afterEach(cleanup)

// The page's own language, as `index.html` declares it: jsdom does not load that file.
beforeAll(() => {
  const here = dirname(fileURLToPath(import.meta.url))
  document.documentElement.lang = /<html lang="([^"]+)"/.exec(readFileSync(join(here, '..', 'index.html'), 'utf8'))?.[1] ?? ''
})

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
  test('in German, both previews and the switches over them say they are German', async () => {
    // The defect: all of it German on screen and English to a screen reader.
    await openIn('de', 'Vorname')

    expect(languageOf(within(reactPane()).getByLabelText('Vorname')), 'the React preview').toBe('de')
    expect(languageOf(within(angularPane()).getByLabelText('Vorname')), 'the Angular preview').toBe('de')
    expect(languageOf(screen.getByRole('checkbox', { name: 'Nur lesen' })), 'the switches over the previews').toBe('de')
  })

  test('and each preview’s name, which is English, is read outside the mark', async () => {
    /*
     * A sheet's name written on the sheet is read in the sheet's language, so "React form preview"
     * was English in a German voice. Named by the pane's heading instead, which is the page's.
     */
    await openIn('de', 'Vorname')
    for (const [pane, name] of [
      [reactPane(), 'React'],
      [angularPane(), 'Angular'],
    ] as const) {
      const sheet = within(pane).getByRole('form', { name })
      expect(languageOf(sheet), `${name}’s sheet`).toBe('de')
      expect(languageOf(document.getElementById(sheet.getAttribute('aria-labelledby') ?? '')!), `what names ${name}’s sheet`).toBe('en')
    }
  })

  test('and the builder is not marked German, since the document’s words in it are English', async () => {
    /*
     * The builder's own words follow the language chosen; the field names in its tree are the
     * document's, in its default. A German mark over the pane, as this branch first had, read
     * "First name" as German. Left in the page's language, the names are right and the builder's
     * German is not, which is the builders' to mark (arc42 §11).
     */
    await openIn('de', 'Vorname')
    const name = within(editor()).getByRole('treeitem', { name: /^First name/ })

    expect(languageOf(name), 'a field’s name in the tree').toBe('en')
  })

  test('in French, the switches, which have no French, are marked English while the previews are French', async () => {
    // The switches fall back to English as the form falls back; their mark has to follow the words.
    await openIn('fr', 'Prénom')

    expect(languageOf(within(reactPane()).getByLabelText('Prénom')), 'the React preview').toBe('fr')
    expect(languageOf(within(angularPane()).getByLabelText('Prénom')), 'the Angular preview').toBe('fr')
    expect(languageOf(screen.getByRole('checkbox', { name: 'Read-only' })), 'the switches over the previews').toBe('en')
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

describe('what is wrong with a document', () => {
  test('is said in the language chosen, and marked so, under the page’s English heading', () => {
    // The validator's sentences come from the builder's catalogue, which has all of them in German.
    const result = validateSchema({
      specVersion: '1',
      id: 'contact',
      title: 'Contact',
      model: {
        fields: [
          { key: 'email', type: 'text' },
          { key: 'email', type: 'text' },
        ],
      },
    })
    if (result.valid) throw new Error('the document with two fields called email was not refused')
    render(<SchemaProblems errors={result.errors} text={builderTextFor('de')} />)

    for (const item of screen.getAllByRole('listitem')) expect(languageOf(item), item.textContent ?? '').toBe('de')
    expect(languageOf(screen.getByRole('heading')), 'the heading').toBe('en')
  })

  test('except a sentence the catalogue passes through in the validator’s English, which is marked English', () => {
    // A list that names one answer twice is refused in ajv's words (`shape.other`), which the German
    // catalogue passes through as they are: marking that sentence German would have it read in
    // German, the failure the list-wide mark had. A sentence beside it the catalogue translates
    // stays German.
    const result = validateSchema({
      specVersion: '1',
      id: 'contact',
      title: 'Contact',
      model: {
        fields: [
          { key: 'email', type: 'text' },
          { key: 'email', type: 'text' },
        ],
      },
    })
    if (result.valid) throw new Error('the document with two fields called email was not refused')
    const detail = 'must NOT have duplicate items (items ## 1 and 0 are identical)'
    const passedThrough = { path: '/model/fields/0/optionsReads', message: detail, code: 'shape.other', values: { detail } } as const
    render(<SchemaProblems errors={[...result.errors, passedThrough]} text={builderTextFor('de')} />)

    const items = screen.getAllByRole('listitem')
    expect(languageOf(items.at(-1)!), 'the sentence in ajv’s English').toBe('en')
    for (const item of items.slice(0, -1)) expect(languageOf(item), item.textContent ?? '').toBe('de')
  })
})
