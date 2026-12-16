import { afterEach, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { FormSchema } from '@formancy/spec'
import { createMemoryStorage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import { createSessionTokens } from './auth-runtime.js'
import type { LogSink } from './server-log.js'
import type { SenderRoles } from './sender-roles.js'

/**
 * A form whose rules ask who is filling it in, `hasRole` (0261), published to and filled in through
 * this server.
 *
 * Given no `senderRoles` the server composes its capabilities with no roles, so its publish gate
 * refuses such a document, and nothing it hands out changes. Given one (0263), the deployment says
 * what each sender holds, once a request: the form is handed out with that list, and the replay
 * judges with the list it resolves for the submission, never with one the browser sent or was
 * handed.
 */
const SECRET = 'a-test-secret-that-is-long-enough-to-sign'
const ADMIN = { email: 'root@test.ch', password: 'root-password-1' }
const REVIEWER = { email: 'reviewer@test.ch', password: 'reviewer-password-1' }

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

/**
 * A verdict a reviewer must give, a status only an administrator is offered *rejected* on, and a
 * computed field saying whom the rules took the sender for — which the replay works out again and
 * stores, so it says what the server judged rather than what the browser drew.
 */
const review = {
  specVersion: '7',
  id: 'review',
  title: 'Review',
  model: {
    fields: [
      { key: 'note', type: 'text', label: 'Note' },
      { key: 'verdict', type: 'text', label: 'Verdict' },
      {
        key: 'status',
        type: 'select',
        label: 'Status',
        options: [
          { value: 'open', label: 'Open' },
          { value: 'rejected', label: 'Rejected' },
        ],
      },
      { key: 'judgedAs', type: 'text', label: 'Judged as' },
    ],
  },
  logic: {
    rules: [
      { target: 'verdict', kind: 'required', cel: 'hasRole("reviewer")' },
      { target: 'status', kind: 'offered', option: 'rejected', cel: 'hasRole("admin")' },
      { target: 'judgedAs', kind: 'computed', cel: 'hasRole("reviewer") ? "a reviewer" : "nobody"' },
    ],
  },
} as unknown as FormSchema

const plain = {
  specVersion: '7',
  id: 'plain',
  title: 'Plain',
  model: { fields: [{ key: 'note', type: 'text', label: 'Note' }] },
} as unknown as FormSchema

type Headers = Record<string, string>

/** The principal a session token names: its subject, read without checking, as only a test may. */
const subjectOf = (headers: Headers): string =>
  (JSON.parse(Buffer.from(headers['authorization']!.split('.')[1]!, 'base64url').toString()) as { sub: string }).sub

/**
 * A server with an administrator and a reviewer who can sign in, and `senderRoles` as given. The
 * roles the deployment answers in these tests come from a directory of its own keyed by the
 * principal's id, as a real one would be: the reviewer holds `reviewer`, the administrator `admin`.
 */
async function serve(senderRoles?: (directory: ReadonlyMap<string, readonly string[]>) => SenderRoles) {
  const directory = new Map<string, readonly string[]>()
  const written: string[] = []
  const sink: LogSink = { write: (line: string) => void written.push(line) }
  const server = await createApp(createMemoryStorage(), {
    authSecret: SECRET,
    bootstrapAdmin: ADMIN,
    log: { sink, level: 'info' },
    ...(senderRoles === undefined ? {} : { senderRoles: senderRoles(directory) }),
  })
  app = server
  const signIn = async (who: { email: string; password: string }): Promise<Headers> => ({
    authorization: `Bearer ${(await server.inject({ method: 'POST', url: '/auth/login', payload: who })).json<{ token: string }>().token}`,
  })
  const asAdmin = await signIn(ADMIN)
  await server.inject({ method: 'POST', url: '/users', headers: asAdmin, payload: { ...REVIEWER, role: 'viewer' } })
  const asReviewer = await signIn(REVIEWER)
  directory.set(subjectOf(asAdmin), ['admin'])
  directory.set(subjectOf(asReviewer), ['reviewer'])
  return {
    app: server,
    asAdmin,
    asReviewer,
    reviewerId: subjectOf(asReviewer),
    lines: () => written.map((line) => JSON.parse(line) as Record<string, unknown>),
  }
}

/** The deployment's function these tests mostly use: whatever its directory says, and no role for anybody else. */
const fromDirectory =
  (directory: ReadonlyMap<string, readonly string[]>): SenderRoles =>
  ({ actor }) =>
    actor === undefined ? [] : (directory.get(actor.id) ?? [])

/** Publish `schema` at `path` and open it to anybody, as a public form would be. */
async function publish(server: FastifyInstance, asAdmin: Headers, path: string, schema: FormSchema) {
  const published = await server.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path, schema } })
  await server.inject({ method: 'PUT', url: `/f/${path}/access`, headers: asAdmin, payload: { submit: 'public' } })
  return published
}

/** A draft of `path` started and saved, as a page does before anybody can resume it. */
async function draftOf(server: FastifyInstance, path: string): Promise<{ draftId: string; token: string }> {
  const started = (await server.inject({ method: 'POST', url: `/f/${path}/drafts` })).json<{ draftId: string; token: string }>()
  await server.inject({
    method: 'PUT',
    url: `/f/${path}/drafts/${started.draftId}`,
    headers: { 'x-formancy-draft-token': started.token },
    payload: { note: 'half-way' },
  })
  return started
}

/** Read the form as a browser sending `headers` would. */
async function read(server: FastifyInstance, path: string, headers: Headers = {}) {
  const got = await server.inject({ method: 'GET', url: `/f/${path}`, headers })
  return got.json<{ schemaHash: string; submissionToken: string; roles?: readonly string[] }>()
}

/** Read the form and send `data` with what it was handed, both as `headers` says. */
async function send(server: FastifyInstance, path: string, data: Record<string, unknown>, headers: Headers = {}, url = `/f/${path}/submissions`) {
  const form = await read(server, path, headers)
  return server.inject({
    method: 'POST',
    url,
    headers: { ...headers, [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
    payload: data,
  })
}

describe('a server given no senderRoles', () => {
  // A server that cannot say who is viewing could replay no response to such a form; published, every
  // submission to it would fail. It is refused at publish instead, naming what the server lacks.
  test('refuses at publish a form that asks who is filling it in', async () => {
    const { app, asAdmin } = await serve()

    const published = await app.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path: 'reviewed', schema: reviewed } })

    expect(published.statusCode).toBe(422)
    expect(published.body).toContain('needs capabilities.roles')
    expect((await app.inject({ method: 'GET', url: '/f/reviewed' })).statusCode).toBe(404)
  })

  test('hands out a form, and a resumed draft, with no roles in them', async () => {
    // A deployment that did not opt in gets the replies it got before: a client reading `roles` from
    // them would otherwise build an engine for a viewer nobody named, and one checking the reply's
    // shape strictly would break on a member it never asked for.
    const { app, asAdmin } = await serve()
    await publish(app, asAdmin, 'plain', plain)

    const form = await app.inject({ method: 'GET', url: '/f/plain', headers: asAdmin })
    expect(form.statusCode).toBe(200)
    expect(Object.keys(form.json<object>()).sort()).toEqual(['schema', 'schemaHash', 'submissionToken', 'version'])

    const started = await draftOf(app, 'plain')
    const resumed = await app.inject({
      method: 'GET',
      url: `/f/plain/drafts/${started.draftId}`,
      headers: { ...asAdmin, 'x-formancy-draft-token': started.token },
    })
    expect(resumed.statusCode).toBe(200)
    expect(resumed.json<object>()).not.toHaveProperty('roles')
  })
})

describe('a server given senderRoles', () => {
  test('publishes a form that asks who is filling it in, without asking whose roles the publisher holds', async () => {
    // The gate judges a document with nobody viewing, as every check of one does (0261): asked for
    // the publisher's, it would call the deployment's function on a route it was not written for,
    // and judge a document by its author rather than by whether it can be replayed.
    let asked = 0
    const { app, asAdmin } = await serve((directory) => (sender) => {
      asked += 1
      return fromDirectory(directory)(sender)
    })

    const published = await app.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path: 'review', schema: review } })

    expect(published.statusCode).toBe(201)
    expect(asked).toBe(0)
  })

  test('hands out with the form the roles it resolved for whoever reads it', async () => {
    // The browser's engine is refused without roles, and one handed other roles than the replay's
    // draws one form while the server judges another: so the form comes with the list the server
    // would judge this reader by, now.
    const { app, asAdmin, asReviewer } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)

    expect((await read(app, 'review')).roles).toEqual([])
    expect((await read(app, 'review', asReviewer)).roles).toEqual(['reviewer'])
    expect((await read(app, 'review', asAdmin)).roles).toEqual(['admin'])
  })

  test('hands out the roles with a resumed draft too, which a browser builds its engine from', async () => {
    // A resume hands out the form a draft is filled in against; without the roles beside it a page
    // reopening a draft would be refused where a page reading the form was not.
    const { app, asAdmin, asReviewer } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)
    const started = await draftOf(app, 'review')

    const resumed = await app.inject({
      method: 'GET',
      url: `/f/review/drafts/${started.draftId}`,
      headers: { ...asReviewer, 'x-formancy-draft-token': started.token },
    })

    expect(resumed.statusCode).toBe(200)
    expect(resumed.json()).toMatchObject({ outcome: 'resumed', roles: ['reviewer'] })
  })

  test('judges a response from a sender holding the role with it', async () => {
    // The verdict is required of a reviewer: a replay judging without the role would store their
    // response without one. The computed field says whom the rules took them for.
    const { app, asAdmin, asReviewer } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)

    const without = await send(app, 'review', { note: 'looked at it' }, asReviewer)
    expect(without.statusCode).toBe(422)
    expect(without.json<{ errors: Record<string, string[]> }>().errors).toHaveProperty('verdict')

    const given = await send(app, 'review', { note: 'looked at it', verdict: 'fine' }, asReviewer)
    expect(given.statusCode).toBe(201)
    expect(given.json<{ data: Record<string, unknown> }>().data).toMatchObject({ verdict: 'fine', judgedAs: 'a reviewer' })
  })

  test('accepts the option a rule offers the sender, from a form whose offered rule asks for a role', async () => {
    // The administrator is offered «rejected». What an offered rule decides is the controls', and the
    // replay never refuses a withdrawn value (0262); what this holds is that such a document is
    // published, filled in and its responses replayed at all, which a server without roles refused.
    const { app, asAdmin } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)

    const sent = await send(app, 'review', { status: 'rejected' }, asAdmin)

    expect(sent.statusCode).toBe(201)
    expect(sent.json<{ data: Record<string, unknown> }>().data).toMatchObject({ status: 'rejected', judgedAs: 'nobody' })
  })

  test('judges a response from a sender without the role without it', async () => {
    // Anybody not signed in holds no role here: the verdict is not theirs to give, and a replay that
    // judged every sender as a reviewer would refuse every member of the public.
    const { app, asAdmin } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)

    const sent = await send(app, 'review', { note: 'from outside' })

    expect(sent.statusCode).toBe(201)
    expect(sent.json<{ data: Record<string, unknown> }>().data).toMatchObject({ note: 'from outside', judgedAs: 'nobody' })
  })

  test('never takes roles from what the browser sends', async () => {
    // A body, a query, headers, a computed answer claiming a reviewer, and a session token naming the
    // reviewer that this server did not sign: none of it is the deployment's word, and each is what a
    // browser can write. Taken from any of them, anybody could give themselves any form.
    const { app, asAdmin, reviewerId } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)
    const forged = await createSessionTokens('another-secret-that-is-long-enough-to-sign').issue({ kind: 'user', id: reviewerId, role: 'admin' })
    const claims = { authorization: `Bearer ${forged}`, 'x-formancy-roles': 'reviewer', 'x-formancy-sender-roles': '["reviewer"]' }

    expect((await read(app, 'review', claims)).roles).toEqual([])
    const sent = await send(app, 'review', { note: 'trust me', roles: ['reviewer'], judgedAs: 'a reviewer' }, claims, '/f/review/submissions?roles=reviewer')

    expect(sent.statusCode).toBe(201)
    expect(sent.json<{ data: Record<string, unknown> }>().data).toMatchObject({ judgedAs: 'nobody' })
  })

  test("judges a response by the server's view of its sender when it is sent, not by the roles the form came with", async () => {
    // Somebody who read the form before signing in was handed no role, and sends it signed in as the
    // reviewer. The replay asks again: the roles a browser was handed are a copy for drawing, and a
    // replay reusing them would judge whoever the page was loaded for.
    const { app, asAdmin, asReviewer } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)
    const before = await read(app, 'review')
    expect(before.roles).toEqual([])

    const sent = await app.inject({
      method: 'POST',
      url: '/f/review/submissions',
      headers: { ...asReviewer, [SCHEMA_HASH_HEADER]: before.schemaHash, [SUBMISSION_TOKEN_HEADER]: before.submissionToken },
      payload: { note: 'signed in since' },
    })

    expect(sent.statusCode).toBe(422)
    expect(sent.json<{ errors: Record<string, string[]> }>().errors).toHaveProperty('verdict')
  })

  test('asks the deployment once a request', async () => {
    // Asked twice, a deployment whose answer changes between the two — a directory updated, a cache
    // expiring — would judge one request as two people.
    let asked = 0
    const { app, asAdmin, asReviewer } = await serve((directory) => (sender) => {
      asked += 1
      return fromDirectory(directory)(sender)
    })
    await publish(app, asAdmin, 'review', review)
    const form = await read(app, 'review', asReviewer)
    expect(asked).toBe(1)

    const sent = await app.inject({
      method: 'POST',
      url: '/f/review/submissions',
      headers: { ...asReviewer, [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
      payload: { verdict: 'fine' },
    })
    expect(sent.statusCode).toBe(201)
    expect(asked).toBe(2)
  })

  test('awaits a deployment that answers later, before the replay', async () => {
    // A directory is asked over the network. Not awaited, the replay would be handed a promise for
    // roles and refuse every response, and the browser a reply with none.
    const { app, asAdmin, asReviewer } = await serve((directory) => async (sender) => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      return fromDirectory(directory)(sender)
    })
    await publish(app, asAdmin, 'review', review)

    expect((await read(app, 'review', asReviewer)).roles).toEqual(['reviewer'])
    const sent = await send(app, 'review', { verdict: 'fine' }, asReviewer)
    expect(sent.statusCode).toBe(201)
    expect(sent.json<{ data: Record<string, unknown> }>().data).toMatchObject({ judgedAs: 'a reviewer' })
  })

  test.each<[string, SenderRoles]>([
    [
      'throws',
      () => {
        throw new Error('the directory at 10.0.0.3 refused the key s3cr3t')
      },
    ],
    ['answers something other than a list of strings', () => 'reviewer' as unknown as string[]],
  ])("fails the request with a 500 saying nothing when the deployment's function %s, and stores nothing", async (_how, broken) => {
    // Read as no role, a directory that is down would judge everybody as somebody holding none, and
    // this form, which accepts that from the public, would store every response so judged. And a 5xx
    // says only its status (0172): the deployment's error may name its directory and its key.
    let failing = false
    const { app, asAdmin, lines } = await serve((directory) => (sender) => (failing ? broken(sender) : fromDirectory(directory)(sender)))
    await publish(app, asAdmin, 'review', review)
    const form = await read(app, 'review')
    failing = true

    const got = await app.inject({ method: 'GET', url: '/f/review' })
    const sent = await app.inject({
      method: 'POST',
      url: '/f/review/submissions',
      headers: { [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
      payload: { note: 'anything' },
    })

    for (const reply of [got, sent]) {
      expect(reply.statusCode).toBe(500)
      expect(reply.json()).toEqual({ statusCode: 500, error: 'Internal Server Error', message: 'Internal Server Error' })
    }
    expect(lines().filter((line) => line['kind'] === 'SenderRolesError')).toHaveLength(2)
    expect((await app.inject({ method: 'GET', url: '/f/review/submissions', headers: asAdmin })).json()).toEqual({ submissions: [] })
  })
})
