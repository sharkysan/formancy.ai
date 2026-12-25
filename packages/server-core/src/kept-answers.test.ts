import { beforeEach, describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createSubmission } from './submitting.js'
import { publishForm } from './publishing.js'
import { listSubmissions } from './use-cases.js'
import type { ServerDeps } from './deps.js'
import type { FileRecord } from './ports.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * What of a response is kept: the answers to what the form asks, and of a file what the server knows of it.
 *
 * Whoever reads a stored response, a webhook's receiver among them, takes it for what somebody answered to the form. What a sender adds to it
 * was looked at by nothing, and what they say of a file is theirs to say, and not what was uploaded.
 */
const schema = {
  specVersion: '4',
  id: 'claim',
  title: 'Claim',
  model: {
    fields: [
      { key: 'name', type: 'text', label: 'Name' },
      { key: 'address', type: 'group', label: 'Address', fields: [{ key: 'city', type: 'text', label: 'City' }] },
      { key: 'people', type: 'repeater', label: 'People', fields: [{ key: 'first', type: 'text', label: 'First name' }] },
      { key: 'step', type: 'page', label: 'Step', fields: [{ key: 'evidence', type: 'file', label: 'Evidence', accept: ['.pdf'], maxFileSize: 2_000 }] },
      { key: 'photo', type: 'file', label: 'Photo', accept: ['image/*'] },
    ],
  },
} as unknown as FormSchema

const uploaded: FileRecord = {
  id: 'f1',
  formId: '',
  name: 'report.pdf',
  size: 1_024,
  contentType: 'application/pdf',
  storageKey: 'claim/f1',
  state: 'stored',
  createdAt: '2026-12-25T09:00:00.000Z',
  submissionId: null,
  receivingUntil: null,
}

let deps: ServerDeps
beforeEach(() => {
  let counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => 1_726_000_000_000, today: () => '2026-12-25', random: () => 0.5 },
    nowIso: () => '2026-12-25T09:00:00.000Z',
  }
})

async function sent(data: unknown, files: ReadonlyArray<Partial<FileRecord>> = []) {
  const published = await publishForm(deps, { path: 'claim', schema })
  if (!published.ok) throw new Error(`publish failed: ${JSON.stringify(published)}`)
  const { id: formId } = (await deps.storage.getFormByPath('claim'))!
  for (const each of files) await deps.storage.insertFile({ ...uploaded, formId, ...each })
  return createSubmission(deps, { path: 'claim', declaredSchemaHash: published.schemaHash, actor: 'authenticated', data })
}
const stored = async (): Promise<unknown> => (await listSubmissions(deps, 'claim'))?.[0]?.data

describe('a response is kept', () => {
  test('without what no field of the form asks for: beside its answers, in a group and in a row', async () => {
    const outcome = await sent({
      name: 'Ada',
      isAdmin: true,
      address: { city: 'Bern', note: { deep: ['x'] } },
      people: [{ _id: 'r1', first: 'Grace', salary: 1 }],
    })
    const kept = { name: 'Ada', address: { city: 'Bern' }, people: [{ _id: 'r1', first: 'Grace' }] }
    expect(outcome).toMatchObject({ ok: true, canonicalData: kept })
    expect(await stored()).toEqual(kept)
  })

  test('with what a draft has laid aside, which has no field any more and is somebody’s answer', async () => {
    const aside = { name: 'Ada', __orphaned: { nickname: 'A.' }, people: [{ _id: 'r1', first: 'Grace', __orphaned: { 'people[].age': 45 } }] }
    expect(await sent(aside)).toMatchObject({ ok: true })
    expect(await stored()).toEqual(aside)
  })

  test('as no answers where it is no answers: a list, a word, nothing', async () => {
    for (const nothing of [['x'], 'x', 7, null]) {
      expect(await sent(nothing)).toMatchObject({ ok: true, canonicalData: {} })
    }
  })

  test('however deep what is left out is nested', async () => {
    // Written out whole, it goes past the end of the stack, and the server answers that it failed and not what was wrong.
    let deep: unknown = 1
    for (let at = 0; at < 100_000; at += 1) deep = [deep]
    expect(await sent({ name: 'Ada', deep })).toMatchObject({ ok: true, canonicalData: { name: 'Ada' } })
  })
})

describe('a file in a response', () => {
  test('is kept as it was uploaded, whatever the response says of it', async () => {
    // The key says where the bytes are, and one of another file's would have a receiver fetch that.
    const outcome = await sent({ evidence: [{ id: 'f1', name: 'invoice.pdf', size: 1, contentType: 'application/pdf', storageKey: 'another/f9', more: 1 }] }, [
      {},
    ])
    const { id, name, size, contentType, storageKey } = uploaded
    expect(outcome).toMatchObject({ ok: true })
    expect(await stored()).toEqual({ evidence: [{ id, name, size, contentType, storageKey }] })
  })

  test('is refused by the field it is named in, for what it is and not for what it is said to be', async () => {
    // Offered for one field, where it was fine, and named in another, which takes no such file.
    const said = { id: 'f1', name: 'cat.png', size: 1, contentType: 'image/png', storageKey: 'claim/f1' }
    expect(await sent({ photo: [said] }, [{}])).toEqual({ ok: false, kind: 'invalid', errors: { photo: ['accept'] } })
    expect(await stored()).toBeUndefined()
    const small = { id: 'f2', name: 'big.pdf', size: 1, contentType: 'application/pdf', storageKey: 'claim/f2' }
    expect(await sent({ evidence: [small] }, [{ id: 'f2', size: 5_000, storageKey: 'claim/f2' }])).toEqual({
      ok: false,
      kind: 'invalid',
      errors: { evidence: ['maxFileSize'] },
    })
  })
})
