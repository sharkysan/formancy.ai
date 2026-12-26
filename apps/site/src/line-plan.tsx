import { Fragment, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { TRIPS, lineOf } from './ticket.js'
import type { Line, Stop, Trip } from './ticket.js'
import './line-plan.css'

const NAMES: Readonly<Record<Line['end'], string>> = { browser: 'Browser', server: 'Your server' }

/**
 * One form as a line with a stop for each question, and two trains on it: the browser's and the server's.
 *
 * It is the page's whole argument, so it is no picture of one. Each press sends somebody's answers through two engines, made of one
 * document, and what is drawn is what each of them says.
 */
export function LinePlan(): ReactElement {
  // Counted, so that a press on the one that is chosen sends them through again: it was the first thing to press, and did nothing.
  const [{ at, nth }, send] = useState({ at: 0, nth: 0 })
  const trip = TRIPS[at] ?? TRIPS[0]

  return (
    <div className="line-plan">
      <div className="trips" role="group" aria-label="Send somebody through">
        {TRIPS.map((each, index) => (
          <button key={each.id} type="button" aria-pressed={index === at} onClick={() => send({ at: index, nth: nth + 1 })}>
            {each.does}
          </button>
        ))}
      </div>

      <p className="plan-said" role="status">
        {trip.said}
      </p>

      {/* Drawn anew with each trip, so the trains leave again. */}
      <Plan key={nth} trip={trip} />
      <PlanInWords trip={trip} />
      <p className="plan-note">No drawing: the engine runs here twice, as in a browser and as on a server.</p>
    </div>
  )
}

/** One trip as the two engines have it. Hidden from who does not see it: the sentence beside it says what it shows. */
export function Plan({ trip }: { trip: Trip }): ReactElement {
  const lines = useMemo(() => [lineOf(trip, 'browser'), lineOf(trip, 'server')] as const, [trip])
  const [browser, server] = lines
  // Where the two differ, the browser's is the one that is wrong.
  const lies = browser.stops.at(-1)?.value !== server.stops.at(-1)?.value

  return (
    <div className="plan" aria-hidden="true">
      {server.stops.map((stop, index) => (
        <span key={stop.key} className="plan-name" data-stop={index} data-passed={stop.state === 'passed' || undefined}>
          {stop.label}
        </span>
      ))}
      <span className="plan-name" data-stop={server.stops.length}>
        Stored
      </span>
      {lines.map((line) => (
        <Fragment key={line.end}>
          <span className="plan-end" data-end={line.end}>
            {NAMES[line.end]}
          </span>
          {line.stops.map((stop, index) => (
            <Cell key={stop.key} line={line} stop={stop} index={index} lies={lies && line.end === 'browser'} />
          ))}
          <span className="plan-cell" data-end={line.end} data-stop={line.stops.length} data-state={line.arrives ? 'stored' : 'after'}>
            {line.arrives && line.end === 'server' ? <b>{line.stops.at(-1)?.value}</b> : null}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

const STATES: Readonly<Record<Stop['state'], string>> = { called: 'asked', passed: 'not asked', ends: 'refused', after: 'not reached' }

/** What the plan shows, for who does not see it: a row for each end, and a column for each question. */
function PlanInWords({ trip }: { trip: Trip }): ReactElement {
  const lines = [lineOf(trip, 'browser'), lineOf(trip, 'server')]
  // In a box: a table is as wide as its words, whatever width it is given, and made a phone's page wider than the phone.
  return (
    <div className="visually-hidden">
      <table>
        <caption>{`${trip.does}: what the browser and your server make of it`}</caption>
        <thead>
          <tr>
            <th scope="col">Where</th>
            {lines[0]?.stops.map(({ key, label }) => (
              <th key={key} scope="col">
                {label}
              </th>
            ))}
            <th scope="col">Stored</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ end, stops, arrives }) => (
            <tr key={end}>
              <th scope="row">{NAMES[end]}</th>
              {stops.map(({ key, state, value }) => (
                <td key={key}>{state === 'called' && value !== undefined ? value : STATES[state]}</td>
              ))}
              <td>{!arrives ? 'nothing' : end === 'browser' ? 'by the server' : (stops.at(-1)?.value ?? 'yes')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Cell({ line, stop, index, lies }: { line: Line; stop: Stop; index: number; lies: boolean }): ReactElement {
  const called = stop.state === 'called'
  return (
    <span className="plan-cell" data-end={line.end} data-stop={index} data-state={stop.state}>
      {stop.state === 'ends' ? (
        <svg viewBox="0 0 24 24" className="plan-wrong">
          <path d="m7 7 10 10M17 7 7 17" />
        </svg>
      ) : called && stop.value !== undefined ? (
        <b data-lies={lies || undefined}>{stop.value}</b>
      ) : called ? (
        <i />
      ) : null}
    </span>
  )
}
