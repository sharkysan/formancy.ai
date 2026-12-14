import { describe, expect, test, vi } from 'vitest'
import { createStop, declinedAnswer, ModelBusyError } from './answers.js'
import { authorForm } from './authoring.js'
import type { AskModel, AuthoringPrompt, AuthoringResult } from './authoring.js'
import { authoringBriefing, DECLINE_KEY } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import type { FormSchema } from '@formancy/spec'

/**
 * The loop, with a scripted model.
 *
 * No vendor, no network, no key — the model is a function, which is the whole
 * point of `AskModel` and is also what makes this testable at all. Each case
 * scripts what a model would plausibly return and asserts what the loop does
 * about it.
 *
 * What is being tested is not "does it call the model". It is that a document
 * which does not work never comes back as a success, and that the model is
 * told precisely enough to fix it on the next turn.
 */
const GOOD = {
  specVersion: '2',
  id: 'contact',
  title: 'Contact us',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email', format: 'email', required: true },
      { key: 'seats', type: 'number', label: 'Seats' },
    ],
  },
}

/** A model that answers with each of these in turn. */
const scripted = (...answers: string[]): AskModel => {
  let at = 0
  return vi.fn(() => Promise.resolve(answers[Math.min(at++, answers.length - 1)] ?? ''))
}

/** The prompts a scripted model was given, in the order it was given them. */
const promptsOf = (ask: AskModel): AuthoringPrompt[] => (ask as ReturnType<typeof vi.fn>).mock.calls.map((call) => call[0] as AuthoringPrompt)

/**
 * Lets whatever has settled run its callbacks. Microtasks rather than a timer: this
 * package has no DOM or Node types, so `setTimeout` does not exist for it.
 */
const ticks = async (count = 20): Promise<void> => {
  for (let tick = 0; tick < count; tick += 1) await Promise.resolve()
}

/**
 * What a run came to, or that it was still going once a stop had every chance to end it.
 *
 * A run that ignores its stop never settles, and a case awaiting it would fail on
 * the test timeout five seconds later with nothing to say. Raced instead, so it
 * fails at once and says what it saw.
 */
const settledSoon = (run: Promise<AuthoringResult>): Promise<AuthoringResult | 'still running'> =>
  Promise.race([run, ticks().then(() => 'still running' as const)])

describe('a good answer', () => {
  test('comes back as the document, on the first attempt', async () => {
    const result = await authorForm(scripted(JSON.stringify(GOOD)), 'a contact form')

    expect(result).toMatchObject({ ok: true, attempts: 1 })
  })

  test('is accepted inside a code fence, because models add one', async () => {
    // Told firmly not to, they still do it. Spending a turn on formatting
    // rather than on the form helps nobody.
    const result = await authorForm(scripted('Here you go:\n```json\n' + JSON.stringify(GOOD) + '\n```'), 'a contact form')

    expect(result.ok).toBe(true)
  })

  test('and with a sentence in front of it', async () => {
    const result = await authorForm(scripted('Sure! ' + JSON.stringify(GOOD)), 'a contact form')

    expect(result.ok).toBe(true)
  })

  test('but prose alone is not a document', async () => {
    // A bare string is valid JSON. Accepting one would report it as an
    // invalid document rather than as an answer that was not one.
    const result = await authorForm(scripted('"I could not do that"'), 'a contact form')

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.problems[0]?.kind).toBe('not-json')
  })
})

describe('an answer that does not work', () => {
  test('is sent back with the validator’s own words, and the retry is accepted', async () => {
    const ask = scripted(JSON.stringify({ specVersion: '2', id: 'x' }), JSON.stringify(GOOD))

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({ ok: true, attempts: 2 })
    // The second prompt has to carry the reason, or the model is guessing.
    const second = (ask as ReturnType<typeof vi.fn>).mock.calls[1]?.[0] as { user: string }
    expect(second.user).toContain('rejected')
  })

  test('an expression that compiles and never runs is caught too', async () => {
    // The failure the whole loop exists for. `seats * 4` is double times int:
    // it type-checks as far as the schema is concerned and then evaluates to
    // nothing, so the form would publish cleanly and quietly do nothing.
    const broken = {
      ...GOOD,
      model: { fields: [...GOOD.model.fields, { key: 'total', type: 'number', label: 'Total' }] },
      logic: { rules: [{ target: 'total', kind: 'computed', cel: 'seats * 4' }] },
    }
    const fixed = {
      ...broken,
      logic: { rules: [{ target: 'total', kind: 'computed', cel: 'seats * 4.0' }] },
    }
    const ask = scripted(JSON.stringify(broken), JSON.stringify(fixed))

    const result = await authorForm(ask, 'total is four times the seats')

    expect(result).toMatchObject({ ok: true, attempts: 2 })
    const second = (ask as ReturnType<typeof vi.fn>).mock.calls[1]?.[0] as { user: string }
    // Told what to write, not just that it was wrong.
    expect(second.user).toContain('4.0')
  })

  test('a comparison across widths is sent back with the way to fix it', async () => {
    // Valid, type-checks and engine-opens, and then orders its answers wrongly as text; the
    // loop exists to catch what publish would refuse (0238), and the model needs the remedy.
    const wide = {
      ...GOOD,
      specVersion: '6',
      model: {
        fields: [...GOOD.model.fields, { key: 'opens', type: 'time', label: 'Opens', precision: 3 }, { key: 'note', type: 'text', label: 'Note' }],
      },
    }
    const broken = { ...wide, logic: { rules: [{ target: 'note', kind: 'visible', cel: 'opens > "09:00"' }] } }
    const fixed = { ...wide, logic: { rules: [{ target: 'note', kind: 'visible', cel: 'opens > "09:00:00.000"' }] } }
    const ask = scripted(JSON.stringify(broken), JSON.stringify(fixed))

    const result = await authorForm(ask, 'show the note after opening')

    expect(result).toMatchObject({ ok: true, attempts: 2 })
    const second = (ask as ReturnType<typeof vi.fn>).mock.calls[1]?.[0] as { user: string }
    expect(second.user).toContain('09:30:00.000')
    // Told to wrap a time in `timestamp()`, the model wrote a rule that errors on every answer,
    // and a `visible` rule that errors fails open: the note always showed.
    expect(second.user).not.toContain('timestamp(')
  })

  // Publish refuses a version 6 document calling what version 7 added (0255); a model told only
  // that its document was fine would hand back one the server refuses. Told the version, it
  // writes the version.
  test('a call its declared version does not have is sent back as the version it needs', async () => {
    const totals = { ...GOOD, specVersion: '6', model: { fields: [...GOOD.model.fields, { key: 'total', type: 'number', label: 'Total' }] } }
    const rounded = { target: 'total', kind: 'computed', cel: 'roundSignificant(dec(seats), 3)' }
    const ask = scripted(
      JSON.stringify({ ...totals, logic: { rules: [rounded] } }),
      JSON.stringify({ ...totals, specVersion: '7', logic: { rules: [rounded] } }),
    )

    const result = await authorForm(ask, 'the total is the seats to three digits')

    expect(result).toMatchObject({ ok: true, attempts: 2 })
    const second = (ask as ReturnType<typeof vi.fn>).mock.calls[1]?.[0] as { user: string }
    expect(second.user).toContain('/logic/rules/0/cel: A call to roundSignificant(decimal, int) needs specVersion "7"')
  })

  test('a document the engine would not open is sent back in the engine’s words', async () => {
    // Used to pass this loop: valid against the schema, and the expression
    // check skips what the engine refuses. So a form with one misspelled field
    // name landed in the editor, and the preview could not open it.
    const misspelled = {
      ...GOOD,
      model: { fields: [...GOOD.model.fields, { key: 'notes', type: 'text', label: 'Notes' }] },
      logic: { rules: [{ target: 'notes', kind: 'visible', cel: "emial != ''" }] },
    }
    const fixed = {
      ...misspelled,
      logic: { rules: [{ target: 'notes', kind: 'visible', cel: "email != ''" }] },
    }
    const ask = scripted(JSON.stringify(misspelled), JSON.stringify(fixed))

    const result = await authorForm(ask, 'notes once they have given an email')

    expect(result).toMatchObject({ ok: true, attempts: 2 })
    const second = (ask as ReturnType<typeof vi.fn>).mock.calls[1]?.[0] as { user: string }
    expect(second.user).toContain('emial')
  })

  test('a document that asks who is viewing is not sent back', async () => {
    // The engine's check was built with no roles at all, so a sound document calling hasRole was
    // sent back as one the engine would not open, every attempt, until the loop gave up on it. The
    // check answers for nobody in particular now, who holds no role (0261).
    const reviewed = { ...GOOD, specVersion: '7', logic: { rules: [{ target: 'seats', kind: 'disabled', cel: '!hasRole("reviewer")' }] } }

    const result = await authorForm(scripted(JSON.stringify(reviewed)), 'only a reviewer changes the seats', { attempts: 1 })

    expect(result).toMatchObject({ ok: true, attempts: 1 })
  })

  test('and one that never opens is never returned as a success', async () => {
    const callback = {
      ...GOOD,
      model: {
        fields: [...GOOD.model.fields, { key: 'callback', type: 'checkbox', label: 'Call me back' }, { key: 'phone', type: 'text', label: 'Phone' }],
      },
      logic: { rules: [{ target: 'phone', kind: 'visible', cel: 'callback' }] },
    }

    const result = await authorForm(scripted(JSON.stringify(callback)), 'a phone number on request', {
      attempts: 1,
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.problems[0]).toMatchObject({ kind: 'logic' })
      // What to write, so the next attempt can be the right one.
      expect(result.problems[0]?.detail).toContain('callback == true')
    }
  })

  test('two suggestions reading each other are a pair, handed back rather than refused as a loop (0250)', async () => {
    // The engine is the builders' only cycle check, asked through `engineRefusal`. While it refused
    // the pair, a model asked for litres and cubic metres that fill each other was told its form
    // loops, and the run gave up on the one loop a form may have.
    const converted = {
      ...GOOD,
      specVersion: '7',
      model: {
        fields: [...GOOD.model.fields, { key: 'litres', type: 'number', label: 'Litres' }, { key: 'cubic', type: 'number', label: 'Cubic metres' }],
      },
      logic: {
        rules: [
          { target: 'cubic', kind: 'suggest', cel: 'litres / 1000.0' },
          { target: 'litres', kind: 'suggest', cel: 'cubic * 1000.0' },
        ],
      },
    }

    expect(await authorForm(scripted(JSON.stringify(converted)), 'litres and cubic metres', { attempts: 1 })).toMatchObject({ ok: true, attempts: 1 })
  })

  test('only the most recent complaint is repeated', async () => {
    const ask = scripted('not json', JSON.stringify({ specVersion: '2' }), JSON.stringify(GOOD))

    await authorForm(ask, 'a contact form')

    const third = (ask as ReturnType<typeof vi.fn>).mock.calls[2]?.[0] as { user: string }
    // Three rounds of accumulated complaints and a model starts fixing the
    // first one again.
    expect(third.user).not.toContain('That was not JSON')
  })

  test('gives up rather than circling, and says what it last saw', async () => {
    const ask = scripted('nonsense')

    const result = await authorForm(ask, 'a contact form', { attempts: 2 })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.attempts).toBe(2)
      expect(result.problems).toHaveLength(2)
      // So a person can see what the model actually said, rather than being
      // told only that it failed.
      expect(result.lastAnswer).toBe('nonsense')
    }
    expect(ask).toHaveBeenCalledTimes(2)
  })

  test('a document that never works is never returned as a success', async () => {
    const ask = scripted(JSON.stringify({ specVersion: '2', id: 'x' }))

    const result = await authorForm(ask, 'a contact form', { attempts: 2 })

    // The property that matters. Everything else here is about how helpfully
    // it fails.
    expect(result.ok).toBe(false)
  })
})

describe('editing a form that already exists', () => {
  test('the current document goes in the prompt, canonicalised', async () => {
    const ask = scripted(JSON.stringify(GOOD))

    await authorForm(ask, 'add a phone number', { current: GOOD as unknown as FormSchema })

    const prompt = (ask as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { user: string }
    expect(prompt.user).toContain('Here is the current document')
    expect(prompt.user).toContain('"contact"')
    // Canonical, so key order that means nothing does not distract the model
    // and two identical documents look identical to it.
    expect(prompt.user).toContain('"specVersion"')
  })

  test('without one, it is asked to write rather than to change', async () => {
    const ask = scripted(JSON.stringify(GOOD))

    await authorForm(ask, 'a contact form')

    const prompt = (ask as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { user: string }
    expect(prompt.user).not.toContain('current document')
  })
})

describe('the briefing', () => {
  test('tells the model the rules before it writes anything', async () => {
    const ask = scripted(JSON.stringify(GOOD))

    await authorForm(ask, 'a contact form')

    const prompt = (ask as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { system: string }
    // Each of these is something a model gets wrong unprompted, and each has
    // cost time in this repository.
    expect(prompt.system).toContain('selectboxes')
    expect(prompt.system).toContain('4.0 rather than 4')
    expect(prompt.system).toContain('format "email"')
  })
})

describe('a host that cannot ask its model', () => {
  test('is not a document that failed: the run ends unreachable, with the host’s reason', async () => {
    /*
     * The network down, a key refused. authorForm used to reject, and both panes
     * caught it and built a failure by hand with `attempts: 0` — which the status
     * worded as "0 attempts, and the document still did not work", sending a
     * person to reword an instruction when nothing had been asked at all.
     */
    const ask: AskModel = () => Promise.reject(new Error('fetch failed'))

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({
      ok: false,
      ended: 'unreachable',
      reason: 'fetch failed',
      attempts: 1,
      problems: [],
      lastAnswer: '',
    })
  })

  test('a model answering another request ends the run busy, after one turn, with no reason of its own', async () => {
    /*
     * Not a model that could not be reached: nothing was asked, and nothing is wrong with
     * it. Ended as unreachable, the pane said so — with whatever sentence the host's error
     * carried, in whatever language it was written. Busy is worded by the pane, from the
     * catalogue. Read by name as well as by class, as an error from another realm fails
     * `instanceof`.
     */
    for (const thrown of [new ModelBusyError(), { name: 'ModelBusyError', message: 'occupé' }]) {
      const result = await authorForm(() => Promise.reject(thrown), 'a contact form')

      expect(result).toMatchObject({ ok: false, ended: 'busy', attempts: 1, problems: [], lastAnswer: '' })
      expect(result).not.toHaveProperty('reason')
    }
  })

  test('after an answer that failed its check, keeps what that answer was told', async () => {
    // The second turn is the one that could not be made. What was wrong with the
    // first is still what the person needs in order to reword the instruction.
    let turns = 0
    const ask: AskModel = () => (turns++ === 0 ? Promise.resolve('nonsense') : Promise.reject(new Error('401: key refused')))

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({
      ok: false,
      ended: 'unreachable',
      reason: '401: key refused',
      attempts: 2,
      lastAnswer: 'nonsense',
    })
    if (!result.ok) expect(result.problems.map((problem) => problem.kind)).toEqual(['not-json'])
  })

  test('and one that throws rather than rejecting is the same', async () => {
    // A host's function that fails before it returns a promise — a missing
    // configuration read synchronously — would otherwise escape the run as a throw.
    const ask: AskModel = () => {
      throw new Error('no endpoint configured')
    }

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({ ok: false, ended: 'unreachable', reason: 'no endpoint configured' })
  })

  test('an error with no message is named by what it is, so the sentence does not end on nothing', async () => {
    // "The model could not be reached: " and then nothing reads as a sentence cut off.
    const ask: AskModel = () => Promise.reject(new TypeError(''))

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({ ok: false, ended: 'unreachable', reason: 'TypeError' })
  })

  test('and one rejected with something other than an Error is said as text', async () => {
    // A host's own wrapper rejecting with a status string is still the host's
    // reason, and reading `.message` off it would have shown `undefined`.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a rejection that is not an Error is the case under test
    const ask: AskModel = () => Promise.reject('offline')

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({ ok: false, ended: 'unreachable', reason: 'offline' })
  })

  test('one with nothing to say ends the run with no reason, not "undefined" or an empty one', async () => {
    /*
     * `String()` of whatever was thrown put "undefined" or "[object Object]" after
     * the colon — an XHR wrapper's `onerror = reject` hands over an event, not an
     * error — and an empty string ended the sentence on nothing. A value with no
     * prototype could not be made text at all: `String()` threw inside the handler
     * meant to end the run, and the run never ended.
     */
    const nothingToSay: unknown[] = [
      undefined,
      null,
      '',
      '  ',
      { type: 'error' },
      // Shaped like an error, with nothing in it and no name to fall back on.
      { message: '' },
      Object.create(null),
    ]

    for (const thrown of nothingToSay) {
      const result = await settledSoon(authorForm(() => Promise.reject(thrown), 'a form'))

      expect(result).toMatchObject({ ok: false, ended: 'unreachable' })
      expect(result).not.toHaveProperty('reason')
    }
  })

  test('a run that used every attempt says it gave up, and names no reason', async () => {
    // So the three endings are told apart by what they are, not by a count of
    // attempts that happened to be zero.
    const result = await authorForm(scripted('nonsense'), 'a contact form', { attempts: 2 })

    expect(result).toMatchObject({ ok: false, ended: 'gave-up', attempts: 2 })
    expect(result).not.toHaveProperty('reason')
  })
})

describe('a model that declines', () => {
  const WHY = 'A form cannot send email. Notifications are set up on the server, not in the document.'

  test('ends the run after one turn, with its reason', async () => {
    /*
     * Asked for something the format cannot express — "email me every submission" —
     * a model had no answer but a document. It wrote one, failed the checks, and was
     * asked again until the attempts ran out: as many calls as the limit, and through
     * a relay somebody pastes by hand, two pastes for each of them, for an answer the
     * first one already had.
     */
    const ask = scripted(JSON.stringify({ [DECLINE_KEY]: WHY }))

    const result = await authorForm(ask, 'email me every submission')

    expect(result).toMatchObject({
      ok: false,
      ended: 'declined',
      reason: WHY,
      attempts: 1,
      problems: [],
    })
    expect(ask).toHaveBeenCalledTimes(1)
  })

  test('a model that answers with the briefing’s own example has declined', async () => {
    // The briefing shows the shape and the reader reads it, in two packages. If they
    // ever spell it differently, a model doing exactly as it was told is asked again.
    const ask = vi.fn<AskModel>(({ system }) => {
      const example = [...system.matchAll(/\{[^{}]*\}/g)].map(([candidate]) => candidate).find((candidate) => candidate.includes(JSON.stringify(DECLINE_KEY)))
      return Promise.resolve(example ?? 'the briefing shows no decline')
    })

    const result = await authorForm(ask, 'email me every submission')

    expect(result).toMatchObject({ ok: false, ended: 'declined' })
    expect(ask).toHaveBeenCalledTimes(1)
  })

  test('in a code fence after a sentence, as models write anything', async () => {
    // Read as an answer is read: a decline wrapped in prose is still one, and
    // refusing it would spend a turn on formatting.
    const fenced = 'I am sorry.\n```json\n' + JSON.stringify({ [DECLINE_KEY]: WHY }) + '\n```'

    const result = await authorForm(scripted(fenced), 'email me every submission')

    expect(result).toMatchObject({ ok: false, ended: 'declined', reason: WHY })
  })

  test('after an answer that failed, keeps what that answer was told', async () => {
    // The decline is not a problem with an answer; the earlier one still is.
    const ask = scripted('nonsense', JSON.stringify({ [DECLINE_KEY]: WHY }))

    const result = await authorForm(ask, 'email me every submission')

    expect(result).toMatchObject({ ok: false, ended: 'declined', reason: WHY, attempts: 2 })
    if (!result.ok) expect(result.problems.map((problem) => problem.kind)).toEqual(['not-json'])
    expect(ask).toHaveBeenCalledTimes(2)
  })

  test('a valid document titled "declined" is still a document', async () => {
    // A form about declined applications is a form. Recognising a decline by the
    // word anywhere in the answer would throw it away and say the model refused.
    const titled = { ...GOOD, id: DECLINE_KEY, title: DECLINE_KEY }

    const result = await authorForm(scripted(JSON.stringify(titled)), 'a form for declined claims')

    expect(result).toMatchObject({ ok: true, attempts: 1 })
  })

  test('an object with the key and anything else is not a decline', async () => {
    /*
     * A document with a `declined` note beside it is a model that wrote the form AND
     * hedged. Ending the run on it would throw away a document, so it is checked as
     * one, and the closed schema refuses the extra key like any other.
     */
    for (const answer of [
      { ...GOOD, [DECLINE_KEY]: WHY },
      { [DECLINE_KEY]: WHY, because: 'email' },
    ]) {
      const result = await authorForm(scripted(JSON.stringify(answer)), 'a contact form', {
        attempts: 1,
      })

      expect(result).toMatchObject({ ok: false, ended: 'gave-up' })
      if (!result.ok) expect(result.problems[0]?.kind).toBe('invalid-document')
    }
  })

  test('nor is one with no reason to show', async () => {
    // "The model declined" and then nothing gives the person nothing to act on. Asked
    // again, the model can say why — or write the form after all.
    for (const reason of ['', '   ', true]) {
      const result = await authorForm(scripted(JSON.stringify({ [DECLINE_KEY]: reason })), 'a contact form', { attempts: 1 })

      expect(result).toMatchObject({ ok: false, ended: 'gave-up' })
    }
  })

  test('one with no reason is asked for the reason, not told to write a document', async () => {
    /*
     * A decline with nothing in it was checked as a form, so the model was told that
     * `declined` is a misspelt key to remove and that four required properties are
     * missing: told to stop declining and write a document. For a request the format
     * cannot express, that is the document doing part of it which the briefing asks
     * it not to write. Asked for the reason instead, it gives one and the run ends.
     */
    const example = [...authoringBriefing().matchAll(/\{[^{}]*\}/g)]
      .map(([candidate]) => candidate)
      .find((candidate) => candidate.includes(JSON.stringify(DECLINE_KEY)))
    expect(example).toBeDefined()

    for (const blank of ['', '   ', true]) {
      const answer = { [DECLINE_KEY]: blank }
      const ask = scripted(JSON.stringify(answer), JSON.stringify({ [DECLINE_KEY]: WHY }))

      const result = await authorForm(ask, 'email me every submission')

      expect(result).toMatchObject({ ok: false, ended: 'declined', reason: WHY, attempts: 2 })
      if (!result.ok) expect(result.problems.map((problem) => problem.kind)).toEqual(['unexplained-decline'])
      const followUp = promptsOf(ask)[1]?.followUp ?? ''
      // Nothing the schema says about the answer as a form. Taken from the validator
      // rather than written out here, so a reworded message cannot pass this by moving.
      const asAForm = validateSchema(answer)
      expect(asAForm.valid).toBe(false)
      if (!asAForm.valid) for (const error of asAForm.errors) expect(followUp).not.toContain(error.message)
      // The shape again, exactly as the briefing shows it, for the model to fill in.
      expect(followUp).toContain(example)
    }
  })

  test('a host can end the run the same way when its model service refuses', async () => {
    // A service that refuses a request itself answers with no text at all. Mapped
    // onto a decline, the run ends at once with the host's sentence, rather than as
    // three answers that were not JSON.
    const ask = vi.fn<AskModel>(() => Promise.resolve(declinedAnswer('The model service refused this request.')))

    const result = await authorForm(ask, 'a contact form')

    expect(result).toMatchObject({
      ok: false,
      ended: 'declined',
      reason: 'The model service refused this request.',
    })
    expect(ask).toHaveBeenCalledTimes(1)
  })

  test('and is told at once when it gives no reason', () => {
    // Written out, an empty reason is not a decline, so the run would read it as a
    // document that failed and ask again — the waste a decline exists to end.
    expect(() => declinedAnswer('')).toThrow(/reason/)
    expect(() => declinedAnswer('  ')).toThrow(/reason/)
  })
})

describe('stopping a run', () => {
  test('ends it at once as stopped, tells the host once, and discards an answer that arrives later', async () => {
    /*
     * Nothing could stop a run: a slow model held the pane busy for as long as it
     * liked. And an answer arriving after the person had walked away would land as
     * a proposal for an instruction they had abandoned.
     */
    const cancelled = vi.fn()
    let answer: (text: string) => void = () => undefined
    const ask = vi.fn<AskModel>(
      (_prompt, turn) =>
        new Promise<string>((resolve) => {
          answer = resolve
          turn.onCancel(cancelled)
        }),
    )
    const stop = createStop()

    const run = authorForm(ask, 'a contact form', { stop })
    stop.stop()
    stop.stop()

    const result = await settledSoon(run)
    expect(result).toMatchObject({ ok: false, ended: 'stopped', attempts: 1, problems: [] })
    expect(result).not.toHaveProperty('reason')
    expect(cancelled).toHaveBeenCalledTimes(1)

    // A working document, late. Read, it would be a proposal nobody asked for.
    answer(JSON.stringify(GOOD))
    await ticks()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(await run).toMatchObject({ ok: false, ended: 'stopped', lastAnswer: '' })
  })

  test('a host that ignores the stop is still stopped at once', async () => {
    /*
     * An `AskModel` written with one parameter — every one written before the
     * second existed — never hears about the stop. The run must not wait for it:
     * the stop is the person's, and the host's request is the host's to abandon.
     * Typed, so `pnpm typecheck` fails if a one-parameter model stops compiling.
     */
    const oneParameter: AskModel = ({ user }) => new Promise<string>(() => void user)
    const stop = createStop()

    const run = authorForm(oneParameter, 'a contact form', { stop })
    stop.stop()

    expect(await settledSoon(run)).toMatchObject({ ok: false, ended: 'stopped' })
  })

  test('a host that asks to be told only after the stop is told at once', async () => {
    // A host that registers after an await of its own would otherwise never hear,
    // and its request would run on for an answer nobody reads.
    const cancelled = vi.fn()
    const ask: AskModel = async (_prompt, turn) => {
      await ticks(2)
      turn.onCancel(cancelled)
      return new Promise<string>(() => undefined)
    }
    const stop = createStop()

    const run = authorForm(ask, 'a contact form', { stop })
    stop.stop()
    await settledSoon(run)
    await ticks()

    expect(cancelled).toHaveBeenCalledTimes(1)
  })

  test('a stop in the second turn counts both, tells only that turn, and keeps the first’s problem', async () => {
    /*
     * 0157 says a stopped run counts the turn it abandoned, and only one-turn runs
     * were stopped here. The first turn answered, so its host must not be told: a
     * listener left over from it would abort a request that had already finished.
     */
    const told = [vi.fn(), vi.fn()]
    let turns = 0
    const ask = vi.fn<AskModel>((_prompt, turn) => {
      const at = turns++
      turn.onCancel(told[at] ?? (() => undefined))
      return at === 0 ? Promise.resolve('nonsense') : new Promise<string>(() => undefined)
    })
    const stop = createStop()

    const run = authorForm(ask, 'a contact form', { stop })
    await ticks()
    expect(ask).toHaveBeenCalledTimes(2)
    stop.stop()

    const result = await settledSoon(run)
    expect(result).toMatchObject({ ok: false, ended: 'stopped', attempts: 2, lastAnswer: 'nonsense' })
    if (result !== 'still running' && !result.ok) {
      expect(result.problems.map((problem) => problem.kind)).toEqual(['not-json'])
    }
    expect(told[0]).not.toHaveBeenCalled()
    expect(told[1]).toHaveBeenCalledTimes(1)
  })

  test('a stop before the run asks nothing', async () => {
    const ask = scripted(JSON.stringify(GOOD))
    const stop = createStop()
    stop.stop()

    const result = await authorForm(ask, 'a contact form', { stop })

    expect(result).toMatchObject({ ok: false, ended: 'stopped', attempts: 0 })
    expect(ask).not.toHaveBeenCalled()
  })

  test('a stop after the run has ended tells the host nothing', async () => {
    // The turn answered; cancelling it then would abort a request that finished,
    // and a listener left on the stop is one per turn for as long as it lives.
    const cancelled = vi.fn()
    const ask: AskModel = (_prompt, turn) => {
      turn.onCancel(cancelled)
      return Promise.resolve(JSON.stringify(GOOD))
    }
    const stop = createStop()

    const result = await authorForm(ask, 'a contact form', { stop })
    stop.stop()

    expect(result.ok).toBe(true)
    expect(cancelled).not.toHaveBeenCalled()
  })
})

describe('what the model receives on each turn', () => {
  test('which attempt this is, of how many, and from the second the complaint alone', async () => {
    /*
     * The prompt was the same shape on every turn, so a host keeping a
     * conversation with its model could not tell a correction from a fresh
     * request, and sent the instruction and the whole document again each time.
     */
    const ask = scripted('not json', JSON.stringify({ specVersion: '2', id: 'x' }), JSON.stringify(GOOD))

    await authorForm(ask, 'a contact form')

    const prompts = promptsOf(ask)
    expect(prompts.map((prompt) => [prompt.attempt, prompt.limit])).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ])
    expect(prompts[0]).not.toHaveProperty('followUp')
    expect(prompts[1]?.followUp).toContain('That was not JSON')
    // The complaint alone: the instruction is already in the conversation.
    expect(prompts[1]?.followUp).not.toContain('a contact form')
    expect(prompts[2]?.followUp).not.toContain('That was not JSON')
  })

  test('and the stateless prompt still carries the instruction and only the latest complaint', async () => {
    // A host that sends only `user` each turn is unchanged by follow-ups (0056).
    const ask = scripted('not json', JSON.stringify({ specVersion: '2', id: 'x' }), JSON.stringify(GOOD))

    await authorForm(ask, 'a contact form')

    const [, second, third] = promptsOf(ask)
    expect(second?.user).toContain('a contact form')
    expect(second?.user).toContain(second?.followUp ?? 'a follow-up')
    expect(third?.user).toContain(third?.followUp ?? 'a follow-up')
    expect(third?.user).not.toContain('That was not JSON')
  })
})

describe('the shape a host writes against', () => {
  test('a caller of an AskModel hands on the turn, and a prompt built by hand has its attempt and limit', () => {
    /*
     * The half of the new shape that breaks a consumer, which the CHANGELOG says.
     * A wrapper — logging, a cache — that called its model with the prompt alone
     * would otherwise compile and drop the stop, so the request it wraps could
     * never be abandoned. Both are compile errors: `pnpm typecheck` fails here if
     * either becomes optional and that sentence stops being true.
     */
    const inner: AskModel = () => Promise.resolve('')
    // @ts-expect-error -- the turn is not optional for a caller
    const dropsTheTurn: AskModel = (prompt) => inner(prompt)
    // @ts-expect-error -- nor are `attempt` and `limit` for a prompt built by hand
    const handBuilt: AuthoringPrompt = { system: '', user: '' }

    expect([dropsTheTurn, handBuilt]).toHaveLength(2)
  })
})
