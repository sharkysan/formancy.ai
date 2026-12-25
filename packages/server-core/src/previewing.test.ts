import { beforeEach, describe, expect, test } from 'vitest'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import type { ServerDeps } from './deps.js'
import { previewPublish } from './previewing.js'
import type { PreviewOutcome } from './previewing.js'
import { publishForm } from './publishing.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * What a publish would come to, asked before it is made: which version it would be, what it changes, and which of the
 * responses there are would be refused if they were sent to it.
 *
 * Two things would make it worse than nothing. One that says yes where the publish then says no, so both are decided by one
 * function. And a count that blames the change for what the change has nothing to do with: a response sent for a day that has
 * gone by is refused by the form as it was, too.
 */
const TODAY = '2026-12-25'

let deps: ServerDeps
let counter = 0

beforeEach(() => {
  counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => Date.parse(`${TODAY}T12:00:00Z`), today: () => TODAY, random: () => 0.5 },
    nowIso: () => `${TODAY}T12:00:00.000Z`,
  }
})

const form = (fields: readonly FieldDef[], rules: readonly LogicRule[] = [], specVersion: FormSchema['specVersion'] = '3'): FormSchema =>
  ({ specVersion, id: 'order', title: 'Order', model: { fields }, ...(rules.length === 0 ? {} : { logic: { rules } }) }) as FormSchema

const name: FieldDef = { key: 'name', type: 'text', label: 'Name' }

async function publish(schema: FormSchema): Promise<{ hash: string; versionId: string }> {
  const published = await publishForm(deps, { path: 'order', schema })
  if (!published.ok) throw new Error(`publish failed: ${JSON.stringify(published)}`)
  return { hash: published.schemaHash, versionId: published.versionId }
}

/** Publish `schema`, and store `answers` as its responses, each a minute after the one before. */
async function answered(schema: FormSchema, answers: readonly unknown[]): Promise<string> {
  const { hash, versionId } = await publish(schema)
  const formId = (await deps.storage.getFormByPath('order'))!.id
  for (const data of answers) {
    counter += 1
    await deps.storage.insertSubmission({
      id: deps.newId(),
      formId,
      formVersionId: versionId,
      data,
      submittedAt: new Date(Date.parse('2026-12-01T00:00:00Z') + counter * 60_000).toISOString(),
    })
  }
  return hash
}

const accepted = async (schema: unknown, basedOnSchemaHash?: string | null): Promise<Extract<PreviewOutcome, { ok: true }>> => {
  const outcome = await previewPublish(deps, { path: 'order', schema, ...(basedOnSchemaHash === undefined ? {} : { basedOnSchemaHash }) })
  if (!outcome.ok) throw new Error(`refused: ${JSON.stringify(outcome)}`)
  return outcome
}

describe('what a publish would come to', () => {
  test('is a first version, with nothing it changes and nobody who has answered it', async () => {
    expect(await accepted(form([name]))).toEqual({ ok: true, version: 1, schemaHash: expect.any(String) as string, warnings: [], changes: [] })
    // And it was asked, and not done.
    expect(await deps.storage.getFormByPath('order')).toBeUndefined()
  })

  test('is the next version and what it changes against the one that is out, and is not published', async () => {
    await publish(form([name]))
    const preview = await accepted(form([{ ...name, required: true }]))

    expect(preview.version).toBe(2)
    expect(preview.changes.map(({ kind, path }) => [kind, path])).toEqual([['field.requiredTightened', 'model.fields.name']])
    const { id } = (await deps.storage.getFormByPath('order'))!
    expect(await deps.storage.latestVersionNumber(id)).toBe(1)
  })

  test('is the version that is out where nothing is changed', async () => {
    const hash = await publish(form([name]))
    expect(await accepted(form([name]))).toMatchObject({ version: 1, schemaHash: hash.hash, changes: [], alreadyOut: true })
  })

  test('says that it is out already to somebody whose publish was answered and the answer lost, or whom another was ahead of', async () => {
    // It has the version of somebody else, or their own of a moment ago, and no changes. Without a word for it, a page offers to publish
    // a version that is there, and says of nothing that it would change.
    const { hash } = await publish(form([name]))
    await publish(form([{ ...name, label: 'Full name' }]))
    expect(await accepted(form([{ ...name, label: 'Full name' }]), hash)).toMatchObject({ version: 2, changes: [], alreadyOut: true })
    expect((await accepted(form([{ ...name, required: true }]))).alreadyOut).toBeUndefined()
  })

  // Decided by a function of its own, this would say yes to what the publish then refuses, and somebody would have
  // read through the changes for nothing.
  test.each([
    ['a document that is none', { specVersion: '3' }, 'invalid_schema'],
    ['a rule that cannot work', form([name], [{ target: 'name', kind: 'visible', cel: 'nobody ==' }]), 'invalid_logic'],
    ['a pattern that would keep the server busy', form([{ ...name, pattern: '^(a+)+$' }]), 'unsafe_pattern'],
  ])('is refused for %s as the publish is, in the same words', async (_what, schema, kind) => {
    const preview = await previewPublish(deps, { path: 'order', schema })
    expect(preview).toMatchObject({ ok: false, kind })
    expect(preview).toEqual(await publishForm(deps, { path: 'order', schema }))
  })

  test('is refused where somebody has published since, with theirs, as the publish is', async () => {
    const { hash } = await publish(form([name]))
    await publish(form([{ ...name, label: 'Full name' }]))
    const mine = { path: 'order', schema: form([{ ...name, required: true }]), basedOnSchemaHash: hash }

    const preview = await previewPublish(deps, mine)
    expect(preview).toMatchObject({ ok: false, kind: 'version_changed', current: { version: 2 } })
    expect(preview).toEqual(await publishForm(deps, mine))
  })

  test('is refused for a version there was already', async () => {
    await publish(form([name]))
    await publish(form([{ ...name, required: true }]))
    expect(await previewPublish(deps, { path: 'order', schema: form([name]) })).toEqual({ ok: false, kind: 'already_published', version: 1 })
  })
})

describe('the responses there are, sent to the form as it would be', () => {
  test('are those it would take, and those it would refuse by the question that refuses them', async () => {
    await answered(form([name, { key: 'phone', type: 'text', label: 'Phone' }]), [{ name: 'Ada', phone: '1' }, { name: 'Ben' }, { name: 'Cy' }, { phone: '4' }])
    const { answers } = await accepted(
      form([
        { ...name, required: true },
        { key: 'phone', type: 'text', label: 'Phone', required: true },
      ]),
    )

    expect(answers).toEqual({
      tried: 4,
      more: false,
      refused: 3,
      refusedEitherWay: 0,
      because: [
        { path: 'phone', code: 'required', responses: 2 },
        { path: 'name', code: 'required', responses: 1 },
      ],
    })
  })

  test('are not counted where the form as it was would refuse them today as well', async () => {
    // A day that was ahead when it was chosen is behind now. Both refuse it, and the change has nothing to do with it.
    const day: FieldDef = { key: 'day', type: 'date', label: 'Day' }
    const ahead: LogicRule = { target: 'day', kind: 'validate', cel: 'timestamp(day + "T00:00:00Z") >= today()', code: 'past' }
    await answered(form([day], [ahead]), [{ day: '2026-12-02' }, { day: '2027-01-02' }])

    expect((await accepted(form([{ ...day, label: 'The day' }], [ahead]))).answers).toMatchObject({ tried: 2, refused: 0, refusedEitherWay: 1, because: [] })
  })

  test('are counted for what the change does to them, whatever else has happened to them since', async () => {
    // Left out for the day that has gone by, they hid what the change refuses them for as well. As the responses to a booking grew old, a
    // question made required troubled fewer and fewer of them, and in the end it was told as no trouble at all.
    const day: FieldDef = { key: 'day', type: 'date', label: 'Day' }
    const ahead = (target: string): LogicRule => ({ target, kind: 'validate', cel: `timestamp(${target} + "T00:00:00Z") >= today()`, code: 'past' })
    await answered(form([day, name], [ahead('day')]), [{ day: '2026-12-02' }, { day: '2026-12-03', name: 'Ada' }])

    expect((await accepted(form([day, { ...name, required: true }], [ahead('day')]))).answers).toEqual({
      tried: 2,
      more: false,
      refused: 1,
      refusedEitherWay: 1,
      because: [{ path: 'name', code: 'required', responses: 1 }],
    })
    // By another name the same day is the same reason.
    const renamed = form([{ ...day, key: 'date', renamedFrom: 'day' }, name], [ahead('date')])
    expect((await accepted(renamed)).answers).toMatchObject({ refused: 0, refusedEitherWay: 2 })
  })

  test('are told of by a code, and by nothing somebody has answered', async () => {
    // A rule may answer with a sentence it makes of the answers, and two hundred of them stood in what the preview says.
    const known: LogicRule = { target: 'name', kind: 'validate', cel: 'name + " is not on the list"', code: 'unknown' }
    await answered(form([name]), [{ name: 'Ada' }, { name: 'Ben' }])
    expect((await accepted(form([name], [known]))).answers?.because).toEqual([{ path: 'name', code: 'invalid', responses: 2 }])
  })

  test('are judged by one draw and one moment in both versions, or chance is told as the change’s doing', async () => {
    // Each judge drew for itself. With 0.25 in the new version and 0.75 in the old, a word changed in a label "refused" a response.
    const drawn: LogicRule[] = [
      { target: 'roll', kind: 'computed', cel: 'random()' },
      { target: 'roll', kind: 'validate', cel: 'roll >= 0.5', code: 'unlucky' },
    ]
    const roll: FieldDef = { key: 'roll', type: 'number', label: 'Roll' }
    await answered(form([name, roll], drawn), [{ name: 'Ada' }])
    // However often an engine draws for one answer: the two are apart after one draw, after two, and so on.
    for (const often of [1, 2, 3, 4, 5, 6]) {
      let draws = 0
      deps = { ...deps, capabilities: { ...deps.capabilities, random: () => (Math.floor(draws++ / often) % 2 === 0 ? 0.25 : 0.75) } }
      const { answers } = await accepted(form([{ ...name, label: 'Your name' }, roll], drawn))
      expect(answers, `apart after ${String(often)}`).toMatchObject({ tried: 1, refused: 0 })
    }
  })

  test('are told of by the whole of a code, which may have spaces in it', async () => {
    // Cut at the second space, "day in the past" was "day in" in one version and whole in the other, so a day gone by was the change’s doing.
    const day: FieldDef = { key: 'day', type: 'date', label: 'Day' }
    const past: LogicRule = { target: 'day', kind: 'validate', cel: 'timestamp(day + "T00:00:00Z") >= today()', code: 'in the past' }
    await answered(form([name, day], [past]), [{ day: '2026-12-02' }])
    expect((await accepted(form([{ ...name, label: 'Your name' }, day], [past]))).answers).toMatchObject({ refused: 0, refusedEitherWay: 1 })
    await publish(form([name, day]))
    await answered(form([day, name]), [{ day: '2026-12-03' }])
    expect((await accepted(form([name, { ...day, label: 'When' }], [past]))).answers?.because).toEqual([{ path: 'day', code: 'in the past', responses: 1 }])
  })

  test('are left out where the version they were sent to is one the engine refuses today, and it is said that there are more', async () => {
    // Publishing over it is how that is mended, and the preview ended in an error before the button was there to press.
    await answered(form([name]), [{ name: 'Ada' }])
    const formId = (await deps.storage.getFormByPath('order'))!.id
    const list = deps.storage.listVersionsByForm.bind(deps.storage)
    const broken = form([name], [{ target: 'name', kind: 'visible', cel: 'nobody ==' }])
    deps = {
      ...deps,
      storage: {
        ...deps.storage,
        listVersionsByForm: async (id) => (await list(id)).map((version) => (id === formId ? { ...version, schema: broken } : version)),
      },
    }
    expect((await accepted(form([{ ...name, required: true }]))).answers).toEqual({ tried: 0, more: true, refused: 0, refusedEitherWay: 0, because: [] })

    // And no more of them are read for it than of any others: a form with a hundred thousand was gone through to its end.
    await answered(
      form([name]),
      Array.from({ length: 50 }, () => ({ name: 'Ada' })),
    )
    let read = 0
    let turns = 0
    const pages = deps.storage.pageSubmissionsByForm.bind(deps.storage)
    deps = {
      ...deps,
      othersFirst: async () => void (turns += 1),
      storage: { ...deps.storage, pageSubmissionsByForm: async (...asked) => pages(...asked).then((page) => ((read += page.length), page)) },
    }
    const some = await previewPublish(deps, { path: 'order', schema: form([{ ...name, required: true }]), responses: 5 })
    expect(some).toMatchObject({ answers: { tried: 0, more: true } })
    expect([read, turns]).toEqual([5, 5])
    // For the audit log: they were read, though nothing could be said of them.
    expect(some).toMatchObject({ responsesRead: 5 })
  })

  test('are tried for a second, with others having their turn after each, and then it says what it has', async () => {
    // Somebody waits for it, and so does everybody else the server has: long lists took it ten seconds, twenty at a time.
    await answered(form([name]), [{ name: 'Ada' }, { name: 'Ben' }, { name: 'Cy' }, {}])
    let clock = 0
    let turns = 0
    deps = { ...deps, capabilities: { ...deps.capabilities, now: () => clock }, othersFirst: async () => void ((turns += 1), (clock += 400)) }
    expect((await accepted(form([{ ...name, required: true }]))).answers).toMatchObject({ tried: 3, more: true, refused: 1 })
    expect(turns).toBe(3)
  })

  test('follow a question that is renamed, and lose one that has gone', async () => {
    // Sent as they are, every response would be refused for a name that stands in it under the key it used to have.
    await answered(
      form([
        { ...name, required: true },
        { key: 'fax', type: 'text', label: 'Fax' },
      ]),
      [{ name: 'Ada', fax: '1' }],
    )
    const { answers } = await accepted(form([{ key: 'fullName', type: 'text', label: 'Name', required: true, renamedFrom: 'name' }]))
    expect(answers).toMatchObject({ tried: 1, refused: 0 })
  })

  test('are counted once each where several rows are refused, by the column', async () => {
    const lines = (required: boolean): FieldDef => ({
      key: 'lines',
      type: 'repeater',
      label: 'Lines',
      fields: [{ key: 'item', type: 'text', label: 'Item', ...(required ? { required } : {}) }],
    })
    await answered(form([lines(false)]), [{ lines: [{ _id: 'a' }, { _id: 'b' }] }, { lines: [{ _id: 'a', item: 'x' }] }])
    expect((await accepted(form([lines(true)]))).answers).toEqual({
      tried: 2,
      more: false,
      refused: 1,
      refusedEitherWay: 0,
      because: [{ path: 'lines[].item', code: 'required', responses: 1 }],
    })
  })

  test('are judged against the version each was sent to, however many there have been', async () => {
    await answered(form([name]), [{ name: 'Ada' }])
    await answered(form([name, { key: 'town', type: 'text', label: 'Town' }]), [{ name: 'Ben', town: 'Bern' }])
    expect((await accepted(form([name, { key: 'town', type: 'text', label: 'Town', required: true }]))).answers).toMatchObject({
      tried: 2,
      refused: 1,
      because: [{ path: 'town', code: 'required', responses: 1 }],
    })
  })

  test('are refused where the answers do not fit what the question has become', async () => {
    // A draft's answer that no longer fits is laid aside, for the person to give another. Laid aside here as well, it looked like a
    // question nobody had answered: a telephone number made a number was told as no trouble for anybody, and refused the next person.
    const phone = (over: Partial<FieldDef>): FieldDef => ({ key: 'phone', type: 'text', label: 'Phone', ...over })
    await answered(form([phone({})]), [{ phone: '044 123' }, { phone: '7' }, {}])
    for (const required of [false, true]) {
      const { answers } = await accepted(form([phone({ type: 'number', ...(required ? { required } : {}) })]))
      expect(answers?.because).toEqual([
        { path: 'phone', code: 'type', responses: 2 },
        ...(required ? [{ path: 'phone', code: 'required', responses: 1 }] : []),
      ])
    }

    // In a list, and a choice among others: each is asked of the engine that will judge the next one.
    const choice = (...options: string[]) =>
      form([
        {
          key: 'who',
          type: 'repeater',
          label: 'Who',
          fields: [{ key: 'kind', type: 'select', label: 'Kind', options: options.map((value) => ({ value, label: value })) }],
        },
      ])
    await answered(choice('a', 'b'), [{ who: [{ _id: 'r1', kind: 'a' }] }])
    expect((await accepted(choice('b', 'c'))).answers?.because).toEqual([{ path: 'who[].kind', code: 'option', responses: 1 }])
  })

  test('are not refused for what is asked of somebody else: a check, or who is filling the form in', async () => {
    // A check goes out to another system, and asking it two hundred times to draw a preview is not this one's to do. Left
    // unanswered it fails closed, and every response there is would be told as refused.
    const known: LogicRule = { target: 'name', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }
    await answered(form([name]), [{ name: 'Ada' }])
    expect((await accepted(form([name], [known]))).answers).toMatchObject({ tried: 1, refused: 0 })

    deps = { ...deps, capabilities: { ...deps.capabilities, roles: () => [] } }
    const reviewed: LogicRule = { target: 'name', kind: 'disabled', cel: '!hasRole("reviewer")' }
    expect((await accepted(form([name], [reviewed], '7'))).answers).toMatchObject({ tried: 1, refused: 0 })
  })

  test('are the newest, up to as many as are asked for, and it is said that there are more', async () => {
    // A form with a hundred thousand responses must not be read through each time somebody presses Publish.
    await answered(form([name]), [{ name: 'Ada' }, { name: 'Ben' }, {}])
    const required = form([{ ...name, required: true }])
    const some = await previewPublish(deps, { path: 'order', schema: required, responses: 2 })
    expect(some).toMatchObject({ answers: { tried: 2, more: true, refused: 1 } })
    const all = await previewPublish(deps, { path: 'order', schema: required, responses: 3 })
    expect(all).toMatchObject({ answers: { tried: 3, more: false } })
  })

  test('are not tried where nothing is changed, since none can come out otherwise', async () => {
    await answered(form([name]), [{ name: 'Ada' }])
    expect((await accepted(form([name]))).answers).toBeUndefined()
  })
})
