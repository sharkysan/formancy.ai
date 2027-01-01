import { randomUUID } from 'node:crypto'
import { channel } from 'node:diagnostics_channel'
import { createServer } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { FastifyInstance, RouteOptions } from 'fastify'
import type { FastifyRateLimitStore, FastifyRateLimitStoreCtor, RateLimitOptions } from '@fastify/rate-limit'
import { createMemoryStorage } from '@formancy/server-core'
import type { Completer, CompletionPrompt, Storage } from '@formancy/server-core'
import { createApp } from './app.js'
import type { AppOptions } from './app.js'
import type { DeploymentModel } from './routes/model.js'
import type { FileStore } from './file-store.js'
import { createPostgresRateLimitStore } from './postgres-rate-limits.js'
import { fallingBack } from './rate-limits.js'
import type { DeclaredLimit } from './rate-limits.js'
import { createServerLog } from './server-log.js'
import type { LogSink } from './server-log.js'

/**
 * Which store every limit counts in, and what each limit does when that store cannot answer
 * (0170).
 *
 * The limits are read from the routes as Fastify registers them, through its
 * `fastify.initialization` diagnostics channel — the hook a tracer uses to see an instance
 * before anything is registered on it — so a limit added to a route plugin tomorrow is in the
 * list without anybody writing it here, and a list in this file cannot go stale.
 *
 * In memory, apart from the database that is not there: what is under test is the wiring
 * between a route's limit and the store `createApp` was given. Two replicas over one real
 * PostgreSQL are `shared-rate-limits.integration.test.ts`.
 */
const SECRET = 'a-test-secret-that-is-long-enough-to-sign'
const ADMIN = { email: 'root@test.ch', password: 'root-password-1' }

interface Limit {
  readonly method: string
  readonly url: string
  readonly rateLimit: RateLimitOptions
}

const apps: FastifyInstance[] = []
const counters: Array<{ end: () => Promise<void> }> = []
const servers: Array<() => Promise<void>> = []

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const counter of counters.splice(0)) await counter.end()
  for (const close of servers.splice(0)) await close()
})

/** An app, every route it registered while it was built, and every limit among them. */
async function built(
  storage: Storage,
  options: Omit<AppOptions, 'authSecret'>,
): Promise<{
  app: FastifyInstance
  routes: string[]
  limits: Limit[]
}> {
  const routes: string[] = []
  const limits: Limit[] = []
  const initialization = channel('fastify.initialization')
  const watch = (message: unknown): void => {
    const { fastify } = message as { fastify: FastifyInstance }
    fastify.addHook('onRoute', (route: RouteOptions) => {
      const rateLimit = (route.config as { rateLimit?: RateLimitOptions | false } | undefined)?.rateLimit
      for (const method of [route.method].flat()) {
        routes.push(`${method} ${route.url}`)
        if (rateLimit !== undefined && rateLimit !== false) limits.push({ method, url: route.url, rateLimit })
      }
    })
  }
  initialization.subscribe(watch)
  try {
    const app = await createApp(storage, { authSecret: SECRET, ...options })
    apps.push(app)
    return { app, routes, limits }
  } finally {
    initialization.unsubscribe(watch)
  }
}

/** The server's log, written into an array: the lines exactly as they reach the sink. */
function capture(): { sink: LogSink; lines: () => Array<Record<string, unknown>>; text: () => string } {
  const written: string[] = []
  return {
    sink: { write: (line: string) => written.push(line) },
    lines: () => written.map((line) => JSON.parse(line) as Record<string, unknown>),
    text: () => written.join(''),
  }
}

/** A session for the bootstrap admin, signed in on an app whose limits count normally. */
async function adminSession(storage: Storage): Promise<string> {
  const { app } = await built(storage, { bootstrapAdmin: ADMIN })
  const login = await app.inject({ method: 'POST', url: '/auth/login', payload: ADMIN })
  return login.json<{ token: string }>().token
}

/** A request to a limited route, with each parameter filled in and the admin's session. */
function reach(app: FastifyInstance, limit: Limit, token: string) {
  return app.inject({
    method: limit.method as 'GET',
    url: limit.url.replace(/:([^/]+)/g, (_, name: string) => `${name}-1`),
    headers: { authorization: `Bearer ${token}` },
    ...(limit.method === 'GET' || limit.method === 'HEAD' ? {} : { payload: {} }),
  })
}

/** A store that answers every count and remembers which route asked. */
function recording(): { store: FastifyRateLimitStoreCtor; counted: string[] } {
  const counted: string[] = []
  class Recording implements FastifyRateLimitStore {
    readonly route: string
    constructor(_options?: unknown, route = '') {
      this.route = route
    }
    incr(_key: string, callback: (error: Error | null, result?: { current: number; ttl: number }) => void): void {
      counted.push(this.route)
      callback(null, { current: 1, ttl: 60_000 })
    }
    child(options: Parameters<FastifyRateLimitStore['child']>[0]): FastifyRateLimitStore {
      // The route as the plugin hands it over: `routeInfo`, which its own Redis store reads
      // and its types do not declare.
      const { method, url } = (options as unknown as { routeInfo: { method: string; url: string } }).routeInfo
      return new Recording(undefined, `${method} ${url}`)
    }
  }
  return { store: Recording, counted }
}

/** A store over a PostgreSQL nobody is listening for: every count fails, at once. */
function unreachable(sink?: LogSink, sweepEveryMs?: number): FastifyRateLimitStoreCtor {
  return counting('postgres://formancy:formancy@127.0.0.1:1/formancy', sink, sweepEveryMs)
}

/** A store over a database at `url`, saying what it has to say to `sink` when there is one. */
function counting(url: string, sink?: LogSink, sweepEveryMs?: number, timeoutMs = 2_000): FastifyRateLimitStoreCtor {
  const counter = createPostgresRateLimitStore(url, {
    timeoutMs,
    ...(sink === undefined ? {} : { log: createServerLog(sink, 'info') }),
    ...(sweepEveryMs === undefined ? {} : { sweepEveryMs }),
  })
  counters.push(counter)
  return counter.store
}

/** A file store no request in these cases gets as far as: each is refused before its bytes. */
function unreached(): FileStore {
  const never = (): Promise<never> => Promise.reject(new Error('the file store was reached'))
  return { put: never, open: never, remove: never, sizeOf: never }
}

/** The address of something that takes a connection and never says a word: a database too slow to answer. */
async function silent(): Promise<string> {
  const sockets = new Set<Socket>()
  const server = createServer((socket) => sockets.add(socket))
  servers.push(() => {
    for (const socket of sockets) socket.destroy()
    return new Promise((resolve) => server.close(() => resolve()))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return `postgres://formancy:formancy@127.0.0.1:${(server.address() as AddressInfo).port}/formancy`
}

/** A model that records what it was asked, so a refused request can be shown to cost nothing. */
function model(): { model: DeploymentModel; asked: CompletionPrompt[] } {
  const asked: CompletionPrompt[] = []
  const completer: Completer = {
    complete: (prompt) => {
      asked.push(prompt)
      return Promise.resolve({ ok: true, text: '{}' })
    },
  }
  return { model: { provider: 'anthropic', model: 'claude-test', completer }, asked }
}

describe('the limits the routes register', () => {
  test('are found, so the cases below check something', async () => {
    // A guard on the guard: a hook that stopped seeing routes would make every case below
    // pass over an empty list. Each plane's limits are in it, and the form's own read — the
    // one public route deliberately not limited — is not.
    const { limits } = await built(createMemoryStorage(), {})
    const routes = limits.map((limit) => `${limit.method} ${limit.url}`)

    expect(routes).toContain('POST /f/:path/submissions')
    expect(routes).toContain('POST /auth/login')
    expect(routes).toContain('POST /model/complete')
    expect(routes).not.toContain('GET /f/:path')
  })

  test('cover every route somebody without a session reaches, but a form’s read', async () => {
    // Derived from the route table and from what each route answers a request with no session,
    // never from a list here: the submission routes moved out of `app.ts` into a plugin of their
    // own while this limit was being written (0169), and a route that moves and leaves its limit
    // behind is unlimited with every case above still green. One such route has no limit: a
    // form's read, which every visitor makes first (`routes/submissions.ts` says why). The bytes
    // for a file were the second, on the reasoning that only a limited offer makes a place for
    // them; but a place takes any number of attempts at it, each read whole before the route
    // can refuse it, and nothing said that was deliberate.
    const { app, routes, limits } = await built(createMemoryStorage(), { fileStore: unreached() })
    const counted = new Set(limits.map(({ method, url }) => `${method} ${url}`))

    const unlimited: string[] = []
    for (const route of routes) {
      const [method = '', url = ''] = route.split(' ')
      // A HEAD is its GET's route, with the GET's limit, and has no body to read the refusal in.
      if (method === 'HEAD' || counted.has(route)) continue
      const response = await reach(app, { method, url, rateLimit: {} }, 'no-session')
      const forSession = response.statusCode === 401 && response.json<{ error?: unknown }>().error === 'unauthenticated'
      if (!forSession) unlimited.push(route)
    }

    expect(counted.size).toBeGreaterThan(5)
    expect(unlimited.sort()).toEqual(['GET /f/:path'])
  })

  test('each name the window the plugin reads, and say what they do when they cannot be counted', async () => {
    // Two ways a limit is quietly not the limit it reads as. `timeWindowMs` is this app's own
    // name for the window, and the plugin does not read it: one route passed it and silently
    // took the global window instead. And a limit that does not say whether it admits or
    // refuses when its counter fails gets the plugin's default — an error, a 500 carrying
    // whatever the store said — which nobody chose (0170). skipOnError stays false: a
    // fallback that skipped would drop the limit, which is the failure the fallback is for.
    const { limits } = await built(createMemoryStorage(), {})

    const unsaid = limits
      .filter(({ rateLimit }) => {
        const declared = rateLimit as DeclaredLimit
        return declared.whenUncounted !== 'fallback' && declared.whenUncounted !== 'refuse'
      })
      .map(({ method, url }) => `${method} ${url}`)
    const skipped = limits.filter(({ rateLimit }) => rateLimit.skipOnError !== false).map(({ method, url }) => `${method} ${url}`)
    const misnamed = limits
      .filter(({ rateLimit }) => typeof rateLimit.timeWindow !== 'number' || 'timeWindowMs' in rateLimit)
      .map(({ method, url }) => `${method} ${url}`)

    expect(unsaid).toEqual([])
    expect(skipped).toEqual([])
    expect(misnamed).toEqual([])
  })
})

describe('every limit', () => {
  test('counts in the store the app was given, never one of its own', async () => {
    // The defect: every limit counted in the plugin's default store, which lives in the
    // process, so N replicas allowed N times every limit. A limit that is not counted in the
    // store passed in is one that still does.
    const storage = createMemoryStorage()
    const token = await adminSession(storage)
    const { store, counted } = recording()
    const { app, limits } = await built(storage, { rateLimitStore: store })

    const uncounted: string[] = []
    for (const limit of limits) {
      const route = `${limit.method} ${limit.url}`
      counted.length = 0
      await reach(app, limit, token)
      if (!counted.includes(route)) uncounted.push(route)
    }

    expect(limits.length).toBeGreaterThan(0)
    expect(uncounted).toEqual([])
  })

  test('does what it says when its counter cannot answer: falls back, or refuses with 503', async () => {
    // Read from each limit's own declaration, so this holds whichever way a route decides. A
    // route that says it falls back and refuses anyway is an outage of that route whenever the
    // database is; one that says it refuses and admits anyway is a limit that switches off
    // whenever somebody can make the database slow.
    const storage = createMemoryStorage()
    const token = await adminSession(storage)
    const { app, limits } = await built(storage, { rateLimitStore: unreachable() })

    const wrong: string[] = []
    for (const limit of limits) {
      const response = await reach(app, limit, token)
      // Unsaid is neither declaration: the store's error, as a 500, or a skip that drops the limit.
      const fallsBack = (limit.rateLimit as DeclaredLimit).whenUncounted === 'fallback'
      const refused = response.statusCode === 503
      if (refused === fallsBack) wrong.push(`${limit.method} ${limit.url}: ${response.statusCode}`)
    }

    expect(limits.length).toBeGreaterThan(0)
    expect(wrong).toEqual([])
  })
})

describe('when the counter cannot answer', () => {
  test('a respondent is admitted, counted in this process', async () => {
    // Every public route needs the database for its own work, so when the database is down it
    // fails on its own and refusing first adds nothing; when only the counter fails, refusing
    // would make a fault in the defence an outage of every form (0170). The budget is kept
    // in this process so that admitting is not dropping the limit.
    const { app } = await built(createMemoryStorage(), { rateLimitStore: unreachable() })

    const response = await app.inject({
      method: 'POST',
      url: '/f/contact-us/submissions',
      headers: { 'x-formancy-schema-hash': 'whatever' },
      payload: {},
    })

    // The form does not exist: the request reached the route, still counted.
    expect(response.statusCode).toBe(404)
  })

  test('a public write over its budget is refused while the counter cannot answer', async () => {
    // A store that errors used to admit every public write, so a flood that slowed the
    // database past the bound switched the limit off — the load the limit exists for.
    // Forms stay reachable; the budget does not go away. Counted here in this process,
    // because the shared counter is the thing that failed.
    const { app } = await built(createMemoryStorage(), {
      submissionRateLimit: { max: 1, timeWindowMs: 60_000 },
      rateLimitStore: unreachable(),
    })

    const first = await app.inject({
      method: 'POST',
      url: '/f/contact-us/submissions',
      headers: { 'x-formancy-schema-hash': 'whatever' },
      payload: {},
    })
    const second = await app.inject({
      method: 'POST',
      url: '/f/contact-us/submissions',
      headers: { 'x-formancy-schema-hash': 'whatever' },
      payload: {},
    })

    expect(first.statusCode).toBe(404)
    expect(second.statusCode).toBe(429)
  })

  test('a file’s bytes are admitted, counted in this process, as the offer that made a place for them is', async () => {
    // Refusing the bytes while their offer goes through would accept every file a respondent
    // picks and then refuse it: every file field would fail for as long as the counter does —
    // the outage of every form with one that the fallback exists to prevent — and the route needs
    // the database for the file's row anyway, so with the database down it fails on its own.
    const { app } = await built(createMemoryStorage(), { fileStore: unreached(), rateLimitStore: unreachable() })

    const response = await app.inject({
      method: 'PUT',
      url: `/f/contact-us/files/${randomUUID()}`,
      headers: { 'content-type': 'application/pdf' },
      payload: Buffer.from('%PDF-1.4'),
    })

    // The form does not exist: the request reached the route, still counted.
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ error: 'unknown_form' })
  })

  test('a file’s bytes over their budget are refused while the counter cannot answer', async () => {
    // The bytes are read whole before the route can refuse them. Admitting every attempt
    // while the counter is down is the same unbounded burst as a submission, and the body
    // is larger.
    const { app } = await built(createMemoryStorage(), {
      fileStore: unreached(),
      submissionRateLimit: { max: 1, timeWindowMs: 60_000 },
      rateLimitStore: unreachable(),
    })

    const send = () =>
      app.inject({
        method: 'PUT',
        url: `/f/contact-us/files/${randomUUID()}`,
        headers: { 'content-type': 'application/pdf' },
        payload: Buffer.from('%PDF-1.4'),
      })

    expect((await send()).statusCode).toBe(404)
    expect((await send()).statusCode).toBe(429)
  })

  test('a login is refused, and the answer says nothing about the database', async () => {
    // Guessing a password is what this limit is for, and the one an attacker gains most from
    // switching off — and login needs the database anyway, so refusing costs nothing a
    // working database would have given. The store's own error names the address it could not
    // reach; that is the operator's, not the anonymous caller's.
    const { app } = await built(createMemoryStorage(), { bootstrapAdmin: ADMIN, rateLimitStore: unreachable() })

    const response = await app.inject({ method: 'POST', url: '/auth/login', payload: ADMIN })

    expect(response.statusCode).toBe(503)
    expect(response.json()).toMatchObject({ code: 'RATE_LIMIT_UNAVAILABLE' })
    expect(response.body).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|5432|postgres/i)
  })

  test('the model is refused, and not asked', async () => {
    // The route does not need the database — sessions are signed, and its audit row never
    // throws — so admitting it uncounted would make a database outage an unlimited spend on
    // the operator's key by every session (hazard C9).
    const storage = createMemoryStorage()
    const token = await adminSession(storage)
    const { model: configured, asked } = model()
    const { app } = await built(storage, { model: configured, rateLimitStore: unreachable() })

    const response = await app.inject({
      method: 'POST',
      url: '/model/complete',
      headers: { authorization: `Bearer ${token}` },
      payload: { kind: 'authoring', user: 'Add a field' },
    })

    expect(response.statusCode).toBe(503)
    expect(asked).toEqual([])
  })

  test('the operator is told once, in the log, by what failed and never its words', async () => {
    // Falling back is silent to the respondent by design, so the log says it — once
    // when the counter stops answering, rather than a line per request that buries everything
    // else while the database is down. Through the log's rule, as everything else the process
    // says is (C3): the driver's own sentence names the database's address, and a line printed
    // beside the log was the one place left that wrote it.
    const log = capture()
    const { app } = await built(createMemoryStorage(), { rateLimitStore: unreachable(log.sink) })

    for (let attempt = 0; attempt < 3; attempt++) {
      await app.inject({ method: 'POST', url: '/f/contact-us/submissions', payload: {} })
    }

    expect(log.lines()).toEqual([{ time: expect.any(String), level: 'error', event: 'ratelimit.unanswered', kind: 'Error', code: 'ECONNREFUSED' }])
    expect(log.text()).not.toMatch(/127\.0\.0\.1|formancy@/)
  })

  test('a counter too slow to answer is said to be, by a code of its own', async () => {
    // The log has an error's kind and its code and no words, so without a code of its own a
    // database that is slow — a lock, a flood — reads exactly like one that failed some other
    // way, and the operator cannot tell which to look for.
    const log = capture()
    const { app } = await built(createMemoryStorage(), {
      rateLimitStore: counting(await silent(), log.sink, undefined, 200),
    })

    const response = await app.inject({ method: 'POST', url: '/f/contact-us/submissions', payload: {} })

    expect(response.statusCode).toBe(400)
    expect(log.lines()).toEqual([{ time: expect.any(String), level: 'error', event: 'ratelimit.unanswered', kind: 'Error', code: 'RATE_LIMIT_TIMEOUT' }])
  })

  test('a refusal is written on its route, with its 503 and the code that says why', async () => {
    // The request log names a refused request's route, its status and what refused it (0168),
    // so a sign-in refused for want of a count reads as what it is — at `error`, where a log
    // kept for failures keeps it — and not as the database failing the sign-in.
    const log = capture()
    const { app } = await built(createMemoryStorage(), {
      bootstrapAdmin: ADMIN,
      rateLimitStore: unreachable(log.sink),
      log: { sink: log.sink, level: 'info' },
    })

    await app.inject({ method: 'POST', url: '/auth/login', payload: ADMIN })

    const lines = log.lines()
    expect(lines.map((line) => line['event'])).toEqual(['ratelimit.unanswered', 'request.failed', 'request'])
    expect(lines[1]).toMatchObject({ level: 'error', route: '/auth/login', status: 503, code: 'RATE_LIMIT_UNAVAILABLE' })
    expect(lines[2]).toMatchObject({ level: 'error', route: '/auth/login', status: 503 })
    expect(log.text()).not.toContain(ADMIN.password)
  })

  test('a sweep that fails is said, and takes nothing down', async () => {
    // Nobody waits for a sweep, so nobody would catch it: a rejection left unhandled ends a
    // Node process, and a database that went away would take every replica down with it at
    // its next sweep. Said instead, like a sweep of spent challenges that fails.
    const log = capture()
    const { app } = await built(createMemoryStorage(), { rateLimitStore: unreachable(log.sink, 0) })

    const response = await app.inject({ method: 'POST', url: '/f/contact-us/submissions', payload: {} })

    expect(response.statusCode).toBe(400)
    await vi.waitFor(() => expect(log.lines()).toContainEqual(expect.objectContaining({ level: 'error', event: 'ratelimit.sweep.failed' })))
  })
})

describe("an address giving the counter's connections other values than they are given", () => {
  // postgres.js lays the parameters of an address's own query string over the ones the counter
  // names, so either written into DATABASE_URL would reach the counter and nothing would say so:
  // the level would refuse two counts of one key at once (0267), and the timeout would stop
  // ending a count abandoned at the bound, so it went on holding one of four connections (0170).
  // Refused as the counter is made: postgres.js connects lazily, so no database is needed here.
  const address = 'postgres://formancy:a-database-password@127.0.0.1:1/formancy'

  test.each([
    ['the level', '?default_transaction_isolation=serializable', 'default_transaction_isolation'],
    [
      'the level, spelt in capitals, which PostgreSQL reads as the same name',
      '?DEFAULT_TRANSACTION_ISOLATION=repeatable%20read',
      'default_transaction_isolation',
    ],
    ['the timeout', '?statement_timeout=0', 'statement_timeout'],
  ])('giving %s another value is refused, by the name and never the address', (_, query, name) => {
    let refusal: unknown
    try {
      counters.push(createPostgresRateLimitStore(`${address}${query}`))
    } catch (error) {
      refusal = error
    }

    expect(refusal).toBeInstanceOf(Error)
    expect((refusal as Error).message).toContain(name)
    expect((refusal as Error).message).toContain("The database's address gives")
    expect((refusal as Error).message).not.toContain('a-database-password')
  })

  test('giving what the counter gives, written the same way, neither, or either inside `options`, is not', () => {
    // Guards the refusal above against refusing every address: the level the counter asks for,
    // in another case, a parameter it does not set, and the `options` PostgreSQL applies before
    // the parameters, which outrank it (`isolation.integration.test.ts` measures that).
    const queries = [
      '',
      '?default_transaction_isolation=READ%20COMMITTED',
      '?application_name=formancy&sslmode=disable',
      '?options=-c%20default-transaction-isolation%3Dserializable%20--statement_timeout%3D0',
    ]
    for (const query of queries) counters.push(createPostgresRateLimitStore(`${address}${query}`))
    expect(counters).toHaveLength(queries.length)
  })
})

describe('the fallback store', () => {
  /** A store whose every count fails at once, so the wrapper is what is under test. */
  function failing(): FastifyRateLimitStoreCtor {
    class Failing implements FastifyRateLimitStore {
      incr(_key: string, callback: (error: Error | null, result?: { current: number; ttl: number }) => void): void {
        callback(new Error('down'))
      }
      child(): FastifyRateLimitStore {
        return new Failing()
      }
    }
    return Failing
  }

  function count(store: FastifyRateLimitStore, key: string, windowMs = 60_000): Promise<{ current: number; ttl: number }> {
    return new Promise((resolve, reject) => {
      store.incr(
        key,
        (error, result) => {
          if (error !== null || result === undefined) reject(error ?? new Error('no count'))
          else resolve(result)
        },
        windowMs,
        30,
      )
    })
  }

  test('a thousand ended windows do not keep a later count from landing', async () => {
    // The fallback map grows by one entry per route and client. Once a thousand are held, a
    // new key drops those whose window has ended, so a flood from many addresses cannot keep
    // every key for the life of the process — and that drop must not throw, or the request
    // that triggered it would fail instead of being counted.
    const Store = fallingBack(failing())
    const root = new Store({})
    const store = root.child({
      routeInfo: { method: 'POST', url: '/f/:path/submissions' },
      whenUncounted: 'fallback',
    } as unknown as Parameters<FastifyRateLimitStore['child']>[0])

    for (let n = 0; n < 1_000; n++) await count(store, `k${n}`, 20)
    await new Promise((resolve) => setTimeout(resolve, 30))
    const next = await count(store, 'later', 20)

    expect(next.current).toBe(1)
  })

  test('a live fallback window is still counted after a thousand others are held', async () => {
    // Once a thousand windows are held, a new key may drop those that have ended. Dropping a
    // live one would start that client again at one, so a client already over the budget
    // would be admitted while the shared counter cannot answer.
    const Store = fallingBack(failing())
    const root = new Store({})
    const store = root.child({
      routeInfo: { method: 'POST', url: '/f/:path/submissions' },
      whenUncounted: 'fallback',
    } as unknown as Parameters<FastifyRateLimitStore['child']>[0])

    expect((await count(store, 'kept')).current).toBe(1)
    for (let n = 0; n < 1_000; n++) await count(store, `other${n}`)
    expect((await count(store, 'kept')).current).toBe(2)
  })
})
