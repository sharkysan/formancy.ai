import { afterEach, describe, expect, test, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import type { AppOptions } from './app.js'
import { CHECK_BOUND_MS } from './deployment-checks.js'

/**
 * A `check` a form names, answered by the deployment through the server that serves it (0086).
 *
 * The use case took `checks`, and `createApp` had no way to be given one: whatever a deployment knew, its server could not ask it.
 * So this goes through HTTP, from the publish to the stored response.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }

let app: FastifyInstance | undefined

afterEach(async () => {
  vi.useRealTimers()
  await app?.close()
  app = undefined
})

/** A server with a form open to anybody that asks a check about the customer, and what was sent to it. */
async function serve(checks?: AppOptions['checks'], { check = 'customer-is-known', ...options }: { check?: string; checksPerResponse?: number } = {}) {
  const written: string[] = []
  const storage = createMemoryStorage()
  const server = await createApp(storage, {
    authSecret: 'a-test-secret-that-is-long-enough-to-sign',
    bootstrapAdmin: ROOT,
    log: { sink: { write: (line: string) => void written.push(line) }, level: 'info' },
    ...(checks === undefined ? {} : { checks }),
    ...options,
  })
  app = server
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const headers = { authorization: `Bearer ${token}` }
  const schema = {
    specVersion: '3',
    id: 'order',
    title: 'Order',
    model: { fields: [{ key: 'customer', type: 'text', label: 'Customer' }] },
    logic: { rules: [{ target: 'customer', kind: 'check', check, code: 'unknown' }] },
  }
  const published = await server.inject({ method: 'POST', url: '/forms', headers, payload: { path: 'order', schema } })
  expect(published.statusCode).toBe(201)
  await server.inject({ method: 'PUT', url: '/f/order/access', headers, payload: { submit: 'public' } })

  const form = (await server.inject({ method: 'GET', url: '/f/order' })).json<{ schemaHash: string; submissionToken: string }>()
  const send = async (customer: string): Promise<[number, unknown]> => {
    const sent = await server.inject({
      method: 'POST',
      url: '/f/order/submissions',
      headers: { [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
      payload: { customer },
    })
    return [sent.statusCode, sent.json<{ errors?: unknown }>().errors]
  }
  return {
    send,
    warnings: published.json<{ warnings?: readonly string[] }>().warnings ?? [],
    stored: async () => (await storage.listSubmissions()).map(({ data }) => data),
    lines: () => written.map((line) => JSON.parse(line) as Record<string, unknown>),
  }
}

describe('a check of the deployment’s', () => {
  test('is asked about what is sent, and what it refuses is not stored', async () => {
    const { send, stored, warnings } = await serve({ 'customer-is-known': async ({ value }) => (value === '12' ? undefined : 'unknown') })

    expect(warnings).toEqual([])
    expect(await send('13')).toEqual([422, { customer: ['unknown'] }])
    expect(await stored()).toEqual([])
    expect((await send('12'))[0]).toBe(201)
    expect(await stored()).toEqual([{ customer: '12' }])
  })

  test('refuses every answer where the server was given none, and the publish has said so', async () => {
    const { send, stored, warnings, lines } = await serve()
    expect(warnings).toEqual([expect.stringContaining('"customer-is-known"')])
    expect(await send('12')).toEqual([422, { customer: ['check_unavailable'] }])
    expect(await stored()).toEqual([])
    // A form that was published before the check was gone, or before a check decided anything, has nobody reading its warnings.
    expect(lines().filter(({ event }) => event === 'check.failed')).toMatchObject([{ check: 'customer-is-known', kind: 'CheckMissingError' }])
  })

  test('of the longest name a form may give one is named in the log', async () => {
    const check = `c${'x'.repeat(127)}`
    const { send, lines } = await serve({ [check]: () => Promise.reject(new Error('down')) }, { check })
    await send('12')
    expect(lines().filter(({ event }) => event === 'check.failed')).toMatchObject([{ check, kind: 'Error' }])
  })

  test('is not asked by a response that would ask it too often, and the log says that it was refused for that', async () => {
    let asked = 0
    const { send, stored, lines } = await serve({ 'customer-is-known': () => void (asked += 1) }, { checksPerResponse: 0 })
    expect((await send('12'))[0]).toBe(413)
    expect([asked, await stored()]).toEqual([0, []])
    expect(lines().filter(({ event }) => event === 'check.failed')).toMatchObject([{ kind: 'TooManyChecksError' }])
  })

  // Whoever fills the form in reads that the check is not available, and has nobody to tell. The deployment has to hear of it.
  test('that fails refuses the answer, and the log names the check and not what it said', async () => {
    const { send, stored, lines } = await serve({
      'customer-is-known': () => {
        throw new Error('the directory refused the key s3cr3t')
      },
    })
    expect(await send('12')).toEqual([422, { customer: ['check_unavailable'] }])
    expect(await stored()).toEqual([])

    const said = lines().filter(({ event }) => event === 'check.failed')
    expect(said).toMatchObject([{ check: 'customer-is-known', kind: 'Error' }])
    expect(JSON.stringify(said)).not.toContain('s3cr3t')
    expect(JSON.stringify(said)).not.toContain('"12"')
  })

  // Waited for without end, one directory that hangs holds each response, and its connection, for as long as the caller does.
  test('that does not answer is waited for no longer than the bound', async () => {
    const { send, lines } = await serve({ 'customer-is-known': () => new Promise<undefined>(() => undefined) })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const sent = send('12')
    // The clock moves once the request waits, which is after the lookups before it.
    for (let turn = 0; vi.getTimerCount() < 1 && turn < 1_000; turn += 1) await new Promise((resolve) => setImmediate(resolve))
    await vi.advanceTimersByTimeAsync(CHECK_BOUND_MS)
    expect(await sent).toEqual([422, { customer: ['check_unavailable'] }])
    expect(lines().filter(({ event }) => event === 'check.failed')).toMatchObject([{ check: 'customer-is-known', kind: 'CheckStalledError' }])
  })
})

describe('how often one response may ask', () => {
  // Compared with, one that is no number is neither more nor less than any count, so every response would pass it.
  test.each([Number.NaN, -1, 1.5, Infinity])('is refused as the server starts where it is %s', async (checksPerResponse) => {
    await expect(createApp(createMemoryStorage(), { authSecret: 'a-test-secret-that-is-long-enough-to-sign', checksPerResponse })).rejects.toThrow(
      /checksPerResponse/,
    )
  })
})
