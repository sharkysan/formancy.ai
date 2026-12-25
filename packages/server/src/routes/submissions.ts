import type { FastifyInstance, FastifyRequest } from 'fastify'
import { createSubmission, decodeSolution, formToFill, mintChallenge, verifySolution } from '@formancy/server-core'
import type { Actor, ServerDeps } from '@formancy/server-core'
import { CheckMissingError, TooManyChecksError } from '../deployment-checks.js'
import { CHALLENGE_HEADER, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from '../headers.js'
import { limited } from '../rate-limits.js'
import type { Budget } from '../rate-limits.js'
import { rolesOfSender } from '../sender-roles.js'
import type { SenderRoles } from '../sender-roles.js'

/**
 * What a respondent's browser does with a form: read it, ask for a challenge, and submit it.
 *
 * One route family per plugin, the seam `app.ts`'s size budget names. It moved when the
 * submission token needed lines that file had no room for.
 */
export async function submissionRoutes(
  app: FastifyInstance,
  {
    deps,
    challengeSecret,
    limit,
    actorOf,
    senderRoles,
  }: {
    deps: ServerDeps
    /** Absent, the challenge is off: its route answers 404 and no submission is asked for one. */
    challengeSecret: string | undefined
    limit: Budget
    actorOf: (request: FastifyRequest) => Promise<Actor | undefined>
    /** Absent, the deployment names nobody's roles: a form goes out without them and is replayed without them (0263). */
    senderRoles: SenderRoles | undefined
  },
): Promise<void> {
  const submissionLimit = limit

  /**
   * Fetch a published form. The one public route deliberately NOT rate-limited.
   *
   * Every other unauthenticated route is: submitting, starting a draft, writing
   * one, reading one, minting a challenge, asking for an upload target. Those are
   * writes, or guesses, or work somebody can demand of the server. This is the
   * read every visitor has to make before they can do anything at all.
   *
   * Limiting it by IP would refuse the form to real people sharing an address —
   * an office, a school, a phone network behind CGNAT — and the failure would
   * look like the form being broken rather than like a limit. That is a worse
   * outcome than the cheap read it would prevent.
   *
   * Written down because the asymmetry is deliberate and looks like an omission.
   *
   * It also hands out the token the response is sent with, and that changes neither half of
   * the argument: minting one is an HMAC and writes nothing, and it is not a defence against
   * anybody who can read the form, so limiting it would buy nothing (0169). What it does change
   * is that the reply is per reading: `no-store`, because a cache that kept it would hand one
   * token to everybody behind it, and only the first of them could send a response.
   *
   * And, when the deployment names senders' roles and the form asks who is filling it in, the list
   * it names this reader's, so the engine the browser builds judges the person the replay will
   * (0263). That is per reader too, and it authenticates whatever credential the read carries: for
   * an API key, a password hash's verification, the price every management route but the model's
   * already pays with no limit. A form that does not ask authenticates nothing and asks nobody.
   */
  app.get('/f/:path', async (request, reply) => {
    const { path } = request.params as { path: string }
    // Asked by the use case, and only about a form that asks: the credential is verified then and only then.
    const form = await formToFill(
      deps,
      path,
      senderRoles === undefined ? undefined : async () => rolesOfSender(senderRoles, { actor: await actorOf(request), request }),
    )
    if (form === undefined) return reply.code(404).send({ error: 'unknown_form' })
    return reply.header('cache-control', 'no-store').send({
      version: form.version,
      schemaHash: form.schemaHash,
      schema: form.schema,
      submissionToken: form.submissionToken,
      ...(form.roles === undefined ? {} : { roles: form.roles }),
    })
  })

  /**
   * A puzzle for an anonymous visitor to solve before submitting.
   *
   * Public because the form is: requiring a session to obtain a challenge for
   * an unauthenticated submission would be a circle. It is cheap to mint and
   * stateless, so handing one out costs this server a hash.
   */
  app.get(
    '/f/:path/challenge',
    {
      // One per submission attempt is the legitimate rate, so the submission
      // limit is the right one. The point of a proof of work is that the
      // ATTACKER pays; handing out unlimited puzzles for free is the one part
      // of it that costs us instead.
      config: { rateLimit: limited(submissionLimit, 'admit') },
    },
    async (request, reply) => {
      if (challengeSecret === undefined) {
        // Not configured is not an error: a deployment may decide its forms are
        // not public enough to need one, and the field should say so rather
        // than fail.
        return reply.code(404).send({ error: 'challenge_not_enabled' })
      }
      const { path } = request.params as { path: string }
      const form = await deps.storage.getFormByPath(path)
      if (form === undefined) return reply.code(404).send({ error: 'unknown_form' })

      return reply.send(
        mintChallenge({
          secret: challengeSecret,
          form: path,
          nowSeconds: Math.floor(new Date(deps.nowIso()).getTime() / 1000),
        }),
      )
    },
  )

  app.post(
    '/f/:path/submissions',
    {
      // The unauthenticated write that matters most, and no longer the only
      // one: drafts write too, and are limited the same way. Keyed by IP, which
      // is the only identity an anonymous submitter has — behind a proxy, only
      // once `trustProxy` names it; until then it is the proxy's.
      config: { rateLimit: limited(submissionLimit, 'admit') },
    },
    async (request, reply) => {
      const { path } = request.params as { path: string }
      const declaredSchemaHash = request.headers[SCHEMA_HASH_HEADER]
      if (typeof declaredSchemaHash !== 'string' || declaredSchemaHash === '') {
        return reply.code(400).send({
          error: 'missing_schema_hash',
          message: `Send the schema hash you rendered in the ${SCHEMA_HASH_HEADER} header.`,
        })
      }

      // The public plane is public, so an identity is optional here — but if one
      // is presented and valid, the access policy does not apply to it. An
      // invalid credential is treated as no credential rather than as an error:
      // this route's job is to accept submissions, not to adjudicate logins.
      const actor = await actorOf(request)
      const origin = request.headers.origin
      const token = request.headers[SUBMISSION_TOKEN_HEADER]

      // Before the engine runs, and only for a visitor who is not signed in.
      // Somebody with a session has already paid a cost the challenge is a
      // substitute for, and making them solve a puzzle as well would be
      // ceremony — while an anonymous submission is the surface this exists
      // to protect.
      if (challengeSecret !== undefined && actor === undefined) {
        const refusal = await checkChallenge(deps, challengeSecret, path, request)
        if (refusal !== undefined) return reply.code(400).send(refusal)
      }

      const outcome = await createSubmission(deps, {
        path,
        declaredSchemaHash,
        requestId: request.id,
        data: request.body ?? {},
        actor: actor === undefined ? 'anonymous' : 'authenticated',
        ...(typeof origin === 'string' ? { origin } : {}),
        // An empty header is a token, and not one this server signed: refused, never ignored.
        ...(typeof token === 'string' ? { token } : {}),
        // The deployment is asked again, and the roles the form went out with are never read back:
        // whoever sends the response now is who the replay judges, as the server sees them (0263).
        // Asked by the use case, only for a replay of a form that asks, so nothing is asked about a
        // response refused before it is judged; and after the challenge above, so a flood of
        // unsolved ones costs the deployment nothing.
        ...(senderRoles === undefined ? {} : { senderRoles: () => rolesOfSender(senderRoles, { actor, request }) }),
      })

      if (outcome.ok)
        return reply.code(201).send({ id: outcome.id, data: outcome.canonicalData, ...(outcome.leftOut === undefined ? {} : { leftOut: outcome.leftOut }) })

      switch (outcome.kind) {
        case 'unknown_form':
          return reply.code(404).send({ error: 'unknown_form' })
        case 'version_changed':
          // 409 carries the CURRENT schema so the client can re-render and
          // preserve what it can, instead of guessing why it was refused.
          return reply.code(409).send({
            error: 'FORM_VERSION_CHANGED',
            current:
              outcome.current === undefined
                ? undefined
                : {
                    version: outcome.current.version,
                    schemaHash: outcome.current.schemaHash,
                    schema: outcome.current.schema,
                  },
          })
        case 'invalid':
          // The identical error shape the client's engine produces, so server
          // errors render through the same code path as local ones.
          for (const check of outcome.checksMissing ?? []) {
            request.log.error({ event: 'check.failed', check, err: new CheckMissingError('No check of this name was given to createApp.') })
          }
          return reply.code(422).send({ error: 'invalid', errors: outcome.errors })
        case 'too_many_checks':
          request.log.error({ event: 'check.failed', err: new TooManyChecksError(`${String(outcome.asked)} asked, ${String(outcome.limit)} allowed.`) })
          return reply.code(413).send({
            error: 'too_many_checks',
            message: `This response has ${String(outcome.asked)} answers to be looked up, and the server looks up ${String(outcome.limit)} at the most. Nothing was stored.`,
          })
        case 'forbidden':
          // Deliberately says nothing about WHICH rule refused. "Not public" and
          // "not from your origin" are the same answer to someone probing.
          return reply.code(403).send({ error: 'forbidden' })
        case 'source_unavailable':
          // 503 and not 422: nothing about the submission is wrong, a list this
          // deployment owns could not vouch for it. Retryable, and the draft still
          // holds the answers — where accepting the value unchecked would store
          // something nobody can detect afterwards.
          return reply.code(503).send({ error: 'source_unavailable', source: outcome.source })
        // The three answers about the token (0169). Each says what to do next, in words a host
        // can show: none of them is the respondent's doing, and none of them loses an answer —
        // the page still holds them, and a refused attempt spends nothing.
        case 'token_required':
          return reply.code(400).send({
            error: 'submission_token_required',
            message: `This form was sent without the token it was handed out with. Read the form again and send its submissionToken in ${SUBMISSION_TOKEN_HEADER}.`,
          })
        case 'token_invalid':
          return reply.code(400).send({
            error: 'submission_token_invalid',
            message: 'This form was sent with a token the server does not recognise. Read the form again for a new one, and send the answers with it.',
          })
        case 'token_spent':
          // 409, as the resource the token names exists: the response is stored, as `id`.
          return reply.code(409).send({
            error: 'submission_token_spent',
            id: outcome.id,
            // About the response, never "these answers": a second send may carry different ones,
            // and it is the first that is kept.
            message: 'This response has already been sent, and is stored. It was not stored again.',
          })
      }
    },
  )
}

/**
 * Check a submitted solution, and spend it.
 *
 * Returns the refusal to send, or undefined when it passed. The spend is
 * separate from the verification and comes last: the stateless checks say
 * the solution is correct, and only the database can say it has not been
 * used — a correct solution stays correct, so without this one puzzle
 * would buy a thousand submissions.
 */
async function checkChallenge(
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
      message: 'That challenge has already been used. Each one is good for one submission.',
    }
  }
  return undefined
}
