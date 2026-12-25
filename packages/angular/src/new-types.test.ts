import { provideZonelessChangeDetection } from '@angular/core'
import { computeAccessibleName } from 'dom-accessibility-api'
import { TestBed } from '@angular/core/testing'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/angular'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyForm, provideFormancy } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * The spec 2 field types and layout kinds under Angular.
 *
 * Deliberately the same assertions the React suite makes, by role and
 * accessible name only. Two renderers agreeing is the project's central claim,
 * and a claim checked in one place is a claim about one renderer.
 */
const base = (over: Partial<FormSchema>): FormSchema => ({
  specVersion: '2',
  id: 'wide',
  title: 'Wide',
  model: { fields: [] },
  ...over,
})

async function renderForm(engine: FormEngine, providers: unknown[] = []) {
  const view = await render(FormancyForm, {
    componentInputs: { layout: 'web' },
    providers: [provideZonelessChangeDetection(), provideFormancy(engine), ...(providers as never[])],
  })
  await view.fixture.whenStable()
  return view
}

const engineFor = (schema: FormSchema): FormEngine =>
  createFormEngine({
    schema,
    capabilities: { now: () => 0, today: () => '2026-09-22', random: () => 0.5 },
  })

/*
 * Compile the form once, before any test is timed.
 *
 * The first `render(FormancyForm, …)` in a file compiles the component and
 * everything the registry pulls in, and the test that happened to be first paid
 * for it: 372ms against 39ms for the one after it. Charging a one-off cost to
 * whichever case is written first is how a suite acquires a test that looks slow
 * and is not, and it is the case CI timed out on.
 *
 * Measured: 372ms to 196ms for that test. The rest is the render itself, which
 * is work these cases are actually about.
 */
beforeAll(async () => {
  await renderForm(engineFor(base({})))
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

describe('selectboxes', () => {
  const schema = base({
    model: {
      fields: [
        {
          key: 'topics',
          type: 'selectboxes',
          label: 'Topics',
          required: true,
          options: [
            { value: 'news', label: 'News' },
            { value: 'offers', label: 'Offers' },
            { value: 'events', label: 'Events' },
          ],
        },
      ],
    },
  })

  test('is a group of checkboxes with one accessible name for the question', async () => {
    const engine = engineFor(schema)
    await renderForm(engine)

    const group = screen.getByRole('group', { name: 'Topics' })
    expect(within(group).getAllByRole('checkbox')).toHaveLength(3)
  })

  test('ticking builds the list in the options own order', async () => {
    const engine = engineFor(schema)
    const view = await renderForm(engine)

    fireEvent.click(screen.getByRole('checkbox', { name: 'Events' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'News' }))
    await view.fixture.whenStable()

    // Byte-identical to what the React binding stores for the same clicks.
    expect(engine.value()).toEqual({ topics: ['news', 'events'] })
  })

  test('required is announced on the question, not on every box', async () => {
    await renderForm(engineFor(schema))

    // In the description, not as aria-required: role=group does not support
    // that attribute, so assistive technology ignores it and an auditor calls
    // it invalid ARIA. The conformance run's axe pass is what found this.
    const group = screen.getByRole('group', { name: 'Topics' })
    const described = (group.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim())

    expect(described).toContain('required')
    expect(group.getAttribute('aria-required')).toBeNull()
    for (const box of screen.getAllByRole('checkbox')) {
      expect(box.getAttribute('aria-required')).toBeNull()
    }
  })
})

describe('time', () => {
  // Near-copies of the React cases on purpose: two renderers agreeing is the claim
  // this repository rests on, and the way it stops being true is a shared helper
  // reporting that both implemented something when one had not.
  const schema = base({
    model: {
      fields: [{ key: 'slot', type: 'time', label: 'Slot', earliest: '09:00', latest: '17:00' }],
    },
  })

  test('is a control a person can find and fill in', async () => {
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    const input = screen.getByLabelText('Slot')
    fireEvent.input(input, { target: { value: '10:30' } })
    await view.fixture.whenStable()
    expect(engine.value()).toEqual({ slot: '10:30' })
  })

  test('hands its bounds to the browser as well as to the engine', async () => {
    await renderForm(engineFor(schema))
    const input = screen.getByLabelText('Slot')
    expect(input.getAttribute('min')).toBe('09:00')
    expect(input.getAttribute('max')).toBe('17:00')
  })

  test('stores null rather than an empty string when cleared', async () => {
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    const input = screen.getByLabelText('Slot')
    fireEvent.input(input, { target: { value: '10:30' } })
    fireEvent.input(input, { target: { value: '' } })
    await view.fixture.whenStable()
    expect(engine.value()).toEqual({ slot: null })
  })
})

describe('datetime', () => {
  const schema = base({
    model: { fields: [{ key: 'at', type: 'datetime', label: 'Starts' }] },
  })

  test('converts the local wall clock the control shows into a stored instant', async () => {
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    fireEvent.input(screen.getByLabelText('Starts'), { target: { value: '2026-09-19T10:30' } })
    await view.fixture.whenStable()
    const stored = (engine.value() as { at?: string }).at
    expect(stored).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    // Compared as instants, because the test's own zone is not the assertion.
    expect(new Date(stored ?? '').getTime()).toBe(new Date('2026-09-19T10:30').getTime())
  })

  test('shows a stored instant back as the reader’s own local time', async () => {
    const local = new Date('2026-09-19T10:30')
    const engine = engineFor(schema)
    engine.setValue(['at'], `${local.toISOString().slice(0, 19)}Z`)
    const view = await renderForm(engine)
    await view.fixture.whenStable()
    const pad = (part: number): string => String(part).padStart(2, '0')
    const expected =
      `${String(local.getFullYear())}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}` + `T${pad(local.getHours())}:${pad(local.getMinutes())}`
    expect(screen.getByLabelText<HTMLInputElement>('Starts').value).toBe(expected)
  })

  test('never stores a malformed string, whatever the control hands back', async () => {
    // The same property React asserts, and deliberately not the same exact object:
    // jsdom rejects an invalid `datetime-local` value differently under `input` than
    // under `change`, so one path calls setValue(null) and the other never fires.
    // What must hold in both, and does, is that the stored answer is empty or
    // canonical -- never a string the engine's shape check would have to reject.
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    fireEvent.input(screen.getByLabelText('Starts'), { target: { value: 'not a date' } })
    await view.fixture.whenStable()
    const stored = (engine.value() as { at?: unknown }).at
    expect(stored === undefined || stored === null).toBe(true)
  })
})

describe('qrcode', () => {
  // The same assertions React makes, deliberately not sharing a helper.
  const schema = base({
    model: { fields: [{ key: 'reference', type: 'text', label: 'Booking reference' }] },
    layouts: [
      {
        name: 'web',
        nodes: [
          { kind: 'field', path: 'reference' },
          { kind: 'qrcode', path: 'reference', label: 'Your pass' },
        ],
      },
    ],
  })

  test('says what the code IS, with a name attached rather than a label beside it', async () => {
    // The bug this exists for, reported against the running playground: the label was a
    // span next to the value and named nothing. Measured before the fix with a real
    // accessible-name implementation, the value's name was the empty string.
    //
    // `<output>` is a live region, so a screen reader announces the text when the answer
    // changes — an unnamed one reads a booking reference out of nowhere.
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    engine.setValue(['reference'], 'AB-1234')
    await view.fixture.whenStable()

    const value = document.querySelector('[data-formancy-part="code-value"]')!
    expect(computeAccessibleName(value)).toBe('Your pass')
    expect(document.querySelector('[data-formancy-part="code-label"]')?.textContent?.trim()).toBe('Your pass')
  })

  test('shows the value of the answer it encodes, as text', async () => {
    // The accessible content is the VALUE, not the picture: a picture of a code says
    // nothing to a screen reader, and neither does an alt of "QR code".
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    engine.setValue(['reference'], 'AB-1234')
    await view.fixture.whenStable()
    expect(screen.getByText('AB-1234')).toBeDefined()
  })

  test('collects nothing, so it adds no control and no answer', async () => {
    const engine = engineFor(schema)
    await renderForm(engine)
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    engine.setValue(['reference'], 'AB-1234')
    expect(engine.value()).toEqual({ reference: 'AB-1234' })
  })

  test('says whether there is anything to encode yet', async () => {
    // Live, which is what the component exists for: reading the snapshot from the layout
    // rendered the value once and never again, because a method call is not a signal an
    // OnPush component re-runs for.
    const engine = engineFor(schema)
    const view = await renderForm(engine)
    expect(document.querySelector('[data-formancy-part="code"]')?.getAttribute('data-state')).toBe('empty')
    engine.setValue(['reference'], 'AB-1234')
    await view.fixture.whenStable()
    expect(document.querySelector('[data-formancy-part="code"]')?.getAttribute('data-state')).toBe('ready')
  })
})

describe('tabs', () => {
  const schema = base({
    model: {
      fields: [
        { key: 'first', type: 'text', label: 'First name' },
        { key: 'email', type: 'text', label: 'Email', required: true },
      ],
    },
    layouts: [
      {
        name: 'web',
        nodes: [
          {
            kind: 'tabs',
            label: 'Application',
            children: [
              { kind: 'section', label: 'About you', children: [{ kind: 'field', path: 'first' }] },
              { kind: 'section', label: 'Contact', children: [{ kind: 'field', path: 'email' }] },
            ],
          },
        ],
      },
    ],
  })

  test('is the ARIA tabs pattern, named by the strip', async () => {
    await renderForm(engineFor(schema))

    const strip = screen.getByRole('tablist', { name: 'Application' })
    expect(
      within(strip)
        .getAllByRole('tab')
        .map((tab) => tab.textContent?.trim()),
    ).toEqual(['About you', 'Contact'])
  })

  test('the strip is one tab stop', async () => {
    await renderForm(engineFor(schema))

    expect(screen.getByRole('tab', { name: 'About you' }).getAttribute('tabindex')).toBe('0')
    expect(screen.getByRole('tab', { name: 'Contact' }).getAttribute('tabindex')).toBe('-1')
  })

  test('arrows move between tabs, and End reaches the last', async () => {
    const view = await renderForm(engineFor(schema))
    const strip = screen.getByRole('tablist', { name: 'Application' })

    fireEvent.keyDown(strip, { key: 'ArrowRight' })
    await view.fixture.whenStable()
    expect(screen.getByRole('tab', { name: 'Contact' }).getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(strip, { key: 'Home' })
    await view.fixture.whenStable()
    expect(screen.getByRole('tab', { name: 'About you' }).getAttribute('aria-selected')).toBe('true')
  })

  test('a closed panel is hidden, not removed, so its field is still validated', async () => {
    const engine = engineFor(schema)
    await renderForm(engine)

    const panels = document.querySelectorAll('[role="tabpanel"]')
    expect(panels).toHaveLength(2)
    expect([...panels].filter((panel) => panel.hasAttribute('hidden'))).toHaveLength(1)

    // Tabs are presentation, unlike pages.
    expect(engine.submit().errors['email']).toContain('required')
  })

  test('failed submit reveals the panel before focusing its control', async () => {
    const view = await renderForm(engineFor(schema))

    const email = screen.getByRole('textbox', { name: 'Email', hidden: true })
    const focus = email.focus.bind(email)
    email.focus = () => {
      expect(email.closest('[hidden]')).toBeNull()
      focus()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(email)
    await view.fixture.whenStable()

    expect(screen.getByRole('tab', { name: 'Contact' }).getAttribute('aria-selected')).toBe('true')
  })
})

describe('table', () => {
  const schema = base({
    model: {
      fields: [
        { key: 'a', type: 'text', label: 'A' },
        { key: 'b', type: 'text', label: 'B' },
      ],
    },
    layouts: [
      {
        name: 'web',
        nodes: [
          {
            kind: 'table',
            columns: 2,
            label: 'Measurements',
            children: [
              { kind: 'field', path: 'a' },
              { kind: 'field', path: 'b' },
            ],
          },
        ],
      },
    ],
  })

  test('is a labelled group and not a <table>', async () => {
    await renderForm(engineFor(schema))

    // Laying fields out in a grid is not tabular data, and marking it up as a
    // table would announce rows and columns that mean nothing (WCAG 1.3.1).
    expect(screen.getByRole('group', { name: 'Measurements' })).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
  })

  test('declares its column count for the stylesheet', async () => {
    await renderForm(engineFor(schema))

    expect(screen.getByRole('group', { name: 'Measurements' }).getAttribute('data-columns')).toBe('2')
  })
})

describe('the tag picker, which must behave as the React one does', () => {
  const tagging = (): FormSchema =>
    base({
      specVersion: '3',
      model: {
        fields: [
          {
            key: 'topics',
            type: 'selectboxes',
            label: 'Topics',
            widget: 'tagpicker',
            options: [
              { value: 'a11y', label: 'Accessibility' },
              { value: 'forms', label: 'Forms' },
              { value: 'i18n', label: 'Translation' },
            ],
          },
        ],
      },
    })

  test('narrows by typing and stores the option value', async () => {
    const engine = engineFor(tagging())
    await renderForm(engine)

    const box = screen.getByRole('combobox', { name: 'Topics' })
    fireEvent.input(box, { target: { value: 'trans' } })
    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(1)
    })
    fireEvent.click(screen.getByRole('option', { name: 'Translation' }))

    await waitFor(() => {
      expect((engine.value() as { topics?: unknown }).topics).toEqual(['i18n'])
    })
  })

  test('keeps the options own order, however they were chosen', async () => {
    const engine = engineFor(tagging())
    await renderForm(engine)
    const box = screen.getByRole('combobox', { name: 'Topics' })

    fireEvent.input(box, { target: { value: 'trans' } })
    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(1)
    })
    fireEvent.click(screen.getByRole('option', { name: 'Translation' }))
    fireEvent.input(box, { target: { value: 'access' } })
    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(1)
    })
    fireEvent.click(screen.getByRole('option', { name: 'Accessibility' }))

    await waitFor(() => {
      expect((engine.value() as { topics?: unknown }).topics).toEqual(['a11y', 'i18n'])
    })
  })

  test('a chip names its answer and removes it, by a button named after it', async () => {
    const engine = engineFor(tagging())
    engine.setValue(['topics'], ['a11y', 'i18n'])
    await renderForm(engine)

    fireEvent.click(await screen.findByRole('button', { name: /remove accessibility/i }))

    await waitFor(() => {
      expect((engine.value() as { topics?: unknown }).topics).toEqual(['i18n'])
    })
  })

  test('emits the parts a theme dresses, with the names the React renderer uses', async () => {
    const engine = engineFor(tagging())
    engine.setValue(['topics'], ['a11y'])
    await renderForm(engine)

    const parts = [...document.querySelectorAll('[data-formancy-part]')].map((element) => element.getAttribute('data-formancy-part'))
    for (const part of ['tagpicker', 'tagpicker-chips', 'tagpicker-chip', 'tagpicker-remove']) {
      expect(parts, `no ${part}`).toContain(part)
    }
  })

  /*
   * A `disabled` rule greys a field out and the field keeps its answer. The engine
   * does not refuse a value set on a disabled field, so the control's elements are
   * the only guard (hazard B6a). Both cases failed before the change, worse than in
   * React: the text box was not disabled at all, so a disabled tag picker was typed
   * into and chosen from, and its chips' remove buttons took answers away.
   */
  describe('a tag picker a rule disables', () => {
    const lockable = (): FormSchema => {
      const schema = tagging()
      return {
        ...schema,
        model: {
          fields: [...schema.model.fields, { key: 'locked', type: 'checkbox', label: 'Locked' }],
        },
        logic: { rules: [{ target: 'topics', kind: 'disabled', cel: 'locked == true' }] },
      }
    }

    test('keeps its answers: no chip can be removed and nothing typed', async () => {
      const engine = engineFor(lockable())
      engine.setValue(['topics'], ['a11y'])
      engine.setValue(['locked'], true)
      await renderForm(engine)

      // The disabled elements ARE the guard: a browser fires no click on a disabled button
      // and takes no typing into a disabled box. jsdom's `fireEvent.click` dispatches to the
      // listener regardless, so clicking here would test jsdom; React's case clicks with
      // user-event, which, like a browser, does not. This package has no user-event.
      const box = screen.getByRole('combobox', { name: 'Topics' })
      const remove = screen.getByRole('button', { name: /remove accessibility/i })
      expect(box).toHaveProperty('disabled', true)
      expect(remove).toHaveProperty('disabled', true)
      expect((engine.value() as { topics?: unknown }).topics).toEqual(['a11y'])
    })

    test('draws no list when the rule lands while the list is open', async () => {
      const engine = engineFor(lockable())
      const view = await renderForm(engine)

      const box = screen.getByRole('combobox', { name: 'Topics' })
      fireEvent.input(box, { target: { value: 'a' } })
      await waitFor(() => {
        expect(screen.getAllByRole('option').length).toBeGreaterThan(0)
      })

      // The rule lands under the open list — a host setting a value, or another field.
      engine.setValue(['locked'], true)
      await view.fixture.whenStable()

      expect(screen.queryAllByRole('option')).toEqual([])
      expect(box.getAttribute('aria-expanded')).toBe('false')
    })
  })

  test('a required one says so on its box, and points at nothing that is not there', async () => {
    // It said nowhere that it was required: decided as a group, its box carried no
    // `aria-required` and pointed at a required hint the tag picker never draws (hazard D4,
    // 0211). It is one combobox, and says it as one, as React's does.
    const schema = tagging()
    const fields = schema.model.fields.map((field) => ({ ...field, required: true }))
    const engine = engineFor({ ...schema, model: { ...schema.model, fields } })
    const view = await renderForm(engine)
    // Sent empty, so the error is drawn and named too.
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await view.fixture.whenStable()
    const box = screen.getByRole('combobox', { name: 'Topics' })

    expect(box.getAttribute('aria-required')).toBe('true')
    const named = (box.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id !== '')
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter((id) => document.getElementById(id) === null)).toEqual([])
  })
})

describe('a skipped page under Angular, which must match the React one', () => {
  const routed = (): FormSchema =>
    base({
      specVersion: '3',
      model: {
        fields: [
          { key: 'p1', type: 'page', label: 'About you', fields: [{ key: 'needsVisa', type: 'checkbox', label: 'Do you need a visa?' }] },
          { key: 'p2', type: 'page', label: 'Visa details', fields: [{ key: 'passport', type: 'text', label: 'Passport number' }] },
          { key: 'p3', type: 'page', label: 'Confirm', fields: [{ key: 'agreed', type: 'checkbox', label: 'Agreed' }] },
        ],
      },
      logic: { rules: [{ target: 'p2', kind: 'skip', cel: 'needsVisa != true' }] },
    })

  test('names only the steps the form will actually take', async () => {
    const engine = engineFor(routed())
    const view = await renderForm(engine)

    const stepper = screen.getByRole('navigation', { name: /progress/i })
    expect(
      within(stepper)
        .getAllByRole('listitem')
        .map((item) => item.textContent?.trim()),
    ).toEqual(['About you', 'Confirm'])

    engine.setValue(['needsVisa'], true)
    await view.fixture.whenStable()
    await waitFor(() => {
      expect(within(stepper).getAllByRole('listitem')).toHaveLength(3)
    })
  })

  test('Next lands on the page it names', async () => {
    const engine = engineFor(routed())
    await renderForm(engine)

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() => {
      expect(screen.getByLabelText('Agreed')).toBeTruthy()
    })
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  })
})

describe('a rating and a slider, which must behave as the React ones do', () => {
  /*
   * Spec 4's two widgets. Same assertions as
   * `packages/react/src/rating-slider.test.tsx`, by role and accessible name —
   * two renderers agreeing is this project's central claim, and a claim checked
   * in one place is a claim about one renderer.
   *
   * The conformance fixtures cannot carry these: their vocabulary is filling in
   * and clicking by accessible name, and "drag a slider" is not a sentence in
   * it. So the parity is held here, deliberately and by hand.
   */
  const scaleSchema = (widget: 'rating' | 'slider', over: Record<string, unknown> = {}): FormSchema =>
    base({
      specVersion: '4',
      model: {
        fields: [
          {
            key: 'score',
            type: 'number',
            label: 'How likely are you to recommend us',
            min: 0,
            max: 10,
            widget,
            ...over,
          } as never,
        ],
      },
    })

  test('a rating is one radio group with a value per step, named by its number', async () => {
    // The accessibility decision: eleven buttons are eleven tab stops a screen
    // reader announces as unrelated controls. A radio group is one stop whose
    // arrow keys move along the scale, which is what the control is.
    await renderForm(engineFor(scaleSchema('rating')))

    expect(screen.getByRole('radiogroup', { name: /how likely/i })).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(11)
    for (const value of ['0', '5', '10']) {
      expect(screen.getByRole('radio', { name: value }), value).toBeTruthy()
    }
  })

  test('and stores the number rather than the position', async () => {
    // A scale from 2 to 5 has four options and the second one means 3. Storing
    // the index would store 1 and be wrong in a way nothing else notices.
    const engine = engineFor(scaleSchema('rating', { min: 2, max: 5 }))
    await renderForm(engine)

    fireEvent.click(screen.getByRole('radio', { name: '3' }))

    expect(engine.value()).toEqual({ score: 3 })
  })

  test('a slider carries the field’s bounds and step, and shows its value', async () => {
    await renderForm(engineFor(scaleSchema('slider', { step: 0.5 })))
    const slider = screen.getByRole<HTMLInputElement>('slider', { name: /how likely/i })

    expect(slider.min).toBe('0')
    expect(slider.max).toBe('10')
    expect(slider.step).toBe('0.5')
    // A track with no number is a control somebody drags until it looks right.
    expect(screen.getByText('5')).toBeTruthy()
  })

  test('and tells the engine nothing until it is moved, so required still bites', async () => {
    /*
     * A range input with no value sits at its midpoint, so the thumb's position
     * is a claim about an answer that does not exist. Both renderers leave the
     * value null and show where the thumb is instead.
     */
    const engine = engineFor(scaleSchema('slider'))
    await renderForm(engine)

    expect(engine.value()).toEqual({})
    expect(screen.getByRole<HTMLInputElement>('slider').value).toBe('5')

    fireEvent.input(screen.getByRole('slider'), { target: { value: '8' } })
    expect(engine.value()).toEqual({ score: 8 })
  })

  test('and neither draws a scale it has no bounds for', async () => {
    /*
     * A scale needs both ends, and the format cannot require them: `min` and
     * `max` are optional on every number field, and making them conditional on a
     * widget would mean a document that stops validating when somebody changes
     * presentation. So the fallback is the ordinary number input rather than an
     * invented range of 1–5 or 0–100.
     */
    for (const widget of ['rating', 'slider'] as const) {
      await renderForm(engineFor(scaleSchema(widget, { min: undefined, max: undefined })))

      expect(screen.queryByRole('radiogroup'), widget).toBeNull()
      expect(screen.queryByRole('slider'), widget).toBeNull()
      expect(screen.getByRole('spinbutton', { name: /how likely/i }), widget).toBeTruthy()

      // The teardown this suite uses between cases, by hand between iterations:
      // `TestBed.resetTestingModule()` and an emptied body. Testing-library's
      // `cleanup` is not what the file imports, and calling it was the first
      // version's mistake.
      TestBed.resetTestingModule()
      document.body.innerHTML = ''
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] })
    }
  })

  test('and the parts a theme dresses carry the names the React renderer uses', async () => {
    await renderForm(engineFor(scaleSchema('rating')))
    const rating = [...document.querySelectorAll('[data-formancy-part]')].map((element) => element.getAttribute('data-formancy-part'))
    for (const part of ['rating', 'rating-step', 'rating-label']) {
      expect(rating, `no ${part}`).toContain(part)
    }

    TestBed.resetTestingModule()
    document.body.innerHTML = ''
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] })
    await renderForm(engineFor(scaleSchema('slider')))
    const slider = [...document.querySelectorAll('[data-formancy-part]')].map((element) => element.getAttribute('data-formancy-part'))
    for (const part of ['slider', 'slider-value']) {
      expect(slider, `no ${part}`).toContain(part)
    }
  })
})
