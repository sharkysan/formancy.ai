import { beforeEach, describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createSubmission, formToFill } from './submitting.js'
import { publishForm } from './publishing.js'
import { resumeDraft, saveDraft, setFormAccess, startDraft } from './use-cases.js'
import type { ServerDeps } from './deps.js'
import { createMemoryStorage } from './testing/memory-storage.js'

/**
 * A response is stored once, under the id it was handed with its form
 * ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)).
 *
 * What the token is for, and what it is not: it does not stop a script, which reads the form
 * and gets one like anybody else, and it does not bind the version, which the schema hash
 * already does. It stops one response being stored twice — a retry after an answer that never
 * arrived, or an exact replay where the challenge is off — each of which was a second
 * submission, with its own id and its own webhook, that nothing told apart from a second
 * respondent.
 */
const schema: FormSchema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact',
  model: {
    fields: [
      { key: 'email', type: 'text', required: true },
      { key: 'note', type: 'text' },
    ],
  },
}

let deps: ServerDeps
let now = '2026-10-10T09:00:00.000Z'
beforeEach(() => {
  let counter = 0
  now = '2026-10-10T09:00:00.000Z'
  deps = {
    storage: createMemoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    capabilities: { now: () => 1_726_000_000_000, today: () => '2026-10-10', random: () => 0.5 },
    nowIso: () => now,
  }
})

/** A public form, as the tests below need one: published and opened. */
async function openForm(path = 'contact-us', document: FormSchema = schema): Promise<string> {
  const published = await publishForm(deps, { path, schema: document })
  if (!published.ok) throw new Error('publish failed')
  await setFormAccess(deps, { path, submit: 'public' })
  return published.schemaHash
}

async function handedOut(path = 'contact-us'): Promise<string> {
  const form = await formToFill(deps, path)
  if (form === undefined) throw new Error('no form to fill')
  return form.submissionToken
}

const send = (
  hash: string,
  token: string | undefined,
  data: unknown = { email: 'a@b.ch' },
  extra: { path?: string; actor?: 'anonymous' | 'authenticated' } = {},
): ReturnType<typeof createSubmission> =>
  createSubmission(deps, {
    path: extra.path ?? 'contact-us',
    declaredSchemaHash: hash,
    data,
    actor: extra.actor ?? 'anonymous',
    ...(token === undefined ? {} : { token }),
  })

describe('a response carries the token its form was handed out with', () => {
  test('an anonymous one without it is refused, and nothing is stored', async () => {
    // A host that never sends it would store every retry of a response again, with nothing
    // to say so. Refused with its own kind, so the host is told what it left out rather than
    // that the form is closed.
    const hash = await openForm()

    expect(await send(hash, undefined)).toMatchObject({ ok: false, kind: 'token_required' })
    expect(await deps.storage.listSubmissions()).toHaveLength(0)
  })

  test('the form hands one out per reading, and the response is stored under the id it names', async () => {
    // Two respondents reading the form must not be handed one token: the second would be
    // told their response was already sent. And the stored id is the token's, because the
    // id is what the database refuses twice.
    const hash = await openForm()
    const mine = await handedOut()
    const theirs = await handedOut()
    expect(mine).not.toBe(theirs)

    const outcome = await send(hash, mine)

    expect(outcome).toMatchObject({ ok: true, id: mine.split('.')[0] })
  })

  test('sent twice, it is stored once, and the second is told it was already sent', async () => {
    // The failure this exists for: the answer to the first send never arrives, the page sends
    // again, and two submissions — two ids, two webhooks — reach the operator as two people.
    const hash = await openForm()
    const token = await handedOut()

    const first = await send(hash, token)
    const second = await send(hash, token, { email: 'a@b.ch', note: 'again' })

    expect(first.ok).toBe(true)
    expect(second).toMatchObject({ ok: false, kind: 'token_spent', id: token.split('.')[0] })
    expect(await deps.storage.listSubmissions()).toHaveLength(1)
    const created = (await deps.storage.listAudit(50)).filter((entry) => entry.action === 'submission.created')
    expect(created).toHaveLength(1)
  })

  test('a refused attempt does not spend it', async () => {
    // A respondent told to fix an answer, or that the form changed, and then told their
    // response was already sent when it never was, has lost it.
    const hash = await openForm()
    const token = await handedOut()

    expect(await send(hash, token, {})).toMatchObject({ ok: false, kind: 'invalid' })
    expect(await send('a-stale-hash', token)).toMatchObject({ ok: false, kind: 'version_changed' })
    expect(await send(hash, token)).toMatchObject({ ok: true })
  })

  test("another form's token is refused", async () => {
    // Bound to the form, so a token handed out for one form cannot carry a response into
    // another, and an id cannot be spent on a form that never handed it out.
    const hash = await openForm()
    await openForm('other-form', { ...schema, id: 'other' })
    const elsewhere = await handedOut('other-form')

    expect(await send(hash, elsewhere)).toMatchObject({ ok: false, kind: 'token_invalid' })
    expect(await deps.storage.listSubmissions()).toHaveLength(0)
  })

  test('a token this server did not sign is refused', async () => {
    // The id is in the clear, so without the signature anybody could name an id — another
    // respondent's, read off a draft link — and spend it first.
    const hash = await openForm()
    const genuine = await handedOut()
    const [id] = genuine.split('.')
    const otherKey = { ...deps, draftSecret: 'another-deployments-signing-key-entirely' }
    const foreign = (await formToFill(otherKey, 'contact-us'))!.submissionToken

    for (const token of [`${id!}.${'0'.repeat(64)}`, foreign, 'nonsense', '', `${id!}.`]) {
      expect(await send(hash, token), token).toMatchObject({ ok: false, kind: 'token_invalid' })
    }
    expect(await deps.storage.listSubmissions()).toHaveLength(0)
  })

  test('it does not bind the version: one handed out before a republish submits against the new one', async () => {
    // The schema hash already says which version a response answered. A token that said it
    // too would be a second answer to one question, and the two would disagree exactly where
    // a draft is rebound to a newer version on resume.
    await openForm()
    const token = await handedOut()
    const republished = await publishForm(deps, { path: 'contact-us', schema: { ...schema, title: 'Contact us' } })
    if (!republished.ok) throw new Error('republish failed')

    expect(await send(republished.schemaHash, token)).toMatchObject({ ok: true })
  })

  test('a signed-in submitter may leave it out, and one presented is still checked and spent', async () => {
    // A session or an API key is an identity the challenge already exempts. An integration
    // posting records has no form it was handed; it gets a fresh id, as before. But a token
    // that arrives is never ignored: ignoring a forged one would make it decoration.
    const hash = await openForm()
    expect(await send(hash, undefined, undefined, { actor: 'authenticated' })).toMatchObject({ ok: true })
    expect(await send(hash, 'nonsense', undefined, { actor: 'authenticated' })).toMatchObject({
      ok: false,
      kind: 'token_invalid',
    })
    const token = await handedOut()
    expect(await send(hash, token, undefined, { actor: 'authenticated' })).toMatchObject({ ok: true })
    expect(await send(hash, token, undefined, { actor: 'authenticated' })).toMatchObject({
      ok: false,
      kind: 'token_spent',
    })
  })
})

describe('a draft is one response, however late and however often it is resumed', () => {
  test('starting one hands out its token, and resuming hands back the same one', async () => {
    // A response sent from a draft, whose answer was lost, is sent again after a reload — from
    // the resumed draft. Were that a fresh token, the reload would store it twice.
    await openForm()
    const started = await startDraft(deps, { path: 'contact-us' })
    if (started === undefined) throw new Error('no draft')
    await saveDraft(deps, { path: 'contact-us', draftId: started.draftId, token: started.token, data: { email: 'a@b.ch' } })

    const resumed = await resumeDraft(deps, { path: 'contact-us', draftId: started.draftId, token: started.token })

    expect(started.submissionToken.split('.')[0]).toBe(started.draftId)
    expect(resumed).toMatchObject({ outcome: 'resumed', submissionToken: started.submissionToken })
  })

  test('resumed a month later, it still submits — once', async () => {
    // A draft exists so that somebody can come back; a token that expired would refuse them
    // the day they did. The token sent is the one handed out at the START, a month before it
    // is sent: one minted by the resume, at the later clock, would pass under any expiry. And
    // the resume a month on hands back that same token, which a token carrying the time it was
    // minted could not. Twenty-nine days on, inside the thirty a draft is kept after its last save:
    // the token does not expire, the draft does, and that is 0271's case, not this one's.
    const hash = await openForm()
    const started = await startDraft(deps, { path: 'contact-us' })
    if (started === undefined) throw new Error('no draft')
    await saveDraft(deps, { path: 'contact-us', draftId: started.draftId, token: started.token, data: { email: 'a@b.ch' } })

    now = '2026-11-08T09:00:00.000Z'
    const resumed = await resumeDraft(deps, { path: 'contact-us', draftId: started.draftId, token: started.token })
    if (resumed?.outcome !== 'resumed') throw new Error('not resumed')
    expect(resumed.submissionToken).toBe(started.submissionToken)

    expect(await send(hash, started.submissionToken, resumed.data)).toMatchObject({ ok: true, id: started.draftId })
    expect(await send(hash, started.submissionToken, resumed.data)).toMatchObject({ ok: false, kind: 'token_spent' })
  })

  test("a form's token sent a month after it was handed out still submits", async () => {
    // A form left open in a tab over a holiday is a response that was never sent. Refused for
    // its age, it is lost the moment it is sent — the page has nothing to tell the respondent
    // but to start again.
    const hash = await openForm()
    const token = await handedOut()

    now = '2026-11-12T09:00:00.000Z'

    expect(await send(hash, token)).toMatchObject({ ok: true, id: token.split('.')[0] })
  })
})

describe('a default is never stored by the server (0197)', () => {
  // The replay starts from what arrived. A default filled in here would store an answer the
  // person cleared, or never saw — and a response that says nothing about a question would
  // come back from the server answering it.
  const withDefault: FormSchema = {
    ...schema,
    specVersion: '5',
    model: {
      fields: [
        { key: 'email', type: 'text', required: true },
        { key: 'note', type: 'text', default: 'none' },
      ],
    },
  }

  test('a response without the answer is stored without it', async () => {
    const hash = await openForm('contact-us', withDefault)
    const outcome = await send(hash, await handedOut(), { email: 'a@b.ch' })
    expect(outcome).toMatchObject({ ok: true })
    expect((await deps.storage.listSubmissions())[0]?.data).toEqual({ email: 'a@b.ch' })
  })

  // `data` is `unknown` here, so a caller can hand in none — and an engine handed nothing
  // starts a new form, with every default. A replay of nothing is still a replay: on a form
  // with nothing required it is stored as nothing, not as the author's defaults.
  test('nor is one handed in with no data at all', async () => {
    const hash = await openForm('notes', { ...withDefault, model: { fields: [{ key: 'note', type: 'text', default: 'none' }] } })
    const outcome = await createSubmission(deps, { path: 'notes', declaredSchemaHash: hash, data: undefined, token: await handedOut('notes') })
    expect(outcome).toMatchObject({ ok: true })
    expect((await deps.storage.listSubmissions())[0]?.data).toEqual({})
  })
})

describe('a suggestion is stored only as the response sent it (0249)', () => {
  // The replay owns no suggestion: what the browser suggested and nobody changed arrives as an
  // answer and is stored as one, and a field the response left empty stays empty. A replay that
  // filled it would store today's date on a response that never said when the visit was.
  const withSuggestion: FormSchema = {
    ...schema,
    specVersion: '7',
    model: {
      fields: [
        { key: 'email', type: 'text', required: true },
        { key: 'visited', type: 'date' },
      ],
    },
    logic: { rules: [{ target: 'visited', kind: 'suggest', cel: 'string(today()).substring(0, 10)' }] },
  }

  test('a response without the answer is stored without it', async () => {
    const hash = await openForm('visits', withSuggestion)
    const outcome = await send(hash, await handedOut('visits'), { email: 'a@b.ch' }, { path: 'visits' })
    expect(outcome).toMatchObject({ ok: true })
    expect((await deps.storage.listSubmissions())[0]?.data).toEqual({ email: 'a@b.ch' })
  })

  test('and one with the suggested value, or another, is stored with what it sent', async () => {
    // Not taken out as a computed value is (0181): a suggestion left as it was is the person's answer.
    const hash = await openForm('visits', withSuggestion)
    await send(hash, await handedOut('visits'), { email: 'a@b.ch', visited: '2026-10-10' }, { path: 'visits' })
    await send(hash, await handedOut('visits'), { email: 'b@b.ch', visited: '2026-01-31' }, { path: 'visits' })
    expect((await deps.storage.listSubmissions()).map((submission) => submission.data)).toEqual(
      expect.arrayContaining([
        { email: 'a@b.ch', visited: '2026-10-10' },
        { email: 'b@b.ch', visited: '2026-01-31' },
      ]),
    )
  })

  // An engine handed nothing starts a new form, which owns every suggestion; the replay passes `{}`.
  test('nor is one handed in with no data at all', async () => {
    const hash = await openForm('visits', { ...withSuggestion, model: { fields: [{ key: 'visited', type: 'date' }] } })
    const outcome = await createSubmission(deps, { path: 'visits', declaredSchemaHash: hash, data: undefined, token: await handedOut('visits') })
    expect(outcome).toMatchObject({ ok: true })
    expect((await deps.storage.listSubmissions())[0]?.data).toEqual({})
  })
})

/**
 * What the deployment answers about an answer, on the server, where its word is the last (0086).
 *
 * The test that was to hold this held it for an expression alone, `kind: "validate"`. A check was asked where an answer is
 * written, the replay is handed the answers and writes none, so for as long as there were checks the server asked nobody, and
 * stored what the browser had been told was wrong.
 */
describe('a check, asked on the server', () => {
  const checked = (runsOn?: 'server' | 'both' | 'client'): FormSchema => ({
    ...schema,
    specVersion: '3',
    logic: { rules: [{ target: 'email', kind: 'check', check: 'not-taken', code: 'taken', ...(runsOn === undefined ? {} : { runsOn }) }] },
  })
  const submitting = async (document: FormSchema, checks: ServerDeps['checks'], data: unknown = { email: 'a@b.ch' }) => {
    deps = { ...deps, ...(checks === undefined ? {} : { checks }) }
    const hash = await openForm('contact-us', document)
    return send(hash, await handedOut(), data)
  }
  const stored = async (): Promise<number> => (await deps.storage.listSubmissions()).length

  test.each([
    ['the server alone, which is what a rule says that says nothing', undefined],
    ['both', 'both' as const],
  ])('refuses what it finds wrong and stores nothing, for %s', async (_side, runsOn) => {
    const asked: unknown[] = []
    const outcome = await submitting(checked(runsOn), {
      'not-taken': ({ path, value }) => {
        asked.push([path, value])
        return Promise.resolve('taken')
      },
    })

    expect(asked).toEqual([['email', 'a@b.ch']])
    expect(outcome).toEqual({ ok: false, kind: 'invalid', errors: { email: ['taken'] } })
    expect(await stored()).toBe(0)
  })

  test('takes what it finds nothing wrong with', async () => {
    expect((await submitting(checked(), { 'not-taken': () => Promise.resolve(undefined) })).ok).toBe(true)
    expect(await stored()).toBe(1)
  })

  test.each([
    // Named as well, since nobody who fills the form in can do anything about it: whoever runs the server has to hear of it.
    ['is not supplied', {}, { checksMissing: ['not-taken'] }],
    ['fails', { 'not-taken': () => Promise.reject(new Error('the directory is down')) }, {}],
  ])('refuses the response where the check %s, rather than storing what nobody vouched for', async (_how, checks, said) => {
    expect(await submitting(checked(), checks)).toEqual({ ok: false, kind: 'invalid', errors: { email: ['check_unavailable'] }, ...said })
    expect(await stored()).toBe(0)
  })

  // Anybody may send to a public form, and one body of 250 kB held 25,000 rows: each became a question to the deployment, of a
  // response the form's own bounds refused anyway.
  const inRows = (bounds: { maxItems?: number } = {}): FormSchema => ({
    ...schema,
    specVersion: '3',
    model: {
      fields: [{ key: 'people', type: 'repeater', label: 'People', ...bounds, fields: [{ key: 'email', type: 'text', label: 'Email', maxLength: 6 }] }],
    },
    logic: { rules: [{ target: 'people[].email', kind: 'check', check: 'not-taken', code: 'taken' }] },
  })
  const people = (count: number, email: unknown = 'a@b.ch') => ({ people: Array.from({ length: count }, () => ({ email })) })
  const counted = (): { asked: () => number; checks: ServerDeps['checks'] } => {
    let asked = 0
    return {
      asked: () => asked,
      checks: {
        'not-taken': () => {
          asked += 1
          return undefined
        },
      },
    }
  }

  test.each([
    ['with more rows than the list takes', { maxItems: 5 }, people(6)],
    ['with an answer that is too long', {}, people(1, 'somebody@example.ch')],
    ['with an answer of another kind', {}, people(1, { $ne: 'x' })],
  ])('is not asked about a response the form refuses by itself, one %s', async (_which, bounds, data) => {
    const { asked, checks } = counted()
    expect(await submitting(inRows(bounds), checks, data)).toMatchObject({ ok: false, kind: 'invalid' })
    expect(asked()).toBe(0)
  })

  test('is asked about the answers that were counted, though a rule draws a number of its own for one of them', async () => {
    // Judged twice, a response had another number each time, so an answer that was not there as they were counted was asked about.
    let draws: number[] = []
    const { asked, checks } = counted()
    deps = { ...deps, checks: checks!, checksPerResponse: 1, capabilities: { ...deps.capabilities, random: () => draws.shift() ?? 0.9 } }
    const hash = await openForm('contact-us', {
      ...checked(),
      specVersion: '7',
      logic: {
        rules: [
          { target: 'note', kind: 'computed', cel: 'random() > 0.5 ? "drawn" : ""' },
          { target: 'note', kind: 'check', check: 'not-taken', code: 'taken' },
          { target: 'email', kind: 'check', check: 'not-taken', code: 'taken' },
        ],
      },
    })
    const token = await handedOut()
    // Low for as long as the first judging draws, and high from then on.
    draws = [0.1]
    expect((await send(hash, token, { email: 'a@b.ch' })).ok).toBe(true)
    expect(asked()).toBe(1)
  })

  test('is asked of one response so often and no oftener, and one that would ask more is refused whole', async () => {
    const { asked, checks } = counted()
    deps = { ...deps, checksPerResponse: 3 }
    expect((await submitting(inRows(), checks, people(3))).ok).toBe(true)
    expect(asked()).toBe(3)
    expect(await submitting(inRows(), checks, people(4))).toEqual({ ok: false, kind: 'too_many_checks', asked: 4, limit: 3 })
    expect(asked()).toBe(3)
    expect(await stored()).toBe(1)
  })

  // Every response with an answer there is refused, and whoever publishes the form is the one person who can still change that.
  test('is said at a publish where this server does not have it, and not where it has', async () => {
    const warningsWith = async (document: FormSchema, checks?: ServerDeps['checks']): Promise<readonly string[]> => {
      deps = { ...deps, storage: createMemoryStorage(), ...(checks === undefined ? {} : { checks }) }
      const published = await publishForm(deps, { path: 'contact-us', schema: document })
      return published.ok ? published.warnings : ['refused']
    }

    expect(await warningsWith(checked())).toEqual([expect.stringMatching(/"not-taken".*"email".*refused/)])
    expect(await warningsWith(checked('client'))).toEqual([])
    expect(await warningsWith(checked(), { 'not-taken': () => undefined })).toEqual([])
    // What every object answers to is no check of anybody's (0185).
    expect(await warningsWith({ ...checked(), logic: { rules: [{ target: 'email', kind: 'check', check: 'toString', code: 'x' }] } }, {})).toHaveLength(1)
  })

  test('is not asked about what the browser alone is to check', async () => {
    let asked = 0
    const outcome = await submitting(checked('client'), {
      'not-taken': () => {
        asked += 1
        return 'taken'
      },
    })
    expect([outcome.ok, asked]).toEqual([true, 0])
  })
})
