import type { ReactElement } from 'react'
import { Mark } from './chrome.js'
import { Plan } from './line-plan.js'
import { TRIPS } from './ticket.js'
import type { Trip } from './ticket.js'
import './og-card.css'
import './start-og-card.css'

/**
 * The card search engines and chat apps show when somebody shares the page.
 *
 * A route in the app, and no picture somebody once exported: what it makes has to say what the page says, and the last one that was
 * exported outlived two rewrites of the headline before anybody noticed. So the plan on it is the page's, worked out by the same two
 * engines, and `og-card.test.tsx` holds its headline to the page's.
 *
 * The trip is the one that says most without a word: somebody changes the total by hand, and the server stores the right one.
 *
 * **Reached only with `?og` in the URL**, so nothing about it is in the way of a visitor. `docs/images/README.md` says how to turn it into
 * `public/og.png`. Exactly 1200x630, the size Open Graph asks for, and Twitter, Slack, LinkedIn and iMessage crop from.
 */
const CHANGED: Trip = TRIPS.find(({ claims }) => claims !== undefined) ?? TRIPS[0]

export function OgCard(): ReactElement {
  return (
    <div className="og-card og-start" id="og-card">
      <p className="og-brand">
        <Mark />
        formancy.ai
      </p>
      <h1>Same rules, both ends.</h1>
      <p className="og-lede">Open-source forms for React, Angular and Vue, checked in the browser and again on your server.</p>
      <Plan trip={CHANGED} />
    </div>
  )
}
