import { afterEach, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { FormSchema } from '@formancy/spec'
import { createMemoryStorage } from '@formancy/server-core'
import { createApp } from './app.js'

/**
 * A form whose rules ask who is filling it in, `hasRole` (0261), published to this server.
 *
 * The server composes its capabilities itself and has no option for the viewer's roles, so its
 * publish gate, which builds the engine with them, refuses such a document. The changelog, the
 * migration notes, the logic page, 0261, SAFETY-ANALYSIS A16 and arc42 §11 all say so; this is what
 * fails when roles are added to what the server composes, and those sentences stop being true.
 */
const SECRET = 'a-test-secret-that-is-long-enough-to-sign'
const ADMIN = { email: 'root@test.ch', password: 'root-password-1' }

let app: FastifyInstance | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

const reviewed = {
  specVersion: '7',
  id: 'reviewed',
  title: 'Reviewed',
  model: { fields: [{ key: 'status', type: 'text', label: 'Status' }] },
  logic: { rules: [{ target: 'status', kind: 'disabled', cel: '!hasRole("reviewer")' }] },
} as unknown as FormSchema

describe('a form that asks who is filling it in', () => {
  // A server that cannot say who is viewing could replay no response to such a form; published, every
  // submission to it would fail. It is refused at publish instead, naming what the server lacks.
  test('is refused at publish, because this server passes no roles', async () => {
    app = await createApp(createMemoryStorage(), { authSecret: SECRET, bootstrapAdmin: ADMIN })
    const { token } = (await app.inject({ method: 'POST', url: '/auth/login', payload: ADMIN })).json<{ token: string }>()

    const published = await app.inject({
      method: 'POST',
      url: '/forms',
      headers: { authorization: `Bearer ${token}` },
      payload: { path: 'reviewed', schema: reviewed },
    })

    expect(published.statusCode).toBe(422)
    expect(published.body).toContain('needs capabilities.roles')
    expect((await app.inject({ method: 'GET', url: '/f/reviewed' })).statusCode).toBe(404)
  })
})
