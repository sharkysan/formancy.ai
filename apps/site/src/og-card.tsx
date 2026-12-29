import type { ReactElement } from 'react'
import { Mark } from './chrome.js'
import { OneOrderCards } from './one-order.js'
import './og-card.css'
import './start-og-card.css'

/**
 * The card search engines and chat apps show when somebody shares the page.
 *
 * A route in the app, and no picture somebody once exported: what it makes has to say what the page says, and the last one that was
 * exported outlived two rewrites of the headline before anybody noticed. So the order on it is the page's, in the page's own three
 * places, and `og-card.test.tsx` holds its headline to the page's.
 *
 * Two of the three are paid modules' work, and nobody can press on a picture to read whose: the sentence under the headline says that they are paid.
 *
 * **Reached only with `?og` in the URL**, so nothing about it is in the way of a visitor. `docs/images/README.md` says how to turn it into
 * `public/og.png`. Exactly 1200x630, the size Open Graph asks for, and Twitter, Slack, LinkedIn and iMessage crop from.
 */
export function OgCard(): ReactElement {
  return (
    <div className="og-card og-start" id="og-card">
      <p className="og-brand">
        <Mark />
        formancy.ai
      </p>
      <h1>Forms, data, documents.</h1>
      <p className="og-lede">An open-source form builder for your own app, with paid modules for your database and your documents.</p>
      <OneOrderCards />
    </div>
  )
}
