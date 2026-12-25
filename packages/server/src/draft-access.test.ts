import { afterEach, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import { createApp } from './app.js'

/**
 * Who may start and save a draft: whoever may send the form, and nobody else.
 *
 * A draft is written without an account, up to 256 kB of it and kept for a month, and what is in it is looked at only when it is sent. A form that
 * takes no response from somebody has no use for theirs half-written either.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }
const SITE = 'https://site.example'

let app: FastifyInstance | undefined
afterEach(async () => {
  await app?.close()
  app = undefined
})

test('a draft is started and saved by whoever may send the form', async () => {
  const server = (app = await createApp(createMemoryStorage(), { authSecret: 'a-test-secret-that-is-long-enough-to-sign', bootstrapAdmin: ROOT }))
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const signedIn = { authorization: `Bearer ${token}` }
  const schema = { specVersion: '4', id: 'contact', title: 'Contact', model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] } }
  expect((await server.inject({ method: 'POST', url: '/forms', headers: signedIn, payload: { path: 'contact', schema } })).statusCode).toBe(201)
  const open = (payload: object) => server.inject({ method: 'PUT', url: '/f/contact/access', headers: signedIn, payload })
  const start = (headers: Record<string, string> = {}) => server.inject({ method: 'POST', url: '/f/contact/drafts', headers })
  const save = (draft: { draftId: string; token: string }, headers: Record<string, string> = {}) =>
    server.inject({
      method: 'PUT',
      url: `/f/contact/drafts/${draft.draftId}`,
      headers: { 'x-formancy-draft-token': draft.token, ...headers },
      payload: { email: 'a@b.ch' },
    })

  // Not open to the public: to somebody who is signed in, and to nobody else.
  await open({ submit: 'authenticated' })
  expect([(await start()).statusCode, (await start()).json()]).toEqual([403, { error: 'forbidden' }])
  const started = await start(signedIn)
  expect(started.statusCode).toBe(201)
  const draft = started.json<{ draftId: string; token: string }>()
  expect((await save(draft)).statusCode).toBe(403)
  expect((await save(draft, signedIn)).statusCode).toBe(200)

  // Open to the visitors of one site.
  await open({ submit: 'public', allowedOrigins: [SITE] })
  expect((await start({ origin: 'https://other.example' })).statusCode).toBe(403)
  expect((await save(draft, { origin: 'https://other.example' })).statusCode).toBe(403)
  expect((await start({ origin: SITE })).statusCode).toBe(201)
  expect((await save(draft, { origin: SITE })).statusCode).toBe(200)

  // And a form there is none of is said to be that.
  expect((await server.inject({ method: 'POST', url: '/f/nowhere/drafts' })).statusCode).toBe(404)
})
