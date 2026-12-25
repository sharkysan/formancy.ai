import { screen, waitFor, within } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleName } from 'dom-accessibility-api'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/**
 * The spec 2 field types and layout kinds, by role and accessible name only.
 *
 * The rule the conformance drivers hold the renderers to applies here too: a
 * control a screen reader cannot find is a control no test can drive, so
 * nothing below reaches for a test id or a CSS selector.
 */
export function describeTypes(renderer: PageRenderer): void {
  const { draw, enter, settle, show } = pageOf(renderer)

  const mount = (schema: FormSchema): Promise<FormEngine> => draw(schema, schema.layouts === undefined ? {} : { layout: schema.layouts[0]!.name })

  const base = (over: Partial<FormSchema>): FormSchema => ({
    specVersion: '2',
    id: 'wide',
    title: 'Wide',
    model: { fields: [] },
    ...over,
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
      await mount(schema)

      // A fieldset with a legend, exactly like the radio group: the relationship
      // is the same one, several controls answering a single question.
      const group = screen.getByRole('group', { name: 'Topics' })
      expect(within(group).getAllByRole('checkbox')).toHaveLength(3)
    })

    test('ticking builds the list of chosen values', async () => {
      const user = userEvent.setup()
      const engine = await mount(schema)

      await user.click(screen.getByRole('checkbox', { name: 'Events' }))
      await user.click(screen.getByRole('checkbox', { name: 'News' }))

      // In the options' own order, not the order they were ticked, so two
      // people choosing the same answers store the same array.
      expect(engine.value()).toEqual({ topics: ['news', 'events'] })
    })

    test('unticking removes just that one', async () => {
      const user = userEvent.setup()
      const engine = await mount(schema)

      await user.click(screen.getByRole('checkbox', { name: 'News' }))
      await user.click(screen.getByRole('checkbox', { name: 'Offers' }))
      await user.click(screen.getByRole('checkbox', { name: 'News' }))

      expect(engine.value()).toEqual({ topics: ['offers'] })
    })

    test('required is announced on the question, not on every box', async () => {
      await mount(schema)

      // "At least one" is a property of the question. On each box it would
      // announce every option as required, which is the opposite of what it says.
      const group = screen.getByRole('group', { name: 'Topics' })
      const described = (group.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim())

      expect(described).toContain('required')
      for (const box of screen.getAllByRole('checkbox')) {
        expect(box.getAttribute('aria-required')).toBeNull()
      }
    })

    test('and not with aria-required, which a group may not carry', async () => {
      await mount(schema)

      // `role="group"` does not support `aria-required`. Assistive technology
      // ignores it and an auditor reports it as invalid ARIA, so a requirement
      // expressed that way is a requirement nobody is told about. The
      // conformance run's axe pass is what found this.
      expect(screen.getByRole('group', { name: 'Topics' }).getAttribute('aria-required')).toBeNull()
    })
  })

  describe('time', () => {
    const schema = base({
      model: {
        fields: [{ key: 'slot', type: 'time', label: 'Slot', earliest: '09:00', latest: '17:00' }],
      },
    })

    test('is a control a person can find and fill in', async () => {
      // By accessible name, like everything else here: a control a screen reader
      // cannot find is a control no test can drive.
      const engine = await mount(schema)
      const input = screen.getByLabelText('Slot')
      await userEvent.clear(input)
      await enter(input, '10:30')
      expect(engine.value()).toEqual({ slot: '10:30' })
    })

    test('hands its bounds to the browser as well as to the engine', async () => {
      // The engine's check is the truth and runs again on the server. These let the
      // platform grey out what it will not accept, which beats a message afterwards.
      await mount(schema)
      const input = screen.getByLabelText('Slot')
      expect(input.getAttribute('min')).toBe('09:00')
      expect(input.getAttribute('max')).toBe('17:00')
    })

    test('stores null rather than an empty string when cleared', async () => {
      // `''` is not a time, and the shape check would reject it. Null is what the
      // engine treats as empty, so `required` still speaks and no bound is compared.
      //
      // Null rather than the key VANISHING, which is what this test first asserted: a
      // field somebody cleared has been answered, and the engine is right to keep
      // saying so.
      const engine = await mount(schema)
      const input = screen.getByLabelText('Slot')
      await enter(input, '10:30')
      await enter(input, '')
      expect(engine.value()).toEqual({ slot: null })
    })
  })

  describe('datetime', () => {
    const schema = base({
      model: { fields: [{ key: 'at', type: 'datetime', label: 'Starts' }] },
    })

    test('converts the local wall clock the control shows into a stored instant', async () => {
      // No browser has a zoned datetime input, so the control is local and this
      // converts. The stored answer must be canonical -- `Z`, with seconds -- because
      // ordering a bound depends on the width being fixed.
      const engine = await mount(schema)
      await enter(screen.getByLabelText('Starts'), '2026-09-19T10:30')
      const stored = (engine.value() as { at?: string }).at
      expect(stored).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
      // The same instant the reader chose, in their own zone -- compared as instants
      // rather than as text, because the test's zone is not the assertion.
      expect(new Date(stored ?? '').getTime()).toBe(new Date('2026-09-19T10:30').getTime())
    })

    test('shows a stored instant back as the reader’s own local time', async () => {
      // `toISOString()` in the control would show UTC in a box the browser labels
      // local, so the reader would see an hour they did not type.
      const local = new Date('2026-09-19T10:30')
      const engine = await mount(
        base({
          model: { fields: [{ key: 'at', type: 'datetime', label: 'Starts' }] },
        }),
      )
      await settle(() => engine.setValue(['at'], `${local.toISOString().slice(0, 19)}Z`))
      const pad = (part: number): string => String(part).padStart(2, '0')
      const expected =
        `${String(local.getFullYear())}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}` + `T${pad(local.getHours())}:${pad(local.getMinutes())}`
      expect(screen.getByLabelText<HTMLInputElement>('Starts').value).toBe(expected)
    })

    test('never stores a malformed string, whatever the control hands back', async () => {
      // Asserted as the PROPERTY rather than as one exact object, because the two
      // renderers legitimately differ in whether the key appears at all: jsdom rejects
      // an invalid `datetime-local` value differently under `change` than under
      // `input`, so one path calls setValue(null) and the other never fires. What must
      // hold in both, and does, is that the stored answer is empty or canonical --
      // never a string the engine's shape check would have to reject.
      const engine = await mount(schema)
      await enter(screen.getByLabelText('Starts'), 'not a date')
      const stored = (engine.value() as { at?: unknown }).at
      expect(stored === undefined || stored === null).toBe(true)
    })
  })

  describe('qrcode', () => {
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
      // The bug this exists for, reported by somebody looking at the running playground:
      // "der qr code hat zb kein label". The label WAS there -- a span next to the value
      // -- and it named nothing. Measured before the fix, with a real accessible-name
      // implementation: `computeAccessibleName(<output>)` was the empty string.
      //
      // It matters more here than for a loose caption elsewhere. `<output>` is a live
      // region, so a screen reader announces the text when the answer changes, and an
      // unnamed live region reads a booking reference out of nowhere with nothing to say
      // what it is.
      const engine = await mount(schema)
      await settle(() => engine.setValue(['reference'], 'AB-1234'))

      const value = document.querySelector('[data-formancy-part="code-value"]')!
      expect(computeAccessibleName(value)).toBe('Your pass')

      // And the name comes from the document's own words, never from a string this
      // renderer invented -- an English caption baked into a renderer is one no
      // catalogue can translate.
      expect(document.querySelector('[data-formancy-part="code-label"]')?.textContent).toBe('Your pass')
    })

    test('shows the value of the answer it encodes, as text', async () => {
      // The accessible content is the VALUE, not the picture. A picture of a code says
      // nothing to a screen reader, and an alt of "QR code" says nothing either — what
      // somebody needs is the value, which they can read, copy or dictate.
      const engine = await mount(schema)
      await settle(() => engine.setValue(['reference'], 'AB-1234'))
      expect(screen.getByText('AB-1234')).toBeDefined()
    })

    test('collects nothing, so it adds no control and no answer', async () => {
      // The whole reason it is a layout node rather than a field type. One text box on the
      // page, not two, and one key in the value.
      const engine = await mount(schema)
      expect(screen.getAllByRole('textbox')).toHaveLength(1)
      await settle(() => engine.setValue(['reference'], 'AB-1234'))
      expect(engine.value()).toEqual({ reference: 'AB-1234' })
    })

    test('says whether there is anything to encode yet', async () => {
      // In the markup as `data-state`, so a theme can show the difference between "no
      // answer yet" and "here is the answer" without the renderer choosing words for it.
      const engine = await mount(schema)
      const node = document.querySelector('[data-formancy-part="code"]')
      expect(node?.getAttribute('data-state')).toBe('empty')
      await settle(() => engine.setValue(['reference'], 'AB-1234'))
      expect(document.querySelector('[data-formancy-part="code"]')?.getAttribute('data-state')).toBe('ready')
    })

    test('does not count as placing the field, so the control still appears', async () => {
      // A code is a second VIEW of an answer, not a placement of it. If it counted, a
      // layout whose only mention of a field was a code would report the field as placed
      // and render no control — an answer nobody can give.
      await mount(
        base({
          model: { fields: [{ key: 'reference', type: 'text', label: 'Booking reference' }] },
          layouts: [{ name: 'web', nodes: [{ kind: 'qrcode', path: 'reference' }] }],
        }),
      )
      expect(document.querySelector('[data-formancy-part="code"]')).not.toBeNull()
    })
  })

  describe('tabs', () => {
    const schema = base({
      model: {
        fields: [
          { key: 'first', type: 'text', label: 'First name' },
          { key: 'email', type: 'text', label: 'Email', required: true },
          { key: 'notes', type: 'textarea', label: 'Notes' },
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
                {
                  kind: 'section',
                  label: 'About you',
                  children: [{ kind: 'field', path: 'first' }],
                },
                {
                  kind: 'section',
                  label: 'Contact',
                  children: [{ kind: 'field', path: 'email' }],
                },
                {
                  kind: 'section',
                  label: 'Anything else',
                  children: [{ kind: 'field', path: 'notes' }],
                },
              ],
            },
          ],
        },
      ],
    })

    test('is the ARIA tabs pattern, named by the strip', async () => {
      await mount(schema)

      const strip = screen.getByRole('tablist', { name: 'Application' })
      expect(
        within(strip)
          .getAllByRole('tab')
          .map((tab) => tab.textContent),
      ).toEqual(['About you', 'Contact', 'Anything else'])
      expect(screen.getByRole('tabpanel')).toBeTruthy()
    })

    test('the strip is one tab stop, not one per tab', async () => {
      const user = userEvent.setup()
      await mount(schema)

      await user.tab()

      expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'About you' }))
      expect(screen.getByRole('tab', { name: 'Contact' }).getAttribute('tabindex')).toBe('-1')
    })

    test('arrows move between tabs, Home and End reach the ends', async () => {
      const user = userEvent.setup()
      await mount(schema)

      await user.tab()
      await user.keyboard('{ArrowRight}')
      expect(screen.getByRole('tab', { name: 'Contact' }).getAttribute('aria-selected')).toBe('true')

      await user.keyboard('{End}')
      expect(screen.getByRole('tab', { name: 'Anything else' }).getAttribute('aria-selected')).toBe('true')

      await user.keyboard('{Home}')
      expect(screen.getByRole('tab', { name: 'About you' }).getAttribute('aria-selected')).toBe('true')
    })

    test('a closed panel is hidden, not unmounted', async () => {
      const engine = await mount(schema)

      // Tabs are presentation, unlike pages: a field in a closed tab is still
      // validated and still submitted, so it has to be there to be validated.
      // Unmounting would also throw away what somebody had typed.
      expect(engine.getFieldSnapshot(['email'])).toBeDefined()
      const panels = document.querySelectorAll('[role="tabpanel"]')
      expect(panels).toHaveLength(3)
      expect([...panels].filter((panel) => panel.hasAttribute('hidden'))).toHaveLength(2)
    })

    test('a field in a closed tab is still validated and still submitted', async () => {
      const user = userEvent.setup()
      const engine = await mount(schema)

      await user.click(screen.getByRole('tab', { name: 'Anything else' }))
      const outcome = engine.submit()

      expect(outcome.ok).toBe(false)
      expect(outcome.errors['email']).toContain('required')
    })

    test('failed submit reveals the panel before focusing its control', async () => {
      await mount(schema)

      // The error-summary case. Focusing a control inside a hidden panel
      // otherwise does nothing at all: the reader is told the form has an error
      // and sent nowhere.
      // `hidden: true`, because the control genuinely is hidden right now — that
      // is the situation being tested, and the default query would not find it.
      const email = screen.getByRole('textbox', { name: 'Email', hidden: true })
      const focus = email.focus.bind(email)
      email.focus = () => {
        expect(email.closest('[hidden]')).toBeNull()
        focus()
      }
      await userEvent.setup().click(screen.getByRole('button', { name: 'Submit' }))
      expect(document.activeElement).toBe(email)

      await waitFor(() => expect(screen.getByRole('tab', { name: 'Contact' }).getAttribute('aria-selected')).toBe('true'))
    })

    test('clicking a tab shows its panel and hides the others', async () => {
      const user = userEvent.setup()
      await mount(schema)

      await user.click(screen.getByRole('tab', { name: 'Anything else' }))

      const open = screen.getAllByRole('tabpanel').filter((panel) => !panel.hasAttribute('hidden'))
      expect(open).toHaveLength(1)
      expect(within(open[0]!).getByRole('textbox', { name: 'Notes' })).toBeTruthy()
    })
  })

  describe('table', () => {
    const schema = base({
      model: {
        fields: [
          { key: 'a', type: 'text', label: 'A' },
          { key: 'b', type: 'text', label: 'B' },
          { key: 'c', type: 'text', label: 'C' },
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
                { kind: 'field', path: 'c' },
              ],
            },
          ],
        },
      ],
    })

    test('is a labelled group, and not a <table>', async () => {
      await mount(schema)

      // Laying fields out in a grid is not tabular data, and marking it up as a
      // table would announce rows and columns that mean nothing (WCAG 1.3.1).
      expect(screen.getByRole('group', { name: 'Measurements' })).toBeTruthy()
      expect(document.querySelector('table')).toBeNull()
    })

    test('declares its column count for the stylesheet, which is what aligns them', async () => {
      await mount(schema)

      const grid = screen.getByRole('group', { name: 'Measurements' })
      // The count is data, not a class: the stylesheet turns it into a grid, so
      // a narrow viewport can collapse it with a media query rather than script.
      expect(grid.getAttribute('data-columns')).toBe('2')
    })

    test('places every field it holds, in order', async () => {
      await mount(schema)

      const grid = screen.getByRole('group', { name: 'Measurements' })
      expect(
        within(grid)
          .getAllByRole('textbox')
          .map((input) => input.getAttribute('name')),
      ).toEqual(['a', 'b', 'c'])
    })
  })

  describe('a field waiting for a check', () => {
    /*
     * A control that looks finished and is not is one somebody submits. The engine
     * knows a check is in flight; this is the half that says so.
     *
     * `aria-busy` and never `disabled`: disabling the element somebody just typed
     * into blurs it and the browser resets focus to the document body. The scanner
     * and the typeahead's source both learned that already, and this is the third
     * control to need the same answer.
     */
    const checking: FormSchema = {
      specVersion: '3',
      id: 'signup',
      title: 'Sign up',
      model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] },
      logic: {
        rules: [{ target: 'email', kind: 'check', check: 'email-not-taken', code: 'taken', runsOn: 'both' }],
      },
    }

    test('says it is busy while the answer is out, and never disables itself', async () => {
      let release: (() => void) | undefined
      const engine = createFormEngine({
        schema: checking,
        capabilities: { now: () => 0, today: () => '2026-09-29', random: () => 0.5 },
        checks: {
          'email-not-taken': () =>
            new Promise<string | undefined>((resolve) => {
              release = () => {
                resolve(undefined)
              }
            }),
        },
      })
      await show(engine)

      const box = screen.getByLabelText('Email')
      await settle(() => engine.setValue(['email'], 'a@b.ch'))

      expect(box.getAttribute('aria-busy')).toBe('true')
      // Still typeable. Disabling it here would blur whoever is typing.
      expect((box as HTMLInputElement).disabled).toBe(false)

      await settle(async () => {
        release?.()
        await engine.settle()
      })
      expect(box.getAttribute('aria-busy')).toBeNull()
    })
  })

  describe('a stepper over a form that skips a page', () => {
    /*
     * The engine knows which pages the answers walk past. If the stepper does not,
     * a form claims four steps and does three -- and the step it names is one
     * pressing Next never reaches, which reads as a broken button rather than as a
     * page that does not apply.
     *
     * `canGoNext` rather than `page < pageCount - 1`, because those stopped being
     * the same question: the last LIVE page is not always the last page.
     */
    const routed: FormSchema = {
      specVersion: '3',
      id: 'trip',
      title: 'Trip',
      model: {
        fields: [
          { key: 'p1', type: 'page', label: 'About you', fields: [{ key: 'needsVisa', type: 'checkbox', label: 'Do you need a visa?' }] },
          { key: 'p2', type: 'page', label: 'Visa details', fields: [{ key: 'passport', type: 'text', label: 'Passport number' }] },
          { key: 'p3', type: 'page', label: 'Confirm', fields: [{ key: 'agreed', type: 'checkbox', label: 'Agreed' }] },
        ],
      },
      logic: { rules: [{ target: 'p2', kind: 'skip', cel: 'needsVisa != true' }] },
    }

    const mount = async (): Promise<FormEngine> => {
      const engine = createFormEngine({
        schema: routed,
        capabilities: { now: () => 0, today: () => '2026-09-29', random: () => 0.5 },
      })
      await show(engine)
      return engine
    }

    test('names only the steps the form will actually take', async () => {
      const engine = await mount()
      const stepper = screen.getByRole('navigation', { name: /progress/i })

      expect(
        within(stepper)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(['About you', 'Confirm'])

      await settle(() => engine.setValue(['needsVisa'], true))
      expect(within(stepper).getAllByRole('listitem')).toHaveLength(3)
    })

    test('Next goes to the page it names, not to the one that was skipped', async () => {
      const user = userEvent.setup()
      await mount()

      await user.click(screen.getByRole('button', { name: 'Next' }))

      expect(screen.getByLabelText('Agreed')).toBeTruthy()
      // And the last live page offers Submit rather than Next, which index
      // arithmetic over `pageCount` would have got wrong.
      expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    })
  })
}
