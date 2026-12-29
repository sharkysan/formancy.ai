import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { App } from './app.js'
import { modulesOfRuns, readQr } from './testing/read-qr.js'

/** What the start page opens on (0324): one order in a table, in a form and on an invoice, and that the three say the same. */
afterEach(cleanup)

const rows = () => within(screen.getByRole('region', { name: 'Orders' })).getAllByRole('button')
const row = (customer: string) => rows().find(({ textContent }) => textContent?.startsWith(customer)) as HTMLElement
const form = () => screen.getByRole('form', { name: /^Order / })
const amount = () => within(form()).getByRole<HTMLInputElement>('spinbutton', { name: /^Amount/ })
const invoice = () => screen.getByRole('region', { name: /^Invoice / })
const save = () => userEvent.click(within(form()).getByRole('button', { name: 'Save' }))
/** What is read out, which is what stands beside the button. */
const said = () => {
  const beside = form().querySelector('.one-said')?.textContent
  expect(screen.getAllByRole('status').map(({ textContent }) => textContent)).toContain(beside)
  return beside
}

/** What a bank's app would read from the invoice as it is drawn. */
const paid = (): readonly string[] => {
  const svg = invoice().querySelector('svg')
  const across = Number(svg?.getAttribute('viewBox')?.split(' ')[2])
  return readQr(modulesOfRuns(svg?.querySelector('path.mx-qr-modules')?.getAttribute('d') ?? '', across)).text.split('\n')
}

describe('one order in its three places', () => {
  test('a row that is chosen is in the form and on the invoice', async () => {
    // Three pictures beside each other would look the same, and say nothing about one being the other.
    render(<App />)
    expect(row('Café Entwurf').getAttribute('aria-pressed')).toBe('true')
    expect(amount().value).toBe('640')

    await userEvent.click(row('Beispiel KG'))
    expect(rows().filter((each) => each.getAttribute('aria-pressed') === 'true')).toEqual([row('Beispiel KG')])
    expect(screen.getByRole('form', { name: 'Order 1044' })).toBe(form())
    expect(said()).toBe('Order 1044 is open in the form.')
    expect(amount().value).toBe('2150')
    expect(invoice().textContent).toContain('Invoice 1044')
    expect(invoice().textContent).toContain('2’150.00')
  })

  test('what is saved is in the row and on the invoice, its payment code with it, and it is said', async () => {
    // A code that went on asking for the old amount is the mistake nobody sees on the page: a payer's bank would.
    render(<App />)
    expect([paid()[18], paid()[28], paid()[29]]).toEqual(['640.00', '000000000000000002026010423', 'Invoice 1042'])

    await userEvent.clear(amount())
    await userEvent.type(amount(), '1215.5')
    expect(invoice().textContent, 'nothing is on the invoice before it is saved').toContain('640.00')
    await save()
    expect(row('Café Entwurf').textContent).toContain('1’215.50')
    expect(invoice().textContent).toContain('1’215.50')
    expect(paid()[18]).toBe('1215.50')
    expect(said()).toBe('Saved. The table and the invoice say CHF 1’215.50.')

    // It is no longer true of what is being typed.
    await userEvent.type(amount(), '1')
    expect(said()).toBe('')
  })

  test('the Enter key saves from a box of the form', async () => {
    // It did nothing and said nothing: our own button is none that a form is sent by. On a form called a real one that reads as broken.
    render(<App />)
    await userEvent.clear(amount())
    await userEvent.type(amount(), '700{Enter}')
    expect(invoice().textContent).toContain('700.00')
  })

  test('what was typed and not saved is said to be gone when another order is chosen, and only then', async () => {
    // It went without a word, and whoever came back to the order saw the old amount.
    render(<App />)
    await userEvent.type(amount(), '7')
    await userEvent.click(row('Muster AG'))
    expect(said()).toBe('Order 1042 was not saved. Order 1041 is open in the form.')
    await userEvent.click(row('Café Entwurf'))
    expect(amount().value).toBe('640')
    expect(said()).toBe('Order 1042 is open in the form.')
  })

  test('what the form refuses goes nowhere', async () => {
    // The page says that the form is a real one. One that let an empty amount through would print an invoice for nothing.
    render(<App />)
    await userEvent.clear(amount())
    await save()
    expect(amount().getAttribute('aria-invalid')).toBe('true')
    expect(row('Café Entwurf').textContent).toContain('640.00')
    expect(invoice().textContent).toContain('640.00')
    expect(said()).toBe('')
  })
})
