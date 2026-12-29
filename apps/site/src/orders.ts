import type { FormSchema } from '@formancy/spec'

/** An order of a firm there is none of, as the start page has it in a table, in a form and on an invoice. */
export interface Order {
  readonly number: string
  /** The invoice's own, with its check digit, which the payment code carries. */
  readonly reference: string
  readonly customer: string
  readonly amount: number
  readonly status: string
}

export const ORDERS: readonly [Order, Order, ...Order[]] = [
  { number: '1041', reference: '000000000000000002026010418', customer: 'Muster AG', amount: 1290, status: 'delivered' },
  { number: '1042', reference: '000000000000000002026010423', customer: 'Café Entwurf', amount: 640, status: 'shipped' },
  { number: '1043', reference: '000000000000000002026010439', customer: 'Vorlage AG', amount: 385, status: 'open' },
  { number: '1044', reference: '000000000000000002026010447', customer: 'Beispiel KG', amount: 2150, status: 'open' },
]

/** The one the page opens on, and the share card draws. */
export const OPENS_ON = ORDERS[1]

/** The form an order is opened in. */
export const ORDER_FORM: FormSchema = {
  specVersion: '5',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'customer', type: 'text', label: 'Customer', required: true },
      { key: 'amount', type: 'number', label: 'Amount, CHF', required: true, min: 1, max: 99999 },
      { key: 'status', type: 'select', label: 'Status', required: true, options: ['open', 'shipped', 'delivered'].map((value) => ({ value, label: value })) },
    ],
  },
}

/** An amount as a Swiss invoice prints it. */
export const francs = (amount: number): string => amount.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, '’')

/**
 * The invoice's payment code, each element of SIX's Table 8 on its line: to SIX's own example account, which no bank books, and with nobody named who
 * is to pay it. `one-order.test.tsx` reads it back from what is drawn.
 */
export const paymentCode = ({ number, reference, amount }: Order): string =>
  [
    ...['SPC', '0200', '1', 'CH4431999123000889012', 'S', 'Musterwerk AG', 'Beispielweg', '1', '4053', 'Basel', 'CH'],
    ...['', '', '', '', '', '', ''],
    ...[amount.toFixed(2), 'CHF'],
    ...['', '', '', '', '', '', ''],
    ...['QRR', reference, `Invoice ${number}`, 'EPD'],
  ].join('\n')
