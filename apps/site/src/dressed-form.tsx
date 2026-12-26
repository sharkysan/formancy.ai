import { useCallback, useState, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import { ErrorSummary, FormancyForm, FormancyProvider } from '@formancy/react'
import '@formancy/themes/blueprint.css'
import '@formancy/themes/dusk.css'
import '@formancy/themes/paper.css'
import '@formancy/themes/pop.css'
import { ticketEngine } from './ticket.js'

const DRESSES = [
  { theme: 'blueprint', name: 'Blueprint' },
  { theme: 'paper', name: 'Paper' },
  { theme: 'pop', name: 'Pop' },
  { theme: 'dusk', name: 'Dusk' },
] as const

/**
 * The ticket from the top of the page, to be filled in, in each of the four themes.
 *
 * Changing the dress changes one attribute and nothing else, so what somebody has typed stays. A page about a form engine that showed a
 * picture of a form would be arguing against its product.
 */
export function DressedForm(): ReactElement {
  const [{ theme }, setDress] = useState<(typeof DRESSES)[number]>(DRESSES[0])
  const [engine] = useState(() => ticketEngine('client'))
  // What was sent, until an answer is another.
  const [sent, setSent] = useState<{ readonly value: unknown; readonly total: unknown } | undefined>(undefined)
  const value = useSyncExternalStore(
    useCallback((onChange: () => void) => engine.subscribe(onChange), [engine]),
    () => engine.value(),
    () => engine.value(),
  )
  return (
    <div className="dressed">
      <div className="segments" role="group" aria-label="Theme">
        {DRESSES.map((each) => (
          <button key={each.theme} type="button" aria-pressed={each.theme === theme} onClick={() => setDress(each)}>
            {each.name}
          </button>
        ))}
      </div>
      <form className="dressed-sheet" aria-label="Conference ticket" data-formancy-theme={theme} noValidate onSubmit={(event) => event.preventDefault()}>
        <FormancyProvider engine={engine}>
          <ErrorSummary />
          <FormancyForm
            onSubmit={(outcome) => {
              if (outcome.ok) setSent({ value: engine.value(), total: (outcome.data as { total?: unknown }).total })
            }}
          />
        </FormancyProvider>
      </form>
      <p className="dressed-said" role="status">
        {sent !== undefined && sent.value === value ? `It would be sent now, for CHF ${String(sent.total)}. Nothing here leaves this page.` : ''}
      </p>
    </div>
  )
}
