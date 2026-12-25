import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleName } from 'dom-accessibility-api'
import { FORM_WORDS, FORM_WORDS_DE, FORM_WORDS_FR } from '@formancy/core/words'
import { App } from './app.js'

/**
 * One schema, two renderers side by side, on one page.
 *
 * This is the project's founding claim — a headless engine that is genuinely
 * framework-neutral — and until now it was demonstrated nowhere. Both Angular
 * packages were complete, published and mounted by no application, so parity
 * was a test result in two jsdom suites that never saw each other.
 *
 * The danger with a demo like this is that it looks right while being inert.
 * A bootstrap that throws, a plugin that stops transforming, a provider that
 * goes missing — every one of those leaves the React half rendering perfectly
 * and the other half empty, and nothing in the rest of this suite would notice,
 * because every query in it is scoped to the React region. So the assertions
 * here are specifically that the OTHER region contains a form, that it
 * contains the same fields by role and accessible name, and that its logic runs:
 * once drawn by Angular, and once by Vue, which a visitor asks for.
 *
 * Queried by role and accessible name only, which is the conformance rule
 * ([0034](../../../docs/decisions/0034-accessible-name-only.md)) and also the
 * only way to compare two renderers at all: the markup is deliberately each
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

describe.each(['Angular', 'Vue'])('React and, beside it, %s', (second) => {
  const reactPane = (): HTMLElement => screen.getByRole('region', { name: 'React' })
  const secondPane = (): HTMLElement => screen.getByRole('region', { name: second })

  /**
   * Mount the app, ask for the renderer beside React's, and wait for its half to arrive.
   *
   * Angular bootstraps asynchronously and Vue is fetched when it is asked for, so there is a moment where the page has
   * one form. Waited for by the thing that proves it mounted rather than by a timer.
   */
  const mounted = async (): Promise<void> => {
    render(<App />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Second form, drawn with' })).getByRole('button', { name: second }))
    await waitFor(
      () => {
        const found = within(secondPane()).queryByRole('textbox', { name: 'First name' })
        expect(found, `the ${second} renderer never rendered a field`).not.toBeNull()
        // Angular's form is there at first, and stands under the other's name for a moment.
        expect(document.querySelector('formancy-playground-angular') !== null).toBe(second === 'Angular')
      },
      { timeout: 10_000 },
    )
  }

  describe('the same document under both renderers', () => {
    test('the other half renders a real form, not an empty box', async () => {
      await mounted()

      // The bootstrap reports its own failure in the pane, so a broken one shows
      // up as this alert rather than as a mystery. Asserted absent, because the
      // waitFor above would otherwise be the only thing standing between a failed
      // bootstrap and a green suite.
      expect(within(secondPane()).queryByRole('alert')).toBeNull()
      expect(within(secondPane()).getByRole('textbox', { name: 'First name' })).toBeTruthy()
    })

    test('and offers the same fields as React, by role and accessible name', async () => {
      /*
       * The claim stated as an equality rather than as a spot check. If one
       * renderer drops a field type, misses a label, or names a control
       * differently, these two lists stop matching — and an accessible name is
       * exactly the right granularity, because the markup underneath is each
       * package's own on purpose.
       */
      await mounted()

      const CONTROL_ROLES = ['textbox', 'checkbox', 'combobox', 'spinbutton'] as const

      /** The accessible name of every visible control in one pane, sorted. */
      const named = (pane: HTMLElement): string[] =>
        CONTROL_ROLES.flatMap((role) =>
          within(pane)
            .queryAllByRole(role)
            .map((control) => computeAccessibleName(control)),
        )
          .filter((name) => name !== '')
          .sort()

      const react = named(reactPane())
      const other = named(secondPane())

      // Not vacuous: the demo is the form with every field type in it, so a pane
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
       * suite would see an empty pane rather than an error.
       *
       * So: a conditional field. `canton` is hidden until `country` is CH, by a
       * rule in the shared document, evaluated by the shared engine. If the
       * other pane responds to typing, the engine is wired.
       */
      await mounted()

      const other = within(secondPane())
      expect(other.queryByRole('textbox', { name: 'Canton' })).toBeNull()

      await userEvent.selectOptions(other.getByRole('combobox', { name: 'Country' }), 'CH')

      await waitFor(() => {
        expect(other.queryByRole('textbox', { name: 'Canton' })).not.toBeNull()
      })
    })

    test('and the two do not share element ids, which would break both of them', async () => {
      /*
       * Measured before it was fixed: two engines over one schema mint identical
       * ids, because they are derived from the form id. Each renderer is correct
       * about its own tree, so neither can see the collision.
       *
       * And the consequence is worse than "two elements share an id". Measured by
       * giving both engines the same form id and running this file: every one of
       * the four cases fails, because `label[for]` resolves to the FIRST matching
       * control in the document — so the second renderer's fields lose their
       * accessible names entirely and are unreachable by name, not merely
       * duplicated.
       *
       * Asserted across the whole page rather than per pane, which is the only
       * place the collision exists.
       */
      await mounted()

      const ids = [...document.querySelectorAll('[id]')].map((element) => element.id)
      const duplicated = ids.filter((id, at) => ids.indexOf(id) !== at)

      expect([...new Set(duplicated)]).toEqual([])
    })
  })

  describe('the Language switch', () => {
    test('changes both renderers’ own words, not only the form’s', async () => {
      /*
       * The switch rebuilt both engines in the chosen locale and the questions followed;
       * the Submit button under them stayed English in both panes, because the renderers'
       * own words were literals (0171). Read off the shipped catalogues rather than through
       * the function the renderers ask, which could be wrong for both in the same way. The
       * playground checks the answers before sending (0204), so the button is that one.
       */
      const user = userEvent.setup()
      await mounted()
      const end = (pane: HTMLElement, name: string) => within(pane).queryByRole('button', { name })

      for (const [locale, words] of [
        ['de', FORM_WORDS_DE],
        ['fr', FORM_WORDS_FR],
      ] as const) {
        await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), locale)

        await waitFor(
          () => {
            expect(end(reactPane(), words['review.open']), `React in ${locale}`).not.toBeNull()
            expect(end(secondPane(), words['review.open']), `${second} in ${locale}`).not.toBeNull()
          },
          { timeout: 10_000 },
        )
        expect(end(reactPane(), FORM_WORDS['review.open'])).toBeNull()
        expect(end(secondPane(), FORM_WORDS['review.open'])).toBeNull()
      }
    })
  })

  describe('what the playground, as a host, draws under a field', () => {
    // Under the pickup point, the point the answer holds, by name and code (0233): in the field's
    // own wrapper, in each renderer, and empty until a point is chosen, which a theme gives no room.
    test('is the chosen pickup point, under that field, in both renderers', async () => {
      await mounted()
      const user = userEvent.setup()

      for (const pane of [reactPane(), secondPane()]) {
        const box = within(pane).getByRole('combobox', { name: 'Where to collect it' })
        const addition = () => box.closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]')
        expect(addition()?.textContent?.trim() ?? '').toBe('')

        await user.type(box, 'Bern')
        await user.click(await within(pane).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))

        await waitFor(() => expect(addition()?.textContent).toContain('Bern Bahnhof · p3'))
      }
    })
  })

  describe('the pickup points, narrowed by the area chosen', () => {
    // *Where to collect it* reads *Area to collect it in* (0252), and the demo's source narrows by
    // it. Without `optionsReads` in the starter the source is told no area and offers Bern beside
    // Genève; without the renderer telling it, the same. Either is the documented-but-inert demo.
    test('offers only the points in the area chosen, in both renderers', async () => {
      await mounted()
      const user = userEvent.setup()

      for (const pane of [reactPane(), secondPane()]) {
        await user.selectOptions(within(pane).getByRole('combobox', { name: 'Area to collect it in' }), 'French-speaking Switzerland')
        await user.type(within(pane).getByRole('combobox', { name: 'Where to collect it' }), 'e')

        await waitFor(
          () => {
            expect(within(pane).getByRole('option', { name: 'Genève Cornavin' })).toBeTruthy()
            expect(within(pane).getByRole('option', { name: 'Lausanne Flon' })).toBeTruthy()
            expect(within(pane).queryByRole('option', { name: 'Bern Bahnhof' })).toBeNull()
          },
          { timeout: 3_000 },
        )
      }
    })

    test('empties the point chosen when the area changes, in both renderers', async () => {
      // A point chosen in the German-speaking area stayed chosen under the French-speaking one, a
      // point the list no longer offered (0253). Without the clearing in the engine, either box
      // keeps Bern Bahnhof and the line under it keeps naming it.
      await mounted()
      const user = userEvent.setup()

      for (const pane of [reactPane(), secondPane()]) {
        const area = within(pane).getByRole('combobox', { name: 'Area to collect it in' })
        const box = within(pane).getByRole<HTMLInputElement>('combobox', { name: 'Where to collect it' })
        const addition = () => box.closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]')
        await user.selectOptions(area, 'German-speaking Switzerland')
        await user.type(box, 'Bern')
        await user.click(await within(pane).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
        await waitFor(() => expect(addition()?.textContent).toContain('Bern Bahnhof · p3'))

        await user.selectOptions(area, 'French-speaking Switzerland')

        await waitFor(() => expect(addition()?.textContent?.trim() ?? '').toBe(''))
        expect(box.value).toBe('')
      }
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
    test('is a button joined to the pickup point’s box and to the country’s, in both renderers', async () => {
      await mounted()
      const user = userEvent.setup()

      for (const pane of [reactPane(), secondPane()]) {
        const where = pane === reactPane() ? 'React' : second
        const point = within(pane).getByRole('combobox', { name: 'Where to collect it' })
        const country = within(pane).getByRole('combobox', { name: 'Country' })

        const open = within(pane).getByRole('button', { name: 'Open the pickup point' })
        const clear = within(pane).getByRole('button', { name: 'Clear the country' })
        expect(parts(rowHolding(open)), `${where}: the pickup point's row`).toEqual(['typeahead-anchor', 'field-beside'])
        expect(rowHolding(open)?.firstElementChild, `${where}: the pickup point's box`).toBe(point.closest('[data-formancy-part="typeahead-anchor"]'))
        expect(parts(rowHolding(clear)), `${where}: the country's row`).toEqual(['SELECT', 'field-beside'])
        expect(rowHolding(clear)?.firstElementChild, `${where}: the country's box`).toBe(country)
        expect([open.getAttribute('aria-disabled'), clear.getAttribute('aria-disabled')], `${where}: both while empty`).toEqual(['true', 'true'])

        await user.type(point, 'Bern')
        await user.click(await within(pane).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
        const opened = await within(pane).findByRole('button', { name: 'Open Bern Bahnhof' })
        expect(opened, `${where}: the same button, named for the point`).toBe(open)
        expect(opened.hasAttribute('aria-disabled'), `${where}: available once a point is chosen`).toBe(false)
      }
    })

    // A host names its own buttons, and names them in the form's language: a button still called
    // "Clear the country" beside a box labelled "Land" is a form half translated, which a host that
    // copied the playground would ship. So, switched to German, both panes name both buttons in
    // German, the Open by the point it opens once one is chosen.
    test('names each button in the form’s language, in both renderers', async () => {
      await mounted()
      const user = userEvent.setup()
      await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de')

      for (const pane of [reactPane, secondPane]) {
        const where = pane === reactPane ? 'React' : second
        const point = await within(pane()).findByRole('combobox', { name: 'Wo abholen' }, { timeout: 10_000 })
        expect(within(pane()).queryByRole('button', { name: 'Abholort öffnen' }), `${where}: the Open while no point is chosen`).not.toBeNull()
        expect(within(pane()).queryByRole('button', { name: 'Land löschen' }), `${where}: the Clear`).not.toBeNull()

        await user.type(point, 'Bern')
        await user.click(await within(pane()).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
        expect(await within(pane()).findByRole('button', { name: 'Bern Bahnhof öffnen' }), `${where}: the Open once one is`).toBeTruthy()
      }
    })

    // A button that did nothing once its field held an answer only looks like one: the Open moves the
    // keyboard to the point drawn under the field, as a host's Open moves it to the record it opens,
    // and the Clear takes the answer away, which the engine hears. And the Clear keeps the keyboard
    // as the field empties: a button that left the keyboard's order as it became unavailable would
    // drop the keyboard to the page.
    test('does what it says once its field holds an answer, and keeps the keyboard, in both renderers', async () => {
      await mounted()
      const user = userEvent.setup()

      for (const pane of [reactPane(), secondPane()]) {
        const where = pane === reactPane() ? 'React' : second
        const point = within(pane).getByRole('combobox', { name: 'Where to collect it' })
        const country = within(pane).getByRole<HTMLSelectElement>('combobox', { name: 'Country' })

        await user.type(point, 'Bern')
        await user.click(await within(pane).findByRole('option', { name: 'Bern Bahnhof' }, { timeout: 3_000 }))
        await user.click(await within(pane).findByRole('button', { name: 'Open Bern Bahnhof' }))
        await waitFor(() => expect(document.activeElement?.textContent, `${where}: the Open moves the keyboard to the point`).toBe('Bern Bahnhof · p3'))
        expect(document.activeElement?.closest('[data-formancy-part="field-addition"]'), `${where}: under the field`).toBe(
          point.closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]'),
        )

        const clear = within(pane).getByRole('button', { name: 'Clear the country' })
        await user.selectOptions(country, 'CH')
        await waitFor(() => expect(clear.hasAttribute('aria-disabled'), `${where}: available once a country is chosen`).toBe(false))
        expect(within(pane).queryByRole('textbox', { name: 'Canton' })).not.toBeNull()
        await user.click(clear)
        await waitFor(() => expect(country.value, `${where}: the Clear empties the country`).toBe(''))
        await waitFor(() => expect(within(pane).queryByRole('textbox', { name: 'Canton' }), `${where}: and the engine heard it`).toBeNull())
        expect(clear.getAttribute('aria-disabled'), `${where}: unavailable again`).toBe('true')
        expect(document.activeElement, `${where}: the keyboard stays on the Clear`).toBe(clear)
      }
    })

    // The row is no fieldset, so a rule that disables the country leaves the Clear beside it
    // operable, and the engine accepts a value set on a disabled field (hazard B6a's residual). A
    // Clear that read the answer alone stayed available there and emptied a country the form had
    // made read-only, and the playground is the host the documentation's Clear is copied from. So,
    // with a rule a person can add in the Schema view, the Clear is available while the country
    // holds an answer and is enabled, unavailable once the rule disables it, and a press then
    // leaves the answer as it was.
    test('is unavailable beside a field a rule disables, and a press leaves its answer, in both renderers', async () => {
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

      for (const pane of [reactPane, secondPane]) {
        const where = pane === reactPane ? 'React' : second
        const country = () => within(pane()).getByRole<HTMLSelectElement>('combobox', { name: 'Country' })
        const clear = () => within(pane()).getByRole('button', { name: 'Clear the country' })
        // The edited form starts in Switzerland, which tells the pane drawn from it from the one before.
        await waitFor(() => expect(country().value, `${where}: the edited form never arrived`).toBe('CH'), { timeout: 10_000 })
        expect(clear().hasAttribute('aria-disabled'), `${where}: available while the country is enabled`).toBe(false)

        await user.type(within(pane()).getByRole('textbox', { name: 'First name' }), 'Locked')
        await waitFor(() => expect(country().disabled, `${where}: the rule disables the country`).toBe(true))
        expect(clear().getAttribute('aria-disabled'), `${where}: unavailable beside a disabled country`).toBe('true')
        await user.click(clear())
        expect(country().value, `${where}: a press leaves the answer`).toBe('CH')
        expect(within(pane()).queryByRole('textbox', { name: 'Canton' }), `${where}: and the engine heard nothing`).not.toBeNull()
      }
    })
  })
})

describe('going from Angular to Vue', () => {
  test('keeps the answers, since both draw one engine, and leaves one form behind', async () => {
    // A second engine for Vue would show an empty form where the visitor had typed, which says the opposite of what the
    // pane is for. And an application nobody took down would go on drawing under the new one.
    render(<App />)
    const other = (name: string) => screen.getByRole('region', { name })
    await waitFor(() => expect(within(other('Angular')).queryByRole('textbox', { name: 'First name' })).not.toBeNull(), { timeout: 10_000 })
    await userEvent.type(within(other('Angular')).getByRole('textbox', { name: 'First name' }), 'Ada')

    await userEvent.click(within(other('Angular')).getByRole('button', { name: 'Vue' }))
    await waitFor(
      () => {
        // Angular's form stands under Vue's name until it is taken down.
        expect(document.querySelector('formancy-playground-angular')).toBeNull()
        expect(within(other('Vue')).queryByRole('textbox', { name: 'First name' })).not.toBeNull()
      },
      { timeout: 10_000 },
    )

    expect(within(other('Vue')).getByRole<HTMLInputElement>('textbox', { name: 'First name' }).value).toBe('Ada')
    expect(within(other('Vue')).getAllByRole('textbox', { name: 'First name' })).toHaveLength(1)
    // Pressed in both places it can be chosen in, over the forms and at the form.
    for (const button of screen.getAllByRole('button', { name: 'Vue' })) expect(button.getAttribute('aria-pressed')).toBe('true')
  })
})

describe('finding the second form', () => {
  const byVue = () => screen.findByRole('region', { name: 'Vue' })
  const heading = async () => within(await byVue()).getByRole('heading', { name: 'Vue' })
  /** Where the page has put the heading, as jsdom lays nothing out: 4,000 pixels down, or beside React's form. */
  const at = (top: number) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, this.tagName === 'H3' ? top : 0, 100, this.classList.contains('body') ? 700 : 30)
    })
  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, '', '/')
  })

  test('is one press over both forms, which brings somebody to it where it is out of sight', async () => {
    // It stood under React's form, eight swipes down on a phone, and the word Vue nowhere before it.
    at(3_900)
    render(<App />)
    await userEvent.click(within(screen.getByRole('group', { name: 'Second form, drawn with' })).getByRole('button', { name: 'Vue' }))
    expect(document.activeElement).toBe(await heading())
  })

  test('and leaves the keyboard at the button where the two stand side by side', async () => {
    at(200)
    render(<App />)
    const button = within(screen.getByRole('group', { name: 'Second form, drawn with' })).getByRole('button', { name: 'Vue' })
    await userEvent.click(button)
    await byVue()
    expect(document.activeElement).toBe(button)
  })

  test('or an address, which is how the documentation shows it', async () => {
    at(3_900)
    window.history.replaceState(null, '', '/?with=vue')
    render(<App />)
    await waitFor(async () => expect(document.activeElement).toBe(await heading()))
  })
})

describe('what a visitor sees of either form', () => {
  const pane = (name: string) => within(screen.getByRole('region', { name }))
  const ready = async (name: string) => {
    render(<App />)
    if (name === 'Vue') fireEvent.click(pane('Angular').getByRole('button', { name: 'Vue' }))
    await waitFor(() => expect(within(screen.getByRole('region', { name })).queryByRole('textbox', { name: 'First name' })).not.toBeNull(), { timeout: 10_000 })
  }

  test.each(['React', 'Angular', 'Vue'])('is in the Engine pane, for the form of %s they are in', async (name) => {
    // It followed React's alone. Whoever typed into another form saw nothing move, in the pane that is there to show it.
    await ready(name)
    await userEvent.type(pane(name).getByRole('textbox', { name: 'First name' }), 'Ada')
    const engine = screen.getByRole('region', { name: 'Engine' })
    expect(within(engine).getByText(new RegExp(`^Of ${name}’s form`))).toBeTruthy()
    expect(engine.querySelector('pre')?.textContent).toContain('"Ada"')
  })

  test.each(['Angular', 'Vue'])('is the same order of a shuffled question under React and under %s', async (name) => {
    // Each engine drew its own, so the two forms differed just where somebody compares them.
    await ready(name)
    const order = (of: string) =>
      within(pane(of).getByRole('group', { name: /Add to your order/ }))
        .getAllByRole('checkbox')
        .map((box) => computeAccessibleName(box))
    expect(order(name)).toEqual(order('React'))
    expect(order(name).length).toBeGreaterThan(1)
  })

  test.each(['React', 'Angular', 'Vue'])('is the list of what is wrong, in the form of %s, though another form has one', async (name) => {
    await ready(name)
    for (const of of ['React', name]) {
      await userEvent.click(pane(of).getByRole('button', { name: /check your answers/i }))
      await waitFor(() => expect(document.activeElement?.getAttribute('data-formancy-part')).toBe('error-summary'))
      expect(screen.getByRole('region', { name: of }).contains(document.activeElement)).toBe(true)
    }
  })
})
