import { beforeEach, describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema, LogicRule } from '@formancy/spec'
import { asksWhoIsFilling } from './who-is-filling.js'
import { createSubmission, formToFill } from './submitting.js'
import { publishForm } from './publishing.js'
import { resumeDraft, saveDraft, setFormAccess, startDraft } from './use-cases.js'
import type { ServerDeps } from './deps.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * Whether a form asks who is filling it in, and the replay that asks for the sender's roles only
 * then ([0263](../../../docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
 *
 * The deployment's directory is a dependency of every form that asks, and of no other: asked about
 * one that does not, a directory that is down or slow takes forms with it that never needed it.
 */
const form = (rules: LogicRule[], fields?: FormSchema['model']['fields']): FormSchema => ({
  specVersion: '7',
  id: 'review',
  title: 'Review',
  model: {
    fields: fields ?? [
      { key: 'one', type: 'page', fields: [{ key: 'status', type: 'text', label: 'Status' }] },
      { key: 'two', type: 'page', fields: [{ key: 'note', type: 'text', label: 'Note' }] },
    ],
  },
  logic: { rules },
})

/** Each case its own hash: the answer is kept by it, for the life of the process. */
let hashes = 0
const asks = (schema: FormSchema): boolean => asksWhoIsFilling({ schema, schemaHash: `who-is-filling-${String(++hashes)}` })

describe('whether a form asks who is filling it in', () => {
  // Answered yes, the deployment is asked on every read of the form and every response to it, and a
  // directory that is down fails a form that never needed it.
  test('is no for a form whose rules never call hasRole, clock and draw included', () => {
    const timed = form([
      { target: 'note', kind: 'computed', cel: 'random() > 2.0 ? "drawn" : string(today())' },
      { target: 'status', kind: 'disabled', cel: 'now() < timestamp("2000-01-01T00:00:00Z")' },
    ])
    // Built without roles, so the answer is about the rules and not about a refusal of the document.
    expect(() => createFormEngine({ schema: timed, capabilities: { now: () => 0, today: () => '2026-12-16', random: () => 0.5 } })).not.toThrow()

    expect(asks(form([]))).toBe(false)
    expect(asks(timed)).toBe(false)
  })

  // Answered no for one that calls it, the form goes out without roles, every browser's engine
  // refuses it, and every response to it fails its replay. The engine finds the call wherever it is,
  // and so must this, which asks the engine.
  test.each<[string, FormSchema]>([
    ['a required rule', form([{ target: 'note', kind: 'required', cel: 'hasRole("reviewer")' }])],
    ['a disabled rule', form([{ target: 'status', kind: 'disabled', cel: '!hasRole("reviewer")' }])],
    ['a page’s skip', form([{ target: 'two', kind: 'skip', cel: 'hasRole("reviewer")' }])],
    ['a list’s test in a computed rule', form([{ target: 'note', kind: 'computed', cel: '["a", "b"].exists(r, hasRole(r)) ? "x" : ""' }])],
    [
      'an offered rule',
      form(
        [{ target: 'status', kind: 'offered', option: 'closed', cel: 'hasRole("admin")' }],
        [
          {
            key: 'status',
            type: 'select',
            label: 'Status',
            options: [
              { value: 'open', label: 'Open' },
              { value: 'closed', label: 'Closed' },
            ],
          },
        ],
      ),
    ],
    [
      'a row’s rule',
      form(
        [{ target: 'lines[].note', kind: 'visible', cel: 'hasRole("reviewer")' }],
        [{ key: 'lines', type: 'repeater', fields: [{ key: 'note', type: 'text', label: 'Note' }] }],
      ),
    ],
  ])('is yes for a form whose only call is in %s', (_, schema) => {
    expect(asks(schema)).toBe(true)
  })

  // A form the engine refuses whatever the host can say is not one the sender's roles would open:
  // asked yes, the deployment would be asked about a form nobody can fill in, and blamed in the log
  // for a failure that is the document's.
  test('is no for a form the engine refuses with roles too', () => {
    expect(asks(form([{ target: 'note', kind: 'required', cel: 'hasRole("reviewer") && nowhere == 1' }]))).toBe(false)
  })

  // Building the engines to find out costs milliseconds a read (2.3 ms for the playground's starter
  // before it asked, 3.7 ms for it with a rule that asks, measured 2026-12-16), where the read
  // otherwise costs a lookup. A version is immutable (0025) and its hash names its content, so the
  // answer is kept by the hash and the engines built once.
  test('is kept by the schema hash, so the engine is built once for a version', () => {
    const answered = asksWhoIsFilling({ schema: form([{ target: 'note', kind: 'required', cel: 'hasRole("reviewer")' }]), schemaHash: 'kept-by-hash' })

    // The same hash with a document that does not ask: the kept answer, so no engine was built.
    expect(answered).toBe(true)
    expect(asksWhoIsFilling({ schema: form([]), schemaHash: 'kept-by-hash' })).toBe(true)
  })
})

describe('a use case given the sender’s roles to ask for', () => {
  const review = form([
    { target: 'note', kind: 'required', cel: 'hasRole("reviewer")' },
    { target: 'status', kind: 'computed', cel: 'hasRole("reviewer") ? "a reviewer" : "nobody"' },
  ])
  const plain = form([])

  let deps: ServerDeps
  let asked: number
  const senderRoles = async (): Promise<readonly string[]> => {
    asked += 1
    return Promise.resolve(['reviewer'])
  }

  beforeEach(() => {
    let counter = 0
    asked = 0
    deps = {
      storage: createMemoryStorage(),
      newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
      draftSecret: 'a-test-signing-key-of-adequate-length',
      capabilities: { now: () => 1_726_000_000_000, today: () => '2026-10-10', random: () => 0.5 },
      nowIso: () => '2026-10-10T09:00:00.000Z',
    }
  })

  /** Published as a deployment that names its senders' roles publishes: judged with nobody viewing. */
  async function open(path: string, schema: FormSchema, access: 'public' | 'signed-in' = 'public') {
    const published = await publishForm({ ...deps, capabilities: { ...deps.capabilities, roles: () => [] } }, { path, schema })
    if (!published.ok) throw new Error(`publish failed: ${JSON.stringify(published)}`)
    if (access === 'public') await setFormAccess(deps, { path, submit: 'public' })
    const handed = await formToFill(deps, path)
    if (handed === undefined) throw new Error('no form to fill')
    return handed
  }

  // The deployment's word is the sender's roles: the replay judges with them, where its own
  // capabilities, which name nobody, would be refused.
  test('asks once, and judges the response with the answer', async () => {
    const handed = await open('review', review)

    const outcome = await createSubmission(deps, {
      path: 'review',
      declaredSchemaHash: handed.schemaHash,
      data: {},
      token: handed.submissionToken,
      senderRoles,
    })

    expect(asked).toBe(1)
    expect(outcome).toMatchObject({ ok: false, kind: 'invalid', errors: { note: expect.any(Array) as unknown } })
  })

  // A form that does not ask is replayed as it always was, and the deployment is not asked about it:
  // a directory that is down does not fail a form that never needed it.
  test('asks nothing for a form that does not ask', async () => {
    const handed = await open('plain', plain)

    const outcome = await createSubmission(deps, { path: 'plain', declaredSchemaHash: handed.schemaHash, data: {}, token: handed.submissionToken, senderRoles })

    expect(outcome.ok).toBe(true)
    expect(asked).toBe(0)
  })

  // A response refused before it is judged needs nobody's roles: asked anyway, the deployment would
  // be asked about a form that is not there, one the sender may not send, or a version not current,
  // and a directory that is down would turn each of those answers into a 500.
  test.each<[string, (handed: { schemaHash: string; submissionToken: string }) => Parameters<typeof createSubmission>[1], string]>([
    [
      'to a form that is not there',
      (handed) => ({ path: 'nowhere', declaredSchemaHash: handed.schemaHash, data: {}, token: handed.submissionToken }),
      'unknown_form',
    ],
    ['without the token, from the public', (handed) => ({ path: 'review', declaredSchemaHash: handed.schemaHash, data: {} }), 'token_required'],
    [
      'with a token this server did not sign',
      (handed) => ({ path: 'review', declaredSchemaHash: handed.schemaHash, data: {}, token: 'forged.token' }),
      'token_invalid',
    ],
    [
      'for a version that is not current',
      (handed) => ({ path: 'review', declaredSchemaHash: 'another-hash', data: {}, token: handed.submissionToken }),
      'version_changed',
    ],
  ])('asks nothing about a response sent %s', async (_, input, kind) => {
    const handed = await open('review', review)

    const outcome = await createSubmission(deps, { ...input(handed), senderRoles })

    expect(outcome).toMatchObject({ ok: false, kind })
    expect(asked).toBe(0)
  })

  // A response from somebody who may not send this form at all is refused whatever they hold: asked
  // first, the deployment would be asked about every sender the policy turns away, and a directory
  // that is down would turn the 403 they are owed into a 500.
  test('asks nothing about a response the access policy refuses', async () => {
    const handed = await open('review', review, 'signed-in')

    const outcome = await createSubmission(deps, {
      path: 'review',
      declaredSchemaHash: handed.schemaHash,
      data: {},
      token: handed.submissionToken,
      senderRoles,
    })

    expect(outcome).toMatchObject({ ok: false, kind: 'forbidden' })
    expect(asked).toBe(0)
  })

  // A response already stored is told so, whatever the directory is doing: asked first, a directory
  // that is down would answer the retry a lost reply forces with a 500 instead of the 409 that says
  // the response is safe.
  test('asks nothing about a response sent with a token already spent', async () => {
    const handed = await open('review', review)
    const send = () =>
      createSubmission(deps, { path: 'review', declaredSchemaHash: handed.schemaHash, data: { note: 'sent' }, token: handed.submissionToken, senderRoles })
    expect(await send()).toMatchObject({ ok: true })
    asked = 0

    expect(await send()).toMatchObject({ ok: false, kind: 'token_spent' })
    expect(asked).toBe(0)
  })

  // The browser builds its engine with what the read hands out; a form that does not ask, or is not
  // there, is no reason to ask a directory that may be down.
  test('hands the roles out with a form that asks, and asks nothing about one that does not', async () => {
    await open('review', review)
    await open('plain', plain)

    expect(await formToFill(deps, 'review', senderRoles)).toMatchObject({ roles: ['reviewer'] })
    expect(asked).toBe(1)
    expect(await formToFill(deps, 'plain', senderRoles)).not.toHaveProperty('roles')
    expect(await formToFill(deps, 'nowhere', senderRoles)).toBeUndefined()
    expect(asked).toBe(1)
  })

  describe('resuming a draft', () => {
    const noted = (fields: FormSchema['model']['fields']) => form([{ target: 'note', kind: 'required', cel: 'hasRole("reviewer")' }], fields)
    const before = noted([
      { key: 'note', type: 'text', label: 'Note' },
      { key: 'extra', type: 'text', label: 'Extra' },
    ])
    const after = noted([{ key: 'note', type: 'text', label: 'Note' }])

    /** A draft of `before` with an answer in the field `after` removes, and `after` published over it. */
    async function draftPastALossyChange() {
      await open('review', before)
      const started = await startDraft(deps, { path: 'review' })
      if (started === undefined) throw new Error('no draft')
      await saveDraft(deps, { path: 'review', draftId: started.draftId, token: started.token, data: { note: 'kept', extra: 'goes' } })
      await open('review', after)
      return started
    }

    // The rebind of a draft past a lossy change is written once, and its report goes out with the
    // resume that writes it. Asked after the write, a directory that is down failed that resume with
    // the draft already moved: every later resume found it current, and nobody was told what the
    // change took (SAFETY-ANALYSIS B2).
    test('asks before the rebind is written, so a failure leaves the draft, and its report, for the next resume', async () => {
      const started = await draftPastALossyChange()
      const failing = (): Promise<readonly string[]> => Promise.reject(new Error('the directory is down'))

      await expect(resumeDraft(deps, { path: 'review', draftId: started.draftId, token: started.token, senderRoles: failing })).rejects.toThrow(
        'the directory is down',
      )

      const resumed = await resumeDraft(deps, { path: 'review', draftId: started.draftId, token: started.token, senderRoles })
      expect(resumed).toMatchObject({ outcome: 'resumed', roles: ['reviewer'], migration: { severity: 'lossy' } })
    })

    // A draft that is not there, or a token that does not match, is a 404 whatever the directory is
    // doing; and a form that does not ask needs nobody's roles to be resumed.
    test('asks nothing about a draft not there, or one of a form that does not ask', async () => {
      const started = await draftPastALossyChange()
      await open('plain', plain)
      const plainDraft = await startDraft(deps, { path: 'plain' })
      if (plainDraft === undefined) throw new Error('no draft')
      await saveDraft(deps, { path: 'plain', draftId: plainDraft.draftId, token: plainDraft.token, data: {} })

      expect(await resumeDraft(deps, { path: 'review', draftId: started.draftId, token: 'not-its-token', senderRoles })).toBeUndefined()
      expect(await resumeDraft(deps, { path: 'plain', draftId: plainDraft.draftId, token: plainDraft.token, senderRoles })).not.toHaveProperty('roles')
      expect(asked).toBe(0)
    })
  })
})
