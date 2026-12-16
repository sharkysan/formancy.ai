import { beforeEach, describe, expect, test } from 'vitest'
import { schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { ATTEMPTS, publishForm } from './publishing.js'
import type { ServerDeps } from './deps.js'
import type { Storage } from './ports.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * Two publishes of one form at once
 * ([0266](../../../docs/decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).
 *
 * A publish reads the form's current version, decides — the republish that changes nothing, the
 * declared base that no longer holds (0092), the older version that already holds the document —
 * and then does more work before it writes: it lists the form's versions, takes the next number
 * and runs the form's examples. Until the write was made conditional, another publish landing in
 * that span was replaced although the replacing one had declared its base, and with PostgreSQL's
 * unique index on the number, one landing after the number was taken was a `500`.
 *
 * The other publish is placed by the storage itself: `overtaken` lets it land just after the
 * publish under test has read one thing in that span, so every point of the span is a case.
 */
type Read = 'getFormByPath' | 'listVersionsByForm' | 'latestVersionNumber' | 'getExamples'

/** Every read between a publish's read of the current version and its write, in the order made. */
const SPAN: readonly Read[] = ['getFormByPath', 'listVersionsByForm', 'latestVersionNumber', 'getExamples']

/**
 * `storage`, with `other` — another author's publish, through `storage` itself — landing just after
 * `at` is read, the first `times` times it is.
 */
function overtaken(storage: Storage, at: Read, other: () => Promise<unknown>, times = 1): Storage {
  const read = storage[at] as unknown as (...args: unknown[]) => Promise<unknown>
  let left = times
  const thenOther = async (...args: unknown[]): Promise<unknown> => {
    const answer = await read(...args)
    if (left > 0) {
      left -= 1
      await other()
    }
    return answer
  }
  return { ...storage, [at]: thenOther }
}

const titled = (title: string): FormSchema => ({
  specVersion: '2',
  id: 'contact',
  title,
  model: { fields: [{ key: 'email', type: 'text', label: 'Email', required: true }] },
})

const first = titled('Contact')
const theirs = titled('Contact, as the other author published it')
const mine = titled('Contact, as this author publishes it')

let deps: ServerDeps
beforeEach(() => {
  let counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `id-${String(++counter)}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => 1_726_000_000_000, today: () => '2026-12-17', random: () => 0.5 },
    nowIso: () => '2026-12-17T12:00:00Z',
  }
})

/** The other author's request: the same deployment, and nothing placed inside it. */
const byTheOther =
  (schema: FormSchema, path = 'contact') =>
  () =>
    publishForm(deps, { path, schema })

/** The publish under test, reading through a storage with the other author's publish placed in its span. */
const publishing = (storage: Storage, input: { schema: FormSchema; basedOnSchemaHash?: string; path?: string }) =>
  publishForm({ ...deps, storage }, { path: input.path ?? 'contact', ...input })

/** Publish `schema` with nothing placed inside it, and the hash a builder would then declare. */
async function published(schema: FormSchema): Promise<string> {
  const outcome = await publishForm(deps, { path: 'contact', schema })
  if (!outcome.ok) throw new Error('the fixture did not publish')
  return outcome.schemaHash
}

async function versionsOf(path = 'contact'): Promise<{ version: number; schemaHash: string }[]> {
  const form = await deps.storage.getFormByPath(path)
  if (form === undefined) throw new Error(`no form at ${path}`)
  return (await deps.storage.listVersionsByForm(form.id)).map(({ version, schemaHash }) => ({ version, schemaHash }))
}

async function currentOf(path = 'contact'): Promise<{ version: number; schemaHash: string } | undefined> {
  const form = await deps.storage.getFormByPath(path)
  if (form?.currentVersionId == null) return undefined
  const current = await deps.storage.getVersionById(form.currentVersionId)
  return current === undefined ? undefined : { version: current.version, schemaHash: current.schemaHash }
}

describe('a publish another one overtakes while the server works on it', () => {
  test.each(SPAN)('declaring its base, it is refused when the other lands after %s, and the other stays current', async (at) => {
    // The lost update 0092 exists to refuse, inside the one span it did not reach: the other
    // author's version was replaced and the publish that replaced it answered 201, as version 3
    // when the other landed before the number was taken and as a second version 2 after.
    const basedOn = await published(first)

    const outcome = await publishing(overtaken(deps.storage, at, byTheOther(theirs)), { schema: mine, basedOnSchemaHash: basedOn })

    expect(outcome).toMatchObject({ ok: false, kind: 'version_changed', current: { version: 2, schemaHash: schemaHash(theirs) } })
    expect(await currentOf()).toEqual({ version: 2, schemaHash: schemaHash(theirs) })
    expect(await versionsOf()).toEqual([
      { version: 2, schemaHash: schemaHash(theirs) },
      { version: 1, schemaHash: schemaHash(first) },
    ])
    // A publish that was not written leaves nothing saying it was.
    const audited = (await deps.storage.listAudit(10)).filter((entry) => entry.action === 'form.published')
    expect(audited.map((entry) => entry.detail?.['schemaHash'])).toEqual([schemaHash(theirs), schemaHash(first)])
  })

  test.each(SPAN)('declaring nothing, it lands as the next version when the other lands after %s, and no number is taken twice', async (at) => {
    // 0092's rule for a publish that declares nothing is that it replaces what is current, and it
    // still does: overtaken, it is started again from a fresh read rather than refused. What it
    // must not do is take the number the other took — on PostgreSQL the unique index answered
    // that with a 500, and in memory there were two versions 2.
    await published(first)

    const outcome = await publishing(overtaken(deps.storage, at, byTheOther(theirs)), { schema: mine })

    expect(outcome).toMatchObject({ ok: true, version: 3, schemaHash: schemaHash(mine) })
    expect(await currentOf()).toEqual({ version: 3, schemaHash: schemaHash(mine) })
    expect(await versionsOf()).toEqual([
      { version: 3, schemaHash: schemaHash(mine) },
      { version: 2, schemaHash: schemaHash(theirs) },
      { version: 1, schemaHash: schemaHash(first) },
    ])
  })

  test.each(SPAN.flatMap((at) => [[at, 'declaring nothing'] as const, [at, 'declaring its base'] as const]))(
    'publishing the document the other lands after %s, %s, is the republish 0092 answers with that version',
    async (at, declaring) => {
      // Two deploys of one document at once. Answered as though one came after the other, the
      // second is the idempotent republish, `201` with the version that holds it, declared or not:
      // before, it was a second version holding the same document — a `500` on the unique hash in
      // PostgreSQL — or, landing right after the read, `409 already_published` for the document
      // that is current.
      const basedOn = await published(first)
      const declared = declaring === 'declaring its base' ? { basedOnSchemaHash: basedOn } : {}

      const outcome = await publishing(overtaken(deps.storage, at, byTheOther(theirs)), { schema: theirs, ...declared })

      expect(outcome).toMatchObject({ ok: true, version: 2, schemaHash: schemaHash(theirs) })
      expect(await versionsOf()).toEqual([
        { version: 2, schemaHash: schemaHash(theirs) },
        { version: 1, schemaHash: schemaHash(first) },
      ])
    },
  )

  test('two first publishes of one path make one form, and the later is its second version', async () => {
    // Both found no form at the path. In memory that was two forms answering to one path, and in
    // PostgreSQL the unique path refused the second with a 500.
    const outcome = await publishing(overtaken(deps.storage, 'getFormByPath', byTheOther(theirs, 'new')), { schema: mine, path: 'new' })

    expect(outcome).toMatchObject({ ok: true, version: 2, schemaHash: schemaHash(mine) })
    expect((await deps.storage.listForms()).filter((form) => form.path === 'new')).toHaveLength(1)
    expect(await versionsOf('new')).toEqual([
      { version: 2, schemaHash: schemaHash(mine) },
      { version: 1, schemaHash: schemaHash(theirs) },
    ])
  })

  test('one overtaken on every attempt is refused, naming what is current, and writes nothing of its own', async () => {
    // Started again from a fresh read each time it is overtaken, but not forever: a publish whose
    // form moves every time it reads it is told what is current rather than held, running the
    // form's examples again on each pass, for as long as somebody else keeps publishing.
    await published(first)
    let edits = 0
    const another = () => publishForm(deps, { path: 'contact', schema: titled(`Contact, edit ${String(++edits)}`) })

    const outcome = await publishing(overtaken(deps.storage, 'getExamples', another, Infinity), { schema: mine })

    const current = await currentOf()
    expect(outcome).toMatchObject({ ok: false, kind: 'version_changed', current })
    expect(current).toEqual({ version: edits + 1, schemaHash: schemaHash(titled(`Contact, edit ${String(edits)}`)) })
    expect((await versionsOf()).map((version) => version.schemaHash)).not.toContain(schemaHash(mine))
    // As many times as it says, overtaken once per attempt: a loop that gave up early, or kept on
    // past its bound, would be refused all the same and differ only here.
    expect(edits).toBe(ATTEMPTS)
  })
})

describe('the storage moves a form only from the version it was read at', () => {
  // The port's half, which the use-case cannot do for itself: between its last read and its write,
  // only the storage can see that something else wrote. `publishVersion` answers whether it did.
  const version = (id: string, formId: string, number: number, schema: FormSchema) => ({
    id,
    formId,
    version: number,
    schema,
    schemaHash: schemaHash(schema),
  })

  test('the next version of a form no longer at the version it replaces is not written, and nothing says it was', async () => {
    // A write that moved the form from whatever it held replaced the other publish's version
    // without anybody seeing it, and an audit row for a version that never landed would say it had.
    const storage = createMemoryStorage()
    const form = { id: 'f', path: 'contact', accessSubmit: 'authenticated' as const, allowedOrigins: null }
    expect(await storage.publishVersion({ form, version: version('v1', 'f', 1, first) })).toBe(true)
    expect(await storage.publishVersion({ replacing: 'v1', version: version('v2', 'f', 2, theirs) })).toBe(true)

    const written = await storage.publishVersion({
      replacing: 'v1',
      version: version('v3', 'f', 3, mine),
      audit: { id: 'a3', at: '2026-12-17T12:00:00Z', action: 'form.published', subject: 'contact' },
    })

    expect(written).toBe(false)
    expect((await storage.getFormByPath('contact'))?.currentVersionId).toBe('v2')
    expect(await storage.getVersionById('v3')).toBeUndefined()
    expect(await storage.listAudit(10)).toEqual([])
  })

  test('a new form at a path another form holds is not written', async () => {
    // Two first publishes of a path both found no form there. A second form at it would leave the
    // path naming two forms, and a version for one that is not there.
    const storage = createMemoryStorage()
    const at = (id: string) => ({ id, path: 'contact', accessSubmit: 'authenticated' as const, allowedOrigins: null })
    expect(await storage.publishVersion({ form: at('f1'), version: version('v1', 'f1', 1, first) })).toBe(true)

    expect(await storage.publishVersion({ form: at('f2'), version: version('v2', 'f2', 1, theirs) })).toBe(false)
    expect((await storage.listForms()).map((form) => form.id)).toEqual(['f1'])
    expect(await storage.getVersionById('v2')).toBeUndefined()
  })

  test('a form read from it is a copy, which a later publish does not change underneath its reader', async () => {
    // The memory storage handed out the record it kept, so a publish's own read of the current
    // version moved when another publish did — and a comparison with what was read compared the
    // storage with itself, which no table can do.
    const storage = createMemoryStorage()
    const form = { id: 'f', path: 'contact', accessSubmit: 'authenticated' as const, allowedOrigins: null }
    await storage.publishVersion({ form, version: version('v1', 'f', 1, first) })
    const read = await storage.getFormByPath('contact')

    await storage.publishVersion({ replacing: 'v1', version: version('v2', 'f', 2, theirs) })

    expect(read?.currentVersionId).toBe('v1')
  })
})
