import { afterEach, describe, expect, test } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { createMemoryStorage } from '@formancy/server-core'
import type { Storage } from '@formancy/server-core'
import { createApp, SCHEMA_HASH_HEADER, SUBMISSION_TOKEN_HEADER } from './app.js'
import type { LogSink } from './server-log.js'

/**
 * Who may submit a form, and from where, set over HTTP through `createApp` with the memory storage
 * ([0044](../../../docs/decisions/0044-access-outside-the-document.md)).
 *
 * What these hold is what the route writes of a form's origin allowlist for a body that sends one
 * and for one that leaves it out, in this release. `MIGRATIONS.md` tells an operator correcting a
 * form's access, to let a start of a release after `0.15.0` through
 * ([0274](../../../docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)),
 * to use this route on the release they upgrade from and to send the allowlist again, because the
 * route clears what it is not sent. There it is the same in every release from `0.2.0` through
 * `0.15.0` — `setFormAccess` writes `allowedOrigins ?? null` and the route passes the list only when
 * sent — read from each tag's code, not run against them.
 *
 * And what the audit log records of each change, read back through `GET /audit` as a reviewer
 * reads it: the access the form was left with and the access it had. Every release from `0.2.0`
 * through `0.15.0` recorded a list left out as `unchanged` while the route cleared it, and an empty
 * list as an empty string; the SOUP declaration lists that as a known anomaly of those releases.
 */
const ROOT = { email: 'root@test.ch', password: 'root-password-1' }
const CLINIC = 'https://clinic.example'
const ELSEWHERE = 'https://elsewhere.example'

let app: FastifyInstance | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

/** A server with the contact form published and open to the clinic's site alone, its storage, and a root session. */
async function serve(
  storage: Storage = createMemoryStorage(),
  sink?: LogSink,
): Promise<{ server: FastifyInstance; storage: Storage; asRoot: Record<string, string> }> {
  const server = await createApp(storage, {
    authSecret: 'a-test-secret-that-is-long-enough-to-sign',
    bootstrapAdmin: ROOT,
    ...(sink === undefined ? {} : { log: { sink, level: 'info' as const } }),
  })
  app = server
  const { token } = (await server.inject({ method: 'POST', url: '/auth/login', payload: ROOT })).json<{ token: string }>()
  const asRoot = { authorization: `Bearer ${token}` }
  const schema = { specVersion: '4', id: 'contact', title: 'Contact', model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] } }
  expect((await server.inject({ method: 'POST', url: '/forms', headers: asRoot, payload: { path: 'contact', schema } })).statusCode).toBe(201)
  const opened = await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public', allowedOrigins: [CLINIC] } })
  expect(opened.statusCode).toBe(204)
  expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'public', allowedOrigins: [CLINIC] })
  expect(await submittedFrom(server, ELSEWHERE)).toBe(403)
  return { server, storage, asRoot }
}

/** The status an anonymous response to the contact form, sent from a page at `origin`, is answered with. */
async function submittedFrom(server: FastifyInstance, origin: string): Promise<number> {
  const { schemaHash, submissionToken } = (await server.inject({ method: 'GET', url: '/f/contact' })).json<{
    schemaHash: string
    submissionToken: string
  }>()
  const sent = await server.inject({
    method: 'POST',
    url: '/f/contact/submissions',
    headers: { origin, [SCHEMA_HASH_HEADER]: schemaHash, [SUBMISSION_TOKEN_HEADER]: submissionToken },
    payload: { email: 'jane@example.ch' },
  })
  return sent.statusCode
}

describe('PUT /f/:path/access, on a form with an origin allowlist', () => {
  test('sent the allowlist again, keeps it', async () => {
    // The remedy as MIGRATIONS.md gives it. Were the list sent dropped, or replaced by what the form
    // had before, the operator following the advice would lose the allowlist anyway.
    const { server, storage, asRoot } = await serve()

    const changed = await server.inject({
      method: 'PUT',
      url: '/f/contact/access',
      headers: asRoot,
      payload: { submit: 'authenticated', allowedOrigins: [CLINIC] },
    })

    expect(changed.statusCode).toBe(204)
    expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'authenticated', allowedOrigins: [CLINIC] })
  })

  test('sent the allowlist again with the form public, takes a response from the site on it and refuses one from any other', async () => {
    // The same remedy for a form that stays public, judged by what it does rather than by what is
    // stored: the list kept and in force, so the clinic's site is answered and another refused, as
    // before the change.
    const { server, asRoot } = await serve()

    await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public', allowedOrigins: [CLINIC] } })

    expect(await submittedFrom(server, CLINIC)).toBe(201)
    expect(await submittedFrom(server, ELSEWHERE)).toBe(403)
  })

  test('sent no allowlist, clears it, so a public form takes a submission from any site', async () => {
    // What the advice warns of. Were the route to keep the allowlist when the field is left out, the
    // warning would be wrong; since it clears it, an operator who corrects the access alone opens a
    // form meant for one site to every site, which is why MIGRATIONS.md says to send the list again.
    const { server, storage, asRoot } = await serve()

    const changed = await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public' } })

    expect(changed.statusCode).toBe(204)
    expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'public', allowedOrigins: null })
    expect(await submittedFrom(server, ELSEWHERE)).toBe(201)
  })
})

/** The detail of the newest `form.access.changed` entry, as `GET /audit` hands it to an admin. */
async function lastAccessChange(server: FastifyInstance, asRoot: Record<string, string>): Promise<unknown> {
  const read = await server.inject({ method: 'GET', url: '/audit', headers: asRoot })
  expect(read.statusCode).toBe(200)
  const { entries } = read.json<{ entries: { action: string; subject?: string; detail?: unknown }[] }>()
  const entry = entries.find(({ action }) => action === 'form.access.changed')
  expect(entry?.subject).toBe('contact')
  return entry?.detail
}

describe('PUT /f/:path/access, as the audit log records it', () => {
  test('sent no allowlist, on a form that had one, says the form was opened to any origin and names the list it had', async () => {
    // The defect. Every release from 0.2.0 through 0.15.0 cleared the list and wrote
    // `allowedOrigins: 'unchanged'`, so a review of the log found a form opened to every site
    // recorded as no change to where it could be submitted from.
    const { server, asRoot } = await serve()

    await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public' } })

    expect(await lastAccessChange(server, asRoot)).toEqual({
      submit: 'public',
      allowedOrigins: 'no allowlist: any origin, or none sent',
      submitBefore: 'public',
      allowedOriginsBefore: `allowlist: ["${CLINIC}"]`,
    })
  })

  test('sent a list, names it, and the list and access it replaced', async () => {
    // A list swapped for another widens to the origins it adds while it narrows from the ones it
    // drops. Recording only the new list left a reader to find the old one in an earlier entry,
    // which a change made around the server, or an entry that could not be written, never left.
    const { server, asRoot } = await serve()
    await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'authenticated' } })

    await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public', allowedOrigins: [CLINIC, ELSEWHERE] } })

    expect(await lastAccessChange(server, asRoot)).toEqual({
      submit: 'public',
      allowedOrigins: `allowlist: ["${CLINIC}","${ELSEWHERE}"]`,
      submitBefore: 'authenticated',
      allowedOriginsBefore: 'no allowlist: any origin, or none sent',
    })
  })

  test('sent an empty list, says no origin is allowed, which is what the form then does', async () => {
    // An empty list refuses every origin; no list refuses none. The releases before wrote the empty
    // one as an empty string, which reads as nothing set, the opposite of what it does. Held to the
    // form's answer as well, so the words cannot say what the server does not do.
    const { server, asRoot } = await serve()

    await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public', allowedOrigins: [] } })

    expect(await lastAccessChange(server, asRoot)).toEqual({
      submit: 'public',
      allowedOrigins: 'empty allowlist: every anonymous response refused',
      submitBefore: 'public',
      allowedOriginsBefore: `allowlist: ["${CLINIC}"]`,
    })
    expect(await submittedFrom(server, CLINIC)).toBe(403)
  })
})

describe('PUT /f/:path/access, when its entry or its form cannot be had', () => {
  test('whose audit entry cannot be written makes no change, and answers 500', async () => {
    // Appended once the change was made, as every release through 0.15.0 appended it, an entry the
    // log refused left the form opened to every site behind a 204 and in no log. Kept with the
    // change, the refusal takes the change with it
    // ([0279](../../../docs/decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).
    // The row is refused wherever the server writes it: appended after the change, or built and
    // kept with it, the memory storage's stand-in for an insert PostgreSQL refuses.
    const base = createMemoryStorage()
    const refused = new Error('audit_log refused the row')
    let refusing = false
    const storage: Storage = {
      ...base,
      recordAudit: (entry) => (refusing ? Promise.reject(refused) : base.recordAudit(entry)),
      updateFormAccess: (formId, access, audit) =>
        base.updateFormAccess(
          formId,
          access,
          audit &&
            ((before) => {
              const made = audit(before)
              if (refusing) throw refused
              return made
            }),
        ),
    }
    const { server, asRoot } = await serve(storage)
    refusing = true

    const changed = await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public' } })

    expect(changed.statusCode).toBe(500)
    expect(await storage.getFormByPath('contact')).toMatchObject({ accessSubmit: 'public', allowedOrigins: [CLINIC] })
    expect(await submittedFrom(server, ELSEWHERE)).toBe(403)
    expect((await base.listAudit(50)).filter(({ action }) => action === 'form.access.changed')).toHaveLength(1)
  })

  test('whose storage finds no form where it had just found one answers 500, and the log says so', async () => {
    // A storage built wrong, or a form deleted around the server in between, may have made the
    // change. Answered 404, it was in no log and in no audit entry; a 500 is a line in the log, and
    // the line names what happened by the error's class, since it keeps no message (0168).
    const base = createMemoryStorage()
    let lost = false
    const storage: Storage = {
      ...base,
      updateFormAccess: (formId, access, audit) => (lost ? Promise.resolve(null) : base.updateFormAccess(formId, access, audit)),
    }
    const written: string[] = []
    const { server, asRoot } = await serve(storage, { write: (line: string) => written.push(line) })
    lost = true

    const changed = await server.inject({ method: 'PUT', url: '/f/contact/access', headers: asRoot, payload: { submit: 'public' } })

    expect(changed.statusCode).toBe(500)
    const failed = written.map((line) => JSON.parse(line) as Record<string, unknown>).filter(({ event }) => event === 'request.failed')
    expect(failed).toEqual([expect.objectContaining({ route: '/f/:path/access', status: 500, kind: 'StorageLostFormError' })])
  })
})
