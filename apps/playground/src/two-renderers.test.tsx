import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleName } from 'dom-accessibility-api'
import { FORM_WORDS, FORM_WORDS_DE, FORM_WORDS_FR } from '@formancy/core/words'
import { App } from './app.js'
import { DRAWN_WITH, choiceOf, drawWith, formOf } from './testing/drawn-with.js'

/**
 * One schema and one engine, drawn by whichever renderer somebody chooses.
 *
 * This is the project's founding claim — a headless engine that is genuinely
 * framework-neutral — and the danger with a demo of it is that it looks right while
 * being inert. A bootstrap that throws, a plugin that stops transforming, a provider
 * that goes missing — every one of those leaves React's form drawn perfectly and
 * another empty, and nothing in the rest of this suite would notice, because it never
 * leaves React's. So the assertions here are that EACH of them draws a form, that it
 * contains the same fields by role and accessible name, and that its logic runs.
 *
 * Queried by role and accessible name only, which is the conformance rule
 * ([0034](../../../docs/decisions/0034-accessible-name-only.md)) and also the
 * only way to compare renderers at all: the markup is deliberately each
 * package's own, so anything structural would be comparing the wrong thing.
 */
// A mock that carries an edit to the page, as the builders' suite's does: a person adds a rule in the
// Schema view, and one case here holds what the playground draws beside a field under it.
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value?: string; onChange?: (next: string) => void }) => (
    <textarea aria-label="Schema" value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} />
  ),
  useMonaco: () => null,
}))

afterEach(cleanup)

/** The accessible name of every visible control in the form, sorted. */
const named = (form: HTMLElement): string[] =>
  (['textbox', 'checkbox', 'combobox', 'spinbutton'] as const)
    .flatMap((role) =>
      within(form)
        .queryAllByRole(role)
        .map((control) => computeAccessibleName(control)),
    )
    .filter((name) => name !== '')
    .sort()

describe.each(DRAWN_WITH)('the form drawn with %s', (name) => {
  /** The form as it is now: another element once it is opened again. */
  const form = (): HTMLElement => formOf(name)

  const mounted = async (): Promise<void> => {
    render(<App />)
    await drawWith(name)
  }

  describe('the same document as under the others', () => {
    test('is a real form, not an empty box', async () => {
      await mounted()

      // The bootstrap reports its own failure in the pane, so a broken one shows
      // up as this alert rather than as a mystery.
      expect(screen.queryByRole('alert')).toBeNull()
      expect(within(form()).getByRole('textbox', { name: 'First name' })).toBeTruthy()
      expect(choiceOf(name).getAttribute('aria-pressed')).toBe('true')
    })

    test('and offers the same fields as React, by role and accessible name', async () => {
      /*
       * The claim stated as an equality rather than as a spot check. If one
       * renderer drops a field type, misses a label, or names a control
       * differently, these two lists stop matching — and an accessible name is
       * exactly the right granularity, because the markup underneath is each
       * package's own on purpose.
       */
      render(<App />)
      const react = named(await drawWith('React'))
      const other = named(await drawWith(name))

      // Not vacuous: the demo is the form with every field type in it, so a form
      // offering three controls has not rendered.
      expect(react.length).toBeGreaterThan(3)
      /*
       * As a difference rather than an equality, so a failure names the control
       * instead of printing two lists of twenty-three strings and leaving the
       * reader to spot which one moved. That is how the real defect here was
       * read: `missing: ["Where to collect it"]`.
       */
      expect({
        missing: react.filter((name) => !other.includes(name)),
        extra: other.filter((name) => !react.includes(name)),
      }).toEqual({ missing: [], extra: [] })
    })

    test('and its logic runs, which is what makes it the same engine', async () => {
      /*
       * The assertion that a bootstrap check cannot make. A renderer can mount,
       * paint every field and still be bound to nothing — the engine arrives
       * through the framework's own injection, and a missing provider throws where this
       * suite would see an empty sheet rather than an error.
       *
       * So: a conditional field. `canton` is hidden until `country` is CH, by a
       * rule in the document, evaluated by the engine. If the form responds
       * to typing, the engine is wired.
       */
      await mounted()

      expect(within(form()).queryByRole('textbox', { name: 'Canton' })).toBeNull()

      await userEvent.selectOptions(within(form()).getByRole('combobox', { name: 'Country' }), 'CH')

      await waitFor(() => {
        expect(within(form()).queryByRole('textbox', { name: 'Canton' })).not.toBeNull()
      })
    })
  })

  describe('the Language switch', () => {
    test('changes the renderer’s own words, not only the form’s', async () => {
      /*
       * The switch rebuilt the engine in the chosen locale and the questions followed;
       * the Submit button under them stayed English, because the renderers' own words were
       * literals (0171). Read off the shipped catalogues rather than through the function the
       * renderers ask, which could be wrong for all in the same way. The playground checks the
       * answers before sending (0204), so the button is that one.
       */
      const user = userEvent.setup()
      await mounted()
      const end = (words: string) => within(form()).queryByRole('button', { name: words })

      for (const [locale, words] of [
        ['de', FORM_WORDS_DE],
        ['fr', FORM_WORDS_FR],
      ] as const) {
        await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), locale)

        await waitFor(() => expect(end(words['review.open']), locale).not.toBeNull(), { timeout: 10_000 })
        expect(end(FORM_WORDS['review.open'])).toBeNull()
      }
    })
  })

  describe('what the playground, as a host, draws under a field', () => {
    // Under the pickup point, the point the answer holds, by name and code (0233): in the field's
    // own wrapper, in each renderer, and empty until a point is chosen, which a theme gives no room.
    test('is the chosen pickup point, under that field', async () => {
      await mounted()
      const user = userEvent.setup()

      const box = within(form()).getByRole('combobox', { name: 'Where to collect it' })
      const addition = () => box.closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]')
      expect(addition()?.textContent?.trim() ?? '').toBe('')

      await user.type(box, 'Bern')
      await user.click(await within(form()).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))

      await waitFor(() => expect(addition()?.textContent).toContain('Bern Bahnhof · p3'))
    })
  })

  describe('the pickup points, narrowed by the area chosen', () => {
    // *Where to collect it* reads *Area to collect it in* (0252), and the demo's source narrows by
    // it. Without `optionsReads` in the starter the source is told no area and offers Bern beside
    // Genève; without the renderer telling it, the same. Either is the documented-but-inert demo.
    test('offers only the points in the area chosen', async () => {
      await mounted()
      const user = userEvent.setup()

      await user.selectOptions(within(form()).getByRole('combobox', { name: 'Area to collect it in' }), 'French-speaking Switzerland')
      await user.type(within(form()).getByRole('combobox', { name: 'Where to collect it' }), 'e')

      await waitFor(
        () => {
          expect(within(form()).getByRole('option', { name: 'Genève Cornavin' })).toBeTruthy()
          expect(within(form()).getByRole('option', { name: 'Lausanne Flon' })).toBeTruthy()
          expect(within(form()).queryByRole('option', { name: 'Bern Bahnhof' })).toBeNull()
        },
        { timeout: 3_000 },
      )
    })

    test('empties the point chosen when the area changes', async () => {
      // A point chosen in the German-speaking area stayed chosen under the French-speaking one, a
      // point the list no longer offered (0253). Without the clearing in the engine, either box
      // keeps Bern Bahnhof and the line under it keeps naming it.
      await mounted()
      const user = userEvent.setup()

      const area = within(form()).getByRole('combobox', { name: 'Area to collect it in' })
      const box = within(form()).getByRole<HTMLInputElement>('combobox', { name: 'Where to collect it' })
      const addition = () => box.closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]')
      await user.selectOptions(area, 'German-speaking Switzerland')
      await user.type(box, 'Bern')
      await user.click(await within(form()).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
      await waitFor(() => expect(addition()?.textContent).toContain('Bern Bahnhof · p3'))

      await user.selectOptions(area, 'French-speaking Switzerland')

      await waitFor(() => expect(addition()?.textContent?.trim() ?? '').toBe(''))
      expect(box.value).toBe('')
    })
  })

  describe('what the playground, as a host, draws beside a field', () => {
    /*
     * Beside the pickup point an Open, as a host draws one for the record a lookup points to, and
     * beside the country a Clear (0237): each a button on the box's own line, after the box, which a
     * theme draws with the box as one field. The row has no role and no name by design, so where the
     * button sits is read from the DOM by the parts a theme selects on, starting from the button and
     * the box found by role and name.
     */
    const rowHolding = (button: HTMLElement): HTMLElement | null => {
      const beside = button.parentElement
      if (beside?.getAttribute('data-formancy-part') !== 'field-beside') return null
      const row = beside.parentElement
      return row?.getAttribute('data-formancy-part') === 'field-control-row' ? row : null
    }
    /** The row's children by part, or by tag where a child is the select itself. */
    const parts = (row: HTMLElement | null): string[] => [...(row?.children ?? [])].map((child) => child.getAttribute('data-formancy-part') ?? child.tagName)

    // Without the option passed in either pane, no row is drawn there and the feature is documented
    // and seen nowhere; a row around something other than the box, or a button outside it, is the
    // place a theme cannot join to the box. And each button is unavailable while its field is empty,
    // not missing, so the box keeps its width when an answer is picked.
    test('is a button joined to the pickup point’s box and to the country’s', async () => {
      await mounted()
      const user = userEvent.setup()

      const point = within(form()).getByRole('combobox', { name: 'Where to collect it' })
      const country = within(form()).getByRole('combobox', { name: 'Country' })

      const open = within(form()).getByRole('button', { name: 'Open the pickup point' })
      const clear = within(form()).getByRole('button', { name: 'Clear the country' })
      expect(parts(rowHolding(open)), 'the pickup point’s row').toEqual(['typeahead-anchor', 'field-beside'])
      expect(rowHolding(open)?.firstElementChild, 'the pickup point’s box').toBe(point.closest('[data-formancy-part="typeahead-anchor"]'))
      expect(parts(rowHolding(clear)), 'the country’s row').toEqual(['SELECT', 'field-beside'])
      expect(rowHolding(clear)?.firstElementChild, 'the country’s box').toBe(country)
      expect([open.getAttribute('aria-disabled'), clear.getAttribute('aria-disabled')], 'both while empty').toEqual(['true', 'true'])

      await user.type(point, 'Bern')
      await user.click(await within(form()).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
      const opened = await within(form()).findByRole('button', { name: 'Open Bern Bahnhof' })
      expect(opened, 'the same button, named for the point').toBe(open)
      expect(opened.hasAttribute('aria-disabled'), 'available once a point is chosen').toBe(false)
    })

    // A host names its own buttons, and names them in the form's language: a button still called
    // "Clear the country" beside a box labelled "Land" is a form half translated, which a host that
    // copied the playground would ship. So, switched to German, both buttons are named in
    // German, the Open by the point it opens once one is chosen.
    test('names each button in the form’s language', async () => {
      await mounted()
      const user = userEvent.setup()
      await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de')

      const point = await within(form()).findByRole('combobox', { name: 'Wo abholen' }, { timeout: 10_000 })
      expect(within(form()).queryByRole('button', { name: 'Abholort öffnen' }), 'the Open while no point is chosen').not.toBeNull()
      expect(within(form()).queryByRole('button', { name: 'Land löschen' }), 'the Clear').not.toBeNull()

      await user.type(point, 'Bern')
      await user.click(await within(form()).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
      expect(await within(form()).findByRole('button', { name: 'Bern Bahnhof öffnen' }), 'the Open once one is').toBeTruthy()
    })

    // A button that did nothing once its field held an answer only looks like one: the Open moves the
    // keyboard to the point drawn under the field, as a host's Open moves it to the record it opens,
    // and the Clear takes the answer away, which the engine hears. And the Clear keeps the keyboard
    // as the field empties: a button that left the keyboard's order as it became unavailable would
    // drop the keyboard to the page.
    test('does what it says once its field holds an answer, and keeps the keyboard', async () => {
      await mounted()
      const user = userEvent.setup()

      const point = within(form()).getByRole('combobox', { name: 'Where to collect it' })
      const country = within(form()).getByRole<HTMLSelectElement>('combobox', { name: 'Country' })

      await user.type(point, 'Bern')
      await user.click(await within(form()).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
      await user.click(await within(form()).findByRole('button', { name: 'Open Bern Bahnhof' }))
      await waitFor(() => expect(document.activeElement?.textContent, 'the Open moves the keyboard to the point').toBe('Bern Bahnhof · p3'))
      expect(document.activeElement?.closest('[data-formancy-part="field-addition"]'), 'under the field').toBe(
        point.closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]'),
      )

      const clear = within(form()).getByRole('button', { name: 'Clear the country' })
      await user.selectOptions(country, 'CH')
      await waitFor(() => expect(clear.hasAttribute('aria-disabled'), 'available once a country is chosen').toBe(false))
      expect(within(form()).queryByRole('textbox', { name: 'Canton' })).not.toBeNull()
      await user.click(clear)
      await waitFor(() => expect(country.value, 'the Clear empties the country').toBe(''))
      await waitFor(() => expect(within(form()).queryByRole('textbox', { name: 'Canton' }), 'and the engine heard it').toBeNull())
      expect(clear.getAttribute('aria-disabled'), 'unavailable again').toBe('true')
      expect(document.activeElement, 'the keyboard stays on the Clear').toBe(clear)
    })

    // The row is no fieldset, so a rule that disables the country leaves the Clear beside it
    // operable, and the engine accepts a value set on a disabled field (hazard B6a's residual). A
    // Clear that read the answer alone stayed available there and emptied a country the form had
    // made read-only, and the playground is the host the documentation's Clear is copied from. So,
    // with a rule a person can add in the Schema view, the Clear is available while the country
    // holds an answer and is enabled, unavailable once the rule disables it, and a press then
    // leaves the answer as it was.
    test('is unavailable beside a field a rule disables, and a press leaves its answer', async () => {
      await mounted()
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'Schema' }))
      const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' })
      const schema = JSON.parse(editor.value) as { model: { fields: { key: string; default?: string }[] }; logic: { rules: unknown[] } }
      const countryField = schema.model.fields.find((field) => field.key === 'country')
      expect(countryField, 'the starter no longer has the country this case locks').toBeDefined()
      countryField!.default = 'CH'
      schema.logic.rules.push({ target: 'country', kind: 'disabled', cel: 'firstName == "Locked"' })
      fireEvent.change(editor, { target: { value: JSON.stringify(schema, null, 2) } })

      const country = () => within(form()).getByRole<HTMLSelectElement>('combobox', { name: 'Country' })
      const clear = () => within(form()).getByRole('button', { name: 'Clear the country' })
      // The edited form starts in Switzerland, which tells the pane drawn from it from the one before.
      await waitFor(() => expect(country().value, 'the edited form never arrived').toBe('CH'), { timeout: 10_000 })
      expect(clear().hasAttribute('aria-disabled'), 'available while the country is enabled').toBe(false)

      await user.type(within(form()).getByRole('textbox', { name: 'First name' }), 'Locked')
      await waitFor(() => expect(country().disabled, 'the rule disables the country').toBe(true))
      expect(clear().getAttribute('aria-disabled'), 'unavailable beside a disabled country').toBe('true')
      await user.click(clear())
      expect(country().value, 'a press leaves the answer').toBe('CH')
      expect(within(form()).queryByRole('textbox', { name: 'Canton' }), 'and the engine heard nothing').not.toBeNull()
    })
  })
})

describe('going from one renderer to another', () => {
  const box = (form: HTMLElement, name = 'First name') => within(form).getByRole<HTMLInputElement>('textbox', { name })

  test('keeps the answers and what is wrong with them, since all three draw one engine, and leaves one form behind', async () => {
    // An engine for each would show an empty form where somebody had typed, which says the opposite of what the page is for. And an
    // application nobody took down would go on drawing under the new one.
    render(<App />)
    const user = userEvent.setup()
    await user.type(box(formOf('React')), 'Ada')
    await user.click(within(formOf('React')).getByRole('button', { name: /check your answers/i }))
    const missing = await waitFor(() => {
      const last = box(formOf('React'), 'Last name')
      expect(last.getAttribute('aria-invalid')).toBe('true')
      return last
    })
    expect(missing.value).toBe('')

    for (const name of ['Angular', 'Vue', 'React', 'Vue', 'Angular', 'React'] as const) {
      const form = await drawWith(name)
      expect(box(form).value, name).toBe('Ada')
      expect(box(form, 'Last name').getAttribute('aria-invalid'), name).toBe('true')
      expect(document.querySelectorAll('.sheet'), name).toHaveLength(1)
      expect(screen.getAllByRole('textbox', { name: 'First name' }), name).toHaveLength(1)
      expect(document.querySelector('formancy-playground-angular') !== null, name).toBe(name === 'Angular')
    }
  })

  test('keeps the options of a shuffled question where they stand', async () => {
    render(<App />)
    const order = (form: HTMLElement) =>
      within(within(form).getByRole('group', { name: /Add to your order/ }))
        .getAllByRole('checkbox')
        .map((option) => computeAccessibleName(option))
    const first = order(await drawWith('React'))
    expect(first.length).toBeGreaterThan(1)
    for (const name of ['Angular', 'Vue'] as const) expect(order(await drawWith(name)), name).toEqual(first)
  })

  test('leaves the keyboard on the button that was pressed', async () => {
    // Whoever compares goes back and forth, and a button that is drawn anew with each form drops the keyboard to the page.
    render(<App />)
    await userEvent.click(choiceOf('Vue'))
    await waitFor(() => expect(within(formOf('Vue')).queryByLabelText('First name')).not.toBeNull(), { timeout: 10_000 })
    expect(document.activeElement).toBe(choiceOf('Vue'))
  })
})

describe('the address', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  test.each([
    ['?with=vue', 'Vue'],
    ['?with=angular', 'Angular'],
    ['?with=react', 'React'],
    ['?with=something', 'React'],
    ['', 'React'],
  ] as const)('says what the page opens with, which is how the documentation shows it: "%s"', async (search, name) => {
    window.history.replaceState(null, '', `/${search}`)
    render(<App />)
    await waitFor(() => expect(within(formOf(name)).queryByLabelText('First name')).not.toBeNull(), { timeout: 10_000 })
    for (const other of DRAWN_WITH) expect(choiceOf(other).getAttribute('aria-pressed'), other).toBe(String(other === name))
  })
})

describe('what a visitor sees of the form', () => {
  test.each(DRAWN_WITH)('is in the Engine pane, drawn with %s', async (name) => {
    render(<App />)
    await userEvent.type(within(await drawWith(name)).getByRole('textbox', { name: 'First name' }), 'Ada')
    expect(screen.getByRole('region', { name: 'Engine' }).querySelector('pre')?.textContent).toContain('"Ada"')
  })

  test.each(DRAWN_WITH)('is what a server would be handed, once it is sent, drawn with %s', async (name) => {
    // There is no server on this page. A renderer that was not told whom to tell sent a form, and nothing one could see happened.
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Schema' }))
    const document_ = { specVersion: '1', id: 'one', title: 'One', model: { fields: [{ key: 'town', type: 'text', label: 'Town' }] } }
    fireEvent.change(screen.getByRole('textbox', { name: 'Schema' }), { target: { value: JSON.stringify(document_) } })
    const form = within(await drawWith(name, 'Town'))
    await user.type(form.getByRole('textbox', { name: 'Town' }), 'Bern')
    await user.click(form.getByRole('button', { name: /check your answers/i }))
    await user.click(await form.findByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(screen.getByText(/A server would be handed this/).parentElement?.textContent).toContain('"town": "Bern"'))
  })

  test.each(DRAWN_WITH)('is the list of what is wrong, drawn with %s', async (name) => {
    render(<App />)
    await userEvent.click(within(await drawWith(name)).getByRole('button', { name: /check your answers/i }))
    await waitFor(() => expect(document.activeElement?.getAttribute('data-formancy-part')).toBe('error-summary'))
    expect(formOf(name).contains(document.activeElement)).toBe(true)
  })
})
