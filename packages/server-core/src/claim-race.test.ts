import { beforeEach, describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createSubmission, formToFill } from './submitting.js'
import { publishForm } from './publishing.js'
import { setFormAccess } from './use-cases.js'
import { collectAbandonedFiles } from './uploads.js'
import type { ServerDeps } from './deps.js'
import type { FileRecord, Storage } from './ports.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * A file taken between a response's check of it and its claim
 * ([0270](../../../docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).
 *
 * A submission checks the files it names before it writes — each is the form's, and `stored` —
 * and claims them in the same call that stores it. In between, another response naming the same
 * file can claim it first, and the collector can take it. Only the storage can decide which wins,
 * and the loser is refused as a retry of it would be: its file is not there to claim. Until 0270
 * the PostgreSQL storage threw on the claim that matched nothing, a `500`, and this storage claimed
 * the file again, under the second response, as though nothing had happened.
 *
 * The other write is placed by the storage itself: `thenOther` lets it land just after the check
 * has read the file, so the response under test passes its check and meets the other at its claim.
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

const NOW = '2026-12-18T12:00:00.000Z'
/** Uploaded a day and an hour before now: as a draft resumed the next day names it. */
const A_DAY_AGO = '2026-12-17T11:00:00.000Z'

let deps: ServerDeps
let hash: string
let file: FileRecord

beforeEach(async () => {
  let counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => Date.parse(NOW), today: () => '2026-12-18', random: () => 0.5 },
    nowIso: () => NOW,
  }
  const published = await publishForm(deps, { path: 'claim', schema: claim })
  if (!published.ok) throw new Error('the fixture did not publish')
  hash = published.schemaHash
  await setFormAccess(deps, { path: 'claim', submit: 'public' })
  const form = await deps.storage.getFormByPath('claim')
  if (form === undefined) throw new Error('the fixture has no form')
  file = {
    id: 'f1',
    formId: form.id,
    name: 'report.pdf',
    size: 3,
    contentType: 'application/pdf',
    storageKey: `${form.id}/f1`,
    state: 'stored',
    createdAt: A_DAY_AGO,
    submissionId: null,
    receivingUntil: null,
  }
  await deps.storage.insertFile(file)
})

/** `storage`, with `other` landing just after the claim's check has read a file, the first time it does. */
function thenOther(storage: Storage, other: () => Promise<unknown>): Storage {
  let left = 1
  return {
    ...storage,
    getFile: async (id) => {
      const read = await storage.getFile(id)
      if (left > 0) {
        left -= 1
        await other()
      }
      return read
    },
  }
}

/** A response naming the file, under the token its form handed out. */
async function aResponse(): Promise<{ token: string; id: string }> {
  const handed = await formToFill(deps, 'claim')
  if (handed === undefined) throw new Error('no form to fill')
  return { token: handed.submissionToken, id: handed.submissionToken.split('.')[0] ?? '' }
}

/** Send a response naming the file, through `storage`. */
const send = (storage: Storage, token: string) =>
  createSubmission(
    { ...deps, storage },
    {
      path: 'claim',
      declaredSchemaHash: hash,
      data: { reference: 'A-1', evidence: [{ id: file.id, name: file.name, size: file.size, contentType: file.contentType, storageKey: file.storageKey }] },
      token,
    },
  )

const created = async () => (await deps.storage.listAudit(50)).filter((entry) => entry.action === 'submission.created')

describe('a file taken between the check and the claim', () => {
  test('by another response: this one is refused as naming an unknown file, and nothing of it is written', async () => {
    // Two respondents' responses naming one file — an integrator's page that offered it once and
    // sent it twice, or somebody replaying another's file id. Until 0270 PostgreSQL answered the
    // loser `500`, and this storage stored it too, with the file moved to it from the first.
    const theirs = await aResponse()
    const mine = await aResponse()

    const outcome = await send(
      thenOther(deps.storage, () => send(deps.storage, theirs.token)),
      mine.token,
    )

    expect(outcome).toEqual({ ok: false, kind: 'invalid', errors: { _files: ['unknown_file:f1'] } })
    expect((await deps.storage.listSubmissions()).map((stored) => stored.id)).toEqual([theirs.id])
    expect((await created()).map((entry) => entry.detail?.submissionId)).toEqual([theirs.id])
    expect(await deps.storage.getFile(file.id)).toMatchObject({ state: 'claimed', submissionId: theirs.id })
  })

  test('by the collector: this one is refused as naming an unknown file, and the file is left to the collector', async () => {
    // The response a day late, sent while a pass runs. Until 0270 the pass only read the file, the
    // claim went through, and the pass then removed the bytes and the row of a file a stored
    // submission named.
    const mine = await aResponse()

    const outcome = await send(
      thenOther(deps.storage, () => collectAbandonedFiles(deps.storage, new Date(NOW), 24)),
      mine.token,
    )

    expect(outcome).toEqual({ ok: false, kind: 'invalid', errors: { _files: ['unknown_file:f1'] } })
    expect(await deps.storage.listSubmissions()).toEqual([])
    expect(await created()).toEqual([])
    expect(await deps.storage.getFile(file.id)).toMatchObject({ state: 'collecting', submissionId: null })
  })

  test('by the same response sent again, landing just before its file is looked for: it is told it was sent', async () => {
    // The file is a response's by then, this one's. Told that it is unknown, somebody uploads it anew and sends the form a second time.
    const mine = await aResponse()
    let first = true
    const { storage } = deps
    const landingFirst: Storage = {
      ...storage,
      getFile: async (id) => {
        if (first) {
          first = false
          await send(storage, mine.token)
        }
        return storage.getFile(id)
      },
    }
    expect(await send(landingFirst, mine.token)).toEqual({ ok: false, kind: 'token_spent', id: mine.id })
    expect(await created()).toHaveLength(1)
  })

  test('by the same response sent again: it is told it was sent, not that its file is unknown', async () => {
    // The order of the storage's two refusals. Its first send took the file and the id at once, so
    // both are gone; a respondent told the file is unknown would upload it again, for a response
    // that is already stored.
    const mine = await aResponse()

    const outcome = await send(
      thenOther(deps.storage, () => send(deps.storage, mine.token)),
      mine.token,
    )

    expect(outcome).toEqual({ ok: false, kind: 'token_spent', id: mine.id })
    expect((await deps.storage.listSubmissions()).map((stored) => stored.id)).toEqual([mine.id])
  })
})
