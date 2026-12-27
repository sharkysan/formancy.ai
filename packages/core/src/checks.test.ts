import { describe, expect, test, vi } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'

/**
 * Running a check: a validator the deployment answers, arriving later.
 *
 * The whole difficulty is that the answer is late. Three things go wrong in
 * every implementation of this, and each has a case here.
 *
 * **A stale answer wins.** Somebody types `a@b.ch`, the check goes out, they
 * correct it to `a@c.ch`, and the first answer lands second and marks the second
 * address taken. A generation token is the only fix; debouncing narrows the
 * window and does not close it.
 *
 * **Submit does not wait.** A form submitted while a check is in flight is a form
 * whose verdict was not in, and "it was valid when I pressed the button" is not
 * something the server will agree with.
 *
 * **The field says nothing while it waits.** A control that looks finished and is
 * not is one somebody submits.
 */
const schema: FormSchema = {
  specVersion: '3',
  id: 'signup',
  title: 'Sign up',
  model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] },
  logic: {
    rules: [{ target: 'email', kind: 'check', check: 'email-not-taken', code: 'taken', runsOn: 'both' }],
  },
}

const engineWith = (checks: Record<string, (request: { value: unknown }) => Promise<string | undefined>>): ReturnType<typeof createFormEngine> =>
  createFormEngine({
    schema,
    capabilities: { now: () => 0, today: () => '2026-09-29', random: () => 0.5 },
    checks,
  })

const errorsOn = (engine: ReturnType<typeof createFormEngine>, path: string): readonly string[] => engine.getFieldSnapshot([path]).errors

describe('a check', () => {
  test('is asked when the answer changes, and its verdict becomes the error', async () => {
    const asked: unknown[] = []
    const engine = engineWith({
      'email-not-taken': async ({ value }) => {
        asked.push(value)
        return value === 'taken@example.ch' ? 'taken' : undefined
      },
    })

    engine.setValue(['email'], 'taken@example.ch')
    engine.touch(['email'])
    await engine.settle()

    expect(asked).toEqual(['taken@example.ch'])
    expect(errorsOn(engine, 'email').join(' ')).toMatch(/taken/)
  })

  test('says it is waiting, because a control that looks finished and is not gets submitted', async () => {
    let release: (() => void) | undefined
    const engine = engineWith({
      'email-not-taken': () =>
        new Promise<string | undefined>((resolve) => {
          release = () => {
            resolve(undefined)
          }
        }),
    })

    engine.setValue(['email'], 'a@b.ch')
    expect(engine.getFieldSnapshot(['email']).checking).toBe(true)

    release?.()
    await engine.settle()
    expect(engine.getFieldSnapshot(['email']).checking).toBe(false)
  })

  test('discards an answer that arrives for a value nobody holds any more', async () => {
    // The one that makes a form wrong rather than slow. Two calls in flight, the
    // FIRST resolving last: without a generation token the stale verdict lands on
    // the current value and marks a good answer taken.
    const pending = new Map<string, (verdict: string | undefined) => void>()
    const engine = engineWith({
      'email-not-taken': async ({ value }) =>
        new Promise<string | undefined>((resolve) => {
          pending.set(String(value), resolve)
        }),
    })

    engine.setValue(['email'], 'first@example.ch')
    engine.setValue(['email'], 'second@example.ch')
    engine.touch(['email'])

    // The stale one answers "taken", after the current one has answered "free".
    pending.get('second@example.ch')?.(undefined)
    pending.get('first@example.ch')?.('taken')
    await engine.settle()

    expect(errorsOn(engine, 'email')).toEqual([])
  })

  test('is over once the answer about what is held is in, though an older one is still out', async () => {
    // The newer answer came first and did not end the waiting, since the older one was out; the older one did not either,
    // since it was about nothing held any more. The field said that it was being checked until its answer changed again.
    const pending = new Map<string, (verdict: string | undefined) => void>()
    const engine = engineWith({
      'email-not-taken': async ({ value }) =>
        new Promise<string | undefined>((resolve) => {
          pending.set(String(value), resolve)
        }),
    })

    engine.setValue(['email'], 'first@example.ch')
    engine.setValue(['email'], 'second@example.ch')
    pending.get('second@example.ch')?.(undefined)
    await vi.waitFor(() => expect(engine.getFieldSnapshot(['email']).checking).toBe(false))

    pending.get('first@example.ch')?.('taken')
    await engine.settle()
    expect(engine.getFieldSnapshot(['email']).checking).toBe(false)
  })

  test('is over for its own field, whatever another field still waits for', async () => {
    // The count was the form's: the field answered first stayed waiting, since the other was still out when it was, and
    // the other's answer took the waiting away from the other alone.
    const pending = new Map<string, (verdict: string | undefined) => void>()
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: {
          fields: [
            { key: 'email', type: 'text', label: 'Email' },
            { key: 'login', type: 'text', label: 'Login' },
          ],
        },
        logic: {
          rules: ['email', 'login'].map((target) => ({ target, kind: 'check' as const, check: 'not-taken', code: 'taken', runsOn: 'both' as const })),
        },
      },
      checks: {
        'not-taken': async ({ path }) =>
          new Promise<string | undefined>((resolve) => {
            pending.set(path, resolve)
          }),
      },
    })
    const checking = (): boolean[] => ['email', 'login'].map((key) => engine.getFieldSnapshot([key]).checking)

    engine.setValue(['email'], 'a@b.ch')
    engine.setValue(['login'], 'ada')
    expect(checking()).toEqual([true, true])

    pending.get('email')?.(undefined)
    await vi.waitFor(() => expect(checking()).toEqual([false, true]))

    pending.get('login')?.(undefined)
    await engine.settle()
    expect(checking()).toEqual([false, false])
  })

  test('is not over while the second of two is out, though the first was answered at once', async () => {
    // A check the deployment has not supplied is answered before the next is asked. The field was taken for finished
    // there, and the second one's answer came to a field that did not say it was waiting for it.
    let release: ((verdict: string | undefined) => void) | undefined
    const engine = createFormEngine({
      schema: {
        ...schema,
        logic: {
          rules: ['not-supplied', 'email-not-taken'].map((check) => ({ target: 'email', kind: 'check' as const, check, code: check, runsOn: 'both' as const })),
        },
      },
      checks: {
        'email-not-taken': async () =>
          new Promise<string | undefined>((resolve) => {
            release = resolve
          }),
      },
    })

    engine.setValue(['email'], 'a@b.ch')
    expect(engine.getFieldSnapshot(['email']).checking).toBe(true)

    release?.('taken')
    await engine.settle()
    expect(engine.getFieldSnapshot(['email']).checking).toBe(false)
  })

  test('settle waits for what is in flight, so submit cannot outrun a verdict', async () => {
    let answered = false
    const engine = engineWith({
      'email-not-taken': async () => {
        await Promise.resolve()
        answered = true
        return 'taken'
      },
    })

    engine.setValue(['email'], 'a@b.ch')
    engine.touch(['email'])
    await engine.settle()

    expect(answered).toBe(true)
    expect(errorsOn(engine, 'email').join(' ')).toMatch(/taken/)
  })

  test('a check the deployment has not supplied fails the field, never passes it', async () => {
    // Fails CLOSED, like every other thing here that cannot get an answer: an
    // accepted bogus value is undetectable afterwards, a refusal is retryable.
    const engine = engineWith({})

    engine.setValue(['email'], 'a@b.ch')
    engine.touch(['email'])
    await engine.settle()

    expect(errorsOn(engine, 'email').length).toBeGreaterThan(0)
  })

  test('a check that throws fails the field rather than the form', async () => {
    const engine = engineWith({
      'email-not-taken': async () => {
        throw new Error('the registry is down')
      },
    })

    engine.setValue(['email'], 'a@b.ch')
    engine.touch(['email'])
    await engine.settle()

    expect(errorsOn(engine, 'email').length).toBeGreaterThan(0)
  })

  test('is not asked about an empty answer, which is `required`’s question', async () => {
    const checker = vi.fn(async () => undefined)
    const engine = engineWith({ 'email-not-taken': checker })

    engine.setValue(['email'], '')
    await engine.settle()

    expect(checker).not.toHaveBeenCalled()
  })

  test('is not asked at all when no checks are supplied and none is declared', async () => {
    // The engine without this feature: a form with no check rules must not grow a
    // promise, a settle or a snapshot field that behaves differently.
    const plain = createFormEngine({
      schema: { ...schema, logic: { rules: [] } },
      capabilities: { now: () => 0, today: () => '2026-09-29', random: () => 0.5 },
    })

    plain.setValue(['email'], 'a@b.ch')
    await plain.settle()

    expect(plain.getFieldSnapshot(['email']).checking).toBe(false)
    expect(errorsOn(plain, 'email')).toEqual([])
  })
})

/**
 * What the answer is for. A check was shown beside its field and decided nothing: a form was sent with the answer refused, on
 * the server as in the browser, for as long as there were checks.
 */
describe('what a check says', () => {
  const answering = (checks: NonNullable<Parameters<typeof createFormEngine>[0]['checks']>, document: Partial<FormSchema> = {}, more: object = {}) =>
    createFormEngine({
      schema: { ...schema, ...document },
      capabilities: { now: () => 0, today: () => '2026-12-25', random: () => 0.5 },
      checks,
      ...more,
    })
  const taken = { 'email-not-taken': () => 'taken' }

  test('decides whether the form may be sent, with the code it gave', async () => {
    const engine = answering(taken)
    engine.setValue(['email'], 'a@b.ch')
    await engine.settle()

    expect(engine.submit()).toEqual({ ok: false, errors: { email: ['taken'] } })
    // Where a refused submit brings somebody, and what the summary lists.
    expect(engine.firstInvalid()).toBe('email')
    expect(engine.visibleErrors()).toEqual([{ path: 'email', codes: ['taken'] }])
    // Once, though it is the form's error and the field's.
    expect(errorsOn(engine, 'email')).toEqual(['taken'])
  })

  test('and no longer, once another answer is there that it takes', async () => {
    const engine = answering({ 'email-not-taken': ({ value }) => (value === 'a@b.ch' ? 'taken' : undefined) })
    engine.setValue(['email'], 'a@b.ch')
    await engine.settle()
    expect(engine.submit().ok).toBe(false)

    engine.setValue(['email'], 'c@d.ch')
    await engine.settle()
    expect(engine.submit()).toEqual({ ok: true, errors: {} })
    expect(engine.firstInvalid()).toBeNull()
    expect(engine.visibleErrors()).toEqual([])
  })

  test('decides on one that nobody can answer, and refuses it', async () => {
    // Taken for right, a deployment that forgot to supply a check, or whose directory is down, stores what it is there to
    // keep out, and nothing says so afterwards.
    for (const checks of [{}, { 'email-not-taken': () => Promise.reject(new Error('down')) }]) {
      const engine = answering(checks)
      engine.setValue(['email'], 'a@b.ch')
      await engine.settle()
      expect(engine.submit()).toEqual({ ok: false, errors: { email: ['check_unavailable'] } })
    }
  })

  test('does not bring up the summary of a form nobody has sent', async () => {
    // It takes the focus when it appears, and the answer comes while somebody is in the next field.
    const engine = answering(taken)
    engine.setValue(['email'], 'a@b.ch')
    engine.touch(['email'])
    await engine.settle()

    expect(errorsOn(engine, 'email')).toEqual(['taken'])
    expect(engine.visibleErrors()).toEqual([])
  })

  test('keeps somebody on the page it is about', async () => {
    const engine = answering(taken, {
      model: {
        fields: [
          { key: 'one', type: 'page', fields: [{ key: 'email', type: 'text', label: 'Email' }] },
          { key: 'two', type: 'page', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
        ],
      },
    })
    engine.setValue(['email'], 'a@b.ch')
    await engine.settle()

    expect(await engine.wizard()?.next()).toBe(false)
    expect(engine.wizard()?.page()).toBe(0)
  })

  test('is nothing where the question is not asked', async () => {
    const engine = answering(taken, {
      model: {
        fields: [
          { key: 'reach', type: 'checkbox', label: 'Reach me' },
          { key: 'email', type: 'text', label: 'Email', clearOnHide: false },
        ],
      },
      logic: { rules: [...schema.logic!.rules, { target: 'email', kind: 'visible', cel: 'reach == true' }] },
    })
    engine.setValue(['reach'], true)
    engine.setValue(['email'], 'a@b.ch')
    await engine.settle()
    expect(engine.submit().ok).toBe(false)

    engine.setValue(['reach'], false)
    expect(engine.submit().ok).toBe(true)
  })
})

describe('the answers an engine is handed', () => {
  const asking = (given: { initialValue?: unknown; readOnly?: boolean; mode?: 'client' | 'server' }, document: Partial<FormSchema> = {}) => {
    const asked: Array<[string, unknown]> = []
    const engine = createFormEngine({
      schema: { ...schema, ...document },
      capabilities: { now: () => 0, today: () => '2026-12-25', random: () => 0.5 },
      checks: {
        'email-not-taken': ({ path, value }) => {
          asked.push([path, value])
          return Promise.resolve('taken')
        },
      },
      ...given,
    })
    return { engine, asked }
  }

  // The server hands the engine what was sent and writes nothing into it, and a check was asked where an answer was written.
  // So it was asked of nobody on the server, the one place its word is meant to be the last.
  test.each(['server', 'client'] as const)('are asked about, on the %s, though nobody writes them', async (mode) => {
    const { engine, asked } = asking({ initialValue: { email: 'a@b.ch' }, mode })
    await engine.settle()

    expect(asked).toEqual([['email', 'a@b.ch']])
    expect(engine.submit()).toEqual({ ok: false, errors: { email: ['taken'] } })
  })

  test('are not where the form is only looked at', async () => {
    const { engine, asked } = asking({ initialValue: { email: 'a@b.ch' }, readOnly: true })
    await engine.settle()
    expect(asked).toEqual([])
  })

  test('and what a new form starts with is no answer yet', async () => {
    const { engine, asked } = asking({}, { specVersion: '5', model: { fields: [{ key: 'email', type: 'text', label: 'Email', default: 'a@b.ch' }] } })
    await engine.settle()
    expect(asked).toEqual([])
  })
})

describe('a check of a column of a list', () => {
  const list = (target: string): FormSchema => ({
    ...schema,
    model: { fields: [{ key: 'people', type: 'repeater', label: 'People', fields: [{ key: 'email', type: 'text', label: 'Email' }] }] },
    logic: { rules: [{ target, kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] },
  })
  const engineOver = (document: FormSchema, asked: string[], initialValue?: unknown) =>
    createFormEngine({
      schema: document,
      checks: {
        known: ({ path, value }) => {
          asked.push(path)
          return Promise.resolve(value === 'nobody' || (Array.isArray(value) && value.length > 2) ? 'unknown' : undefined)
        },
      },
      ...(initialValue === undefined ? {} : { initialValue }),
    })

  test('is asked for each row, and says it of that row', async () => {
    // By the rule's own target, `people[].email`, no row was ever found: a list was never checked at all.
    const asked: string[] = []
    const engine = engineOver(list('people[].email'), asked)
    engine.setValue(['people'], [{ email: 'ada' }, { email: 'nobody' }])
    await engine.settle()

    expect(asked).toEqual(['people[0].email', 'people[1].email'])
    expect(engine.submit()).toEqual({ ok: false, errors: { 'people[1].email': ['unknown'] } })
  })

  test('goes with its row, whichever place the row comes to stand in, and is gone when the row is', async () => {
    const engine = engineOver(list('people[].email'), [], { people: [{ email: 'ada' }, { email: 'nobody' }] })
    await engine.settle()
    expect(engine.submit().errors).toEqual({ 'people[1].email': ['unknown'] })

    engine.moveRow(['people'], 1, 0)
    await engine.settle()
    expect(engine.submit().errors).toEqual({ 'people[0].email': ['unknown'] })

    engine.removeRow(['people'], 0)
    await engine.settle()
    expect(engine.submit()).toEqual({ ok: true, errors: {} })
    // And another row in the place of the last one is not refused for what stood there.
    engine.addRow(['people'])
    await engine.settle()
    expect(engine.submit().ok).toBe(true)
  })

  test('is asked about an answer that is only half there, since it is stored as it is', async () => {
    // By what `required` takes for unanswered, a matrix with one row of two answered would go to the server unvouched for.
    const asked: unknown[] = []
    const rows = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ]
    const engine = createFormEngine({
      schema: {
        ...schema,
        specVersion: '4',
        model: { fields: [{ key: 'grid', type: 'matrix', label: 'Grid', rows, options: rows }] },
        logic: { rules: [{ target: 'grid', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] },
      },
      checks: { known: ({ value }) => void asked.push(value) },
      initialValue: { grid: { a: 'b' } },
    })
    await engine.settle()
    expect(asked).toEqual([{ a: 'b' }])
  })

  test('of the list itself is asked about the list', async () => {
    const asked: string[] = []
    const engine = engineOver(list('people'), asked, { people: [{ email: 'a' }, { email: 'b' }, { email: 'c' }] })
    await engine.settle()
    expect(asked).toEqual(['people'])
    expect(engine.submit().errors).toEqual({ people: ['unknown'] })
  })
})

describe('a check of a group', () => {
  const address = (given: { initialValue?: unknown } = {}, inRow = false) => {
    const group = {
      key: 'address',
      type: 'group' as const,
      label: 'Address',
      fields: [
        { key: 'street', type: 'text' as const, label: 'Street' },
        { key: 'zip', type: 'text' as const, label: 'Zip' },
      ],
    }
    const asked: Array<[string, unknown]> = []
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: { fields: inRow ? [{ key: 'people', type: 'repeater', label: 'People', fields: [group] }] : [group] },
        logic: { rules: [{ target: inRow ? 'people[].address' : 'address', kind: 'check', check: 'exists', code: 'no', runsOn: 'both' }] },
      },
      checks: {
        exists: ({ path, value }) => {
          asked.push([path, value])
          return Promise.resolve((value as { zip?: string }).zip === '0000' ? 'nowhere' : undefined)
        },
      },
      ...given,
    })
    return { engine, asked }
  }

  test('is asked about all of it, and says what is wrong on each of its fields, since a group has no place to say it', async () => {
    // Only fields and lists were gone through, and a group is neither: whether an address exists is what one asks a group.
    const { engine, asked } = address({ initialValue: { address: { street: 'A', zip: '0000' } } })
    await engine.settle()

    expect(asked).toEqual([['address', { street: 'A', zip: '0000' }]])
    expect(engine.submit()).toEqual({ ok: false, errors: { 'address.street': ['nowhere'], 'address.zip': ['nowhere'] } })
    expect(engine.firstInvalid()).toBe('address.street')
    expect(engine.getFieldSnapshot(['address', 'zip']).errors).toEqual(['nowhere'])

    engine.setValue(['address', 'zip'], '8000')
    expect(engine.getFieldSnapshot(['address', 'street']).checking).toBe(true)
    await engine.settle()
    expect(engine.submit().ok).toBe(true)
    expect(engine.getFieldSnapshot(['address', 'street']).errors).toEqual([])
  })

  test('is not asked about one with nothing in it, which is nobody’s answer', async () => {
    // An address that need not be given would be refused for not being one, and by somebody who has typed a letter and taken it back.
    // A row has an id from the engine, which is nobody's answer either.
    for (const empty of [{}, { street: '', zip: null }, { street: [{ _id: 'r1', nr: '' }] }]) {
      const { engine, asked } = address({ initialValue: { address: empty } })
      await engine.settle()
      expect(asked).toEqual([])
    }
  })

  test('takes back what the server said at its other fields when one is mended, since it was said of all of them', async () => {
    // The check runs on the server where a rule says nothing, so this is how most of them are heard of. The form could be sent, and
    // the list of errors still sent somebody to a field that was right.
    for (const inRow of [false, true]) {
      const { engine } = address({}, inRow)
      const at = inRow ? ['people', 0, 'address'] : ['address']
      const wire = inRow ? 'people[0].address' : 'address'
      if (inRow) engine.addRow(['people'])
      engine.applyServerErrors({ [`${wire}.street`]: ['nowhere'], [`${wire}.zip`]: ['nowhere'] })
      engine.setValue([...at, 'zip'], '8000')
      expect(engine.getFieldSnapshot([...at, 'street']).errors).toEqual([])
      expect(engine.firstInvalid()).toBe(null)
    }
  })

  test('says it at no text and at no hidden answer, while there is a question', async () => {
    // As a rule about a group does (0323): the list of errors led to an introduction, which nothing can be focused at.
    const fields: FormSchema['model']['fields'] = [
      { key: 'intro', type: 'static', label: 'Where do you live?' },
      { key: 'zip', type: 'text', label: 'Zip' },
    ]
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: { fields: [{ key: 'address', type: 'group', label: 'Address', fields }] },
        logic: { rules: [{ target: 'address', kind: 'check', check: 'exists', runsOn: 'both' }] },
      },
      checks: { exists: () => Promise.resolve('nowhere') },
      initialValue: { address: { zip: '0000' } },
    })
    await engine.settle()
    expect(engine.submit().errors).toEqual({ 'address.zip': ['nowhere'] })
    expect(engine.firstInvalid()).toBe('address.zip')
  })

  test('is said at a text from when the last question beside it is hidden, and no longer once it is back', async () => {
    // Sent there by the list of errors, somebody would have found nothing: the text kept what it had said while there was a question.
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: {
          fields: [
            { key: 'show', type: 'checkbox', label: 'Show' },
            {
              key: 'address',
              type: 'group',
              label: 'Address',
              fields: [
                { key: 'intro', type: 'static', label: 'Where do you live?' },
                { key: 'zip', type: 'text', label: 'Zip', clearOnHide: false },
              ],
            },
          ],
        },
        logic: {
          rules: [
            { target: 'address', kind: 'check', check: 'exists', runsOn: 'both' },
            { target: 'address.zip', kind: 'visible', cel: 'show == true' },
          ],
        },
      },
      capabilities: { now: () => 0, today: () => '2026-12-27', random: () => 0.5 },
      checks: { exists: () => Promise.resolve('nowhere') },
      initialValue: { show: true, address: { zip: '0000' } },
    })
    await engine.settle()
    const intro = (): readonly string[] => engine.getFieldSnapshot(['address', 'intro']).errors
    expect(intro()).toEqual([])
    engine.setValue(['show'], false)
    // Read before anything is sent: a check that is asked again tells them all.
    expect(intro()).toEqual(['nowhere'])
    expect(engine.validate().errors).toEqual({ 'address.intro': ['nowhere'] })
    engine.setValue(['show'], true)
    expect(intro()).toEqual([])
  })

  test('is asked about an answer that goes by the name of a row’s id, where it is none', async () => {
    // A table of choices may have a row of that name. Taken for the id the engine gives a row, its answer was nobody's, and stored unasked.
    for (const target of ['grid', 'about']) {
      const asked: unknown[] = []
      const grid = { key: 'grid', type: 'matrix' as const, label: 'Grid', rows: [{ value: '_id', label: 'Id' }], options: [{ value: 'a', label: 'A' }] }
      const engine = createFormEngine({
        schema: {
          ...schema,
          specVersion: '7',
          model: { fields: target === 'grid' ? [grid] : [{ key: 'about', type: 'group', label: 'About', fields: [grid] }] },
          logic: { rules: [{ target, kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] },
        },
        checks: { known: ({ value }) => void asked.push(value) },
        initialValue: target === 'grid' ? { grid: { _id: 'a' } } : { about: { grid: { _id: 'a' } } },
      })
      await engine.settle()
      expect(asked).toHaveLength(1)
    }
  })

  test('is asked in each row', async () => {
    const { engine, asked } = address({ initialValue: { people: [{ address: { zip: '8000' } }, { address: { zip: '0000' } }] } }, true)
    await engine.settle()
    expect(asked.map(([path]) => path)).toEqual(['people[0].address', 'people[1].address'])
    expect(engine.submit().errors).toEqual({ 'people[1].address.street': ['nowhere'], 'people[1].address.zip': ['nowhere'] })
  })
})

describe('what a check is asked with', () => {
  const total = (handed?: unknown) => {
    const seen: unknown[] = []
    const engine = createFormEngine({
      schema: {
        ...schema,
        specVersion: '7',
        model: {
          fields: [
            { key: 'price', type: 'number', label: 'Price' },
            { key: 'total', type: 'number', label: 'Total' },
            { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'voucher', type: 'text', label: 'Voucher' }] },
          ],
        },
        logic: {
          rules: [
            { target: 'total', kind: 'computed', cel: 'price * 2.0' },
            { target: 'items[].voucher', kind: 'check', check: 'covers', code: 'no', runsOn: 'both' },
            { target: 'price', kind: 'check', check: 'covers', code: 'no', runsOn: 'both' },
          ],
        },
      },
      capabilities: { now: () => 0, today: () => '2026-12-25', random: () => 0.5 },
      checks: {
        covers: ({ data }) => {
          seen.push((data as { total?: number }).total)
          return Promise.resolve(((data as { total?: number }).total ?? 0) > 100 ? 'too much' : undefined)
        },
      },
      ...(handed === undefined ? {} : { initialValue: handed }),
    })
    return { engine, seen }
  }

  // Asked while the answers were still being taken in, the check saw none that a rule works out. A row sent without its id is
  // written once more as the form opens, so whoever sends it could choose to have the check asked too early.
  test.each([
    ['with their ids', { price: 500, items: [{ _id: 'r1', voucher: 'V' }] }],
    ['without', { price: 500, items: [{ voucher: 'V' }] }],
  ])('is what the rules have made of the answers, for rows sent %s', async (_how, handed) => {
    const { engine, seen } = total(handed)
    await engine.settle()
    expect(seen).toEqual([1000, 1000])
    expect(engine.submit().ok).toBe(false)
  })

  test('and of one that is typed', async () => {
    const { engine, seen } = total()
    engine.setValue(['price'], 20)
    engine.setValue(['price'], 200)
    await engine.settle()
    expect(seen).toEqual([40, 400])
  })
})

describe('what is asked again', () => {
  test('is what has changed, and a row added beside the others leaves what is known of them', async () => {
    // Each row was asked about anew with every row that came, and until the answers were back a refused one was as good as any.
    const asked: string[] = []
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: { fields: [{ key: 'people', type: 'repeater', label: 'People', fields: [{ key: 'email', type: 'text', label: 'Email' }] }] },
        logic: { rules: [{ target: 'people[].email', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] },
      },
      checks: {
        known: ({ path }) => {
          asked.push(path)
          return Promise.resolve('unknown')
        },
      },
      initialValue: { people: [{ email: 'a' }, { email: 'b' }] },
    })
    await engine.settle()
    asked.length = 0

    engine.addRow(['people'])
    expect(asked).toEqual([])
    expect(engine.submit().ok).toBe(false)
  })

  test('is a row that stands where another stood, though its answer is the same', async () => {
    // Remembered by its place and its value, a refusal stayed where it was when the rows changed places: at the wrong one.
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: {
          fields: [
            {
              key: 'orders',
              type: 'repeater',
              label: 'Orders',
              fields: [
                { key: 'article', type: 'text', label: 'Article' },
                { key: 'voucher', type: 'text', label: 'Voucher' },
              ],
            },
          ],
        },
        logic: { rules: [{ target: 'orders[].voucher', kind: 'check', check: 'covers', code: 'no', runsOn: 'both' }] },
      },
      checks: {
        covers: ({ path, data }) => {
          const { orders } = data as { orders: Array<{ article: string }> }
          return Promise.resolve(orders[Number(/\d+/.exec(path)![0])]!.article === 'A' ? 'not for A' : undefined)
        },
      },
      initialValue: {
        orders: [
          { article: 'A', voucher: 'V' },
          { article: 'B', voucher: 'V' },
        ],
      },
    })
    await engine.settle()
    expect(Object.keys(engine.submit().errors)).toEqual(['orders[0].voucher'])

    engine.moveRow(['orders'], 0, 1)
    await engine.settle()
    expect(Object.keys(engine.submit().errors)).toEqual(['orders[1].voucher'])
    engine.removeRow(['orders'], 1)
    await engine.settle()
    expect(engine.submit().ok).toBe(true)
  })

  test('is not a list that a rule works out to the same again', async () => {
    // Each pass of the rules makes a new list, so every key in any other field asked about it again.
    const asked: unknown[] = []
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: {
          fields: [
            { key: 'note', type: 'text', label: 'Note' },
            { key: 'kinds', type: 'selectboxes', label: 'Kinds', options: [{ value: 'a', label: 'A' }] },
          ],
        },
        logic: {
          rules: [
            { target: 'kinds', kind: 'computed', cel: '["a"]' },
            { target: 'kinds', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' },
          ],
        },
      },
      capabilities: { now: () => 0, today: () => '2026-12-25', random: () => 0.5 },
      checks: {
        known: ({ value }) => {
          asked.push(value)
          return Promise.resolve('unknown')
        },
      },
      initialValue: {},
    })
    await engine.settle()
    for (const typed of ['x', 'xy', 'xyz']) engine.setValue(['note'], typed)
    expect(asked).toEqual([['a']])
    expect(engine.submit().ok).toBe(false)
  })

  test('is one that nobody could answer, whenever the form is refused for it', async () => {
    // "Try again in a moment", it says, and nothing asked again: whoever pressed Submit once more was refused for a directory that had
    // long been back, until they changed an answer that was right.
    let down = true
    let asked = 0
    const engine = createFormEngine({
      schema: { ...schema, logic: { rules: [{ target: 'email', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] } },
      checks: {
        known: () => {
          asked += 1
          return down ? Promise.reject(new Error('down')) : Promise.resolve(undefined)
        },
      },
      initialValue: { email: 'a@b.ch' },
    })
    await engine.settle()
    down = false
    expect(engine.submit()).toEqual({ ok: false, errors: { email: ['check_unavailable'] } })
    // Said until the new answer is there, or the list of errors would go as it takes the focus. And not asked twice at a time.
    expect(engine.getFieldSnapshot(['email']).errors).toEqual(['check_unavailable'])
    expect(engine.submit().ok).toBe(false)
    expect(asked).toBe(2)

    await engine.settle()
    expect(engine.getFieldSnapshot(['email']).errors).toEqual([])
    expect(engine.submit().ok).toBe(true)
    expect(asked).toBe(2)
  })

  test('is one that was refused, whenever the form is refused for it, since what was wrong may stand in another answer', async () => {
    // Whether a customer has this contract is a question about both. Mended at the other one, the refusal stayed at this one until
    // somebody typed there what stood there already.
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: {
          fields: [
            { key: 'customer', type: 'text', label: 'Customer' },
            { key: 'contract', type: 'text', label: 'Contract' },
          ],
        },
        logic: { rules: [{ target: 'contract', kind: 'check', check: 'belongs', code: 'no', runsOn: 'both' }] },
      },
      checks: { belongs: ({ value, data }) => Promise.resolve(value === (data as { customer: string }).customer ? undefined : 'not theirs') },
      initialValue: { customer: 'A', contract: 'B' },
    })
    await engine.settle()
    engine.setValue(['customer'], 'B')
    expect(engine.submit().ok).toBe(false)
    await engine.settle()
    expect(engine.submit().ok).toBe(true)
  })

  test('is not what a new form starts with, though the form is refused for something else', () => {
    let asked = 0
    const engine = createFormEngine({
      schema: {
        ...schema,
        specVersion: '7',
        model: {
          fields: [
            { key: 'email', type: 'text', label: 'Email', default: 'a@b.ch' },
            { key: 'name', type: 'text', label: 'Name', required: true },
          ],
        },
      },
      checks: { 'email-not-taken': () => void (asked += 1) },
    })
    expect(engine.submit().ok).toBe(false)
    expect(asked).toBe(0)
  })

  test('is told to those who listen once for all of the rows, and not once for each', () => {
    // Each telling has everybody who listens go through the form, so a list of a thousand took seconds for one more row.
    const rows = Array.from({ length: 50 }, (_, index) => ({ email: String(index) }))
    const engine = createFormEngine({
      schema: {
        ...schema,
        model: { fields: [{ key: 'people', type: 'repeater', label: 'People', fields: [{ key: 'email', type: 'text', label: 'Email' }] }] },
        logic: { rules: [{ target: 'people[].email', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] },
      },
      checks: { known: () => new Promise<undefined>(() => undefined) },
    })
    let told = 0
    engine.subscribe(() => (told += 1))
    engine.setValue(['people'], rows)
    expect(told).toBeLessThan(10)
  })
})

test('the errors to be seen are given anew once the form has been validated, though nothing else about it has changed', async () => {
  // Before that a check's word is not among them. The list was kept from then, and the summary told nobody of a refused form.
  const engine = createFormEngine({
    schema: { ...schema, logic: { rules: [{ target: 'email', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] } },
    checks: { known: () => Promise.resolve('unknown') },
    initialValue: { email: 'a@b.ch' },
  })
  await engine.settle()
  engine.touch(['email'])
  expect(engine.visibleErrors()).toEqual([])
  let told = 0
  engine.subscribe(() => (told += 1))

  engine.validate()
  expect(engine.visibleErrors()).toEqual([{ path: 'email', codes: ['unknown'] }])
  expect(told).toBe(1)
})

describe('being refused', () => {
  // A summary takes the focus, and it took it when a list of errors became one that is not empty. On the second page of a form that is
  // every field left with a mistake in it, and with a check each answer that comes while somebody types.
  test('is counted for whoever is to be told: a submit, a page that is not left, the server', () => {
    const engine = createFormEngine({
      schema: {
        ...schema,
        logic: { rules: [] },
        model: {
          fields: [
            { key: 'one', type: 'page', fields: [{ key: 'a', type: 'text', label: 'A' }] },
            { key: 'two', type: 'page', fields: [{ key: 'b', type: 'text', label: 'B', required: true, minLength: 3 }] },
          ],
        },
      },
    })
    let told = 0
    engine.subscribe(() => (told += 1))
    void engine.wizard()?.next()
    engine.setValue(['b'], 'x')
    engine.touch(['b'])
    expect(engine.visibleErrors()).toHaveLength(1)
    expect(engine.refusals()).toBe(0)

    engine.submit()
    expect(engine.refusals()).toBe(1)
    // Again, though nothing about the form is new: whoever pressed the button is still to be told, and hears of it.
    told = 0
    engine.submit()
    expect(engine.refusals()).toBe(2)
    expect(told).toBeGreaterThan(0)

    void engine.wizard()?.next()
    engine.applyServerErrors({ b: ['taken'] })
    expect(engine.refusals()).toBe(3)
    // A host that takes an error back refuses nothing.
    engine.applyServerErrors({ b: [] })
    expect(engine.refusals()).toBe(3)
    engine.setValue(['b'], 'xyz')
    expect(engine.submit().ok).toBe(true)
    expect(engine.refusals()).toBe(3)
  })
})

test('an answer nested as deep as a body can hold it is judged, and does not end the replay', async () => {
  // Looked through by a function that calls itself, 40 kB of brackets were a server error for anybody who sent them.
  let deep: unknown = ''
  for (let level = 0; level < 20_000; level += 1) deep = [deep]
  const engine = createFormEngine({
    schema: { ...schema, logic: { rules: [{ target: 'email', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] } },
    checks: { known: () => undefined },
    initialValue: { email: deep },
  })
  await engine.settle()
  expect(engine.submit().errors).toEqual({ email: ['type'] })
})
