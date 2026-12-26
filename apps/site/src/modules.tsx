import type { ReactElement } from 'react'
import { DataExample } from './module-examples/data.js'
import { HealthExample } from './module-examples/health.js'
import { ReportExample } from './module-examples/report.js'
import { CARDS } from './module-cards.js'
import { READ_ON, TERMS, longDate } from './products/product.js'
import './modules.css'

/**
 * The paid modules' section of the landing page (0242): Formancy Data, Formancy Report and
 * Formancy Health, each with its promise, what it covers, a sketch of what it makes, and a
 * way to its product page and to its own demonstration.
 *
 * A file of its own because `app.tsx` is at its ceiling in `size.test.ts`, as the licence
 * section was; the section wrapper stays in the page, which owns the journey. It sits after
 * the self-hosting section and just before the licence, so the engine has told its whole
 * story first. The lede is one line, because the licence section right below it says the
 * terms in full and where to ask; said twice in a row, the paragraph read as a repeat. This is
 * the one place the landing page shows the modules (0280): the licence section's own list of
 * them is gone.
 *
 * **Each card is one item, and its terms are in it**, beside both of its links, as every
 * link to a module is (0179, 0241), the footer's too: a link is often reached alone, by tab
 * or from a list of links, and the lede above the cards does not count as its terms.
 * `site.test.tsx` holds every link to a module on the page to that. Formancy Health's card
 * names HL7's marks, so it carries HL7's sentence in its own item.
 *
 * **The words come before the sketch in each card, and are drawn before it too**: somebody
 * moving by headings lands on a module's name and then reads its sketch, rather than reading
 * one module's sketch under the previous module's heading; and somebody looking reads the name
 * first, where the sketch drawn on top had them read sketch, caption, then name (0280).
 *
 * What each card says is in `module-cards.ts`, read from the module's repository on
 * `READ_ON`; nothing here checks it again, so it is dated on the page.
 */

/** Each card's sketch, by its module's id, so a card cannot show another module's. */
const EXAMPLES: Readonly<Record<(typeof CARDS)[number]['id'], ReactElement>> = {
  data: <DataExample variant="card" />,
  report: <ReportExample variant="card" />,
  health: <HealthExample variant="card" />,
}

export function Modules(): ReactElement {
  return (
    <>
      <div className="modules-head">
        <h2>Forms over your database. Documents from your data. Records for healthcare.</h2>
        <p className="lede">
          Built on formancy and sold beside it, each under a source-available licence of its own: free to try and build with, paid in production.
        </p>
      </div>

      {/* The room the cards are laid out by: a size container, since what they need is
          the width the section leaves them beside the running submission, not the screen's. */}
      <div className="modules-room">
        <ul className="modules-cards" aria-label="The paid modules">
          {CARDS.map((card) => (
            <li key={card.id} className="module-card" data-module={card.id}>
              <div className="module-card-body">
                <h3>{card.name}</h3>
                <p className="module-card-sub">{card.subheading}</p>
                <p className="terms-pill">{TERMS}</p>
                <p className="module-card-promise">{card.promise}</p>
                <ul className="module-chips" aria-label={`What ${card.name} covers`}>
                  {card.chips.map((chip) => (
                    <li key={chip}>{chip}</li>
                  ))}
                </ul>
                <p className="module-card-links">
                  {card.links.map((link) => (
                    <a key={link.href} href={link.href}>
                      {link.label}
                    </a>
                  ))}
                </p>
                {'mark' in card && <p className="module-card-mark">{card.mark}</p>}
              </div>
              {EXAMPLES[card.id]}
            </li>
          ))}
        </ul>
      </div>

      <p className="modules-foot">
        What the cards say was read in the modules’ repositories on <time dateTime={READ_ON}>{longDate(READ_ON)}</time> or later.
      </p>
    </>
  )
}
