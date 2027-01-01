import { afterEach, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage, solveChallenge } from '@formancy/server-core'
import type { Challenge } from '@formancy/server-core'
import { CHALLENGE_HEADER, createApp } from './app.js'
import type { FileStore } from './file-store.js'

/**
 * When the challenge is on, an anonymous visitor pays for the first write of a
 * draft and of a file, not only for the submission.
 *
 * Through 0.21.0 a solved challenge was asked only of `POST /f/:path/submissions`.
 * An anonymous client could still start drafts and offer files, filling the
 * database and the store, and the puzzle priced only the last step (M5). Each
 * case here fails on that code: the draft and the offer answered `201` with no
 * header.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }
const SECRET = 'a-challenge-secret-long-enough-to-sign-with'
const AUTH = 'a-test-secret-that-is-long-enough-to-sign'

let app: FastifyInstance | undefined
afterEach(async () => {
  await app?.close()
  app = undefined
})

const store: FileStore = {
  put: async () => undefined,
  open: async () => undefined,
  remove: async () => undefined,
  sizeOf: async () => undefined,
}

async function serve(challengeSecret?: string): Promise<{ server: FastifyInstance; asAdmin: Record<string, string> }> {
  const server = (app = await createApp(createMemoryStorage(), {
    authSecret: AUTH,
    bootstrapAdmin: ROOT,
    fileStore: store,
    submissionRateLimit: { max: 10_000, timeWindowMs: 60_000 },
    ...(challengeSecret === undefined ? {} : { challengeSecret }),
  }))
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const asAdmin = { authorization: `Bearer ${token}` }
  const schema = {
    specVersion: '4',
    id: 'contact',
    title: 'Contact',
    model: {
      fields: [
        { key: 'email', type: 'text', label: 'Email' },
        { key: 'evidence', type: 'file', label: 'Evidence' },
      ],
    },
  }
  expect((await server.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path: 'contact', schema } })).statusCode).toBe(201)
  expect((await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asAdmin, payload: { submit: 'public' } })).statusCode).toBe(204)
  return { server, asAdmin }
}

async function solved(server: FastifyInstance): Promise<string> {
  const minted = await server.inject({ method: 'GET', url: '/f/contact/challenge' })
  expect(minted.statusCode).toBe(200)
  const challenge = minted.json<Challenge>()
  const number = await solveChallenge(challenge)
  return Buffer.from(JSON.stringify({ ...challenge, number })).toString('base64')
}

test('with the challenge on, an anonymous draft is not begun without a solved one', async () => {
  // A draft is a row, kept for a month. Left free, a script fills the table
  // without ever submitting.
  const { server } = await serve(SECRET)
  const started = await server.inject({ method: 'POST', url: '/f/contact/drafts' })
  expect(started.statusCode).toBe(400)
  expect(started.json<{ error: string }>().error).toBe('challenge_required')
})

test('with the challenge on, a solved one begins an anonymous draft, once', async () => {
  const { server } = await serve(SECRET)
  const header = await solved(server)
  const first = await server.inject({ method: 'POST', url: '/f/contact/drafts', headers: { [CHALLENGE_HEADER]: header } })
  expect(first.statusCode).toBe(201)
  const again = await server.inject({ method: 'POST', url: '/f/contact/drafts', headers: { [CHALLENGE_HEADER]: header } })
  expect(again.statusCode).toBe(400)
  expect(again.json<{ error: string }>().error).toBe('challenge_spent')
})

test('saving and reading a draft stay bound to its key, not to another challenge', async () => {
  // The start paid. Asking again on every save would make a form that autosaves
  // unusable, and the key is what says this writer was let begin it.
  const { server } = await serve(SECRET)
  const started = await server.inject({
    method: 'POST',
    url: '/f/contact/drafts',
    headers: { [CHALLENGE_HEADER]: await solved(server) },
  })
  const draft = started.json<{ draftId: string; token: string }>()
  const saved = await server.inject({
    method: 'PUT',
    url: `/f/contact/drafts/${draft.draftId}`,
    headers: { 'x-formancy-draft-token': draft.token },
    payload: { email: 'a@b.ch' },
  })
  expect(saved.statusCode).toBe(200)
  const read = await server.inject({
    method: 'GET',
    url: `/f/contact/drafts/${draft.draftId}`,
    headers: { 'x-formancy-draft-token': draft.token },
  })
  expect(read.statusCode).toBe(200)
})

test('with the challenge on, an anonymous file is not offered without a solved one', async () => {
  // An offer is a row, and a place the collector holds until it takes it. Left
  // free, a script fills the store's table without sending a byte.
  const { server } = await serve(SECRET)
  const offered = await server.inject({
    method: 'POST',
    url: '/f/contact/files',
    payload: { field: 'evidence', name: 'a.pdf', size: 3, contentType: 'application/pdf' },
  })
  expect(offered.statusCode).toBe(400)
  expect(offered.json<{ error: string }>().error).toBe('challenge_required')
})

test('the bytes of an offered file stay bound to the offer, not to another challenge', async () => {
  // The offer paid. The id is the capability to write that file once; asking
  // for a second puzzle would price a retry of a dropped upload.
  const { server } = await serve(SECRET)
  const offered = await server.inject({
    method: 'POST',
    url: '/f/contact/files',
    headers: { [CHALLENGE_HEADER]: await solved(server) },
    payload: { field: 'evidence', name: 'a.pdf', size: 3, contentType: 'application/pdf' },
  })
  expect(offered.statusCode).toBe(201)
  const file = offered.json<{ uploadUrl: string }>()
  const put = await server.inject({
    method: 'PUT',
    url: file.uploadUrl,
    headers: { 'content-type': 'application/pdf' },
    payload: Buffer.from('abc'),
  })
  expect(put.statusCode).toBe(204)
})

test('somebody signed in begins a draft and offers a file without solving anything', async () => {
  const { server, asAdmin } = await serve(SECRET)
  expect((await server.inject({ method: 'POST', url: '/f/contact/drafts', headers: asAdmin })).statusCode).toBe(201)
  const offered = await server.inject({
    method: 'POST',
    url: '/f/contact/files',
    headers: asAdmin,
    payload: { field: 'evidence', name: 'a.pdf', size: 3, contentType: 'application/pdf' },
  })
  expect(offered.statusCode).toBe(201)
})

test('with the challenge off, an anonymous draft and a file offer still need none', async () => {
  // `createApp` without a secret is the embedding of a deployment whose forms
  // stay authenticated. The image always has a secret; this host chose not to.
  const { server } = await serve()
  expect((await server.inject({ method: 'POST', url: '/f/contact/drafts' })).statusCode).toBe(201)
  const offered = await server.inject({
    method: 'POST',
    url: '/f/contact/files',
    payload: { field: 'evidence', name: 'a.pdf', size: 3, contentType: 'application/pdf' },
  })
  expect(offered.statusCode).toBe(201)
})

test('the admin is told whether the challenge is on', async () => {
  // An operator who cannot see it cannot tell a public form defended by the
  // puzzle from one defended by the rate limits alone.
  const on = await serve(SECRET)
  const saidOn = await on.server.inject({ method: 'GET', url: '/challenge', headers: on.asAdmin })
  expect(saidOn.statusCode).toBe(200)
  expect(saidOn.json()).toEqual({ enabled: true })

  await app?.close()
  const off = await serve()
  const saidOff = await off.server.inject({ method: 'GET', url: '/challenge', headers: off.asAdmin })
  expect(saidOff.statusCode).toBe(200)
  expect(saidOff.json()).toEqual({ enabled: false })
})

test('whether the challenge is on is not said to a visitor', async () => {
  const { server } = await serve(SECRET)
  expect((await server.inject({ method: 'GET', url: '/challenge' })).statusCode).toBe(401)
})
