import { beforeEach, describe, expect, test } from 'vitest'
import { collectAbandonedFiles, filesToClaim, offerUpload, screenUpload } from './uploads.js'
import type { Scanner } from './uploads.js'
import { createMemoryStorage } from './testing/memory-storage.js'
import type { FileRecord, FormRecord, Storage } from './ports.js'
import type { FormSchema } from '@formancy/spec'

/**
 * The file lifecycle, which is four states and one rule.
 *
 * A file is **offered** when somebody asks where to put one, **stored** once
 * the bytes arrive, and **claimed** when a submission that references it is
 * accepted — or **collecting** once the collector has taken it, never to be
 * claimed (0270). The rule: a file that is never claimed is rubbish, and rubbish
 * that is never collected is a disk filling up in a way nobody is watching.
 *
 * The claim happens inside the submission's own transaction, so a submission
 * exists if and only if the files it names are claimed. Anything looser and a
 * rolled-back submission leaves files claimed against nothing, or an accepted
 * one references files the collector is about to delete.
 */
const NOW = new Date('2026-09-24T12:00:00.000Z')

const schema: FormSchema = {
  specVersion: '2',
  id: 'claim',
  title: 'Claim',
  model: {
    fields: [
      { key: 'reference', type: 'text', label: 'Reference' },
      { key: 'evidence', type: 'file', label: 'Evidence', maxFileSize: 1_000_000 },
      {
        key: 'people',
        type: 'repeater',
        label: 'People',
        fields: [{ key: 'passport', type: 'file', label: 'Passport' }],
      },
    ],
  },
}

const form: FormRecord = {
  id: 'form1',
  path: 'claim',
  currentVersionId: null,
  accessSubmit: 'public',
  allowedOrigins: null,
}

const file = (over: Partial<FileRecord> = {}): FileRecord => ({
  id: 'f1',
  formId: 'form1',
  name: 'report.pdf',
  size: 1024,
  contentType: 'application/pdf',
  storageKey: 'k/f1',
  state: 'stored',
  createdAt: NOW.toISOString(),
  submissionId: null,
  receivingUntil: null,
  ...over,
})

describe('offerUpload', () => {
  let storage: Storage

  beforeEach(async () => {
    storage = createMemoryStorage()
    await storage.createForm(form)
  })

  const offer = (over: Record<string, unknown> = {}) =>
    offerUpload(
      { storage, now: () => NOW, newId: () => 'f1' },
      {
        schema,
        form,
        actor: 'anonymous',
        origin: undefined,
        field: 'evidence',
        name: 'report.pdf',
        size: 1024,
        contentType: 'application/pdf',
        ...over,
      },
    )

  test('records the file as offered, before any bytes exist', async () => {
    const outcome = await offer()

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // The row comes first so the collector knows about a file even if the
    // upload dies halfway: an orphan on disk with no row is one nothing will
    // ever look for.
    expect((await storage.getFile('f1'))?.state).toBe('offered')
  })

  test('refuses a field that is not a file field', async () => {
    const outcome = await offer({ field: 'reference' })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toBe('not_a_file_field')
  })

  test('refuses a field that does not exist', async () => {
    expect((await offer({ field: 'ghost' })).ok).toBe(false)
  })

  test('finds a file field inside a repeater', async () => {
    // `people[].passport` is a file field like any other; the offer is per
    // FIELD, not per instance, because the row may not exist yet.
    expect((await offer({ field: 'people[].passport' })).ok).toBe(true)
  })

  test('refuses a file larger than the field allows, before it is uploaded', async () => {
    const outcome = await offer({ size: 2_000_000 })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toBe('too_large')
  })

  test('refuses a content type the field does not accept', async () => {
    const narrow: FormSchema = {
      ...schema,
      model: {
        fields: [{ key: 'evidence', type: 'file', label: 'Evidence', accept: ['image/*'] }],
      },
    }

    const outcome = await offerUpload(
      { storage, now: () => NOW, newId: () => 'f1' },
      {
        schema: narrow,
        form,
        actor: 'anonymous',
        origin: undefined,
        field: 'evidence',
        name: 'report.pdf',
        size: 10,
        contentType: 'application/pdf',
      },
    )

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toBe('not_accepted')
  })

  test('the storage key is not the name somebody uploaded', async () => {
    const outcome = await offer({ name: '../../etc/passwd' })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // A key built from a submitted filename is a path traversal waiting for
    // somebody to try it, and the name is kept only to show the reader later.
    expect(outcome.file.storageKey).not.toContain('..')
    expect(outcome.file.storageKey).toContain('f1')
    expect(outcome.file.name).toBe('../../etc/passwd')
  })
})

describe('filesToClaim', () => {
  let storage: Storage

  beforeEach(async () => {
    storage = createMemoryStorage()
    await storage.createForm(form)
  })

  test('claims every file the submission references', async () => {
    await storage.insertFile(file({ id: 'a' }))
    await storage.insertFile(file({ id: 'b', storageKey: 'k/b' }))

    const outcome = await filesToClaim(storage, {
      schema,
      formId: 'form1',
      data: { evidence: [{ id: 'a' }], people: [{ passport: [{ id: 'b' }] }] },
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // Named, not yet claimed: insertSubmission does that in the same call it
    // stores the submission, so one COMMIT decides both.
    expect([...outcome.ids].sort()).toEqual(['a', 'b'])
    expect((await storage.getFile('a'))?.state).toBe('stored')
  })

  test('refuses a file that was never uploaded', async () => {
    const outcome = await filesToClaim(storage, {
      schema,
      formId: 'form1',
      data: { evidence: [{ id: 'ghost' }] },
    })

    // The submission names something that does not exist, which is either a
    // bug or somebody guessing ids. Either way it is not a submission.
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.unknown).toEqual(['ghost'])
  })

  test('refuses a file belonging to another form', async () => {
    await storage.insertFile(file({ id: 'a', formId: 'other' }))

    const outcome = await filesToClaim(storage, {
      schema,
      formId: 'form1',
      data: { evidence: [{ id: 'a' }] },
    })

    // Otherwise an id from a form you may submit to lets you attach a file
    // from one you may not.
    expect(outcome.ok).toBe(false)
  })

  test('refuses a file already claimed by another submission', async () => {
    await storage.insertFile(file({ id: 'a', state: 'claimed', submissionId: 'earlier' }))

    const outcome = await filesToClaim(storage, {
      schema,
      formId: 'form1',
      data: { evidence: [{ id: 'a' }] },
    })

    // One file, one submission. Sharing would make deleting a submission
    // either leak bytes or break a different submission.
    expect(outcome.ok).toBe(false)
  })

  test('refuses a file whose bytes never arrived', async () => {
    await storage.insertFile(file({ id: 'a', state: 'offered' }))

    expect((await filesToClaim(storage, { schema, formId: 'form1', data: { evidence: [{ id: 'a' }] } })).ok).toBe(false)
  })

  test('a submission with no files claims nothing and is fine', async () => {
    expect((await filesToClaim(storage, { schema, formId: 'form1', data: { reference: 'x' } })).ok).toBe(true)
  })

  test('names a file once however often the response names it, kept or refused', async () => {
    // The claim takes each file once; the check named it as often as the response did, so a refusal
    // read `unknown_file:a,a` and the ids handed to the claim carried the second naming too (0270).
    await storage.insertFile(file({ id: 'a' }))

    expect(await filesToClaim(storage, { schema, formId: 'form1', data: { evidence: [{ id: 'a' }, { id: 'a' }] } })).toEqual({ ok: true, ids: ['a'] })
    expect(await filesToClaim(storage, { schema, formId: 'form1', data: { evidence: [{ id: 'ghost' }, { id: 'ghost' }] } })).toEqual({
      ok: false,
      unknown: ['ghost'],
    })
  })

  test('ignores values that merely look like file references', async () => {
    // A text answer of `{ id: 'a' }` is not an attachment. Only the paths the
    // model says are file fields are read, which is also what stops a client
    // hiding a reference from the claim by leaving a property out of it.
    const outcome = await filesToClaim(storage, {
      schema,
      formId: 'form1',
      data: { reference: { id: 'a' } },
    })

    expect(outcome.ok).toBe(true)
  })
})

/**
 * One request at a time receives a file's bytes (0153), against the in-memory storage
 * that stands in for the conditional UPDATEs. The race itself, and the claimed row it
 * protects, are run against PostgreSQL in `server.integration.test.ts`; these say what
 * both implementations must do, one condition at a time.
 *
 * A lease is named by the instant it runs out, which the request keeps and hands back.
 */
describe('receiving a file', () => {
  let storage: Storage
  const at = (minutes: number): string => new Date(NOW.getTime() + minutes * 60_000).toISOString()

  beforeEach(async () => {
    storage = createMemoryStorage()
    await storage.insertFile(file({ id: 'a', state: 'offered' }))
  })

  test('is one request at a time, until its lease runs out', async () => {
    expect(await storage.leaseFile('a', at(0), at(2))).toBe(true)
    // A second request while the first is receiving would write its bytes over the
    // first's, and both would be told they were kept.
    expect(await storage.leaseFile('a', at(1), at(3))).toBe(false)
    // Run out, it may be taken: a request that died holding it does not hold it forever.
    expect(await storage.leaseFile('a', at(2), at(4))).toBe(true)
  })

  test('is never a file whose bytes are already kept', async () => {
    await storage.insertFile(file({ id: 'b', state: 'stored' }))
    await storage.insertFile(file({ id: 'c', state: 'claimed', submissionId: 's1' }))

    // Receiving again would replace bytes a submission may already have been accepted with.
    expect(await storage.leaseFile('b', at(0), at(2))).toBe(false)
    expect(await storage.leaseFile('c', at(0), at(2))).toBe(false)
  })

  test('settles to stored, and frees the file', async () => {
    await storage.leaseFile('a', at(0), at(2))

    expect(await storage.settleFile('a', at(2))).toBe(true)
    // Without clearing the lease a stored file would still read as being received.
    expect(await storage.getFile('a')).toMatchObject({
      state: 'stored',
      receivingUntil: null,
      submissionId: null,
    })
  })

  test('a stale settle changes nothing', async () => {
    await storage.leaseFile('a', at(0), at(2))
    // The first request overran; another took the file over and is writing now.
    await storage.leaseFile('a', at(3), at(5))
    const before = await storage.getFile('a')

    // Settling for the request that overran would mark the file stored while the one that
    // holds it is still writing — and a submission could claim it half-written.
    expect(await storage.settleFile('a', at(2))).toBe(false)
    expect(await storage.getFile('a')).toEqual(before)
  })

  test('settling a claimed row is refused, and it keeps its submission', async () => {
    // A lease naming this exact instant, so only the state can be what refuses it.
    await storage.insertFile(file({ id: 'c', state: 'claimed', submissionId: 's1', receivingUntil: at(2) }))

    // The defect: the write that ended an upload put the row back to `stored` with no
    // submission, and the collector deletes an unclaimed file after a day.
    expect(await storage.settleFile('c', at(2))).toBe(false)
    expect(await storage.getFile('c')).toMatchObject({ state: 'claimed', submissionId: 's1' })
  })

  test('a release frees it at once, so a retry is not refused as busy', async () => {
    await storage.leaseFile('a', at(0), at(2))

    // The scanner refused the bytes or could not be asked, and the reply says try again.
    expect(await storage.releaseFile('a', at(2))).toBe(true)
    expect(await storage.leaseFile('a', at(0), at(2))).toBe(true)
  })

  test('a stale release frees nothing', async () => {
    await storage.leaseFile('a', at(0), at(2))
    await storage.leaseFile('a', at(3), at(5))

    // A request that overran and then failed must not give away the lease of the one
    // receiving now, or a third could start writing beside it.
    expect(await storage.releaseFile('a', at(2))).toBe(false)
    expect(await storage.leaseFile('a', at(4), at(6))).toBe(false)
  })
})

describe('collectAbandonedFiles', () => {
  let storage: Storage

  beforeEach(() => {
    storage = createMemoryStorage()
  })

  const hoursAgo = (hours: number): string => new Date(NOW.getTime() - hours * 3_600_000).toISOString()

  test('collects a file nobody ever claimed', async () => {
    await storage.insertFile(file({ id: 'a', createdAt: hoursAgo(30) }))

    const collected = await collectAbandonedFiles(storage, NOW, 24)

    expect(collected.map((entry) => entry.id)).toEqual(['a'])
  })

  test('leaves a recent one alone, because the submission may still be open', async () => {
    await storage.insertFile(file({ id: 'a', createdAt: hoursAgo(2) }))

    expect(await collectAbandonedFiles(storage, NOW, 24)).toEqual([])
  })

  test('never collects a claimed file, however old', async () => {
    await storage.insertFile(file({ id: 'a', createdAt: hoursAgo(10_000), state: 'claimed', submissionId: 's1' }))

    // A claimed file belongs to a submission, and a submission is evidence
    // somebody sent something. Age is not a reason to delete it.
    expect(await collectAbandonedFiles(storage, NOW, 24)).toEqual([])
  })

  test('collects an offer whose bytes never arrived', async () => {
    await storage.insertFile(file({ id: 'a', state: 'offered', createdAt: hoursAgo(30) }))

    expect((await collectAbandonedFiles(storage, NOW, 24)).map((entry) => entry.id)).toEqual(['a'])
  })

  test('returns the rows rather than deleting the bytes itself', async () => {
    await storage.insertFile(file({ id: 'a', createdAt: hoursAgo(30) }))

    const collected = await collectAbandonedFiles(storage, NOW, 24)

    // This package has no filesystem and no object store. It says what is
    // rubbish; the host deletes it and then removes the rows.
    expect(collected[0]?.storageKey).toBe('k/f1')
    expect(await storage.getFile('a')).toBeDefined()
  })

  test('takes each file it returns, so that no submission can claim one any more', async () => {
    // The host removes the bytes next. A file a submission could still claim then is a submission
    // accepted with an attachment that is about to go (0270).
    await storage.insertFile(file({ id: 'a', createdAt: hoursAgo(30) }))

    const collected = await collectAbandonedFiles(storage, NOW, 24)

    expect(collected.map((entry) => [entry.id, entry.state])).toEqual([['a', 'collecting']])
    expect(await filesToClaim(storage, { schema, formId: 'form1', data: { evidence: [{ id: 'a' }] } })).toEqual({ ok: false, unknown: ['a'] })
  })

  test('takes again a file a pass took and did not finish, whatever its age', async () => {
    // A pass that died after taking its files — a restart, a store that refused — leaves them
    // taken, some of their bytes gone. Only the next pass can finish them, and one taken with a
    // shorter day than this pass's is not old enough to be found by its age.
    await storage.insertFile(file({ id: 'a', state: 'collecting', createdAt: hoursAgo(2) }))

    expect((await collectAbandonedFiles(storage, NOW, 24)).map((entry) => entry.id)).toEqual(['a'])
  })

  test('leaves a file it does not take as it was', async () => {
    // Taking is the collection's first step, so a file that is not rubbish must not be taken.
    await storage.insertFile(file({ id: 'a', createdAt: hoursAgo(2) }))
    await storage.insertFile(file({ id: 'b', createdAt: hoursAgo(10_000), state: 'claimed', submissionId: 's1' }))

    await collectAbandonedFiles(storage, NOW, 24)

    expect((await storage.getFile('a'))?.state).toBe('stored')
    expect((await storage.getFile('b'))?.state).toBe('claimed')
  })
})

describe('deleteFiles', () => {
  test('deletes only the rows of files the collector took', async () => {
    // Its rows go once their bytes have, and a claimed file named to it by mistake would be a
    // submission's attachment gone with its bytes still in the store, which nothing looks for.
    const storage = createMemoryStorage()
    await storage.insertFile(file({ id: 'a', state: 'collecting' }))
    await storage.insertFile(file({ id: 'b', state: 'claimed', submissionId: 's1' }))
    await storage.insertFile(file({ id: 'c', state: 'stored' }))

    await storage.deleteFiles(['a', 'b', 'c'])

    expect(await storage.getFile('a')).toBeUndefined()
    expect((await storage.getFile('b'))?.state).toBe('claimed')
    expect((await storage.getFile('c'))?.state).toBe('stored')
  })
})

describe("the claim, in the submission's own call", () => {
  const record = { id: 's2', formId: 'form1', formVersionId: 'v1', data: {}, submittedAt: NOW.toISOString() }
  const delivery = {
    id: 'd1',
    webhookId: 'w1',
    submissionId: 's2',
    eventId: 'e1',
    body: '{}',
    attempt: 0,
    nextAttemptAt: NOW.toISOString(),
    state: 'pending' as const,
    lastError: null,
  }
  const audit = { id: 'a1', at: NOW.toISOString(), action: 'submission.created' as const }

  test.each<[string, Partial<FileRecord>]>([
    ['claimed by another submission', { state: 'claimed', submissionId: 's1' }],
    ['taken by the collector', { state: 'collecting' }],
    ['still waiting for its bytes', { state: 'offered' }],
  ])('of a file %s writes nothing, and names the file', async (_, over) => {
    // Only the storage can decide between two writes both of which passed the check made before
    // it. The loser writes nothing — no submission, no delivery, no audit row — and says which
    // file it could not claim, so the use-case can refuse it as a retry would be refused. This
    // storage claimed the file again until 0270, whatever its state.
    const storage = createMemoryStorage()
    await storage.insertFile(file({ id: 'a', ...over }))
    await storage.insertFile(file({ id: 'b' }))

    expect(await storage.insertSubmission(record, [delivery], ['b', 'a'], audit)).toEqual({ stored: false, reason: 'files_taken', files: ['a'] })
    expect(await storage.hasSubmission('s2')).toBe(false)
    expect(await storage.getDelivery('d1')).toBeUndefined()
    expect(await storage.listAudit(10)).toEqual([])
    expect(await storage.getFile('b')).toMatchObject({ state: 'stored', submissionId: null })
  })

  test('of a file named twice claims it once, and stores the submission', async () => {
    // One file named in two places of one response is still one file, the response's.
    const storage = createMemoryStorage()
    await storage.insertFile(file({ id: 'a' }))

    expect(await storage.insertSubmission(record, [], ['a', 'a'])).toEqual({ stored: true })
    expect(await storage.getFile('a')).toMatchObject({ state: 'claimed', submissionId: 's2' })
  })

  test('of a response already stored says so before anything about its files', async () => {
    // The same response sent twice: its first send took the file and the id at once. Told the
    // file is unknown, a respondent would upload it again for a response that is already stored.
    const storage = createMemoryStorage()
    await storage.insertFile(file({ id: 'a' }))
    expect(await storage.insertSubmission(record, [], ['a'])).toEqual({ stored: true })

    expect(await storage.insertSubmission(record, [], ['a'])).toEqual({ stored: false, reason: 'id_taken' })
  })
})

/**
 * A deployment's scanner, asked before an upload's bytes are kept (0131).
 *
 * The three outcomes are the decision: clean is stored, a finding is refused, and a
 * scanner that cannot be asked is refused too — a deployment that configured one
 * did so to keep unscanned files out, and "the scanner was down" is not a reason to
 * let one in.
 */
describe('screenUpload', () => {
  const file = { name: 'invoice.pdf', contentType: 'application/pdf', size: 3 }
  const bytes = new Uint8Array([1, 2, 3])

  test('without a scanner, every upload is kept, as before there was one', async () => {
    expect(await screenUpload(undefined, file, bytes)).toEqual({ ok: true })
  })

  test('a clean verdict keeps it, and the scanner was shown the bytes that arrived', async () => {
    const seen: Uint8Array[] = []
    const scanner: Scanner = {
      scan: async (_described, scanned) => {
        seen.push(scanned)
        return { clean: true }
      },
    }

    expect(await screenUpload(scanner, file, bytes)).toEqual({ ok: true })
    expect(seen).toEqual([bytes])
  })

  test('a finding refuses it, and says what was found', async () => {
    const scanner: Scanner = { scan: async () => ({ clean: false, finding: 'Eicar-Test-Signature' }) }

    expect(await screenUpload(scanner, file, bytes)).toEqual({
      ok: false,
      reason: 'refused',
      finding: 'Eicar-Test-Signature',
    })
  })

  test('a scanner that cannot be asked refuses it rather than letting it through', async () => {
    // Fail closed. The field offers the person a retry; the deployment keeps the
    // promise its configuration made.
    const scanner: Scanner = {
      scan: async () => {
        throw new Error('connect ECONNREFUSED 10.0.0.5:3310')
      },
    }

    expect(await screenUpload(scanner, file, bytes)).toEqual({
      ok: false,
      reason: 'scanner_unavailable',
      cause: 'connect ECONNREFUSED 10.0.0.5:3310',
    })
  })
})
