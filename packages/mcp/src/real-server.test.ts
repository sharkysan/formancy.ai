import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createApp } from '@formancy/server'
import { createMemoryStorage } from '@formancy/server-core'
import { createFormancyMcpServer } from './server.js'

/**
 * The server tools against a real `@formancy/server`, over HTTP, with a key it minted.
 *
 * **The defect this exists for.** From the first release that carried this package, `0.2.0`, every
 * server tool sent its key as `authorization: Bearer …`, where the server reads a bearer as a session
 * token it signed and finds an API key only under its own header. So publishing and every listing
 * came back 401, and the agent was told to check `FORMANCY_API_KEY`, which was right; only the
 * public read of a form got through, as anybody's read does.
 * The suites beside this one stub `fetch`, and a stub answers whatever its author believes the server
 * does: two of them asserted the bearer header, so they held the bug in place rather than finding it.
 *
 * So nothing here is a stand-in. The server is `createApp` over the memory storage its own suites use,
 * the key comes from its `POST /api-keys` (server-core's `createApiKey`, hashed with the server's
 * argon2) and the tools run through the real protocol with no `fetch` handed in — the global one,
 * which is what `main.ts` builds — against the app listening on loopback. A port rather than
 * `app.inject` behind a `fetch`-shaped adapter, because the defect was in what crosses the wire, and
 * an adapter translating a `RequestInit` into an inject call is a third party to that translation:
 * it could drop or rename a header and pass or fail for its own reasons.
 *
 * The header's name is written once on each side and imported by neither: the server is no runtime
 * dependency of a stdio tool. What holds the two together is this file — if either is renamed, every
 * case below that needs the key fails with a 401. That is why `@formancy/server` and
 * `@formancy/server-core` are devDependencies of this package
 * ([0264](../../../docs/decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).
 */
const ADMIN = { email: 'root@test.ch', password: 'root-password-1' }

const contact = {
  specVersion: '2',
  id: 'contact',
  title: 'Contact',
  model: { fields: [{ key: 'email', type: 'text', label: 'Email', format: 'email' }] },
}

/** A form whose rules ask who is filling it in (0261), so reading it says whose roles it was read with. */
const review = {
  specVersion: '7',
  id: 'review',
  title: 'Review',
  model: { fields: [{ key: 'verdict', type: 'text', label: 'Verdict' }] },
  logic: { rules: [{ target: 'verdict', kind: 'required', cel: 'hasRole("reviewer")' }] },
}

let app: Awaited<ReturnType<typeof createApp>> | undefined
let baseUrl = ''
/** An editor's API key, as `FORMANCY_API_KEY` holds one. */
let key = ''
/** The administrator's session token: a credential the server signed, and no API key. */
let session = ''

beforeAll(async () => {
  const server = await createApp(createMemoryStorage(), {
    authSecret: 'a-test-secret-that-is-long-enough-to-sign',
    bootstrapAdmin: ADMIN,
    // The deployment's directory (0263): whoever the server verified holds `reviewer`, anybody else
    // nothing. So the roles a read hands out say whether the server knew who was reading.
    senderRoles: ({ actor }) => (actor === undefined ? [] : ['reviewer']),
  })
  app = server

  const login = await server.inject({ method: 'POST', url: '/auth/login', payload: ADMIN })
  expect(login.statusCode).toBe(200)
  session = login.json<{ token: string }>().token
  const asAdmin = { authorization: `Bearer ${session}` }

  const minted = await server.inject({ method: 'POST', url: '/api-keys', headers: asAdmin, payload: { name: 'agent', role: 'editor' } })
  expect(minted.statusCode).toBe(201)
  key = minted.json<{ secret: string }>().secret

  for (const [path, schema] of [
    ['contact', contact],
    ['review', review],
  ] as const) {
    const published = await server.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path, schema } })
    expect(published.statusCode).toBe(201)
  }

  baseUrl = await server.listen({ port: 0, host: '127.0.0.1' })
})

afterAll(async () => {
  await app?.close()
})

/** One tool call, as an agent makes it, from a client configured as `main.ts` configures one. */
async function call(apiKey: string, name: string, args: Record<string, unknown> = {}): Promise<{ ok: boolean; summary: string; data?: unknown }> {
  const server = createFormancyMcpServer({ access: { baseUrl, apiKey } })
  const client = new Client({ name: 'test', version: '0' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverSide), client.connect(clientSide)])
  try {
    const result = await client.callTool({ name, arguments: args })
    return result.structuredContent as { ok: boolean; summary: string; data?: unknown }
  } finally {
    await client.close()
  }
}

describe('the server tools, with a key the server minted', () => {
  test('list_forms is let in and lists what is published', async () => {
    // The management plane needs an identity: sent where the server does not read a key, the key is
    // no identity, and the agent is told to fix a key that was right.
    const result = await call(key, 'list_forms')

    expect(result.summary).toBe('Done.')
    expect((result.data as { forms: { path: string }[] }).forms.map(({ path }) => path).sort()).toEqual(['contact', 'review'])
  })

  test('publish_form publishes, and the server has the form afterwards', async () => {
    // The write an agent is for. Refused, the document it checked so carefully never arrives.
    const result = await call(key, 'publish_form', {
      path: 'quote',
      document: { specVersion: '2', id: 'quote', title: 'Quote', model: { fields: [{ key: 'company', type: 'text', label: 'Company' }] } },
    })

    expect(result.summary).toBe('Done.')
    expect(result.data).toMatchObject({ version: 1 })
    expect((await app!.inject({ method: 'GET', url: '/f/quote' })).statusCode).toBe(200)
  })

  test('list_submissions is let in', async () => {
    // Reading other people's answers needs `submission.read`, which only an identity can hold.
    const result = await call(key, 'list_submissions', { path: 'contact' })

    expect(result.summary).toBe('Done.')
    expect(result.data).toEqual({ submissions: [] })
  })

  test('get_form is read as the key, so a form that asks who is reading is handed the key’s roles', async () => {
    // A public read, so a key the server cannot see still gets the form — judged as nobody. With a
    // deployment naming senders' roles, the agent would be handed a form whose rules decide as though
    // nobody were reading it, and nothing would say so.
    const result = await call(key, 'get_form', { path: 'review' })

    expect(result.summary).toBe('Done.')
    expect(result.data).toMatchObject({ version: 1, roles: ['reviewer'] })
  })
})

describe('the server tools, with something that is not a key', () => {
  test('a key the server never issued is refused, and the agent is told which setting to fix', async () => {
    // The guard on the cases above: they pass because the server read the key and knew it, not
    // because these routes let anything through. Passes before the fix too, which is the point of it.
    const result = await call(`fmc_${'z'.repeat(40)}`, 'list_forms')

    expect(result.ok).toBe(false)
    expect(result.summary).toContain('(401)')
    expect(result.summary).toContain('FORMANCY_API_KEY')
  })

  test('a session token put in FORMANCY_API_KEY is refused, as the documentation says', async () => {
    // Sent as a bearer, a token from /auth/login was let in for its fifteen minutes, so it looked like
    // a key that worked and then stopped. The key goes where the server reads a key, and only there.
    const result = await call(session, 'list_forms')

    expect(result.ok).toBe(false)
    expect(result.summary).toContain('(401)')
  })
})
