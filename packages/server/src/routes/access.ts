import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify'
import { setFormAccess } from '@formancy/server-core'
import type { Actor, ServerDeps } from '@formancy/server-core'

/**
 * Who may submit a form, and from where: a property of the deployment, not of the document,
 * so changing it mints no version and leaves every client's schema hash standing
 * ([0044](../../../../docs/decisions/0044-access-outside-the-document.md)).
 *
 * One route family per plugin, the seam `app.ts`'s size budget names. It left `app.ts` when
 * the examples kept beside a form needed a plugin registered there (0166).
 */
export async function accessRoutes(
  app: FastifyInstance,
  {
    deps,
    requires,
  }: {
    deps: ServerDeps
    requires: (action: 'form.publish') => preHandlerAsyncHookHandler
  },
): Promise<void> {
  app.put('/f/:path/access', { preHandler: requires('form.publish') }, async (request, reply) => {
    const { path } = request.params as { path: string }
    const body = request.body as { submit?: unknown; allowedOrigins?: unknown } | null

    const submit = body?.submit
    if (submit !== 'authenticated' && submit !== 'public') {
      return reply.code(400).send({
        error: 'invalid_access',
        message: 'submit must be "authenticated" or "public".',
      })
    }

    const origins = body?.allowedOrigins
    if (origins !== undefined && !(Array.isArray(origins) && origins.every((o) => typeof o === 'string'))) {
      return reply.code(400).send({
        error: 'invalid_access',
        message: 'allowedOrigins must be an array of strings, or absent for no allowlist.',
      })
    }

    // Every item was just checked to be a string.
    const allowed: string[] | undefined = origins
    const outcome = await setFormAccess(deps, {
      path,
      submit,
      ...(allowed === undefined ? {} : { allowedOrigins: allowed }),
      // A permission change is the event a security review looks for first, so its audit row is
      // written INSIDE the change's transaction, as a publish's is, naming the access it left and the
      // one it found — a list left out above is no allowlist, and is recorded as one. Appended here
      // afterwards, a row that failed left the change in force and in no log (0279). The request's id
      // goes with it, so the row names the request log's line for this request (0168).
      actor: (request as FastifyRequest & { actor: Actor }).actor,
      requestId: request.id,
    })
    if (!outcome.ok) return reply.code(404).send({ error: 'unknown_form' })
    return reply.code(204).send()
  })
}
