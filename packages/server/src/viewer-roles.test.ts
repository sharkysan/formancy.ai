import { afterEach, describe, expect, test, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { FormSchema } from '@formancy/spec'
import { createMemoryStorage } from '@formancy/server-core'
import type { Actor } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import type { AppOptions } from './app.js'
import { createSessionTokens } from './auth-runtime.js'
import type { LogSink } from './server-log.js'
import { SENDER_ROLES_BOUND_MS } from './sender-roles.js'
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
  vi.useRealTimers()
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

/** An API key's shape, which no key of these servers holds: what a browser could send to make the server verify one. */
const SOME_KEY = { 'x-formancy-api-key': 'fmk_0123456789abcdefghijklmnopqrstuv' }

/**
 * A server with an administrator and a reviewer who can sign in, and `senderRoles` as given. The
 * roles the deployment answers in these tests come from a directory of its own keyed by the
 * principal's id, as a real one would be: the reviewer holds `reviewer`, the administrator `admin`.
 *
 * Its storage counts the lookups of an API key, the step of verifying a credential that reaches it,
 * so a test can say that a read verified none.
 */
async function serve(senderRoles?: (directory: ReadonlyMap<string, readonly string[]>) => SenderRoles, options: Pick<AppOptions, 'challengeSecret'> = {}) {
  const directory = new Map<string, readonly string[]>()
  const written: string[] = []
  const sink: LogSink = { write: (line: string) => void written.push(line) }
  const memory = createMemoryStorage()
  let keyLookups = 0
  const storage = {
    ...memory,
    findApiKeysByPrefix: (prefix: string) => {
      keyLookups += 1
      return memory.findApiKeysByPrefix(prefix)
    },
  }
  const server = await createApp(storage, {
    authSecret: SECRET,
    bootstrapAdmin: ADMIN,
    log: { sink, level: 'info' },
    ...options,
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
    keyLookups: () => keyLookups,
    storage: memory,
  }
}

/** A deployment's function that counts each time it is asked, and answers as `answer` does. */
function counted(answer: (directory: ReadonlyMap<string, readonly string[]>) => SenderRoles) {
  const asked = { times: 0 }
  const senderRoles = (directory: ReadonlyMap<string, readonly string[]>): SenderRoles => {
    const answering = answer(directory)
    return (sender) => {
      asked.times += 1
      return answering(sender)
    }
  }
  return { asked, senderRoles }
}

/** A deployment whose directory is down. */
const down = (): SenderRoles => () => {
  throw new Error('the directory at 10.0.0.3 refused the key s3cr3t')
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
    // A resume hands out a person's answers and the token their response is sent with: a cache in
    // front of the server that kept it would hand both to the next person asking for the same URL.
    expect(resumed.headers['cache-control']).toBe('no-store')
  })

  test('reads a form, and resumes a draft, without verifying the credential either carries', async () => {
    // Nothing needs to know who reads a form unless the deployment names its senders' roles, and
    // verifying an API key is a password hash's work on a route no limit counts: done for nothing,
    // it is work anybody can make the server do.
    const { app, asAdmin, keyLookups } = await serve()
    await publish(app, asAdmin, 'plain', plain)
    const started = await draftOf(app, 'plain')
    const before = keyLookups()

    expect((await app.inject({ method: 'GET', url: '/f/plain', headers: SOME_KEY })).statusCode).toBe(200)
    const resumed = await app.inject({
      method: 'GET',
      url: `/f/plain/drafts/${started.draftId}`,
      headers: { ...SOME_KEY, 'x-formancy-draft-token': started.token },
    })
    expect(resumed.statusCode).toBe(200)
    expect(keyLookups()).toBe(before)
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
    // Per reader now as well as private: kept by a cache, one reader's roles would be handed to the next.
    expect(resumed.headers['cache-control']).toBe('no-store')
  })

  test('hands out the roles with a draft resumed read-only against its own version, which asks', async () => {
    // A draft the form has changed past any rebind comes back against its own version, and the page
    // draws that one. Asked about the current version, which does not ask, the page would be handed
    // no roles for a version that does, and its engine would refuse the draft.
    const { app, asAdmin, asReviewer, storage } = await serve(fromDirectory)
    await publish(app, asAdmin, 'review', review)
    const started = await draftOf(app, 'review')
    // A version going back to version 1 of the format is a change no rebind survives (0051).
    const form = await storage.getFormByPath('review')
    await storage.insertVersion({ id: 'v-breaking', formId: form!.id, version: 99, schema: { ...plain, specVersion: '1' }, schemaHash: 'hash-breaking' })
    await storage.setCurrentVersion(form!.id, 'v-breaking')

    const resumed = await app.inject({
      method: 'GET',
      url: `/f/review/drafts/${started.draftId}`,
      headers: { ...asReviewer, 'x-formancy-draft-token': started.token },
    })

    expect(resumed.json()).toMatchObject({ outcome: 'readOnly', version: 1, roles: ['reviewer'] })
  })

  test('reports what a change took from a draft on the resume that succeeds, after one that failed', async () => {
    // The rebind past a lossy change is written once, and its report goes out with the resume that
    // writes it. Written before the deployment was asked, a directory that was down failed that
    // resume with the draft already moved, and the next found it current: nobody was told an answer
    // had gone (SAFETY-ANALYSIS B2).
    let failing = false
    const { app, asAdmin, asReviewer } = await serve((directory) => (sender) => {
      if (failing) throw new Error('the directory is down')
      return fromDirectory(directory)(sender)
    })
    await publish(app, asAdmin, 'review', review)
    const started = await draftOf(app, 'review')
    const withoutNote = { ...review, model: { fields: review.model.fields.filter((field) => field.key !== 'note') } }
    expect((await app.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path: 'review', schema: withoutNote } })).statusCode).toBe(201)
    const resume = () =>
      app.inject({ method: 'GET', url: `/f/review/drafts/${started.draftId}`, headers: { ...asReviewer, 'x-formancy-draft-token': started.token } })

    failing = true
    expect((await resume()).statusCode).toBe(500)
    failing = false
    const resumed = await resume()

    expect(resumed.statusCode).toBe(200)
    expect(resumed.json()).toMatchObject({ outcome: 'resumed', roles: ['reviewer'], migration: { severity: 'lossy' } })
  })

  test('asks nothing, and verifies nothing, about a form that does not ask who is filling it in', async () => {
    // The deployment's directory is a dependency of the forms that ask and of no other: asked about
    // this one, a directory that is down would take every public form down with it.
    const { asked, senderRoles } = counted(down)
    const { app, asAdmin, keyLookups } = await serve(senderRoles)
    await publish(app, asAdmin, 'plain', plain)
    const started = await draftOf(app, 'plain')

    const form = await app.inject({ method: 'GET', url: '/f/plain', headers: SOME_KEY })
    const resumed = await app.inject({
      method: 'GET',
      url: `/f/plain/drafts/${started.draftId}`,
      headers: { ...SOME_KEY, 'x-formancy-draft-token': started.token },
    })
    expect(keyLookups()).toBe(0)
    const handed = form.json<{ schemaHash: string; submissionToken: string }>()
    const sent = await app.inject({
      method: 'POST',
      url: '/f/plain/submissions',
      headers: { [SCHEMA_HASH_HEADER]: handed.schemaHash, [SUBMISSION_TOKEN_HEADER]: handed.submissionToken },
      payload: { note: 'no role needed' },
    })

    expect([form.statusCode, resumed.statusCode, sent.statusCode]).toEqual([200, 200, 201])
    expect(form.json<object>()).not.toHaveProperty('roles')
    expect(resumed.json<object>()).not.toHaveProperty('roles')
    expect(asked.times).toBe(0)
  })

  test('asks nothing about a response refused before it is judged', async () => {
    // A form that is not there is a 404 and one the public may not send is a 403, whatever the
    // deployment's directory is doing: asked first, a directory that is down turns both into a 500,
    // and is asked about responses nobody will judge.
    const { asked, senderRoles } = counted(down)
    const { app, asAdmin } = await serve(senderRoles)
    await app.inject({ method: 'POST', url: '/forms', headers: asAdmin, payload: { path: 'review', schema: review } })
    const hash = { [SCHEMA_HASH_HEADER]: 'any' }

    expect((await app.inject({ method: 'POST', url: '/f/nowhere/submissions', headers: hash, payload: {} })).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url: '/f/review/submissions', headers: hash, payload: {} })).statusCode).toBe(403)
    expect(asked.times).toBe(0)
  })

  test('asks nothing about a response whose challenge is not solved', async () => {
    // The challenge is what an anonymous flood pays for each response. Asked before it, the
    // deployment's directory would pay for every unsolved one instead.
    const { asked, senderRoles } = counted(fromDirectory)
    const { app, asAdmin } = await serve(senderRoles, { challengeSecret: 'a-challenge-secret-that-is-long-enough' })
    await publish(app, asAdmin, 'review', review)
    const form = await read(app, 'review')
    const before = asked.times

    const sent = await app.inject({
      method: 'POST',
      url: '/f/review/submissions',
      headers: { [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
      payload: { note: 'no puzzle solved' },
    })

    expect(sent.statusCode).toBe(400)
    expect(sent.json()).toMatchObject({ error: 'challenge_required' })
    expect(asked.times).toBe(before)
  })

  test('hands the deployment an API key the server verified as the actor, and nothing for one it did not', async () => {
    // The deployment's directory is keyed by the principal the server verified. Handed a key that
    // did not verify, it would name roles for whoever guessed a key's prefix; handed nothing for one
    // that did, a kiosk signed in by key would be judged as the public.
    const seen: Array<Actor | undefined> = []
    const { app, asAdmin } = await serve(() => ({ actor }) => {
      seen.push(actor)
      return []
    })
    await publish(app, asAdmin, 'review', review)
    const key = (await app.inject({ method: 'POST', url: '/api-keys', headers: asAdmin, payload: { name: 'kiosk', role: 'viewer' } })).json<{
      id: string
      secret: string
    }>()
    const wrong = `${key.secret.slice(0, -1)}${key.secret.endsWith('a') ? 'b' : 'a'}`

    await read(app, 'review', { 'x-formancy-api-key': key.secret })
    await read(app, 'review', { 'x-formancy-api-key': wrong })

    expect(seen).toEqual([{ kind: 'apiKey', id: key.id, role: 'viewer' }, undefined])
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
    const forged = await createSessionTokens('another-secret-that-is-long-enough-to-sign', createMemoryStorage()).issue({
      kind: 'user',
      id: reviewerId,
      role: 'admin',
    })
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
    const started = await draftOf(app, 'review')
    failing = true

    const got = await app.inject({ method: 'GET', url: '/f/review' })
    const resumed = await app.inject({ method: 'GET', url: `/f/review/drafts/${started.draftId}`, headers: { 'x-formancy-draft-token': started.token } })
    const sent = await app.inject({
      method: 'POST',
      url: '/f/review/submissions',
      headers: { [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
      payload: { note: 'anything' },
    })

    for (const reply of [got, resumed, sent]) {
      expect(reply.statusCode).toBe(500)
      expect(reply.json()).toEqual({ statusCode: 500, error: 'Internal Server Error', message: 'Internal Server Error' })
    }
    expect(lines().filter((line) => line['kind'] === 'SenderRolesError')).toHaveLength(3)
    expect((await app.inject({ method: 'GET', url: '/f/review/submissions', headers: asAdmin })).json()).toEqual({ submissions: [] })
  })

  test("fails the request with a 500 saying nothing when the deployment's function does not answer within the bound", async () => {
    // A directory that stalls throws nothing: unbounded, the read of the form and the response to it
    // wait for as long as it stalls, and the challenge a response paid for is spent meanwhile. Read
    // as no role at the bound, the public would be judged as holding none. Refused, as a failure is.
    let stalled = false
    const { app, asAdmin, lines } = await serve((directory) => (sender) => (stalled ? new Promise<never>(() => undefined) : fromDirectory(directory)(sender)))
    await publish(app, asAdmin, 'review', review)
    const form = await read(app, 'review')
    stalled = true
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    const got = app.inject({ method: 'GET', url: '/f/review' })
    const sent = app.inject({
      method: 'POST',
      url: '/f/review/submissions',
      headers: { [SCHEMA_HASH_HEADER]: form.schemaHash, [SUBMISSION_TOKEN_HEADER]: form.submissionToken },
      payload: { note: 'anything' },
    })
    // Each request reaches its bound after the lookups before it; the clock moves once both wait.
    for (let turn = 0; vi.getTimerCount() < 2 && turn < 1_000; turn += 1) await new Promise((resolve) => setImmediate(resolve))
    expect(vi.getTimerCount()).toBe(2)
    await vi.advanceTimersByTimeAsync(SENDER_ROLES_BOUND_MS)

    for (const reply of await Promise.all([got, sent])) {
      expect(reply.statusCode).toBe(500)
      expect(reply.json()).toEqual({ statusCode: 500, error: 'Internal Server Error', message: 'Internal Server Error' })
    }
    expect(lines().filter((line) => line['kind'] === 'SenderRolesError')).toHaveLength(2)
  })
})
