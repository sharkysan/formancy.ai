import { afterEach, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import type { Storage } from '@formancy/server-core'
import { API_KEY_HEADER, createApp } from './app.js'

/**
 * How a leaked key, a compromised password or a stolen session is ended without
 * rotating `FORMANCY_AUTH_SECRET`.
 *
 * Through 0.21.0 an operator listed, revoked, disabled and changed a password
 * only in SQL, and a session token kept the role it was issued with for its
 * fifteen minutes because `createSessionTokens.verify` never reloaded the user.
 * A key revoked in the table, an account disabled, a password changed, and a
 * role lowered, each has to take effect on the next request.
 */
const SECRET = 'a-test-secret-that-is-long-enough-to-sign'
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }

let app: FastifyInstance | undefined
let storage: Storage

afterEach(async () => {
  await app?.close()
  app = undefined
})

async function serve(): Promise<{ asAdmin: Record<string, string>; adminId: string }> {
  storage = createMemoryStorage()
  app = await createApp(storage, { authSecret: SECRET, bootstrapAdmin: ROOT })
  const login = await app.inject({ method: 'POST', url: '/auth/login', payload: ROOT })
  const { token } = login.json<{ token: string }>()
  const admin = await storage.getUserByEmail(ROOT.email)
  if (admin === undefined) throw new Error('bootstrap admin missing')
  return { asAdmin: { authorization: `Bearer ${token}` }, adminId: admin.id }
}

async function loginAs(email: string, password: string): Promise<{ status: number; token: string | undefined }> {
  const response = await app!.inject({ method: 'POST', url: '/auth/login', payload: { email, password } })
  const body = response.json<{ token?: string }>()
  return { status: response.statusCode, token: body.token }
}

describe('API keys', () => {
  test('are listed without the secret or its hash, and a revoked one stops authenticating on the next request', async () => {
    // A leaked editor key stayed valid until somebody wrote SQL: storage could
    // revoke, and nothing in the HTTP server called it.
    const { asAdmin } = await serve()
    const created = await app!.inject({
      method: 'POST',
      url: '/api-keys',
      headers: asAdmin,
      payload: { name: 'ci', role: 'editor' },
    })
    expect(created.statusCode).toBe(201)
    const { id, secret } = created.json<{ id: string; secret: string }>()

    const listed = await app!.inject({ method: 'GET', url: '/api-keys', headers: asAdmin })
    expect(listed.statusCode).toBe(200)
    const keys = listed.json<{ keys: Array<Record<string, unknown>> }>().keys
    expect(keys).toEqual([expect.objectContaining({ id, name: 'ci', role: 'editor', revokedAt: null })])
    expect(JSON.stringify(keys)).not.toContain(secret)
    expect(JSON.stringify(keys)).not.toMatch(/secretHash|secret_hash|passwordHash/)

    const publishBefore = await app!.inject({
      method: 'POST',
      url: '/forms',
      headers: { [API_KEY_HEADER]: secret },
      payload: {},
    })
    expect(publishBefore.statusCode).not.toBe(401)

    const revoked = await app!.inject({ method: 'DELETE', url: `/api-keys/${id}`, headers: asAdmin })
    expect(revoked.statusCode).toBe(204)

    const publishAfter = await app!.inject({
      method: 'POST',
      url: '/forms',
      headers: { [API_KEY_HEADER]: secret },
      payload: {},
    })
    expect(publishAfter.statusCode).toBe(401)

    const audit = await storage.listAudit(20)
    expect(audit.some((entry) => entry.action === 'apiKey.revoked' && entry.subject === id)).toBe(true)
  })

  test('a viewer cannot list or revoke them', async () => {
    // Listing and revoking are incident response. A viewer who can do either
    // can cut off the machines an admin issued.
    const { asAdmin } = await serve()
    await app!.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'viewer@test.ch', password: 'viewer-password-1', role: 'viewer' },
    })
    const viewer = await loginAs('viewer@test.ch', 'viewer-password-1')
    const asViewer = { authorization: `Bearer ${viewer.token}` }

    expect((await app!.inject({ method: 'GET', url: '/api-keys', headers: asViewer })).statusCode).toBe(403)
    expect((await app!.inject({ method: 'DELETE', url: '/api-keys/00000000-0000-4000-8000-000000000001', headers: asViewer })).statusCode).toBe(403)
  })
})

describe('user accounts', () => {
  test('are listed without a password hash, and a disabled account cannot sign in or use a session it already holds', async () => {
    // Disabling was SQL. A session issued before the disable kept working for
    // the rest of its fifteen minutes, because the token was the actor.
    const { asAdmin, adminId } = await serve()
    const created = await app!.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'editor@test.ch', password: 'editor-password-1', role: 'editor' },
    })
    const { id } = created.json<{ id: string }>()
    const session = await loginAs('editor@test.ch', 'editor-password-1')
    expect(session.status).toBe(200)

    const listed = await app!.inject({ method: 'GET', url: '/users', headers: asAdmin })
    expect(listed.statusCode).toBe(200)
    const users = listed.json<{ users: Array<Record<string, unknown>> }>().users
    expect(users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: adminId, email: ROOT.email, role: 'admin', disabledAt: null }),
        expect.objectContaining({ id, email: 'editor@test.ch', role: 'editor', disabledAt: null }),
      ]),
    )
    expect(JSON.stringify(users)).not.toMatch(/passwordHash|password_hash/)

    const disabled = await app!.inject({ method: 'POST', url: `/users/${id}/disable`, headers: asAdmin })
    expect(disabled.statusCode).toBe(204)

    expect((await loginAs('editor@test.ch', 'editor-password-1')).status).toBe(401)
    expect((await app!.inject({ method: 'GET', url: '/forms', headers: { authorization: `Bearer ${session.token}` } })).statusCode).toBe(401)

    const audit = await storage.listAudit(20)
    expect(audit.some((entry) => entry.action === 'user.disabled' && entry.subject === id)).toBe(true)

    const enabled = await app!.inject({ method: 'POST', url: `/users/${id}/enable`, headers: asAdmin })
    expect(enabled.statusCode).toBe(204)
    expect((await loginAs('editor@test.ch', 'editor-password-1')).status).toBe(200)
    // Re-enabling must not revive the session issued before the disable: that
    // token belonged to the compromised period.
    expect((await app!.inject({ method: 'GET', url: '/forms', headers: { authorization: `Bearer ${session.token}` } })).statusCode).toBe(401)
    expect((await storage.listAudit(20)).some((entry) => entry.action === 'user.enabled' && entry.subject === id)).toBe(true)
  })

  test('a password change takes effect at the next login and ends the sessions issued under the old one', async () => {
    // A compromised password stayed valid, and the session issued with it
    // stayed valid, until FORMANCY_AUTH_SECRET was rotated — which also
    // dropped every draft and every form's submission token.
    const { asAdmin } = await serve()
    const created = await app!.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'editor@test.ch', password: 'editor-password-1', role: 'editor' },
    })
    const { id } = created.json<{ id: string }>()
    const before = await loginAs('editor@test.ch', 'editor-password-1')

    const changed = await app!.inject({
      method: 'PUT',
      url: `/users/${id}/password`,
      headers: asAdmin,
      payload: { password: 'editor-password-2' },
    })
    expect(changed.statusCode).toBe(204)

    expect((await loginAs('editor@test.ch', 'editor-password-1')).status).toBe(401)
    expect((await loginAs('editor@test.ch', 'editor-password-2')).status).toBe(200)
    expect((await app!.inject({ method: 'GET', url: '/forms', headers: { authorization: `Bearer ${before.token}` } })).statusCode).toBe(401)

    const audit = await storage.listAudit(20)
    const entry = audit.find((row) => row.action === 'user.password.changed' && row.subject === id)
    expect(entry).toBeDefined()
    expect(JSON.stringify(entry)).not.toContain('editor-password-2')
  })

  test('a login issues the credentials version whose password it verified, not a later reload', async () => {
    // authenticateLocal reads the account, then the handler awaited the audit
    // row and looked the account up again. A password change in between
    // attached the new version to a session minted with the old password, and
    // that session survived the change.
    storage = createMemoryStorage()
    const inner = storage.getUserByEmail.bind(storage)
    let race = false
    storage.getUserByEmail = async (email) => {
      const user = await inner(email)
      if (race && email === 'editor@test.ch' && user !== undefined) {
        race = false
        // getUserByEmail on memory storage hands back the live record, so the
        // snapshot has to be copied before the password change mutates it.
        const snapshot = { ...user }
        await storage.setUserPassword(user.id, user.passwordHash)
        return snapshot
      }
      return user
    }
    app = await createApp(storage, { authSecret: SECRET, bootstrapAdmin: ROOT })
    const login = await app.inject({ method: 'POST', url: '/auth/login', payload: ROOT })
    const asAdmin = { authorization: `Bearer ${login.json<{ token: string }>().token}` }
    await app.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'editor@test.ch', password: 'editor-password-1', role: 'editor' },
    })
    race = true
    const session = await loginAs('editor@test.ch', 'editor-password-1')
    expect(session.status).toBe(200)
    expect((await storage.getUserByEmail('editor@test.ch'))?.credentialsVersion).toBe(1)
    expect((await app.inject({ method: 'GET', url: '/forms', headers: { authorization: `Bearer ${session.token}` } })).statusCode).toBe(401)
  })

  test('a session uses the role the account has now, not the one the token was issued with', async () => {
    // Lowering a role in the table left the old permission in the JWT for the
    // rest of its fifteen minutes. The next request has to read the record.
    const { asAdmin } = await serve()
    const created = await app!.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'editor@test.ch', password: 'editor-password-1', role: 'editor' },
    })
    const { id } = created.json<{ id: string }>()
    const session = await loginAs('editor@test.ch', 'editor-password-1')
    const asEditor = { authorization: `Bearer ${session.token}` }
    expect((await app!.inject({ method: 'POST', url: '/forms', headers: asEditor, payload: {} })).statusCode).not.toBe(403)

    const user = await storage.getUserByEmail('editor@test.ch')
    if (user === undefined) throw new Error('editor missing')
    await storage.insertUser({ ...user, id, role: 'viewer' })

    expect((await app!.inject({ method: 'POST', url: '/forms', headers: asEditor, payload: {} })).statusCode).toBe(403)
    expect((await app!.inject({ method: 'GET', url: '/forms', headers: asEditor })).statusCode).toBe(200)
  })

  test('unknown ids, a short password and a malformed body are refused without changing anything', async () => {
    // A 404 that wrote an audit row, or a 400 that still hashed, would look like
    // the mutation had happened.
    const { asAdmin } = await serve()
    expect((await app!.inject({ method: 'DELETE', url: '/api-keys/00000000-0000-4000-8000-000000000001', headers: asAdmin })).statusCode).toBe(404)
    expect((await app!.inject({ method: 'POST', url: '/users/00000000-0000-4000-8000-000000000001/disable', headers: asAdmin })).statusCode).toBe(404)
    expect((await app!.inject({ method: 'POST', url: '/users/00000000-0000-4000-8000-000000000001/enable', headers: asAdmin })).statusCode).toBe(404)
    expect(
      (
        await app!.inject({
          method: 'PUT',
          url: '/users/00000000-0000-4000-8000-000000000001/password',
          headers: asAdmin,
          payload: { password: 'long-enough-password' },
        })
      ).statusCode,
    ).toBe(404)
    const created = await app!.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'editor@test.ch', password: 'editor-password-1', role: 'editor' },
    })
    const { id } = created.json<{ id: string }>()
    expect((await app!.inject({ method: 'PUT', url: `/users/${id}/password`, headers: asAdmin, payload: {} })).statusCode).toBe(400)
    expect((await app!.inject({ method: 'PUT', url: `/users/${id}/password`, headers: asAdmin })).statusCode).toBe(400)
    expect((await app!.inject({ method: 'PUT', url: `/users/${id}/password`, headers: asAdmin, payload: { password: 'short' } })).statusCode).toBe(422)
    expect((await loginAs('editor@test.ch', 'editor-password-1')).status).toBe(200)
    expect((await storage.listAudit(20)).some((entry) => entry.action === 'user.password.changed')).toBe(false)
  })

  test('the last enabled admin cannot be disabled, and a viewer cannot disable anybody', async () => {
    // Disabling the only admin would leave nobody who can enable them again
    // through the product. A viewer disabling an editor would be a takeover.
    const { asAdmin, adminId } = await serve()
    const refused = await app!.inject({ method: 'POST', url: `/users/${adminId}/disable`, headers: asAdmin })
    expect(refused.statusCode).toBe(422)

    await app!.inject({
      method: 'POST',
      url: '/users',
      headers: asAdmin,
      payload: { email: 'viewer@test.ch', password: 'viewer-password-1', role: 'viewer' },
    })
    const viewer = await loginAs('viewer@test.ch', 'viewer-password-1')
    const asViewer = { authorization: `Bearer ${viewer.token}` }
    expect((await app!.inject({ method: 'GET', url: '/users', headers: asViewer })).statusCode).toBe(403)
    expect((await app!.inject({ method: 'POST', url: `/users/${adminId}/disable`, headers: asViewer })).statusCode).toBe(403)
  })
})
