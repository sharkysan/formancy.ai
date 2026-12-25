import { useCallback, useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import { fetchDeadDeliveries, fetchWebhookHealth, replayDelivery } from './api.js'
import type { DeadDeliveryEntry, WebhookHealthEntry } from './api.js'

/**
 * Which destinations are failing, and what died on the way to them.
 *
 * This is the argument in
 * [0058](../../../docs/decisions/0058-a-breaker-per-destination.md) finishing.
 * The breaker's counters live on the webhook row rather than in the worker's
 * memory *so that they can be shown here* — a self-hoster has no operations
 * team watching a dashboard, so a destination that has been refusing
 * deliveries since Tuesday has to be answerable from the product. Otherwise it
 * is discovered when somebody asks why the CRM has no leads this week.
 *
 * Two things it will not do. It does not poll: a pane that refreshes itself
 * every five seconds is a pane that hides a stale reading behind a number that
 * keeps moving, and an operator looking at a failure wants it to hold still.
 * And it does not hide a replayed row — it marks it, because a list that
 * silently shrinks as you work leaves you unsure whether you pressed the right
 * one.
 */
export function WebhooksPane(): ReactElement {
  const [health, setHealth] = useState<WebhookHealthEntry[] | undefined>(undefined)
  const [dead, setDead] = useState<DeadDeliveryEntry[] | undefined>(undefined)
  const [problem, setProblem] = useState<string | undefined>(undefined)
  const [replayed, setReplayed] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState<string | undefined>(undefined)

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined)
    try {
      const [hooks, deliveries] = await Promise.all([fetchWebhookHealth(), fetchDeadDeliveries()])
      setHealth(hooks)
      setDead(deliveries)
    } catch (error) {
      // Said out loud. A pane that silently shows nothing is indistinguishable
      // from a deployment where nothing has failed, which is the one reading
      // it must never give by accident.
      setProblem(error instanceof Error ? error.message : String(error))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const replay = async (id: string): Promise<void> => {
    setBusy(id)
    setProblem(undefined)
    try {
      const outcome = await replayDelivery(id)
      if (outcome.ok) setReplayed((before) => new Set([...before, id]))
      else setProblem(outcome.message ?? 'The replay was refused.')
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <div className="wb-body wb-page">
      <div className="wb-page-header">
        <h3>Destinations</h3>
        <button type="button" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {problem === undefined ? null : (
        <p className="wb-problem" role="status">
          {problem}
        </p>
      )}

      {health === undefined ? (
        <p className="wb-empty-note">Loading…</p>
      ) : health.length === 0 ? (
        <p className="wb-empty-note">No webhooks are configured.</p>
      ) : (
        <table className="wb-table">
          <thead>
            <tr>
              <th>Destination</th>
              <th>State</th>
              <th>Failures in a row</th>
              <th>Failing since</th>
            </tr>
          </thead>
          <tbody>
            {health.map((hook) => (
              <tr key={hook.id}>
                <td>
                  <code>{hook.url}</code>
                </td>
                <td>
                  {/* The word, not a colour. A state carried only by a red dot
                      is a state somebody cannot perceive (WCAG 1.4.1). */}
                  <span className="wb-state" data-state={hook.state}>
                    {LABELS[hook.state]}
                  </span>
                </td>
                <td>{hook.consecutiveFailures}</td>
                <td>{hook.failingSince ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3 className="wb-page-subhead">Deliveries that died</h3>
      {dead === undefined ? (
        <p className="wb-empty-note">Loading…</p>
      ) : dead.length === 0 ? (
        <p className="wb-empty-note">Nothing has run out of attempts.</p>
      ) : (
        <table className="wb-table">
          <thead>
            <tr>
              <th>Submission</th>
              <th>Attempts</th>
              <th>Last error</th>
              <th> </th>
            </tr>
          </thead>
          <tbody>
            {dead.map((delivery) => (
              <tr key={delivery.id}>
                <td>
                  <code>{delivery.submissionId.slice(0, 8)}…</code>
                </td>
                <td>{delivery.attempt}</td>
                <td>{delivery.lastError ?? '—'}</td>
                <td>
                  {replayed.has(delivery.id) ? (
                    // Marked rather than removed: a list that shrinks as you
                    // work leaves you unsure which one you pressed.
                    <span className="wb-state" data-state="closed">
                      Queued again
                    </span>
                  ) : (
                    <button type="button" disabled={busy === delivery.id} onClick={() => void replay(delivery.id)}>
                      {busy === delivery.id ? 'Sending…' : `Replay ${delivery.submissionId.slice(0, 8)}`}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Plain words. "Open" means nothing to somebody who has not read the ADR. */
const LABELS: Readonly<Record<WebhookHealthEntry['state'], string>> = {
  closed: 'Working',
  'half-open': 'Trying again',
  open: 'Not delivering',
}
