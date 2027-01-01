import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage, solveChallenge } from '@formancy/server-core'
import type { Challenge } from '@formancy/server-core'
import { createApp } from './app.js'

/**
 * The page on hosting formancy yourself, held to the server it describes.
 *
 * Its walk through the API was refused at the first publish, since the document in it named a spec version there no longer was, and again at
 * the first response, since a new form takes none from somebody who is not signed in and no step opened it. Nobody had followed it since. So
 * it is followed here: each request the walk shows is sent as it stands there, in its order, and has to be answered with the status it
 * shows. And its table of endpoints is the server's routes, all of them and no other.
 */
const PAGE = readFileSync(join(import.meta.dirname, '../../../apps/docs/src/content/docs/start/self-hosting.md'), 'utf8')
const ROOT = { email: 'root@example.com', password: 'a-long-first-password' }

const CHALLENGE_SECRET = 'a-challenge-secret-long-enough-to-sign-with'
const serve = (): Promise<FastifyInstance> =>
  createApp(createMemoryStorage(), {
    authSecret: 'a-test-secret-that-is-long-enough-to-sign',
    bootstrapAdmin: ROOT,
    // The image always has one: Compose refuses to start without it, and a start without it generates one.
    challengeSecret: CHALLENGE_SECRET,
  })

async function solved(app: FastifyInstance, path: string): Promise<string> {
  const minted = await app.inject({ method: 'GET', url: `/f/${path}/challenge` })
  const challenge = minted.json<Challenge>()
  const number = await solveChallenge(challenge)
  return Buffer.from(JSON.stringify({ ...challenge, number })).toString('base64')
}

interface Shown {
  readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  readonly url: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string | undefined
  /** The status the page says it is answered with, where it says one. */
  readonly status: number | undefined
}

/** The requests in the page's walk, in order, but for the one that sends a file of the reader's own. */
function walk(): Shown[] {
  const from = PAGE.indexOf('## A walk through both planes')
  const section = PAGE.slice(from, PAGE.indexOf('## Endpoint summary', from))
  return [...section.matchAll(/^```bash\n(.*?)^```$/gms)].flatMap(([, block = '']) =>
    // A command runs to the next one, with the answer that is shown under it.
    block
      .split(/^(?=.*\bcurl )/m)
      .filter((command) => command.includes('localhost:4380') && !command.includes('-d @'))
      .map((command) => {
        const quoted = [...command.matchAll(/-H\s+(?:'([^']*)'|"([^"]*)")/g)].map(([, single, double]) => single ?? double ?? '')
        return {
          // Whatever it names, and what curl sends where it names none: another one is asked as it stands, and refused.
          method: (/-X (\w+)/.exec(command)?.[1] ?? 'GET') as Shown['method'],
          url: /localhost:4380(\S+)/.exec(command)?.[1] ?? '',
          headers: Object.fromEntries(quoted.map((header) => [header.slice(0, header.indexOf(':')), header.slice(header.indexOf(':') + 1).trim()])),
          body: /-d '([^']*)'/.exec(command)?.[1],
          status: Number(/# → (\d{3})\b/.exec(command)?.[1]) || undefined,
        }
      }),
  )
}

test('the walk through the API is answered as the page says, request by request', async () => {
  const app = await serve()
  // What the page shortens, and what this server gave in its place.
  const given = new Map<string, string>()
  const filled = (text: string): string => [...given].reduce((so, [shown, real]) => so.replaceAll(shown, real), text)

  const requests = walk()
  expect(requests.length, 'the walk was not found').toBeGreaterThan(8)
  for (const { method, url, headers, body, status } of requests) {
    const sent = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, filled(value)]))
    // An anonymous write on the image needs a solved challenge. The page shows the header; this fills it.
    const form = /^\/f\/([^/]+)\/(submissions|drafts|files)$/.exec(filled(url))
    if (method === 'POST' && form?.[1] !== undefined && sent['authorization'] === undefined && sent['x-formancy-challenge'] !== undefined) {
      sent['x-formancy-challenge'] = await solved(app, form[1])
    }
    const response = await app.inject({
      method,
      url: filled(url),
      headers: sent,
      ...(body === undefined ? {} : { payload: filled(body) }),
    })
    const said = `${method} ${url}: ${response.body.slice(0, 200)}`
    if (status === undefined) expect(response.statusCode, said).toBeLessThan(300)
    else expect(response.statusCode, said).toBe(status)

    if (!response.headers['content-type']?.toString().includes('json') || response.body === '') continue
    const answer = response.json<Record<string, unknown>>()
    const keep = (shown: string, key: string): void => {
      if (typeof answer[key] === 'string') given.set(shown, answer[key])
    }
    if (url === '/auth/login') keep('$TOKEN', 'token')
    if (url === '/forms') keep('52b5…', 'schemaHash')
    if (url === '/f/contact-us') keep('0193…a1.8f2c…', 'submissionToken')
    if (url.endsWith('/drafts')) {
      keep('0193…d1', 'draftId')
      keep('5e0a…', 'token')
    }
  }
  await app.close()
})

test('the table of endpoints is every route the server has, and no other', async () => {
  const app = await serve()
  const from = PAGE.indexOf('## Endpoint summary')
  const table = PAGE.slice(from, PAGE.indexOf('\n### ', from))
  const shown = [...table.matchAll(/^\| ((?:`[A-Z]+` ?)+)\| `([^`]+)` \|/gm)].flatMap(([, methods = '', path = '']) =>
    [...methods.matchAll(/`([A-Z]+)`/g)].map(([, method]) => `${method} ${path}`),
  )
  const routes = app
    .printRoutes({ commonPrefix: false })
    .split('\n')
    .map((line) => line.trimEnd())
  // Parsed from the tree it prints, a level for each four characters.
  const at: string[] = []
  const served = routes.flatMap((line) => {
    const parsed = /^((?:│ {3}| {4})*)[├└]── (\S*)(?: \(([A-Z, ]+)\))?/.exec(line)
    if (parsed === null) return []
    const [, indent = '', part = '', methods = ''] = parsed
    at.length = indent.length / 4
    at.push(part)
    return methods
      .split(', ')
      .filter((method) => method !== '' && method !== 'HEAD' && method !== 'OPTIONS')
      .map((method) => `${method} ${at.join('')}`)
  })
  await app.close()

  expect(served.length, 'no route was read').toBeGreaterThan(15)
  const named = (all: readonly string[]): string[] => all.map((route) => route.replace(/:\w+/g, ':x')).sort()
  expect(named(shown)).toEqual(named(served))
})
