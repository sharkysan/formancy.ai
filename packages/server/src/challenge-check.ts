import type { FastifyRequest } from 'fastify'
import { decodeSolution, verifySolution } from '@formancy/server-core'
import type { ServerDeps } from '@formancy/server-core'
import { CHALLENGE_HEADER } from './headers.js'

/**
 * Check a submitted solution, and spend it.
 *
 * Returns the refusal to send, or undefined when it passed. The spend is
 * separate from the verification and comes last: the stateless checks say
 * the solution is correct, and only the database can say it has not been
 * used — a correct solution stays correct, so without this one puzzle
 * would buy a thousand writes.
 *
 * Asked of an anonymous submission, of the start of a draft, and of a file
 * offer, when the challenge is on. A later write of the same draft is bound
 * to the draft's key; the bytes of a file, to the offer.
 */
export async function checkChallenge(
  deps: ServerDeps,
  challengeSecret: string,
  path: string,
  request: FastifyRequest,
): Promise<{ error: string; message: string } | undefined> {
  const header = request.headers[CHALLENGE_HEADER]
  if (typeof header !== 'string' || header === '') {
    return {
      error: 'challenge_required',
      message: `This form needs a solved challenge. Ask GET /f/:path/challenge for one and return it in ${CHALLENGE_HEADER}.`,
    }
  }

  const solution = decodeSolution(header)
  if (solution === undefined) {
    return { error: 'challenge_malformed', message: 'The challenge header is not base64 JSON.' }
  }

  const nowSeconds = Math.floor(new Date(deps.nowIso()).getTime() / 1000)
  const verified = verifySolution(challengeSecret, solution, nowSeconds, path)
  if (!verified.ok) {
    return {
      error: `challenge_${verified.reason}`,
      message: 'The challenge was not solved. Ask for a new one and try again.',
    }
  }

  // The expiry comes back from verification rather than being parsed out of
  // the salt a second time — one place reads that format.
  const spent = await deps.storage.spendChallenge(verified.challenge, new Date(verified.expiresAtSeconds * 1000).toISOString())
  if (!spent) {
    return {
      error: 'challenge_spent',
      message: 'That challenge has already been used. Each one is good for one anonymous write.',
    }
  }
  return undefined
}
