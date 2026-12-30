import { useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { FormancyForm, FormancyProvider, useSubmit } from '@formancy/react'
import '@formancy/themes/blueprint.css'
import { SwissQrCode } from './module-examples/swiss-qr-code.js'
import { OPENS_ON, ORDERS, ORDER_FORM, francs, paymentCode } from './orders.js'
import type { Order } from './orders.js'
import { TERMS } from './products/product.js'
import { engineOf } from './ticket.js'
import './one-order.css'

/**
 * One order in the three places somebody meets it: a row of a table, a form, and an invoice.
 *
 * It is what formancy and two of its modules are for (0324). So the form is one, drawn by the renderer the page is about, and what it takes is in the
 * row and on the invoice. The table and the paper are made for this page, and it says so: the modules' own are on their pages.
 *
 * Whose each of the three is stands with it in the document too, so that it is heard and reached in the order it is seen in.
 */
export function OneOrder(): ReactElement {
  const [orders, setOrders] = useState<readonly Order[]>(ORDERS)
  const [number, setNumber] = useState(OPENS_ON.number)
  const [said, say] = useState('')
  const typed = useRef(false)
  const order = orders.find((each) => each.number === number) ?? OPENS_ON

  const choose = (next: string): void => {
    if (next === number) return
    say(`${typed.current ? `Order ${number} was not saved. ` : ''}Order ${next} is open in the form.`)
    typed.current = false
    setNumber(next)
  }
  const save = (saved: Order): void => {
    say(`Saved. The table and the invoice say CHF ${francs(saved.amount)}.`)
    typed.current = false
    setOrders(orders.map((each) => (each.number === saved.number ? saved : each)))
  }

  return (
    <div className="one-order">
      <ul>
        <li>
          <Whose at="table" terms={TERMS}>
            Your database, by <a href="/products/data/">Formancy Data</a>
          </Whose>
          <OrdersTable orders={orders} chosen={number} onChoose={choose} />
        </li>
        <li>
          <Whose at="form" terms="Free and open source">
            Your forms, by formancy
          </Whose>
          <OrderForm
            key={number}
            order={order}
            said={said}
            onSave={save}
            onType={() => {
              typed.current = true
              say('')
            }}
          />
        </li>
        <li>
          <Whose at="paper" terms={TERMS}>
            Your documents, by <a href="/products/report/">Formancy Report</a>
          </Whose>
          <Invoice order={order} />
        </li>
      </ul>
      {/* Outside of what is made anew with each order, or a screen reader would hear nothing of the change. */}
      <p className="visually-hidden" role="status">
        {said}
      </p>
      <p className="one-note">
        The form is a real one. The table and the invoice are mock-ups made for this page, and not the modules themselves. Reading an order from your database
        and saving it back is Formancy Data’s part.
      </p>
      {/* The same over the modules themselves, named by both and their terms, as a link to a module is (0179). */}
      <div className="one-demo" role="group" aria-label="Formancy Data and Formancy Report, not free, paid in production">
        <a href="https://formancy.ai/report/demo/en/">Try both modules with a real database: from order to invoice</a>
        <span className="terms-pill">{TERMS}</span>
      </div>
    </div>
  )
}

/** The three alone, on the order the page opens on: the share card's. */
export function OneOrderCards(): ReactElement {
  return (
    <div className="one-order">
      <OrdersTable orders={ORDERS} chosen={OPENS_ON.number} />
      <OrderForm order={OPENS_ON} />
      <Invoice order={OPENS_ON} />
    </div>
  )
}

/** Whose a card is, with the terms beside it: next to "open source" a module's name reads as part of it (0179). */
function Whose({ at, terms, children }: { at: 'table' | 'form' | 'paper'; terms: string; children: ReactNode }): ReactElement {
  return (
    <p className={`one-whose one-whose-${at}`}>
      <span>{children}</span>
      <span className="terms-pill">{terms}</span>
    </p>
  )
}

function OrdersTable({ orders, chosen, onChoose }: { orders: readonly Order[]; chosen: string; onChoose?: (number: string) => void }): ReactElement {
  return (
    <section className="one-card one-table" aria-labelledby="one-orders">
      <p className="one-title">
        <span id="one-orders">Orders</span> <small>Choose one</small>
      </p>
      <ul>
        {orders.map(({ number, customer, status, amount }) => (
          <li key={number}>
            <button type="button" aria-pressed={number === chosen} onClick={() => onChoose?.(number)}>
              <span>
                {customer} <small>{`${number}, ${status}`}</small>
              </span>
              <span className="one-amount">{francs(amount)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The order that is chosen, in a form of its own: another order is another form. */
function OrderForm({ order, said = '', onSave, onType }: { order: Order; said?: string; onSave?: (saved: Order) => void; onType?: () => void }): ReactElement {
  const [engine] = useState(() => engineOf(ORDER_FORM, 'order', { customer: order.customer, amount: order.amount, status: order.status }))
  return (
    <FormancyProvider engine={engine}>
      <OrderSheet
        number={order.number}
        said={said}
        onType={onType}
        onSave={() => onSave?.({ ...order, ...(engine.value() as Pick<Order, 'customer' | 'amount' | 'status'>) })}
      />
    </FormancyProvider>
  )
}

/** The form with a button of the page's own, which the Enter key presses from any of its boxes. */
function OrderSheet({ number, said, onSave, onType }: { number: string; said: string; onSave: () => void; onType: (() => void) | undefined }): ReactElement {
  const submit = useSubmit()
  return (
    <form
      className="one-card one-form"
      aria-labelledby="one-form"
      data-formancy-theme="blueprint"
      noValidate
      onInput={onType}
      onSubmit={(event) => {
        event.preventDefault()
        if (submit().ok) onSave()
      }}
    >
      <p className="one-title" id="one-form">
        Order {number}
      </p>
      <FormancyForm hideSubmit />
      <p className="one-send">
        <button type="submit">Save</button>
        {/* Read out from the page's own status, which stays when the form is another. */}
        <span className="one-said" aria-hidden="true">
          {said}
        </span>
      </p>
    </form>
  )
}

function Invoice({ order }: { order: Order }): ReactElement {
  return (
    <section className="one-card one-paper" aria-labelledby="one-invoice">
      <p className="one-title" id="one-invoice">
        Invoice {order.number}
      </p>
      <p>{order.customer}</p>
      <p className="one-total">
        <span>Total, CHF</span> <strong>{francs(order.amount)}</strong>
      </p>
      <div className="one-pay">
        <span className="one-code">
          <SwissQrCode payload={paymentCode(order)} />
        </span>
        <p>Swiss QR-bill. The account is an example: do not pay it.</p>
      </div>
    </section>
  )
}
