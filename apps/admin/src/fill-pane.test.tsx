import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { FORM_WORDS, FORM_WORDS_DE } from '@formancy/core/words'
import type { FormSchema } from '@formancy/spec'
import { FillPane } from './fill-pane.js'
import { setToken } from './api.js'

/**
 * The host that saves and resumes a draft.
 *
 * Every piece of this existed and nothing put them together: three public
 * routes, a token that addresses a draft, and a notice both renderers ship for a
 * resume that lost answers. The roadmap said so in as many words — "the debounce,
 * the stored token and the read-only path are described and not demonstrated" —
 * and a feature that is documented and not demonstrated is the failure mode this
 * repository has already shipped once.
 *
 * So this is the demonstration, and these are the three things
 * [Drafts](../../docs/src/content/docs/concepts/drafts.md) says a host has to get
 * right. Each test is one of them.
 */
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.localStorage.clear()
})

const schema: FormSchema = {
  specVersion: '2',
  id: 'contact',
  title: 'Contact us',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email', format: 'email' },
      { key: 'message', type: 'textarea', label: 'Message' },
    ],
  },
}

interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: unknown
}

let calls: Call[] = []
/**
 * Replies keyed by `METHOD path`, so a test states only what it cares about. `held` keeps a
 * reply back until the test lets it go, for a request that is still under way when something
 * else happens.
 */
let replies: Record<string, { status?: number; body: unknown; held?: Promise<void>; unreachable?: true }> = {}

beforeEach(() => {
  calls = []
  replies = {
    'GET /api/f/contact': { body: { version: 3, schemaHash: 'abc', schema, submissionToken: 'st-form' } },
    'POST /api/f/contact/drafts': { body: { draftId: 'd1', token: 't1', submissionToken: 'st-d1' } },
    'PUT /api/f/contact/drafts/d1': { body: { ok: true } },
    'POST /api/f/contact/submissions': { status: 201, body: { id: 'st', data: {} } },
  }
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const url = String(input)
    calls.push({
      url,
      method,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body === undefined ? undefined : JSON.parse(init.body as string),
    })
    const reply = replies[`${method} ${url}`]
    if (reply === undefined) return new Response('{}', { status: 404 })
    if (reply.held !== undefined) await reply.held
    if (reply.unreachable) throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json' },
    })
  })
})

const saves = (): Call[] => calls.filter((c) => c.method === 'PUT')
const starts = (): Call[] => calls.filter((c) => c.method === 'POST' && c.url.endsWith('/drafts'))

describe('filling in a published form', () => {
  test('renders the published form, not the one being edited', async () => {
    render(<FillPane path="contact" quietMs={60} />)

    // The schema comes from `GET /f/:path`, which answers with the CURRENT
    // published version — the point of the pane is to see what a respondent
    // sees, and an unpublished draft of the schema is not that.
    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(calls[0]?.url).toBe('/api/f/contact')
  })

  test('draws the form in its own language, its button included', async () => {
    // The pane named the button "Submit" whatever the form was written in, so a German form
    // was German but for the one word a respondent presses. The pane is the admin's, in
    // English; the form in it is what a respondent sees (0171).
    const german: FormSchema = {
      ...schema,
      model: { fields: [{ key: 'email', type: 'text', label: { $t: 'email' } }] },
      i18n: { defaultLocale: 'de', messages: { de: { email: 'E-Mail' } } },
    }
    replies['GET /api/f/contact'] = { body: { version: 3, schemaHash: 'abc', schema: german } }

    render(<FillPane path="contact" quietMs={60} />)

    expect(await screen.findByLabelText('E-Mail')).toBeTruthy()
    expect(screen.getByRole('button', { name: FORM_WORDS_DE['form.submit'] })).toBeTruthy()
    expect(screen.queryByRole('button', { name: FORM_WORDS['form.submit'] })).toBeNull()
  })

  test('coalesces a burst of typing into a save, rather than one per keystroke', () => {
    /*
     * The claim is "fewer saves than keystrokes", and it is written that way on
     * purpose. It was "exactly one save, and none before the interval" over a
     * fake clock, which passed here and failed on CI: the save is two awaited
     * fetches deep, so whether it has happened when the assertion runs depends on
     * how a runner schedules microtasks. A timing test whose answer depends on
     * whose machine it is tells you nothing about the code.
     *
     * So: a real clock, a short interval, and the invariant that survives a
     * stalled runner. One save per keystroke is what the documentation says not
     * to do — a database write per key, and the rate limiter answering 429 while
     * somebody is typing hardest.
     */
    const typed = 'a@b.ch'
    return (async () => {
      const user = userEvent.setup()
      render(<FillPane path="contact" quietMs={60} />)

      await user.type(await screen.findByLabelText('Email'), typed)

      await waitFor(() => {
        expect(saves().length).toBeGreaterThan(0)
      })
      // Long enough that any per-keystroke save would have landed by now.
      await new Promise((resolve) => setTimeout(resolve, 250))

      expect(saves().length).toBeLessThan(typed.length)
      expect(saves().at(-1)?.body).toMatchObject({ email: typed })
    })()
  })

  test('a change made the moment the form is drawn is saved like any other', async () => {
    // Whatever fills a field as soon as it appears — a password manager, an extension, a script —
    // gets there before React runs an effect, which it does a task after the commit that drew the
    // form. The pane began listening in such an effect, so a change made in between scheduled no
    // save, and no draft was started until something changed again. CI met it now and then in two
    // of the cases below that fire a change straight after finding the field. Here the change is
    // made in the microtask after the field is drawn, before any later task can run.
    const observer = new MutationObserver(() => {
      const email = screen.queryByLabelText('Email')
      if (email === null) return
      observer.disconnect()
      // As a filler does it, outside React's act(): the value set past React's own tracking of
      // it, and the input event sent.
      Reflect.set(HTMLInputElement.prototype, 'value', 'a@b.ch', email)
      email.dispatchEvent(new Event('input', { bubbles: true }))
    })
    observer.observe(document.body, { childList: true, subtree: true })
    onTestFinished(() => {
      observer.disconnect()
    })

    render(<FillPane path="contact" quietMs={60} />)

    await waitFor(() => {
      expect(saves()).toHaveLength(1)
    })
    expect(saves()[0]?.body).toMatchObject({ email: 'a@b.ch' })
  })

  test('starts the draft once however many times it saves, and keeps the token out of the URL', async () => {
    // Counting saves was the wrong assertion twice: two fields typed back to
    // back coalesce into ONE save, which is the debounce working. What this is
    // really about is that the id and token are minted once and kept — true
    // whatever the count — and that the token travels in a header.
    const user = userEvent.setup()
    render(<FillPane path="contact" quietMs={60} />)

    await user.type(await screen.findByLabelText('Email'), 'a@b.ch')
    await waitFor(() => {
      expect(saves().length).toBeGreaterThan(0)
    })
    await user.type(screen.getByLabelText('Message'), 'hello')
    await waitFor(() => {
      expect(saves().at(-1)?.body).toMatchObject({ message: 'hello' })
    })

    expect(starts()).toHaveLength(1)
    // In the header. A token in a URL lands in logs, in a Referer, and in
    // somebody's browser history.
    expect(saves()[0]?.headers['x-formancy-draft-token']).toBe('t1')
    expect(saves()[0]?.url).not.toContain('t1')
  })

  test('a save made while its draft is still being started waits for that draft, rather than starting another', async () => {
    // The server is slow to start the draft and the person goes on typing past the quiet, so a
    // second save fires while the first waits. It found no draft yet and started one of its own,
    // which replaced the first in what the page remembers and sends with, and left the first on
    // the server with nothing to finish it. Seen on CI, where coverage slowed typing past a 60 ms
    // quiet. Events are fired rather than typed, so the second save is made while the start is
    // held, however fast the runner.
    let release = (): void => undefined
    replies['POST /api/f/contact/drafts'] = {
      body: { draftId: 'd1', token: 't1', submissionToken: 'st-d1' },
      held: new Promise<void>((resolve) => {
        release = resolve
      }),
    }
    render(<FillPane path="contact" quietMs={60} />)

    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@b.ch' } })
    await waitFor(() => {
      expect(starts()).toHaveLength(1)
    })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'hello' } })
    // Past the quiet, so the second save has fired while the start is held.
    await new Promise((resolve) => setTimeout(resolve, 150))
    release()
    await waitFor(() => {
      expect(saves()).toHaveLength(2)
    })

    expect(starts()).toHaveLength(1)
    expect(saves().at(-1)?.body).toMatchObject({ email: 'a@b.ch', message: 'hello' })
  })

  test('resumes on the next visit, using the token it kept', async () => {
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: { outcome: 'resumed', version: 3, schema, schemaHash: 'abc', data: { email: 'kept@example.ch' } },
    }

    render(<FillPane path="contact" quietMs={60} />)

    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('kept@example.ch')
    })
    const resume = calls.find((c) => c.url.endsWith('/drafts/d1'))
    expect(resume?.headers['x-formancy-draft-token']).toBe('t1')
  })

  // The key of a half-written response opens it for whoever has it, and the browser keeps it for longer than a
  // session: the next person to sign in was shown what the last one had typed.
  test('for whoever began it, and nobody else who signs in at this browser', async () => {
    const sessionOf = (who: string) => `e30.${btoa(JSON.stringify({ sub: who }))}.sig`
    onTestFinished(() => setToken(null))
    setToken(sessionOf('ada'))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: { outcome: 'resumed', version: 3, schema, schemaHash: 'abc', data: { email: 'ada@example.ch' } },
    }
    const typed = async () => (await screen.findByLabelText<HTMLInputElement>('Email')).value
    const first = render(<FillPane path="contact" quietMs={60} />)
    await userEvent.setup().type(await screen.findByLabelText('Email'), 'ada@example.ch')
    await waitFor(() => expect(window.localStorage.length).toBe(1))
    first.unmount()

    setToken(sessionOf('grace'))
    const second = render(<FillPane path="contact" quietMs={60} />)
    expect(await typed()).toBe('')
    second.unmount()

    setToken(sessionOf('ada'))
    render(<FillPane path="contact" quietMs={60} />)
    await waitFor(async () => expect(await typed()).toBe('ada@example.ch'))
  })

  test('says what a republish set aside, rather than showing the answer as blank', async () => {
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: {
        outcome: 'resumed',
        version: 4,
        schema,
        schemaHash: 'def',
        data: { email: 'kept@example.ch' },
        migration: { severity: 'lossy', changes: [{ kind: 'field.removed', path: 'fax' }] },
      },
    }

    render(<FillPane path="contact" quietMs={60} />)

    // Without this somebody resumes, sees a field they know they filled in now
    // empty, and submits believing everything they typed is included.
    const notice = await screen.findByRole('region', { name: /changed while you were away/i })
    expect(notice.textContent).toMatch(/fax/i)
  })

  test('a draft that can no longer be submitted says so, and stops saving', async () => {
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: {
        outcome: 'readOnly',
        version: 2,
        schema,
        schemaHash: 'old',
        data: { email: 'kept@example.ch' },
        migration: { severity: 'breaking', changes: [{ kind: 'field.type.changed', path: 'email' }] },
      },
    }

    // Under a form that is being changed, which this draft has nothing to do with: "as others fill it in" stood
    // over what others no longer see.
    render(<FillPane path="contact" quietMs={60} changed />)

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /changed while you were away/i }).textContent).toMatch(/cannot be submitted/i)
    })
    expect(screen.queryByText(/as others fill it in/)).toBeNull()
    // And the other half: a read-only draft that kept saving would overwrite the
    // answers it is showing with the ones it could not rebind. Waited out rather
    // than asserted immediately — "no save happened" is only worth anything after
    // the interval a save would have used.
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(saves()).toHaveLength(0)
    expect(screen.getByRole('button', { name: /start over/i })).toBeTruthy()
  })

  test('starting over forgets the token, so the next save starts a new draft', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: {
        outcome: 'readOnly',
        version: 2,
        schema,
        schemaHash: 'old',
        data: { email: 'kept@example.ch' },
        migration: { severity: 'breaking', changes: [] },
      },
    }

    render(<FillPane path="contact" quietMs={60} />)
    await user.click(await screen.findByRole('button', { name: /start over/i }))

    expect(window.localStorage.getItem('formancy.draft.contact')).toBeNull()
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('')
    })
  })
})

/**
 * The key to a draft is held by this browser alone, so forgetting it loses the draft, though the
 * server still has it. Forgotten only when the server says the draft is not there.
 */
describe('a draft the server does not reopen', () => {
  const held = (): string | null => window.localStorage.getItem('formancy.draft.contact')

  test('is forgotten when the server says it is not there, and the form starts afresh', async () => {
    // Swept, or a token that no longer matches, both a 404 on purpose. Kept, the key is tried on every
    // visit and the page never gets past a draft that does not exist.
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = { status: 404, body: { error: 'unknown_draft' } }

    render(<FillPane path="contact" quietMs={60_000} />)

    expect(await screen.findByLabelText('Email')).toBeTruthy()
    expect(held()).toBeNull()
  })

  test.each<[string, { status?: number; body: unknown; unreachable?: true }]>([
    ['fails', { status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'Internal Server Error' } }],
    ['is unavailable', { status: 503, body: {} }],
    ['limits the page', { status: 429, body: { error: 'Too Many Requests' } }],
    ['cannot be reached', { body: {}, unreachable: true }],
  ])('is kept when the server %s, and reopened when asked again', async (_, failure) => {
    // A failure is not the draft gone: a directory that is down fails the resume of a form that asks
    // who is filling it in (0263). Forgotten on it, the draft is lost; drawn over by a fresh form, the
    // first save starts a draft that replaces the key.
    const user = userEvent.setup()
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = failure

    render(<FillPane path="contact" quietMs={60_000} />)

    expect(await screen.findByText(/could not be reopened/i)).toBeTruthy()
    expect(held()).not.toBeNull()
    expect(screen.queryByLabelText('Email')).toBeNull()

    replies['GET /api/f/contact/drafts/d1'] = {
      body: { outcome: 'resumed', version: 3, schema, schemaHash: 'abc', data: { email: 'kept@example.ch' }, submissionToken: 'st-d1' },
    }
    await user.click(screen.getByRole('button', { name: /try again/i }))

    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('kept@example.ch')
    })
    expect(held()).not.toBeNull()
  })
})

/**
 * Sending the response, with the token it was handed
 * ([0169](../../../docs/decisions/0169-a-response-is-stored-once.md)).
 *
 * The renderers send nothing — the host holds the transport — so this pane is the one place in
 * the repository where a browser submits to the server, and these hold it to what the
 * documentation tells every host to do.
 */
describe('sending the response', () => {
  const sent = (): Call[] => calls.filter((c) => c.method === 'POST' && c.url.endsWith('/submissions'))

  async function fillAndSend(): Promise<void> {
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Email'), 'a@b.ch')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => {
      expect(sent().length).toBeGreaterThan(0)
    })
  }

  test('shows the fields the server refused, rather than only that it refused', async () => {
    // The replay can judge a response otherwise than the page did — a sender whose roles changed
    // between reading and sending is the server's to judge (0263) — and its 422 names the fields.
    // Shown as the word "invalid", the person cannot tell what to change.
    replies['POST /api/f/contact/submissions'] = { status: 422, body: { error: 'invalid', errors: { message: ['required'] } } }
    render(<FillPane path="contact" quietMs={60_000} />)

    await fillAndSend()

    await waitFor(() => {
      expect(screen.getByLabelText('Message').getAttribute('aria-invalid')).toBe('true')
    })
    expect(screen.queryByText('invalid')).toBeNull()
  })

  test('says what the server refused when no field it names is on the page', async () => {
    // A 422 can name the response rather than a field — a file it does not hold, `_files` — and
    // "the fields say why" then points at fields that say nothing.
    replies['POST /api/f/contact/submissions'] = { status: 422, body: { error: 'invalid', errors: { _files: ['unknown_file:f-1'] } } }
    render(<FillPane path="contact" quietMs={60_000} />)

    await fillAndSend()

    expect((await screen.findByText(/unknown_file:f-1/)).getAttribute('data-state')).toBe('refused')
    expect(screen.queryByText(/the fields say why/)).toBeNull()
    // Of the answers as they were sent, so no longer once one is another.
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'b@b.ch' } })
    expect(screen.queryByText(/unknown_file:f-1/)).toBeNull()
  })

  test('sends the answers, and not the outcome of pressing Submit', async () => {
    // The form hands its handler an outcome -- `{ ok, errors, data }` -- and the pane posted that
    // whole object as the response, so the server was sent the answers under a `data` key
    // beside `ok` and `errors`, and a response the form refused was sent as readily.
    render(<FillPane path="contact" quietMs={60_000} />)

    await fillAndSend()

    expect(sent()[0]?.body).toEqual({ email: 'a@b.ch' })
  })

  test('leaves what only the deployment can answer to the server, which is asked as it is sent', async () => {
    // The admin has none of the deployment's checks, so it said that the answer could not be checked just now, for good, and the form
    // was never sent from here, though the server had the check.
    const document = {
      ...schema,
      specVersion: '7',
      logic: { rules: [{ target: 'email', kind: 'check', check: 'not-taken', code: 'taken', runsOn: 'both' }] },
    }
    replies['GET /api/f/contact'] = { body: { version: 3, schemaHash: 'abc', schema: document, submissionToken: 'st-form' } }
    replies['POST /api/f/contact/submissions'] = { status: 422, body: { error: 'invalid', errors: { email: ['taken'] } } }
    const user = userEvent.setup()
    render(<FillPane path="contact" />)

    await user.type(await screen.findByLabelText('Email'), 'a@b.ch')
    await user.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(calls.some(({ method, url }) => method === 'POST' && url.endsWith('/submissions'))).toBe(true))
    expect((await screen.findByLabelText('Email')).getAttribute('aria-invalid')).toBe('true')
  })

  test('sends nothing when the form refused the answers', async () => {
    // The handler is called with the outcome whether or not the form accepted it; posting a
    // refused one sent the server a response the respondent had not made valid.
    render(<FillPane path="contact" quietMs={60_000} />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Email'), 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(sent()).toHaveLength(0)
  })

  test('sends the token the form was handed out with, in a header', async () => {
    // Without it an anonymous response is refused, and a retry of one that was sent is stored
    // twice. In the header for the reason the draft key is: a URL lands in logs.
    render(<FillPane path="contact" quietMs={60_000} />)

    await fillAndSend()

    expect(sent()[0]?.headers['x-formancy-submission-token']).toBe('st-form')
    expect(sent()[0]?.url).not.toContain('st-form')
  })

  test("once a draft has started, sends the draft's token, which is the one a resume hands back", async () => {
    // Sent with the form's token, a response whose answer was lost would be sent again after a
    // reload with the draft's — a different token, so stored twice.
    render(<FillPane path="contact" quietMs={60} />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Email'), 'a@b.ch')
    await waitFor(() => {
      expect(starts()).toHaveLength(1)
    })

    await user.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(sent()[0]?.headers['x-formancy-submission-token']).toBe('st-d1')
    })
  })

  test('a resumed draft sends the token the resume handed back', async () => {
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: { outcome: 'resumed', version: 3, schema, schemaHash: 'abc', data: {}, submissionToken: 'st-d1' },
    }
    render(<FillPane path="contact" quietMs={60_000} />)

    await fillAndSend()

    expect(sent()[0]?.headers['x-formancy-submission-token']).toBe('st-d1')
  })

  test('a response already sent says so in a sentence, and the answers stay on the page', async () => {
    // Refused as already sent is not a lost answer — the first send is stored — and the page
    // must not make it look like one by clearing the form or saying nothing.
    replies['POST /api/f/contact/submissions'] = {
      status: 409,
      body: {
        error: 'submission_token_spent',
        id: 'st',
        message: 'This response has already been sent, and is stored. It was not stored again.',
      },
    }
    render(<FillPane path="contact" quietMs={60_000} />)

    await fillAndSend()

    expect(await screen.findByText(/already been sent, and is stored/)).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('a@b.ch')
  })

  test('a response already sent finishes its draft, so the next visit does not resume it', async () => {
    // The answer to the first send was lost, the page was reloaded and the draft resumed, and the
    // second send is told it was already sent. The response is stored, so the draft is finished
    // exactly as after a 201. Kept, it is resumed on every later visit, every Submit is refused
    // again, typing keeps saving into it, and nothing on the page offers a way out.
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: { outcome: 'resumed', version: 3, schema, schemaHash: 'abc', data: {}, submissionToken: 'st-d1' },
    }
    replies['POST /api/f/contact/submissions'] = {
      status: 409,
      body: { error: 'submission_token_spent', id: 'd1', message: 'This response has already been sent, and is stored.' },
    }
    render(<FillPane path="contact" quietMs={60_000} />)
    await fillAndSend()
    await screen.findByText(/already been sent/)

    expect(window.localStorage.getItem('formancy.draft.contact')).toBeNull()

    cleanup()
    calls = []
    render(<FillPane path="contact" quietMs={60_000} />)
    await screen.findByLabelText('Email')

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['GET /api/f/contact'])
  })

  // "Submitted." stood under the sheet, outside the window, the form stayed filled in and its button live, so
  // people pressed it again.
  test('says that it was sent in place of the form, with the way to it and to another', async () => {
    const onSeen = vi.fn()
    render(<FillPane path="contact" quietMs={60_000} onSeeResponses={onSeen} />)
    await fillAndSend()
    const said = await screen.findByRole('heading', { name: 'Sent' })
    expect(document.activeElement).toBe(said)
    expect(screen.queryByLabelText('Email')).toBeNull()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'See it under Responses' }))
    expect(onSeen).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Fill it in again' }))
    const empty = await screen.findByLabelText<HTMLInputElement>('Email')
    expect(empty.value).toBe('')
    // The button is gone, and Tab goes on into the form.
    expect(document.activeElement?.contains(empty)).toBe(true)
    expect(document.activeElement).not.toBe(document.body)
  })

  // Submit pressed twice is sent twice, and the second answer, "already sent", can come when the next response has
  // been begun. It is about the one before, and finished the draft of this one: a reload had lost it.
  test('and an answer that comes after that leaves the next response alone', async () => {
    render(<FillPane path="contact" quietMs={60} />)
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@b.ch' } })
    const submit = screen.getByRole('button', { name: 'Submit' })
    fireEvent.click(submit)
    let release = (): void => undefined
    replies['POST /api/f/contact/submissions'] = {
      status: 409,
      body: { error: 'submission_token_spent', message: 'This response has already been sent, and is stored.' },
      held: new Promise<void>((resolve) => {
        release = resolve
      }),
    }
    fireEvent.click(submit)
    fireEvent.click(await screen.findByRole('button', { name: 'Fill it in again' }))
    fireEvent.change(await screen.findByLabelText('Message'), { target: { value: 'another' } })
    await screen.findByText('Saved.')
    release()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(window.localStorage.getItem('formancy.draft.contact')).not.toBeNull()
    expect(screen.queryByText(/already been sent/)).toBeNull()
  })

  test('answers given to the form after that start a draft of their own', async () => {
    // The draft whose answers were just sent is finished, and its token is spent. A save that
    // went back to the start that made it would put the next answers in that draft, and their
    // Submit would be refused as already sent.
    render(<FillPane path="contact" quietMs={60} />)
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@b.ch' } })
    await waitFor(() => {
      expect(saves()).toHaveLength(1)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Fill it in again' }))

    replies['POST /api/f/contact/drafts'] = { body: { draftId: 'd2', token: 't2', submissionToken: 'st-d2' } }
    replies['PUT /api/f/contact/drafts/d2'] = { body: { ok: true } }
    fireEvent.change(await screen.findByLabelText('Message'), { target: { value: 'again' } })
    await waitFor(() => {
      expect(saves()).toHaveLength(2)
    })

    expect(starts()).toHaveLength(2)
    expect(saves().at(-1)?.url).toBe('/api/f/contact/drafts/d2')
  })

  test('a save waiting out the quiet when the response is sent starts no draft afterwards', async () => {
    // Type the last answer and press Submit at once: the save is still waiting for the typing to
    // stop. Left to fire after the 201 it finds no draft, starts one holding the answers just
    // stored, and remembers it — and the next visit resumes it with a token nothing has spent,
    // so its Submit stores the same response a second time.
    //
    // The quiet is the test's clock, not the machine's. On a real one, under the whole suite's
    // load, the keys came more than the quiet apart, the save fired between two of them and
    // started a draft before Submit — correctly — and the case failed on a premise it assumed.
    // Now the premise is checked: the save is waiting when Submit is pressed. Events are fired
    // rather than typed, and the page polled on the real clock, because user-event and the
    // library's async queries both settle on a setTimeout, which is faked here.
    const realSetTimeout = globalThis.setTimeout
    const tick = () => new Promise((resolve) => realSetTimeout(resolve, 10))
    render(<FillPane path="contact" quietMs={300} />)
    const email = await screen.findByLabelText('Email')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    fireEvent.change(email, { target: { value: 'a@b.ch' } })
    expect(vi.getTimerCount()).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    while (screen.queryByRole('heading', { name: 'Sent' }) === null) await tick()
    // The quiet runs out after the response is stored: a save still waiting fires now.
    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    await tick()

    expect(sent()[0]?.headers['x-formancy-submission-token']).toBe('st-form')
    expect(starts()).toHaveLength(0)
    expect(window.localStorage.getItem('formancy.draft.contact')).toBeNull()
  })

  test('a draft still being started when the response is stored is not kept', async () => {
    // The same duplicate by a narrower door: the save had fired and was waiting for the server to
    // start its draft when Submit was pressed. That draft arrives after the response is stored,
    // and remembering it would leave an unspent token naming answers already sent.
    let release = (): void => undefined
    replies['POST /api/f/contact/drafts'] = {
      body: { draftId: 'd1', token: 't1', submissionToken: 'st-d1' },
      held: new Promise<void>((resolve) => {
        release = resolve
      }),
    }
    const user = userEvent.setup()
    render(<FillPane path="contact" quietMs={60} />)

    await user.type(await screen.findByLabelText('Email'), 'a@b.ch')
    await waitFor(() => {
      expect(starts()).toHaveLength(1)
    })
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByRole('heading', { name: 'Sent' })
    release()
    await new Promise((resolve) => setTimeout(resolve, 120))

    expect(window.localStorage.getItem('formancy.draft.contact')).toBeNull()
    expect(saves()).toHaveLength(0)
  })
})

describe('a form that asks who is filling it in', () => {
  /**
   * A note only a reviewer may write (0261). The pane's engine is refused without roles, and one
   * given other roles than the server's replay would draw one form while the server judged another,
   * so it takes the roles the server hands out with the form (0263).
   */
  const reviewed: FormSchema = {
    specVersion: '7',
    id: 'contact',
    title: 'Contact us',
    model: {
      fields: [
        { key: 'email', type: 'text', label: 'Email' },
        { key: 'message', type: 'textarea', label: 'Message' },
      ],
    },
    logic: { rules: [{ target: 'message', kind: 'disabled', cel: '!hasRole("reviewer")' }] },
  }

  test('is drawn for the roles the server handed out with it', async () => {
    // Built without them, the engine refuses the document and the pane draws nothing; built with
    // roles of its own choosing, it would show the reviewer's form to somebody the server does not
    // take for one.
    replies['GET /api/f/contact'] = { body: { version: 3, schemaHash: 'abc', schema: reviewed, submissionToken: 'st-form', roles: ['reviewer'] } }

    render(<FillPane path="contact" quietMs={60} />)

    expect((await screen.findByLabelText<HTMLTextAreaElement>('Message')).disabled).toBe(false)
  })

  test('is drawn for somebody holding no role when the server says so', async () => {
    // An empty list is an answer, the narrowest viewer, and not the same as no answer: the note is
    // locked, as the replay will judge it.
    replies['GET /api/f/contact'] = { body: { version: 3, schemaHash: 'abc', schema: reviewed, submissionToken: 'st-form', roles: [] } }

    render(<FillPane path="contact" quietMs={60} />)

    expect((await screen.findByLabelText<HTMLTextAreaElement>('Message')).disabled).toBe(true)
  })

  test('is resumed for the roles the server handed out with the draft', async () => {
    // A resume hands out the form a draft is filled in against, and the roles beside it; reading
    // them only from the form's own read would leave a reopened draft refused.
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))
    replies['GET /api/f/contact/drafts/d1'] = {
      body: {
        outcome: 'resumed',
        version: 3,
        schema: reviewed,
        schemaHash: 'abc',
        data: { email: 'kept@example.ch' },
        submissionToken: 'st-d1',
        roles: ['reviewer'],
      },
    }

    render(<FillPane path="contact" quietMs={60} />)

    expect((await screen.findByLabelText<HTMLTextAreaElement>('Message')).disabled).toBe(false)
  })

  test('is read and resumed signed in, as it is sent, so the server names one sender for all three', async () => {
    // The pane sends the response signed in. Reading the form anonymously would hand it the roles
    // of nobody in particular while the replay judged the administrator: one form drawn, another
    // judged.
    setToken('a-session-token')
    onTestFinished(() => setToken(null))
    window.localStorage.setItem('formancy.draft.contact', JSON.stringify({ id: 'd1', token: 't1' }))

    render(<FillPane path="contact" quietMs={60} />)

    await screen.findByLabelText('Email')
    const resume = calls.find((c) => c.url.endsWith('/drafts/d1'))
    expect(resume?.headers['authorization']).toBe('Bearer a-session-token')
    expect(resume?.headers['x-formancy-draft-token']).toBe('t1')
    const read = calls.find((c) => c.url === '/api/f/contact')
    expect(read?.headers['authorization']).toBe('Bearer a-session-token')
  })

  test('begins a draft signed in, and saves it with its key alone', async () => {
    // A form that takes responses from people who are signed in lets nobody else begin a draft, so one begun without the session is
    // refused. And saved with it, a draft would stop being saved a quarter of an hour in, when the session has run out.
    setToken('a-session-token')
    onTestFinished(() => setToken(null))

    render(<FillPane path="contact" quietMs={60} />)
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'jane@example.ch' } })

    await waitFor(() => expect(saves()).not.toHaveLength(0))
    expect(starts()[0]?.headers['authorization']).toBe('Bearer a-session-token')
    expect(saves()[0]?.headers['x-formancy-draft-token']).toBe('t1')
    expect(saves()[0]?.headers['authorization']).toBeUndefined()
  })

  test('says why it cannot be opened when the server handed out no roles, rather than drawing nothing', async () => {
    // A server that stopped naming senders' roles after such a form was published hands it out
    // without them. The engine refuses it, and the pane says the engine's own sentence rather than
    // failing to draw with nothing on the screen.
    replies['GET /api/f/contact'] = { body: { version: 3, schemaHash: 'abc', schema: reviewed, submissionToken: 'st-form' } }

    render(<FillPane path="contact" quietMs={60} />)

    expect(await screen.findByText(/needs capabilities\.roles/)).toBeTruthy()
  })
})
