import { beforeEach, describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { publishForm } from './publishing.js'
import { createSubmission } from './submitting.js'
import { collectAbandonedFiles } from './uploads.js'
import { resumeDraft, saveDraft, setFormAccess, startDraft } from './use-cases.js'
import type { ServerDeps } from './deps.js'
import type { FileRecord } from './ports.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * A saved draft holds the files it names, and a draft expires
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * Until 0271 the collector took a file a day after it was offered, whatever a saved draft said: a
 * respondent who attached a file, saved, and came back two days later saw the file in the resumed
 * draft and was refused `422 unknown_file` on sending it. And no draft ever went, so a draft's
 * answers stayed for ever. Here, on the memory storage, which has to model the same holds as the
 * PostgreSQL one; the races are the integration cases'.
 */
const claim: FormSchema = {
  specVersion: '2',
  id: 'claim',
  title: 'Claim',
  model: {
    fields: [
      { key: 'reference', type: 'text', label: 'Reference' },
      { key: 'evidence', type: 'file', label: 'Evidence' },
    ],
  },
}

const DAY = 86_400_000
const HOUR = 3_600_000
const T0 = Date.parse('2026-12-01T09:00:00.000Z')
const at = (ms: number): string => new Date(T0 + ms).toISOString()

let now = T0
let deps: ServerDeps
let formId = ''
let hash = ''

beforeEach(async () => {
  now = T0
  let counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => now, today: () => new Date(now).toISOString().slice(0, 10), random: () => 0.5 },
    nowIso: () => new Date(now).toISOString(),
  }
  const published = await publishForm(deps, { path: 'claim', schema: claim })
  if (!published.ok) throw new Error('the fixture did not publish')
  hash = published.schemaHash
  await setFormAccess(deps, { path: 'claim', submit: 'public' })
  const form = await deps.storage.getFormByPath('claim')
  if (form === undefined) throw new Error('the fixture has no form')
  formId = form.id
})

/** A file of the claim form, uploaded at `createdAt`, in `state`; what an answer names it by. */
async function aFile(
  id: string,
  createdAt: string,
  over: Partial<FileRecord> = {},
): Promise<{ id: string; name: string; size: number; contentType: string; storageKey: string }> {
  const record: FileRecord = {
    id,
    formId,
    name: `${id}.pdf`,
    size: 3,
    contentType: 'application/pdf',
    storageKey: `${formId}/${id}`,
    state: 'stored',
    createdAt,
    submissionId: null,
    receivingUntil: null,
    ...over,
  }
  await deps.storage.insertFile(record)
  return { id, name: record.name, size: record.size, contentType: record.contentType, storageKey: record.storageKey }
}

const F = '11111111-1111-4111-8111-111111111111'
const G = '22222222-2222-4222-8222-222222222222'

/** A draft of the claim form, started at `now`. */
async function aDraft(): Promise<{ draftId: string; token: string; submissionToken: string }> {
  const started = await startDraft(deps, { path: 'claim' })
  if (started === undefined) throw new Error('the draft did not start')
  return started
}

/** The draft saved at `when` with these answers, as its autosave sends them. */
async function savedAt(when: number, draft: { draftId: string; token: string }, data: unknown) {
  now = when
  const saved = await saveDraft(deps, { path: 'claim', draftId: draft.draftId, token: draft.token, data })
  if (saved?.saved !== true) throw new Error('the draft was not saved')
  return saved
}

/** One pass of the collector at `when`, with its day: the ids it took. */
async function passAt(when: number): Promise<string[]> {
  return (await collectAbandonedFiles(deps.storage, new Date(when), 24)).map((file) => file.id)
}

describe('a saved draft holds the files it names', () => {
  test('a file a saved draft names is not collected, however old, and the resumed draft is sent with it', async () => {
    // The defect: the collector took the file a day after it was offered while the draft still named
    // it, the resumed draft showed it, and sending it was refused `422 unknown_file`, the file to be
    // uploaded again.
    const file = await aFile(F, at(0))
    const draft = await aDraft()
    await savedAt(T0 + HOUR, draft, { reference: 'A-1', evidence: [file] })

    expect(await passAt(T0 + 3 * DAY)).not.toContain(F)

    now = T0 + 3 * DAY
    const resumed = await resumeDraft(deps, { path: 'claim', draftId: draft.draftId, token: draft.token })
    expect(resumed).toMatchObject({ outcome: 'resumed', data: { evidence: [file] } })
    const sent = await createSubmission(deps, {
      path: 'claim',
      declaredSchemaHash: hash,
      data: { reference: 'A-1', evidence: [file] },
      token: draft.submissionToken,
    })
    expect(sent).toMatchObject({ ok: true, id: draft.draftId })
    expect(await deps.storage.getFile(F)).toMatchObject({ state: 'claimed', submissionId: draft.draftId })
  })

  test('the save names the files it could not hold, which a response could not claim either', async () => {
    // A file a pass took before the save, another form's, one claimed by another response, one whose
    // bytes never came and an id no file has: the draft is saved, and the answer says which, so a page
    // can ask for them again now rather than at the 422 the response would meet.
    const kept = await aFile(F, at(0))
    const taken = await aFile('33333333-3333-4333-8333-333333333333', at(0), { state: 'collecting' })
    const theirs = await aFile('44444444-4444-4444-8444-444444444444', at(0), { formId: 'another-form' })
    const claimed = await aFile('55555555-5555-4555-8555-555555555555', at(0), { state: 'claimed', submissionId: 'another-response' })
    const offered = await aFile('66666666-6666-4666-8666-666666666666', at(0), { state: 'offered' })
    const never = { ...kept, id: '77777777-7777-4777-8777-777777777777' }
    const draft = await aDraft()

    const saved = await savedAt(T0 + HOUR, draft, { evidence: [kept, taken, theirs, claimed, offered, never] })

    expect(saved).toEqual({ version: 1, saved: true, unknownFiles: [taken.id, theirs.id, claimed.id, offered.id, never.id] })
    // Held, the draft's own file stays; the others are as they were, and the old ones are rubbish.
    expect(await passAt(T0 + 3 * DAY)).toEqual([taken.id, theirs.id, offered.id])
  })

  test('a save naming only files it holds says nothing about files', async () => {
    // The answer keeps the shape it had for a draft with nothing to report, as a resume's `migration`
    // is absent when nothing was lost.
    const file = await aFile(F, at(0))
    const draft = await aDraft()

    expect(await savedAt(T0, draft, { evidence: [file] })).toEqual({ version: 1, saved: true })
    expect(await savedAt(T0, draft, { reference: 'no files' })).toEqual({ version: 1, saved: true })
  })

  test('a file named twice, or in no file field, is held once or not at all, as a response claims it', async () => {
    // One reading of the answers, the claim's: a text answer that looks like a file names none.
    const file = await aFile(F, at(0))
    const other = await aFile(G, at(0))
    const draft = await aDraft()

    const saved = await savedAt(T0, draft, { reference: other, evidence: [file, file] })

    expect(saved).toEqual({ version: 1, saved: true })
    expect(await passAt(T0 + 3 * DAY)).toEqual([G])
  })

  test('a file two drafts name stays while either holds it', async () => {
    // Two drafts of one person — a second tab, a start made twice — can name one file. Released by one,
    // it is still held by the other.
    const file = await aFile(F, at(0))
    const first = await aDraft()
    const second = await aDraft()
    await savedAt(T0, first, { evidence: [file] })
    await savedAt(T0, second, { evidence: [file] })

    await savedAt(T0 + DAY, first, { evidence: [] })

    expect(await passAt(T0 + 10 * DAY)).not.toContain(F)
  })
})

describe('a released file is collected a day after its release', () => {
  test('a re-save without the file releases it, and it is collected a day after the release, not before', async () => {
    // Counted from the offer, a file released three days after it was uploaded was collected at the next
    // pass: taken out of the draft and put back a minute later, it was already gone.
    const file = await aFile(F, at(0))
    const draft = await aDraft()
    await savedAt(T0, draft, { evidence: [file] })

    await savedAt(T0 + 3 * DAY, draft, { evidence: [] })

    expect(await passAt(T0 + 3 * DAY + 23 * HOUR)).not.toContain(F)
    expect(await passAt(T0 + 4 * DAY + HOUR)).toEqual([F])
  })

  test('a file put back within the day is held again, and is not collected while the draft names it', async () => {
    // The day is for exactly this: a respondent who removes a file and puts it back.
    const file = await aFile(F, at(0))
    const draft = await aDraft()
    await savedAt(T0, draft, { evidence: [file] })
    await savedAt(T0 + 3 * DAY, draft, { evidence: [] })

    const saved = await savedAt(T0 + 3 * DAY + 12 * HOUR, draft, { evidence: [file] })

    expect(saved).toEqual({ version: 1, saved: true })
    expect(await passAt(T0 + 20 * DAY)).not.toContain(F)
  })

  test('a draft sent releases what it held, and a file the response left out is collected a day after the draft took hold of it', async () => {
    // Sending the draft finishes it (0169: the response is stored under the draft's id). What the response
    // names is its submission's; a file the draft held and the response did not name was taken out by
    // the person sending it, and is rubbish from the save that began holding it, unstamped by the send.
    const file = await aFile(F, at(0))
    const left = await aFile(G, at(0))
    const draft = await aDraft()
    await savedAt(T0 + 2 * DAY, draft, { evidence: [file, left] })
    expect(await passAt(T0 + 2 * DAY + 2 * HOUR)).toEqual([])

    now = T0 + 2 * DAY + 2 * HOUR
    const sent = await createSubmission(deps, { path: 'claim', declaredSchemaHash: hash, data: { evidence: [file] }, token: draft.submissionToken })
    expect(sent).toMatchObject({ ok: true })

    expect(await passAt(T0 + 3 * DAY + HOUR)).toEqual([G])
    expect(await deps.storage.getFile(F)).toMatchObject({ state: 'claimed' })
  })
  test('a re-save that keeps a file does not restart its day: left out of the response, it goes a day after the save that took hold of it', async () => {
    // Every autosave stamped every file it already held, writing each one's row again on every save for
    // nothing: a hold already made is in every later take's snapshot, so only a new hold and a release
    // need the stamp. Stamped by each save, a file the response left out was kept a day after the last
    // autosave rather than a day after the draft took hold of it.
    const left = await aFile(G, at(0))
    const draft = await aDraft()
    await savedAt(T0, draft, { evidence: [left] })
    await savedAt(T0 + 2 * DAY, draft, { reference: 'edited', evidence: [left] })

    now = T0 + 2 * DAY + HOUR
    const sent = await createSubmission(deps, { path: 'claim', declaredSchemaHash: hash, data: { reference: 'edited' }, token: draft.submissionToken })
    expect(sent).toMatchObject({ ok: true })

    expect(await passAt(T0 + 2 * DAY + 2 * HOUR)).toEqual([G])
  })
})

describe('a draft expires', () => {
  test('a lifetime after its last save, thirty days unless the deployment says otherwise, and is then a draft that is not there', async () => {
    // A draft holds personal data somebody has not chosen to send, and held it for ever: nothing ever
    // deleted one. Answered as a missing draft is, 404, so an expired draft says nothing a missing one
    // does not.
    const draft = await aDraft()
    await savedAt(T0, draft, { reference: 'A-1' })
    expect((await deps.storage.getDraft(formId, draft.draftId))?.expiresAt).toBe(at(30 * DAY))

    now = T0 + 30 * DAY - 1
    expect(await resumeDraft(deps, { path: 'claim', ...draft })).toMatchObject({ outcome: 'resumed' })
    now = T0 + 30 * DAY
    expect(await resumeDraft(deps, { path: 'claim', ...draft })).toBeUndefined()
  })

  test("the deployment's lifetime is the one a save gives it, counted from that save", async () => {
    // `draftLifetimeDays`, which the image reads from FORMANCY_DRAFT_LIFETIME_DAYS.
    deps = { ...deps, draftLifetimeDays: 7 }
    const draft = await aDraft()
    await savedAt(T0, draft, { reference: 'A-1' })
    await savedAt(T0 + 5 * DAY, draft, { reference: 'A-2' })

    expect((await deps.storage.getDraft(formId, draft.draftId))?.expiresAt).toBe(at(12 * DAY))
  })

  test('an expired draft saved again is that draft saved anew, as a save of a missing one is', async () => {
    // What a missing draft gets: its key still signs its id, and a save with it writes the answers it
    // carries. The sweeper may not have reached it yet; the answer is the same either way.
    const draft = await aDraft()
    await savedAt(T0, draft, { reference: 'old' })

    await savedAt(T0 + 31 * DAY, draft, { reference: 'new' })

    now = T0 + 31 * DAY
    expect(await resumeDraft(deps, { path: 'claim', ...draft })).toMatchObject({ outcome: 'resumed', data: { reference: 'new' } })
    expect((await deps.storage.getDraft(formId, draft.draftId))?.expiresAt).toBe(at(61 * DAY))
  })

  test('the sweep deletes the drafts that expired and no other, and their files are collected a day after it', async () => {
    // Expiry releases the files as a re-save does, from the sweep, so the day a file is given after its
    // draft goes is a day whenever the draft was last saved.
    const old = await aFile(F, at(0))
    const young = await aFile(G, at(0))
    const expiring = await aDraft()
    const living = await aDraft()
    await savedAt(T0, expiring, { evidence: [old] })
    await savedAt(T0 + 20 * DAY, living, { evidence: [young] })

    expect(await deps.storage.deleteExpiredDrafts(at(30 * DAY + HOUR))).toBe(1)

    expect(await deps.storage.getDraft(formId, expiring.draftId)).toBeUndefined()
    expect(await deps.storage.getDraft(formId, living.draftId)).toBeDefined()
    expect(await passAt(T0 + 31 * DAY)).toEqual([])
    expect(await passAt(T0 + 31 * DAY + 2 * HOUR)).toEqual([F])
  })

  test('a draft whose expiry is now is expired, to the sweep and to a resume alike', async () => {
    // One instant, one answer: a draft the sweep would delete is not handed out by a resume at the same
    // moment, nor the other way round.
    const draft = await aDraft()
    await savedAt(T0, draft, {})

    now = T0 + 30 * DAY
    expect(await resumeDraft(deps, { path: 'claim', ...draft })).toBeUndefined()
    expect(await deps.storage.deleteExpiredDrafts(at(30 * DAY))).toBe(1)
  })

  test('a resume that moves the draft to a changed form keeps its expiry, and holds what the moved answers name', async () => {
    // The lifetime counts from the person's last save, not from the server's rebind. A file field the
    // new version removed is set aside with its answer (0027), where no response could claim the file:
    // held by the same reading as a claim, it is released with the move.
    const file = await aFile(F, at(0))
    const draft = await aDraft()
    await savedAt(T0, draft, { reference: 'A-1', evidence: [file] })
    const republished = await publishForm(deps, {
      path: 'claim',
      schema: { ...claim, model: { fields: [{ key: 'reference', type: 'text', label: 'Reference' }] } },
    })
    if (!republished.ok) throw new Error('the change did not publish')

    now = T0 + 10 * DAY
    const resumed = await resumeDraft(deps, { path: 'claim', ...draft })

    expect(resumed).toMatchObject({ outcome: 'resumed', version: 2, migration: { severity: 'lossy' } })
    expect((await deps.storage.getDraft(formId, draft.draftId))?.expiresAt).toBe(at(30 * DAY))
    expect(await passAt(T0 + 10 * DAY + 23 * HOUR)).toEqual([])
    expect(await passAt(T0 + 11 * DAY + HOUR)).toEqual([F])
  })
})
