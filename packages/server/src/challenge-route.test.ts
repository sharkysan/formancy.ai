import { afterEach, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import { solveChallenge } from '@formancy/challenge'
import type { Challenge } from '@formancy/challenge'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'

/**
 * What a solved challenge is good for, over HTTP: one response, to the form it was asked for.
 *
 * The scheme is `@formancy/challenge`'s and tested there. What only the routes can get wrong is which form they name when they give one out
 * and when they take one: two names for one form refuse everybody, and the same name for each form is good for all of them. The race for one
 * solution is held on PostgreSQL, in `server.integration.test.ts`.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }

let app: FastifyInstance | undefined
afterEach(async () => {
  await app?.close()
  app = undefined
})

test('a challenge is good for one response to the form it was given out for', async () => {
  const server = (app = await createApp(createMemoryStorage(), {
    authSecret: 'a-test-secret-that-is-long-enough-to-sign',
    challengeSecret: 'a-challenge-secret-long-enough-to-sign-with',
    bootstrapAdmin: ROOT,
  }))
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const headers = { authorization: `Bearer ${token}` }
  for (const path of ['quiet', 'busy']) {
    const schema = { specVersion: '4', id: path, title: path, model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] } }
    expect((await server.inject({ method: 'POST', url: '/forms', headers, payload: { path, schema } })).statusCode).toBe(201)
    expect((await server.inject({ method: 'PUT', url: `/f/${path}/access`, headers, payload: { submit: 'public' } })).statusCode).toBe(204)
  }

  const challenge = (await server.inject({ method: 'GET', url: '/f/quiet/challenge' })).json<Challenge>()
  const solution = Buffer.from(JSON.stringify({ ...challenge, number: await solveChallenge(challenge) })).toString('base64')
  const sentTo = async (path: string) => {
    const form = (await server.inject({ method: 'GET', url: `/f/${path}` })).json<{ schemaHash: string; submissionToken: string }>()
    const sent = await server.inject({
      method: 'POST',
      url: `/f/${path}/submissions`,
      headers: { [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken, 'x-formancy-challenge': solution },
      payload: { email: 'jane@example.ch' },
    })
    return [sent.statusCode, sent.json<{ error?: string }>().error]
  }

  expect(await sentTo('busy')).toEqual([400, 'challenge_forged'])
  expect(await sentTo('quiet')).toEqual([201, undefined])
  expect(await sentTo('quiet')).toEqual([400, 'challenge_spent'])
})
