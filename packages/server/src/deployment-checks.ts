import type { FastifyBaseLogger } from 'fastify'
import type { ServerDeps } from '@formancy/server-core'

/** The validators a document may name with a `check` rule, by that name: what a deployment gives `createApp` as `checks` (0086). */
export type DeploymentChecks = NonNullable<ServerDeps['checks']>

/**
 * How long a check is waited for before the answer it was asked about is refused, as with one that throws.
 *
 * Chosen, not measured, and the bound a sender's roles have (`SENDER_ROLES_BOUND_MS`), for the same reason: short of what a proxy waits
 * before it gives up on the server itself.
 */
export const CHECK_BOUND_MS = 5_000

/**
 * The deployment's checks as the server asks them: each for so long, and heard of where it fails.
 *
 * The engine refuses what a check does not answer (`check_unavailable`), which tells whoever fills the form in that it is not they who
 * are wrong. It tells nobody who could do something about it, so that is said to the log: by the check's name, with what kind of
 * fault it was, and neither the answer it was asked about nor the fault's message (0168).
 */
export function askedInTime(checks: DeploymentChecks, log: FastifyBaseLogger): DeploymentChecks {
  return Object.fromEntries(
    Object.entries(checks).map(([check, answer]) => [
      check,
      async (request) => {
        let bound: ReturnType<typeof setTimeout> | undefined
        const stalled = new Promise<never>((_resolve, reject) => {
          bound = setTimeout(() => reject(new CheckStalledError(`No answer within ${String(CHECK_BOUND_MS)} ms.`)), CHECK_BOUND_MS)
        })
        try {
          // Called inside the async function, so that one that throws is a rejection like a promise's.
          return await Promise.race([(async () => answer(request))(), stalled])
        } catch (error) {
          log.error({ event: 'check.failed', check, err: error })
          throw error
        } finally {
          clearTimeout(bound)
        }
      },
    ]),
  )
}

/** A check that had not answered when the bound came. A class of its own, since the log keeps a fault's kind and not its message. */
export class CheckStalledError extends Error {
  override readonly name = 'CheckStalledError'
}

/** A check a published form has this server ask and that it was given none for: every response with an answer there is refused. */
export class CheckMissingError extends Error {
  override readonly name = 'CheckMissingError'
}

/** A response that would have asked the deployment more often than it allows. */
export class TooManyChecksError extends Error {
  override readonly name = 'TooManyChecksError'
}

/** How often one response may ask them. A number that is none compares as neither more nor less, and would let every response ask without end. */
export function checkedChecksPerResponse(given: number | undefined): number | undefined {
  if (given !== undefined && !(Number.isInteger(given) && given >= 0)) {
    throw new Error(`checksPerResponse must be a whole number from 0 up, got ${String(given)}.`)
  }
  return given
}
