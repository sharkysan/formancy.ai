import { afterEach, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import type { Storage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'

/**
 * Who may submit a form, and from where, set over HTTP through `createApp` with the memory storage
 * ([0044](../../../docs/decisions/0044-access-outside-the-document.md)).
 *
 * What these hold is what the route writes of a form's origin allowlist for a body that sends one
 * and for one that leaves it out, in this release. `MIGRATIONS.md` tells an operator correcting a
 * form's access, to let a start of a release after `0.15.0` through
 * ([0274](../../../docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)),
 * to use this route on the release they upgrade from and to send the allowlist again, because the
 * route clears what it is not sent. There it is the same in every release from `0.2.0` through
 * `0.15.0` — `setFormAccess` writes `allowedOrigins ?? null` and the route passes the list only when
 * sent — read from each tag's code, not run against them. What the audit records of it is not held
 * here: it records a cleared list as `unchanged`, a known anomaly the SOUP declaration lists.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }
const CLINIC = 'https://clinic.example'
const ELSEWHERE = 'https://elsewhere.example'

let app: FastifyInstance | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

/** A server with the contact form published and open to the clinic's site alone, its storage, and a root session. */
async function serve(): Promise<{ server: FastifyInstance; storage: Storage; asRoot: Record<string, string> }> {
  const storage = createMemoryStorage()
  const server = await createApp(storage, { authSecret: 'a-test-secret-that-is-long-enough-to-sign', bootstrapAdmin: ROOT })
  app = server
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const asRoot = { authorization: `Bearer ${token}` }
  const schema = { specVersion: '4', id: 'contact', title: 'Contact', model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] } }
  expect((await server.inject({ method: 'POST', url: '/forms', headers: asRoot, payload: { path: 'contact', schema } })).statusCode).toBe(201)
  const opened = await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public', allowedOrigins: [CLINIC] } })
  expect(opened.statusCode).toBe(204)
  expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'public', allowedOrigins: [CLINIC] })
  expect(await submittedFrom(server, ELSEWHERE)).toBe(403)
  return { server, storage, asRoot }
}

/** The status an anonymous response to the contact form, sent from a page at `origin`, is answered with. */
async function submittedFrom(server: FastifyInstance, origin: string): Promise<number> {
  const { schemaHash, submissionToken } = (await server.inject({ method: 'GET', url: '/f/contact' })).json<{
    schemaHash: string
    submissionToken: string
  }>()
  const sent = await server.inject({
    method: 'POST',
    url: '/f/contact/submissions',
    headers: { origin, [SCHEMA_HASH_HEADER]: schemaHash, [SUBMISSION_TOKEN_HEADER]: submissionToken },
    payload: { email: 'jane@example.ch' },
  })
  return sent.statusCode
}

describe('PUT /f/:path/access, on a form with an origin allowlist', () => {
  test('sent the allowlist again, keeps it', async () => {
    // The remedy as MIGRATIONS.md gives it. Were the list sent dropped, or replaced by what the form
    // had before, the operator following the advice would lose the allowlist anyway.
    const { server, storage, asRoot } = await serve()

    const changed = await server.inject({
      method: 'PUT',
      url: '/f/contact/access',
      headers: asRoot,
      payload: { submit: 'authenticated', allowedOrigins: [CLINIC] },
    })

    expect(changed.statusCode).toBe(204)
    expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'authenticated', allowedOrigins: [CLINIC] })
  })

  test('sent the allowlist again with the form public, takes a response from the site on it and refuses one from any other', async () => {
    // The same remedy for a form that stays public, judged by what it does rather than by what is
    // stored: the list kept and in force, so the clinic's site is answered and another refused, as
    // before the change.
    const { server, asRoot } = await serve()

    await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public', allowedOrigins: [CLINIC] } })

    expect(await submittedFrom(server, CLINIC)).toBe(201)
    expect(await submittedFrom(server, ELSEWHERE)).toBe(403)
  })

  test('sent no allowlist, clears it, so a public form takes a submission from any site', async () => {
    // What the advice warns of. Were the route to keep the allowlist when the field is left out, the
    // warning would be wrong; since it clears it, an operator who corrects the access alone opens a
    // form meant for one site to every site, which is why MIGRATIONS.md says to send the list again.
    const { server, storage, asRoot } = await serve()

    const changed = await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public' } })

    expect(changed.statusCode).toBe(204)
    expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'public', allowedOrigins: null })
    expect(await submittedFrom(server, ELSEWHERE)).toBe(201)
  })
})
