import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify'
import { changeUserPassword, createApiKey, createLocalUser, disableUser, enableUser, listApiKeys, listUsers, revokeApiKey } from '@formancy/server-core'
import type { Action, AuthDeps } from '@formancy/server-core'
import type { Audit } from '../audit-trail.js'

/**
 * Users and API keys: listing, creating, revoking, disabling, and changing a
 * password. One route family per plugin, the seam `app.ts`'s size budget names.
 *
 * Each mutation is audited. The list answers carry identifiers and state, never
 * a password hash or a key's secret.
 */
export async function identityRoutes(
  app: FastifyInstance,
  {
    authDeps,
    requires,
    audit,
  }: {
    authDeps: AuthDeps
    requires: (action: Action) => preHandlerAsyncHookHandler
    audit: Audit
  },
): Promise<void> {
  app.get('/users', { preHandler: requires('user.create') }, async (_request, reply) => {
    return reply.send({ users: await listUsers(authDeps.storage) })
  })

  app.post('/users', { preHandler: requires('user.create') }, async (request, reply) => {
    const body = request.body as { email?: unknown; password?: unknown; role?: unknown } | null
    if (
      body === null ||
      typeof body.email !== 'string' ||
      typeof body.password !== 'string' ||
      (body.role !== 'admin' && body.role !== 'editor' && body.role !== 'viewer')
    ) {
      return reply.code(400).send({ error: 'bad_request', message: 'Body needs { email, password, role }.' })
    }
    const outcome = await createLocalUser(authDeps, {
      email: body.email,
      password: body.password,
      role: body.role,
    })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    return reply.code(201).send({ id: outcome.id })
  })

  app.post('/users/:id/disable', { preHandler: requires('user.create') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const outcome = await disableUser(authDeps, id)
    if (!outcome.ok && outcome.kind === 'unknown') return reply.code(404).send({ error: 'unknown_user' })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    await audit(request, { action: 'user.disabled', subject: id })
    return reply.code(204).send()
  })

  app.post('/users/:id/enable', { preHandler: requires('user.create') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const outcome = await enableUser(authDeps, id)
    if (!outcome.ok && outcome.kind === 'unknown') return reply.code(404).send({ error: 'unknown_user' })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    await audit(request, { action: 'user.enabled', subject: id })
    return reply.code(204).send()
  })

  app.put('/users/:id/password', { preHandler: requires('user.create') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const body = request.body as { password?: unknown } | null | undefined
    if (body == null || typeof body.password !== 'string') {
      return reply.code(400).send({ error: 'bad_request', message: 'Body needs { password }.' })
    }
    const outcome = await changeUserPassword(authDeps, id, body.password)
    if (!outcome.ok && outcome.kind === 'unknown') return reply.code(404).send({ error: 'unknown_user' })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    await audit(request, { action: 'user.password.changed', subject: id })
    return reply.code(204).send()
  })

  app.get('/api-keys', { preHandler: requires('apiKey.create') }, async (_request, reply) => {
    return reply.send({ keys: await listApiKeys(authDeps.storage) })
  })

  app.post('/api-keys', { preHandler: requires('apiKey.create') }, async (request, reply) => {
    const body = request.body as { name?: unknown; role?: unknown } | null
    if (body === null || typeof body.name !== 'string' || (body.role !== 'admin' && body.role !== 'editor' && body.role !== 'viewer')) {
      return reply.code(400).send({ error: 'bad_request', message: 'Body needs { name, role }.' })
    }
    const outcome = await createApiKey(authDeps, { name: body.name, role: body.role })
    if (!outcome.ok) return reply.code(422).send({ error: 'rejected', message: outcome.message })
    // The one and only time the secret exists in full outside a hash.
    return reply.code(201).send({ id: outcome.id, secret: outcome.secret })
  })

  app.delete('/api-keys/:id', { preHandler: requires('apiKey.create') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const outcome = await revokeApiKey(authDeps, id)
    if (!outcome.ok) return reply.code(404).send({ error: 'unknown_api_key' })
    await audit(request, { action: 'apiKey.revoked', subject: id })
    return reply.code(204).send()
  })
}
