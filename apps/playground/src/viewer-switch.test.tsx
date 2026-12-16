import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { App } from './app.js'

/*
 * The playground's Viewing as switch: who is filling the form in, for the starter's rule asking
 * `hasRole("reviewer")` (0261). Queried by role and accessible name only (0034), in both regions.
 *
 * A file of its own, as the Read-only switch's is, for the CI schedule that file explains: every
 * case here mounts the whole page and builds both engines more than once.
 */
vi.setConfig({ testTimeout: 60_000 })

vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value?: string }) => <textarea readOnly aria-label="Schema" value={value ?? ''} />,
  useMonaco: () => null,
}))

afterEach(cleanup)

const reactPane = (): HTMLElement => screen.getByRole('region', { name: 'React' })
const angularPane = (): HTMLElement => screen.getByRole('region', { name: 'Angular' })
const panes = (): HTMLElement[] => [reactPane(), angularPane()]
const viewingAs = (): HTMLSelectElement => screen.getByRole('combobox', { name: 'Viewing as' })

/** Mount the app and wait for the Angular half, which bootstraps asynchronously, to draw a field. */
const mounted = async (): Promise<void> => {
  render(<App />)
  await waitFor(
    () => {
      const found = within(angularPane()).queryByRole('textbox', { name: 'First name' })
      expect(found, 'the Angular renderer never rendered a field').not.toBeNull()
    },
    { timeout: 10_000 },
  )
}

/** The internal note in each pane, or `null` where that pane draws none; Angular's arrives with its new application. */
const notes = (): Array<HTMLElement | null> => panes().map((pane) => within(pane).queryByRole('textbox', { name: 'Internal note' }))

describe('the Viewing as switch', () => {
  // The rule asks who is viewing and an engine draws the roles once a pass, so a switch that only
  // changed what `roles()` answers would show nothing until the next keystroke, and one that reached
  // only the React engine would leave the Angular pane drawing another person's form beside it. The
  // page opens as nobody, so the default form is the one it always was.
  test('opens as nobody, and shows a reviewer the internal note, required, in both renderers', async () => {
    const user = userEvent.setup()
    await mounted()
    expect(viewingAs().selectedOptions[0]?.textContent).toBe('Nobody, with no role')
    expect(notes()).toEqual([null, null])

    await user.selectOptions(viewingAs(), 'A reviewer')

    await waitFor(
      () => {
        for (const note of notes()) {
          expect(note, 'a pane drew no internal note for a reviewer').not.toBeNull()
          expect(note?.getAttribute('aria-required')).toBe('true')
        }
      },
      { timeout: 10_000 },
    )
  })

  // A new viewer is a new pair of engines (0261), and an engine built from nothing is an empty form:
  // switching would throw away everything a visitor had typed to see one field appear. Switched back,
  // the note goes again, which a switch rebuilding only on the way to a reviewer would not do, and
  // what was typed in it goes with it, as the starter says: a hidden answer is cleared (A4), and a
  // switch that kept it somewhere of its own would show a reviewer what the engine had thrown away.
  test('and switched back, hides it again, keeping what was typed elsewhere both ways and not the note', async () => {
    const user = userEvent.setup()
    await mounted()
    for (const pane of panes()) await user.type(within(pane).getByRole('textbox', { name: 'First name' }), 'Ada')

    await user.selectOptions(viewingAs(), 'A reviewer')
    await waitFor(() => expect(notes().every((note) => note !== null)).toBe(true), { timeout: 10_000 })
    for (const pane of panes()) expect(within(pane).getByRole('textbox', { name: 'First name' })).toHaveProperty('value', 'Ada')
    await user.type(within(reactPane()).getByRole('textbox', { name: 'Internal note' }), 'Check the address')

    await user.selectOptions(viewingAs(), 'Nobody, with no role')
    await waitFor(() => expect(notes()).toEqual([null, null]), { timeout: 10_000 })
    for (const pane of panes()) expect(within(pane).getByRole('textbox', { name: 'First name' })).toHaveProperty('value', 'Ada')

    await user.selectOptions(viewingAs(), 'A reviewer')
    await waitFor(() => expect(notes().map((note) => (note === null ? null : (note as HTMLTextAreaElement).value))).toEqual(['', '']), { timeout: 10_000 })
  })

  // What a switch carries is for the pair of engines it opens, and no other. Kept for the document
  // instead, a later rebuild for the Language switch opened the answers held at the switch over
  // what had been typed since: Ada came back where Grace had been written, and Hopper went. The
  // Language switch empties a form being filled in, as it did before there was a viewer to switch.
  test('carries nothing it opened with into a form the Language switch opens later', async () => {
    const user = userEvent.setup()
    await mounted()
    for (const pane of panes()) await user.type(within(pane).getByRole('textbox', { name: 'First name' }), 'Ada')
    await user.selectOptions(viewingAs(), 'A reviewer')
    await waitFor(() => expect(notes().every((note) => note !== null)).toBe(true), { timeout: 10_000 })
    for (const pane of panes()) {
      const first = within(pane).getByRole('textbox', { name: 'First name' })
      await user.clear(first)
      await user.type(first, 'Grace')
      await user.type(within(pane).getByRole('textbox', { name: 'Last name' }), 'Hopper')
    }

    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de')

    const names = (): string[][] =>
      panes().map((pane) => ['Vorname', 'Nachname'].map((name) => within(pane).getByRole<HTMLInputElement>('textbox', { name }).value))
    await waitFor(
      () =>
        expect(names()).toEqual([
          ['', ''],
          ['', ''],
        ]),
      { timeout: 10_000 },
    )
  })

  // As a reviewer, the rules tab says the note is required while the scenarios and the translation
  // previews still judge for nobody (0261), and nothing on the page said which was which: a visitor
  // reading both would take one of them for a defect. The hint is the select's description, so it is
  // heard with it, and in the form's language, as the rules tab beside it speaks.
  test('says beside it which panes follow it, in the form’s language', async () => {
    const user = userEvent.setup()
    await mounted()
    expect(computeAccessibleDescription(viewingAs())).toBe('Form, Engine and Rules follow this; scenarios and translation previews still judge with no role.')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de')

    const german = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Anzeigen als' }, { timeout: 10_000 })
    expect(computeAccessibleDescription(german)).toBe(
      'Form, Engine und Rules folgen dieser Wahl; Szenarien und Übersetzungsvorschauen urteilen weiter ohne Rolle.',
    )
    expect([...german.options].map((option) => option.textContent)).toEqual(['Niemand, ohne Rolle', 'Jemand, der prüft'])
    expect(screen.queryByRole('checkbox', { name: 'Nur lesen' })).not.toBeNull()
  })

  // The rules tab explains the form beside it. Judging with a viewer of its own, it said the note
  // was hidden beside a form showing it to a reviewer, which is the explanation contradicting what
  // the visitor is looking at. Both builders, since each draws the overview the page hands it.
  test.each(['React', 'Angular'] as const)('is the viewer the rules tab explains with, in the %s builder', async (builder) => {
    const user = userEvent.setup()
    render(<App />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Builder' }), builder.toLowerCase())
    await user.click(screen.getByRole('button', { name: 'Rules' }))

    const verdicts = async (): Promise<string[]> => {
      const overview = await screen.findByRole('region', { name: 'Every rule in this form' }, { timeout: 10_000 })
      const note = within(overview).getByRole('heading', { name: 'Internal note' }).closest('li')!
      return ['Shown now.', 'Hidden now.', 'Required now.', 'Not required now.'].filter((words) => within(note).queryByText(words) !== null)
    }
    await waitFor(async () => expect(await verdicts()).toEqual(['Hidden now.', 'Not required now.']), { timeout: 10_000 })

    await user.selectOptions(viewingAs(), 'A reviewer')

    await waitFor(async () => expect(await verdicts()).toEqual(['Shown now.', 'Required now.']), { timeout: 10_000 })
  })

  // A switch somebody using a keyboard cannot reach is a demonstration only a mouse can see. It is
  // a native select, so the keys that change it are the browser's, and the composed page is where
  // they are pressed (`scripts/viewer-browser-test.mjs`); here, it is named and next in the order.
  test('is named, and next in the keyboard order after Read-only', async () => {
    const user = userEvent.setup()
    await mounted()

    screen.getByRole('checkbox', { name: 'Read-only' }).focus()
    await user.tab()

    expect(document.activeElement).toBe(viewingAs())
  })
})
