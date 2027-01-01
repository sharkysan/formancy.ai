import type { FastifyInstance, FastifyRequest } from 'fastify'
import { mayDraft, resumeDraft, saveDraft, startDraft } from '@formancy/server-core'
import type { Actor, ServerDeps } from '@formancy/server-core'
import { checkChallenge } from '../challenge-check.js'
import { limited } from '../rate-limits.js'
import type { Budget } from '../rate-limits.js'
import { rolesOfSender } from '../sender-roles.js'
import type { SenderRoles } from '../sender-roles.js'

/** Proves the bearer started this draft. Lower-case: Fastify normalises. */
const DRAFT_TOKEN_HEADER = 'x-formancy-draft-token'

/**
 * A respondent's draft: started, written and read back, each with the key only its starter
 * holds ([0062](../../../../docs/decisions/0062-a-draft-carries-its-own-key.md)).
 *
 * One route family per plugin, the seam `app.ts`'s size budget names. It moved when the
 * deployment's model needed lines that file had no room for.
 */
export async function draftRoutes(
  app: FastifyInstance,
  {
    deps,
    challengeSecret,
    limit,
    actorOf,
    senderRoles,
  }: {
    deps: ServerDeps
    /** Absent, the challenge is off: a draft is begun without one. */
    challengeSecret: string | undefined
    limit: Budget
    actorOf: (request: FastifyRequest) => Promise<Actor | undefined>
    /** Absent, a resumed draft goes out without roles, as a form read does (0263). */
    senderRoles: SenderRoles | undefined
  },
): Promise<void> {
  /**
   * A draft is a response begun, so whoever may not send the form may not begin one either, in the words a response is refused in. Saving
   * asks for the draft's key alone, which says that somebody was let begin it: a session lasts a quarter of an hour and a form may take
   * longer, and what is written meanwhile is not to be lost for it. Whether it may be sent is asked when it is.
   */
  const refused = async (request: FastifyRequest): Promise<boolean> => {
    const { path } = request.params as { path: string }
    const actor = (await actorOf(request)) === undefined ? 'anonymous' : 'authenticated'
    return !(await mayDraft(deps, { path, actor, origin: request.headers.origin }))
  }

  /**
   * Start a draft, and get the only key to it.
   *
   * The public plane is anonymous, so a draft has no account behind it. It was
   * previously addressed by an id the CALLER chose, with no check on either
   * route: anybody who knew or guessed an id could read a stranger's part-filled
   * form, and overwrite it — after which that person submits the substituted
   * content under their own name and nothing says otherwise
   * ([0062](../../../../docs/decisions/0062-a-draft-carries-its-own-key.md)).
   *
   * So the server picks the id and signs it, and the token comes back exactly
   * once. Losing it means losing the draft, which is the correct trade for the
   * alternative.
   */
  app.post(
    '/f/:path/drafts',
    {
      // Unauthenticated, like the submission route, and every call hands out a
      // key. Cheap per call, but nothing should be free on the public plane.
      config: { rateLimit: limited(limit, 'fallback') },
    },
    async (request, reply) => {
      if (await refused(request)) return reply.code(403).send({ error: 'forbidden' })
      const { path } = request.params as { path: string }
      // A draft is a row kept for a month. When the challenge is on, an
      // anonymous start pays for it; a later save or read stays bound to the
      // key this start hands out. Somebody signed in skips, as on a submission.
      if (challengeSecret !== undefined && (await actorOf(request)) === undefined) {
        const refusal = await checkChallenge(deps, challengeSecret, path, request)
        if (refusal !== undefined) return reply.code(400).send(refusal)
      }
      const started = await startDraft(deps, { path })
      if (started === undefined) return reply.code(404).send({ error: 'unknown_form' })
      return reply.code(201).send(started)
    },
  )

  app.put(
    '/f/:path/drafts/:draftId',
    {
      // A database row per request, reachable without an account. The submission
      // route used to be described as "the one unauthenticated write in the
      // product"; that stopped being true when drafts were exposed here, and
      // nobody moved the limit across.
      config: { rateLimit: limited(limit, 'fallback') },
    },
    async (request, reply) => {
      const { path, draftId } = request.params as { path: string; draftId: string }
      const token = request.headers[DRAFT_TOKEN_HEADER]
      if (typeof token !== 'string') {
        return reply.code(401).send({ error: 'draft_token_required' })
      }

      const saved = await saveDraft(deps, { path, draftId, token, data: request.body ?? {} })
      if (saved === undefined) return reply.code(404).send({ error: 'unknown_form' })
      if (!saved.saved) return reply.code(403).send({ error: 'draft_token_invalid' })
      // The files it names and does not hold — taken, or never received — so a page can ask for them
      // again now, rather than at the response's 422 (0271).
      return reply.send({ version: saved.version, ...(saved.unknownFiles === undefined ? {} : { unknownFiles: saved.unknownFiles }) })
    },
  )

  app.get(
    '/f/:path/drafts/:draftId',
    {
      // Limited because this is where a token would be tried one after another.
      // An HMAC is not realistically guessable, but limiting the write and
      // leaving the guess surface open is not a position worth defending.
      config: { rateLimit: limited(limit, 'fallback') },
    },
    async (request, reply) => {
      const { path, draftId } = request.params as { path: string; draftId: string }
      const token = request.headers[DRAFT_TOKEN_HEADER]
      if (typeof token !== 'string') {
        return reply.code(401).send({ error: 'draft_token_required' })
      }

      // A resume hands out the form the browser builds its engine from, so it carries the roles
      // a read of the form would, for whoever resumes it — not whoever started it (0263). Asked
      // by the use case, about the version the draft is drawn against, and before a rebind is
      // written, so a failure leaves the draft and the report of what a change took from it.
      const resumed = await resumeDraft(deps, {
        path,
        draftId,
        token,
        ...(senderRoles === undefined ? {} : { senderRoles: async () => rolesOfSender(senderRoles, { actor: await actorOf(request), request }) }),
      })
      // 404 for a wrong token as well as a missing draft. Answering differently
      // would confirm which ids exist, which is the enumeration this closed.
      if (resumed === undefined) return reply.code(404).send({ error: 'unknown_draft' })
      // Never kept by a cache: it holds a person's answers and the token their response is sent with,
      // and, with roles, what this reader holds.
      return reply.header('cache-control', 'no-store').send(resumed)
    },
  )
}
