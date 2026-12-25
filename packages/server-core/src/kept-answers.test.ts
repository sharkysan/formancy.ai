import { beforeEach, describe, expect, test } from 'vitest'
import type { FormSchema, LogicRule } from '@formancy/spec'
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
      { key: 'signed', type: 'signature', label: 'Signed' },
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

/** The same as a response names it, by what the upload was answered with. */
const asUploaded = { id: 'f1', name: 'report.pdf', size: 1_024, contentType: 'application/pdf', storageKey: 'claim/f1' }

let deps: ServerDeps
let rules: LogicRule[] = []
beforeEach(() => {
  rules = []
  let counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => 1_726_000_000_000, today: () => '2026-12-25', random: () => 0.5 },
    nowIso: () => '2026-12-25T09:00:00.000Z',
  }
})

async function sent(data: unknown, files: ReadonlyArray<Partial<FileRecord>> = [], document: FormSchema = { ...schema, logic: { rules } }) {
  const published = await publishForm(deps, { path: 'claim', schema: document })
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
      signed: { typed: 'Ada', note: { a: 1 } },
    })
    const kept = { name: 'Ada', address: { city: 'Bern' }, people: [{ _id: 'r1', first: 'Grace' }], signed: { typed: 'Ada' } }
    // And the sender is told, or a page that spells a key wrong would lose the answer and hear that all is well.
    expect(outcome).toMatchObject({ ok: true, canonicalData: kept, leftOut: ['isAdmin', 'address.note', 'people[0].salary'] })
    expect(await stored()).toEqual(kept)
  })

  test('with what a draft has laid aside, which has no field any more and is somebody’s answer', async () => {
    const aside = { name: 'Ada', __orphaned: { nickname: 'A.' }, people: [{ _id: 'r1', first: 'Grace', __orphaned: { 'people[].age': 45 } }] }
    expect(await sent(aside)).toEqual({ ok: true, id: expect.any(String) as string, canonicalData: aside })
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
    expect(await sent({ name: 'Ada', deep, signed: { typed: 'Ada', deep }, __orphaned: { deep } })).toMatchObject({
      ok: true,
      canonicalData: { name: 'Ada', signed: { typed: 'Ada' } },
      leftOut: ['deep', '__orphaned'],
    })
  })

  test('and of many a few are named', async () => {
    const many = Object.fromEntries(Array.from({ length: 500 }, (_, at) => [`k${String(at)}`, at]))
    const outcome = await sent({ name: 'Ada', ...many })
    expect(outcome.ok && outcome.leftOut).toHaveLength(20)
  })
})

describe('a file in a response', () => {
  test('is judged by the rules as it was uploaded, and not as the response says', async () => {
    // A rule reads a file's size and name from the answers. Told another size than it has, it said yes, and the size that was stored is one it refuses.
    rules = [
      { target: 'evidence', kind: 'validate', cel: 'evidence.all(f, f.size < 1000.0)', code: 'tooBig' },
      { target: 'name', kind: 'required', cel: 'evidence.exists(f, f.name == "report.pdf")' },
    ]
    const said = { id: 'f1', name: 'small.pdf', size: 1, contentType: 'application/pdf', storageKey: 'claim/f1' }
    expect(await sent({ evidence: [said] }, [{}])).toEqual({ ok: false, kind: 'invalid', errors: { evidence: ['tooBig'], name: ['required'] } })
    expect(await stored()).toBeUndefined()
  })

  test('is kept as it was uploaded, whatever the response says of it', async () => {
    // The key says where the bytes are, and one of another file's would have a receiver fetch that.
    const outcome = await sent({ evidence: [{ id: 'f1', name: 'invoice.pdf', size: 1, contentType: 'application/pdf', storageKey: 'another/f9', more: 1 }] }, [
      {},
    ])
    const { id, name, size, contentType, storageKey } = uploaded
    expect(outcome).toMatchObject({ ok: true })
    expect(await stored()).toEqual({ evidence: [{ id, name, size, contentType, storageKey }] })
  })

  test('is judged so on a page the answers walk past as well, and one that nobody uploaded is not there', async () => {
    // Such a page is not kept, so nothing asked what is on it, and the rules of the pages after it read what the response said.
    const paged = {
      ...schema,
      model: {
        fields: [
          { key: 'one', type: 'page', label: 'One', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
          { key: 'two', type: 'page', label: 'Two', fields: [{ key: 'evidence', type: 'file', label: 'Evidence' }] },
          { key: 'three', type: 'page', label: 'Three', fields: [{ key: 'reason', type: 'text', label: 'Reason', required: true }] },
        ],
      },
      logic: {
        rules: [
          { target: 'two', kind: 'skip', cel: 'true' },
          { target: 'three', kind: 'skip', cel: 'evidence.size() > 0 && evidence.all(f, f.size < 1000.0)' },
        ],
      },
    } as unknown as FormSchema
    const said = (id: string) => ({ evidence: [{ id, name: 'a.pdf', size: 1, contentType: 'application/pdf', storageKey: `claim/${id}` }] })
    const refused = { ok: false, kind: 'invalid', errors: { reason: ['required'] } }
    expect(await sent(said('f1'), [{}], paged)).toEqual(refused)
    expect(await sent(said('f9'), [], paged)).toEqual(refused)
    expect(await sent(said('f3'), [{ id: 'f3', name: 'a.pdf', size: 1, storageKey: 'claim/f3' }], paged)).toMatchObject({ ok: true, canonicalData: {} })
  })

  test('beside an answer nobody sees and no field could hold leaves the rest as it is', async () => {
    // What a rule hides is judged by nobody, so it can be anything: not a number, or nested past the end of the stack.
    rules = [{ target: 'signed', kind: 'visible', cel: 'false' }]
    let deep: unknown = 1
    for (let at = 0; at < 50_000; at += 1) deep = [deep]
    for (const signed of [Number.POSITIVE_INFINITY, deep, { typed: deep }]) {
      deps = { ...deps, storage: createMemoryStorage() }
      expect(await sent({ evidence: [asUploaded], signed }, [{}])).toMatchObject({ ok: true, canonicalData: { evidence: [asUploaded] } })
    }
  })

  test('is asked of the storage once, and a response that names a great many is refused before one is', async () => {
    // Each is a question to the database, and a response can name fifteen thousand.
    let asked = 0
    const { storage } = deps
    deps = { ...deps, storage: { ...storage, getFile: (id) => ((asked += 1), storage.getFile(id)) } }
    const many = Array.from({ length: 1_001 }, (_, at) => ({ id: `n${String(at)}` }))
    expect(await sent({ evidence: many })).toEqual({ ok: false, kind: 'invalid', errors: { _files: ['maxItems'] } })
    expect(asked).toBe(0)
  })

  test('that is not there and on no page anybody sees does not ask the deployment more than it lets itself be asked', async () => {
    const checked = {
      ...schema,
      model: {
        fields: [
          {
            key: 'one',
            type: 'page',
            label: 'One',
            fields: [{ key: 'people', type: 'repeater', label: 'People', fields: [{ key: 'first', type: 'text', label: 'First' }] }],
          },
          { key: 'two', type: 'page', label: 'Two', fields: [{ key: 'evidence', type: 'file', label: 'Evidence' }] },
        ],
      },
      logic: {
        rules: [
          { target: 'two', kind: 'skip', cel: 'true' },
          { target: 'people[].first', kind: 'check', check: 'known' },
        ],
      },
    } as unknown as FormSchema
    let asked = 0
    deps = { ...deps, checks: { known: () => void (asked += 1) }, checksPerResponse: 10 }
    const people = Array.from({ length: 8 }, (_, at) => ({ first: `p${String(at)}` }))
    await sent({ people, evidence: [{ ...asUploaded, id: 'nobody' }] }, [], checked)
    expect(asked).toBeLessThanOrEqual(10)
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
