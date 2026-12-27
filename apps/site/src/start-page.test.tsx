import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { FIELD_TYPES } from '@formancy/spec'
import { App } from './app.js'
import { START } from './start-snippets.js'
import { ARRANGED, TICKET, TRIPS } from './ticket.js'

/** What the start page demonstrates: that somebody can do it, and that what they see is what the engine says. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the plan', () => {
  test('sends somebody through at a press, and says what came of it', async () => {
    // The drawing is hidden from who does not see it, and the sentence is read out as it changes.
    render(<App />)
    const plan = screen.getByRole('group', { name: 'Example: a conference ticket' })
    const said = () => screen.getAllByRole('status').map(({ textContent }) => textContent)
    for (const trip of TRIPS) {
      await userEvent.click(within(plan).getByRole('button', { name: trip.case }))
      expect(within(plan).getByRole('button', { name: trip.case }).getAttribute('aria-pressed')).toBe('true')
      expect(within(plan).getAllByRole('button', { pressed: true })).toHaveLength(1)
      expect(said()).toContain(trip.said)
    }
  })

  test('draws the stops as the engines have them', async () => {
    render(<App />)
    const states = (end: string) => [...document.querySelectorAll(`.plan-cell[data-end='${end}']`)].map((cell) => cell.getAttribute('data-state'))
    expect(states('server')).toEqual(['called', 'called', 'called', 'called', 'called', 'stored'])
    await userEvent.click(screen.getByRole('button', { name: 'Mistypes the email' }))
    expect(states('browser')).toEqual(['called', 'ends', 'after', 'after', 'after', 'after'])
    expect(states('server')).toEqual(states('browser'))
    await userEvent.click(screen.getByRole('button', { name: 'Changes the total' }))
    // The one that is wrong is struck out, and the server's is not.
    expect([...document.querySelectorAll('.plan-cell b')].map((total) => [total.textContent, total.hasAttribute('data-lies')])).toEqual([
      ['1', true],
      ['790', false],
      ['790', false],
    ])
  })

  test('says under each stop what was answered there, and where nobody was asked', async () => {
    // A form's first picture had no answer in it, and a mistyped email ended in a cross with the address nowhere to be seen.
    render(<App />)
    const under = () => [...document.querySelectorAll('.plan-name')].map((name) => name.querySelector('small')?.textContent ?? '')
    expect(under(), 'it opens on the total that was changed').toEqual([
      'Vera Muster',
      'vera@example.com',
      'With workshops',
      'Accessible forms',
      'worked out',
      '',
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Conference only' }))
    expect(under()).toEqual(['Vera Muster', 'vera@example.com', 'Conference', 'not asked', 'worked out', ''])
    await userEvent.click(screen.getByRole('button', { name: 'Mistypes the email' }))
    expect(under()).toEqual(['Vera Muster', 'vera@', '', '', '', 'nothing'])
    const table = within(screen.getByRole('table', { name: /^Mistypes the email/ })).getByRole('row', { name: /^Answered/ })
    expect(
      within(table)
        .getAllByRole('cell')
        .map(({ textContent }) => textContent),
    ).toEqual(['Vera Muster', 'vera@', 'nothing', 'nothing', 'nothing', ''])
  })

  test('is there in words as well, for who does not see it: what each end asks, and what is stored', async () => {
    // The sentence alone says that both agree, and not on what, nor that a mistyped email stores nothing.
    render(<App />)
    const row = (trip: string, end: string) =>
      within(within(screen.getByRole('table', { name: new RegExp(`^${trip}`) })).getByRole('row', { name: new RegExp(`^${end}`) }))
        .getAllByRole('cell')
        .map(({ textContent }) => textContent)
    await userEvent.click(screen.getByRole('button', { name: 'Conference only' }))
    expect(row('Conference only', 'Your server')).toEqual(['asked', 'asked', 'asked', 'not asked', '490', '490'])
    await userEvent.click(screen.getByRole('button', { name: 'Mistypes the email' }))
    for (const end of ['Browser', 'Your server']) {
      expect(row('Mistypes the email', end)).toEqual(['asked', 'refused', 'not reached', 'not reached', 'not reached', 'nothing'])
    }
    await userEvent.click(screen.getByRole('button', { name: 'Changes the total' }))
    expect(row('Changes the total', 'Browser')).toEqual(['asked', 'asked', 'asked', 'asked', '1', 'by the server'])
    expect(row('Changes the total', 'Your server')).toEqual(['asked', 'asked', 'asked', 'asked', '790', '790'])
  })
})

describe('the builder', () => {
  // Fetched by the page when it is wanted, and the first time that takes a test's machine longer than a question waits.
  beforeAll(() => import('./live-builder.js'))

  /** The window somebody has, as the page asks for it: wide, with a pointer that drags. */
  const at = (matches: boolean) => {
    const asked = Object.assign(new EventTarget(), { matches })
    vi.stubGlobal('matchMedia', () => asked)
    return (now: boolean) =>
      act(() => {
        asked.matches = now
        asked.dispatchEvent(new Event('change'))
      })
  }
  const section = () => within(document.querySelector<HTMLElement>('#build') ?? document.body)
  const list = async () => within(await section().findByRole('tree', { name: 'Conference ticket: web' }))
  const questions = async () => (await list()).getAllByRole('treeitem').map(({ textContent }) => textContent)

  test('is in the page where one can drag, at work on the ticket', async () => {
    // Two pictures of a drag say that it can be done, and not that it is this easy.
    at(true)
    render(<App />)
    const asked = ['Name', 'Email', 'Pass', 'Workshop', 'Total, CHF']
    expect(await questions()).toEqual(asked)
    // The same five on the form: a rule leaves the workshop out until somebody books it, and the list would name what the form does not have.
    for (const name of asked) expect(section().getAllByText(name).length, name).toBeGreaterThan(1)
    // It is there to be arranged, and a button that sends it would do nothing.
    expect(section().queryByRole('button', { name: 'Submit' })).toBeNull()
    expect(section().queryAllByRole('img')).toEqual([])
  })

  test('says what to try, sees that it was done by the keyboard as well, and takes it back', async () => {
    at(true)
    render(<App />)
    const user = userEvent.setup()
    const undo = await section().findByRole('button', { name: 'Undo' })
    expect(undo.getAttribute('aria-disabled')).toBe('true')
    expect(section().getByText('Drag Email to the right-hand edge of Name.')).toBeTruthy()

    ;(await list()).getByRole('treeitem', { name: 'Name' }).focus()
    await user.keyboard('w')
    await user.tab()
    expect(document.activeElement).toBe(within(section().getByRole('dialog')).getByRole('button', { name: 'Email' }))
    await user.keyboard('{Enter}')
    expect(section().getByText(/^Name and Email share a row\./)).toBeTruthy()
    expect(await questions()).toHaveLength(ARRANGED.model.fields.length + 1)

    undo.focus()
    await user.keyboard('{Enter}')
    expect(section().getByText('Drag Email to the right-hand edge of Name.')).toBeTruthy()
    expect(await questions()).toHaveLength(ARRANGED.model.fields.length)
    // Said to have nothing left to do and not taken from under the hand that pressed it.
    expect(document.activeElement).toBe(undo)
  })

  test('says no more what to do once it is not to be done, until the form is what it was', async () => {
    // With Email taken off the form the sentence went on asking for it to be dragged.
    at(true)
    render(<App />)
    const user = userEvent.setup()
    const task = 'Drag Email to the right-hand edge of Name.'
    await section().findByText(task)
    ;(await list()).getByRole('treeitem', { name: 'Email' }).focus()
    await user.keyboard('{Delete}')
    expect(section().queryByText(task)).toBeNull()
    // Read out as well, since the button that takes it back says nothing.
    expect(
      section()
        .getAllByRole('status')
        .map(({ textContent }) => textContent),
    ).toContain('That changed the form. Try another.')
    await user.click(section().getByRole('button', { name: 'Undo' }))
    expect(section().getByText(task)).toBeTruthy()

    // In a row of three they are side by side still.
    for (const [on, other] of [
      ['Name', 'Email'],
      ['Row with Name and Email', 'Pass'],
    ] as const) {
      ;(await list()).getByRole('treeitem', { name: on }).focus()
      await user.keyboard('w')
      await user.click(within(section().getByRole('dialog')).getByRole('button', { name: other }))
    }
    expect(section().getByText(/^Name and Email share a row\./)).toBeTruthy()
  })

  test('keeps what was typed into the form through a change of it, and the change through a narrow window', async () => {
    // Each change makes the form anew. An answer given by the keyboard went with the old one, and a window made narrow for a moment took all of it.
    const window = at(true)
    render(<App />)
    const user = userEvent.setup()
    await list()
    const name = () => section().getByRole<HTMLInputElement>('textbox', { name: 'Name' })
    name().focus()
    await user.keyboard('Ada')
    ;(await list()).getByRole('treeitem', { name: 'Name' }).focus()
    await user.keyboard('w')
    await user.click(within(section().getByRole('dialog')).getByRole('button', { name: 'Email' }))
    expect(name().value).toBe('Ada')

    window(false)
    expect(section().getAllByRole('img')).toHaveLength(2)
    expect(section().queryByRole('tree')).toBeNull()
    window(true)
    expect(section().getByText(/^Name and Email share a row\./)).toBeTruthy()
    expect(name().value).toBe('Ada')
  })

  test('is two pictures of a drag where there is no pointer to do it with, or no room', () => {
    // On a phone two questions side by side stand under each other, and a finger scrolls what it moves over.
    at(false)
    render(<App />)
    expect(section().getAllByRole('img')).toHaveLength(2)
    expect(section().queryByRole('tree')).toBeNull()
  })
})

describe('the code', () => {
  test('is the framework’s that is chosen, with the guide that goes on from it', async () => {
    render(<App />)
    for (const { framework, install, code, guide } of START) {
      await userEvent.click(within(screen.getByRole('group', { name: 'Framework' })).getByRole('button', { name: framework }))
      const boxes = [...document.querySelectorAll('#frameworks pre')].map(({ textContent }) => textContent)
      expect(boxes).toEqual([install, code, JSON.stringify(TICKET, null, 2)])
      expect(screen.getByRole('link', { name: `Quickstart for ${framework}` }).getAttribute('href')).toBe(guide)
    }
  })

  test('is chosen for the keyboard where the browser has no clipboard to write to', () => {
    // A page that was not sent over HTTPS, as a preview opened from another device: the call itself threw, and the press did nothing.
    vi.stubGlobal('navigator', {})
    render(<App />)
    const copy = screen.getByRole('button', { name: 'Copy: Install for React' })
    fireEvent.click(copy)
    expect(copy.textContent).toBe('Selected')
    expect(window.getSelection()?.toString()).toBe(START[0].install)
  })

  test('is copied as it stands, and says so only once it is', async () => {
    const written: string[] = []
    let allowed = false
    vi.stubGlobal('navigator', {
      clipboard: { writeText: (text: string) => (allowed ? Promise.resolve(void written.push(text)) : Promise.reject(new Error('no'))) },
    })
    render(<App />)
    const copy = screen.getByRole('button', { name: 'Copy: Install for React' })
    fireEvent.click(copy)
    // Where the browser refuses, the button had said nothing. The code is chosen then, so that a key copies it.
    await waitFor(() => expect(copy.textContent).toBe('Selected'))
    expect(window.getSelection()?.toString()).toBe(START[0].install)
    allowed = true
    fireEvent.click(copy)
    await waitFor(() => expect(copy.textContent).toBe('Copied'))
    expect(written).toEqual([START[0].install])
  })
})

describe('the form in its dress', () => {
  const form = () => screen.getByRole('form', { name: 'Conference ticket' })

  test('is a real one: a rule asks for the workshop, and works the total out', async () => {
    render(<App />)
    expect(within(form()).queryByRole('combobox', { name: 'Workshop' })).toBeNull()
    await userEvent.click(within(form()).getByRole('radio', { name: 'With workshops' }))
    expect(within(form()).getByRole('combobox', { name: 'Workshop' })).toBeTruthy()
    expect(within(form()).getByLabelText<HTMLInputElement>('Total, CHF').value).toBe('790')
  })

  test('wears each of the four themes, and what was typed stays', async () => {
    render(<App />)
    await userEvent.type(within(form()).getByRole('textbox', { name: 'Name' }), 'Vera')
    const themes = within(screen.getByRole('group', { name: 'Theme' })).getAllByRole('button')
    expect(themes).toHaveLength(4)
    for (const theme of themes) {
      await userEvent.click(theme)
      expect(form().getAttribute('data-formancy-theme')).toBe(theme.textContent?.toLowerCase())
      expect(within(form()).getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('Vera')
    }
  })

  test('says what would be sent, until an answer is another', async () => {
    // There is no server behind this page. A button that does nothing one can see looks broken, and "sent" would not be true.
    render(<App />)
    const user = userEvent.setup()
    await user.type(within(form()).getByRole('textbox', { name: 'Name' }), 'Vera')
    await user.type(within(form()).getByRole('textbox', { name: 'Email' }), 'vera@example.com')
    await user.click(within(form()).getByRole('radio', { name: 'Conference' }))
    await user.click(within(form()).getByRole('button', { name: 'Submit' }))
    const said = 'It would be sent now, for CHF 490. Nothing here leaves this page.'
    await waitFor(() => expect(screen.queryByText(said)).not.toBeNull())
    await user.type(within(form()).getByRole('textbox', { name: 'Name' }), '!')
    expect(screen.queryByText(said)).toBeNull()
  })
})

describe('the figures', () => {
  test('are the format’s and the catalogue’s, and each template stands under what it is for, with the link that opens it', () => {
    render(<App />)
    const templates = Object.keys(import.meta.glob('../../../templates/**/*.form.json')).length
    expect(screen.getByRole('heading', { name: `${String(templates)} forms to start from.` })).toBeTruthy()
    expect(document.querySelector('#frameworks')?.textContent).toContain(`${String(FIELD_TYPES.length)} field types`)

    // One in an area the page does not know would be missing from it, with the number over it still counting it.
    const listed = [...document.querySelectorAll<HTMLElement>('.board li')]
    expect(listed).toHaveLength(templates)
    for (const each of listed) {
      expect(within(each).getByRole('link').getAttribute('href')).toMatch(/\?template=[a-z-]+$/)
      expect(Number.parseInt(each.querySelector('span')?.textContent ?? '', 10), each.textContent ?? '').toBeGreaterThan(3)
    }
  })
})
