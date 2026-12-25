import { afterEach, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER } from './app.js'

/**
 * What a publish would come to, asked over HTTP (0306): through `createApp`, as the admin asks it.
 *
 * What it works out is held in server-core. Here is what only the route decides: who may ask, that asking writes no version, that a
 * document the publish refuses is refused in the same words, and that the responses it read are in the audit log.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }

let app: FastifyInstance | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

const contact = (field: Record<string, unknown> = {}) => ({
  specVersion: '4',
  id: 'contact',
  title: 'Contact',
  model: { fields: [{ key: 'phone', type: 'text', label: 'Telephone', ...field }] },
})

/** A server with the contact form published, and two responses to it, one without a telephone number. */
async function serve() {
  const storage = createMemoryStorage()
  const server = await createApp(storage, { authSecret: 'a-test-secret-that-is-long-enough-to-sign', bootstrapAdmin: ROOT })
  app = server
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const headers = { authorization: `Bearer ${token}` }
  const published = await server.inject({ method: 'POST', url: '/forms', headers, payload: { path: 'contact', schema: contact() } })
  const { schemaHash } = published.json<{ schemaHash: string }>()
  for (const answers of [{}, { phone: '044 123 45 67' }]) {
    const sent = await server.inject({
      method: 'POST',
      url: '/f/contact/submissions',
      headers: { ...headers, [SCHEMA_HASH_HEADER]: schemaHash },
      payload: answers,
    })
    expect(sent.statusCode).toBe(201)
  }
  const preview = (schema: unknown, more: Record<string, string> = headers) =>
    server.inject({ method: 'POST', url: '/forms/preview', headers: more, payload: { path: 'contact', schema } })
  return { server, storage, headers, schemaHash, preview }
}

describe('POST /forms/preview', () => {
  test('says what would change and which responses would be refused, and publishes nothing', async () => {
    const { server, headers, preview } = await serve()

    const asked = await preview(contact({ required: true }))
    expect(asked.statusCode).toBe(200)
    expect(asked.json()).toMatchObject({
      version: 2,
      warnings: [],
      changes: [{ kind: 'field.requiredTightened', path: 'model.fields.phone' }],
      answers: { tried: 2, more: false, refused: 1, because: [{ path: 'phone', code: 'required', responses: 1 }] },
    })

    const versions = await server.inject({ method: 'GET', url: '/f/contact/versions', headers })
    expect(versions.json<{ versions: unknown[] }>().versions).toHaveLength(1)
  })

  test('leaves in the audit log that the responses were read for it, by whom and how many, and none of them', async () => {
    // Its answer is about people's responses, so whoever reviews who has looked at them has to find it.
    const { server, headers, preview } = await serve()
    await preview(contact({ required: true }))
    const { entries } = (await server.inject({ method: 'GET', url: '/audit', headers })).json<{ entries: Array<Record<string, unknown>> }>()
    expect(entries.find(({ action }) => action === 'submission.read')).toMatchObject({
      subject: 'contact',
      actorKind: 'user',
      detail: { count: 2, preview: true },
    })
    expect(JSON.stringify(entries)).not.toContain('044 123')
  })

  test('and does not hand out how many it has read, which is the log’s', async () => {
    const { preview } = await serve()
    expect(Object.keys((await preview(contact({ required: true }))).json<object>()).sort()).toEqual(['answers', 'changes', 'schemaHash', 'version', 'warnings'])
  })

  test('refuses what the publish would refuse, in its words', async () => {
    // Two switches over the same refusals would come to say two things of one document.
    const { server, headers, preview } = await serve()
    for (const document of [
      contact({ type: 'telepathy' }),
      contact({ pattern: '^(a+)+$' }),
      { ...contact(), logic: { rules: [{ target: 'phone', kind: 'visible', cel: 'phone ==' }] } },
    ]) {
      const asked = await preview(document)
      const published = await server.inject({ method: 'POST', url: '/forms', headers, payload: { path: 'contact', schema: document } })
      expect(asked.statusCode).toBe(422)
      expect([asked.statusCode, asked.json()]).toEqual([published.statusCode, published.json()])
    }
  })

  test('says that somebody else has published meanwhile, with what is out now', async () => {
    const { server, headers, schemaHash, preview } = await serve()
    await server.inject({ method: 'POST', url: '/forms', headers, payload: { path: 'contact', schema: contact({ label: 'Mobile' }) } })
    const asked = await preview(contact({ required: true }), { ...headers, [SCHEMA_HASH_HEADER]: schemaHash })
    expect(asked.statusCode).toBe(409)
    expect(asked.json()).toMatchObject({ error: 'FORM_VERSION_CHANGED', current: { version: 2 } })
  })

  test('is for whoever may publish, and needs a document', async () => {
    const { server, headers, preview } = await serve()
    expect((await preview(contact(), {})).statusCode).toBe(401)
    expect((await server.inject({ method: 'POST', url: '/forms/preview', headers, payload: { path: 'contact' } })).statusCode).toBe(400)
  })
})
