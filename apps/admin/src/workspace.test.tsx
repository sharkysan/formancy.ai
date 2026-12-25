import { CURRENT_SPEC_VERSION } from '@formancy/spec'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { App } from './app.js'
import { setToken } from './api.js'

/**
 * The workspace: the three places of one form, and the one publish path
 * underneath all of them.
 *
 * `app.test.tsx` covers the shell — who gets the sign-in form and what a 401
 * does. This covers what an operator actually spends their day in, which was
 * the least-tested part of the product despite being the part a self-hoster
 * touches most. Every case here is a thing that would be silently wrong rather
 * than loudly broken: a publish that reports success it did not get, a tab
 * that shows another tab's form, a new form that cannot use half the spec.
 */
vi.mock('@monaco-editor/react', () => ({
  // Monaco loads a worker and measures a DOM jsdom has not got. A textarea
  // that reports its value is everything these tests need from it.
  default: ({ value, onChange }: { value?: string; onChange?: (next: string) => void }) => (
    <textarea aria-label="Schema" value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} />
  ),
}))

const SCHEMA = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact us',
  model: { fields: [{ key: 'email', type: 'text', label: 'Email', required: true }] },
}

/** Version 1, whose question was worded differently: what its submissions are read through (0207). */
const SCHEMA_V1 = { ...SCHEMA, model: { fields: [{ key: 'email', type: 'text', label: 'E-mail address', required: true }] } }

const forms = [{ path: 'contact', title: 'Contact us', version: 2, schemaHash: 'hash-abcdef012345' }]

const versions = [
  { version: 1, title: 'Contact us', schemaHash: '1111111111111111aaaa' },
  { version: 2, title: 'Contact us', schemaHash: '2222222222222222bbbb' },
]

const submissions = [
  { id: 's1', submittedAt: '2026-09-20T10:00:00Z', version: 2, data: { email: 'ada@example.ch' } },
  { id: 's0', submittedAt: '2026-09-19T10:00:00Z', version: 1, data: { email: 'old@example.ch' } },
]

/**
 * The summary as the server counts it (0223): one per version with responses, newest first, each
 * against its own questions. Version 1's 41 responses, where the listing above holds one, show the
 * pane draws what it was sent rather than counting what it listed.
 */
const summary = {
  versions: [
    { version: 2, responses: 1, questions: [{ kind: 'answered', field: 'email', label: 'Email', answered: 1 }] },
    { version: 1, responses: 41, questions: [{ kind: 'answered', field: 'email', label: 'E-mail address', answered: 41 }] },
  ],
}

/** Every request the workspace makes, and a record of what it sent. */
interface Stub {
  readonly calls: { url: string; method: string; body: unknown; headers: Record<string, string> }[]
  formMissing?: boolean
  /** What asking for the form comes to instead: a status of the server's, or no server. */
  formRefused?: number | 'unreachable' | 'proxy' | 'something else' | undefined
  /** The server no longer knows the session, whatever is asked. */
  sessionOver?: boolean
  /** Answers to asking for the form, in the order they are asked for, each when the test says. */
  heldBack?: Array<(answer: { version: number; title: string }) => void>
  publishFails?: boolean
  /** Somebody else published while this editor was editing. */
  publishConflicts?: boolean
  /** The listing pages one submission at a time (0222), where it hands both over at once. */
  pagedByOne?: boolean
  /** The signed-in person's role does not include exporting. */
  exportRefused?: boolean
}

function serve(stub: Stub, listed: readonly object[] = forms): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      let body: unknown
      try {
        body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      } catch {
        body = init?.body
      }
      const headers: Record<string, string> = {}
      for (const [name, value] of Object.entries((init?.headers ?? {}) as Record<string, string>)) {
        headers[name.toLowerCase()] = value
      }
      stub.calls.push({ url, method, body, headers })

      const json = (value: unknown, status = 200): Response =>
        new Response(JSON.stringify(value), {
          status,
          headers: { 'content-type': 'application/json' },
        })

      if (url.endsWith('/auth/login')) {
        stub.sessionOver = false
        return Promise.resolve(json({ token: sessionOf((body as { email: string }).email) }))
      }
      if (stub.sessionOver === true) return Promise.resolve(json({ error: 'unauthorized' }, 401))
      if (url.endsWith('/forms') && method === 'GET') return Promise.resolve(json({ forms: listed }))
      // One version's document (0207): version 1 as it was worded, version 2 as it is now.
      const versionAsked = /\/versions\/(\d+)$/.exec(url)?.[1]
      if (versionAsked === '1') return Promise.resolve(json({ version: 1, schemaHash: '1111111111111111aaaa', schema: SCHEMA_V1 }))
      if (versionAsked === '2') return Promise.resolve(json({ version: 2, schemaHash: '2222222222222222bbbb', schema: SCHEMA }))
      if (url.includes('/versions')) return Promise.resolve(json({ versions }))
      if (url.endsWith('/summary')) return Promise.resolve(json(summary))
      if (url.endsWith('/export.csv'))
        return Promise.resolve(stub.exportRefused === true ? json({ error: 'forbidden' }, 403) : new Response('id,email\ns1,ada@example.ch'))
      if (url.includes('/submissions')) {
        if (stub.pagedByOne !== true) return Promise.resolve(json({ submissions, next: null }))
        return Promise.resolve(
          url.includes('after=s1') ? json({ submissions: [submissions[1]], next: null }) : json({ submissions: [submissions[0]], next: 's1' }),
        )
      }
      if (method === 'POST' || method === 'PUT') {
        if (stub.publishConflicts === true) {
          return Promise.resolve(
            json(
              {
                error: 'FORM_VERSION_CHANGED',
                current: { version: 7, schemaHash: 'hash-theirs000', schema: SCHEMA },
              },
              409,
            ),
          )
        }
        return Promise.resolve(
          stub.publishFails === true
            ? json({ error: 'schema_invalid', message: 'canton is not a field' }, 422)
            : json({ version: 3, schemaHash: 'hash-published9999' }),
        )
      }
      if (stub.heldBack !== undefined && url.endsWith('/f/contact')) {
        return new Promise((resolve) => {
          stub.heldBack!.push(({ version, title }) => resolve(json({ version, schemaHash: `hash-of-${String(version)}`, schema: { ...SCHEMA, title } })))
        })
      }
      if (stub.formRefused === 'proxy') return Promise.resolve(new Response('404 page not found', { status: 404 }))
      if (stub.formRefused === 'something else') return Promise.resolve(json({ status: 'ok' }))
      if (stub.formRefused === 'unreachable') return Promise.reject(new TypeError('Failed to fetch'))
      if (stub.formRefused !== undefined) return Promise.resolve(json({ error: 'internal' }, stub.formRefused))
      return Promise.resolve(
        stub.formMissing === true ? json({ error: 'unknown_form' }, 404) : json({ version: 2, schemaHash: 'hash-abcdef012345', schema: SCHEMA }),
      )
    }),
  )
}

/** Sign in, load the list, open the one form. */
async function openForm(stub: Stub, listed: readonly object[] = forms): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup()
  serve(stub, listed)
  render(<App />)
  // The first test in the file also pays for a cold jsdom and the lazy
  // imports behind the list, which on a loaded CI runner can outlast the
  // default one-second wait even though nothing is wrong.
  await user.click(await screen.findByRole('button', { name: /Contact us/ }, { timeout: 5000 }))
  return user
}

/** A session as the server writes one, as far as the page reads it: whose it is. */
const sessionOf = (who: string): string => `e30.${btoa(JSON.stringify({ sub: who }))}.sig`

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  setToken(sessionOf('ada@example.ch'))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('opening a form', () => {
  test('loads it and says which version is published', async () => {
    const stub: Stub = { calls: [] }
    await openForm(stub)

    // The version, as the list on the left and a respondent's answers name it. It was twelve letters of
    // a hash, which say nothing to whoever does not compute one. History has the start of each.
    expect(await screen.findByText('Version 2')).toBeTruthy()
  })

  test('a path the server has never heard of opens a template, not an error', async () => {
    const stub: Stub = { calls: [], formMissing: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    expect(editor.value).toContain('"specVersion"')
    // Typing a new path on the left is how a form is created here, so a 404 is
    // the normal case rather than a failure.
    expect(screen.getByText('Not published yet')).toBeTruthy()
  })

  // It opened the template, "Not published yet", over a form that people were filling in. Publishing that
  // named no version it had been made from, so the server had nothing to object to and put it in place.
  // A proxy says 404 while the server behind it starts again, and that is not the server's word on the form.
  test.each([500, 'unreachable', 'proxy', 'something else'] as const)('a form that does not load is no new form: %s', async (formRefused) => {
    const stub: Stub = { calls: [], formRefused }
    const user = await openForm(stub)

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(/could not be loaded/))
    expect(screen.queryByText('Not published yet')).toBeNull()
    expect(screen.queryByRole('button', { name: /^publish$/i })).toBeNull()

    stub.formRefused = undefined
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Version 2')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('a new form starts at the spec version this build speaks', async () => {
    const stub: Stub = { calls: [], formMissing: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    // Not cosmetic, and it was wrong: a version 1 document may not hold a
    // version 2 construct, so a form started at version 1 cannot be given
    // tick boxes, a file field or formatted text. The builder refuses them
    // by name — correct, and a dead end nobody asked to be in.
    // Against the constant, not a literal: this is about a new form starting at
    // the version this build speaks, and a literal has to be edited every time a
    // version is added — which is the shape that teaches people to edit a test
    // without reading it.
    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    expect(JSON.parse(editor.value)).toMatchObject({ specVersion: CURRENT_SPEC_VERSION })
  })
})

/** The places of the open form, and the one somebody is in. */
const places = () => {
  const all = within(screen.getByRole('navigation', { name: 'Contact us' })).getAllByRole('button')
  return {
    all: all.map(({ textContent }) => textContent),
    here: all.filter((place) => place.getAttribute('aria-current') === 'page').map(({ textContent }) => textContent),
  }
}

describe('the places of a form', () => {
  // Seven tabs in a row, of which somebody who builds forms or reads answers needs three. The others
  // are ways to look at the form, and one of them was about the whole server.
  test('are three, and it opens on the form', async () => {
    const user = await openForm({ calls: [] })
    await screen.findByRole('navigation', { name: 'Contact us' })
    expect(places()).toEqual({ all: ['Form', 'Responses', 'History'], here: ['Form'] })

    await user.click(screen.getByRole('button', { name: 'Responses' }))
    expect(places().here).toEqual(['Responses'])
  })

  test('each show their own, and only the form has views of it', async () => {
    const user = await openForm({ calls: [] })
    const views = () => screen.queryByRole('group', { name: 'Views of the form' })
    await screen.findByRole('group', { name: 'Views of the form' })
    expect(
      within(views()!)
        .getAllByRole('button')
        .map(({ textContent }) => textContent),
    ).toEqual(['Build', 'Languages', 'Try it', 'JSON'])

    for (const place of ['Responses', 'History']) {
      await user.click(screen.getByRole('button', { name: place }))
      expect(views(), place).toBeNull()
    }
  })

  // Somebody who looks at an answer and comes back was put in the builder again.
  test('and the form is as it was left', async () => {
    const user = await openForm({ calls: [] })
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    await user.click(screen.getByRole('button', { name: 'Responses' }))
    await user.click(screen.getByRole('button', { name: 'Form' }))
    expect(screen.getByRole('button', { name: 'JSON' }).getAttribute('aria-pressed')).toBe('true')
  })

  // The path is what an address is made of and not what anybody calls the form.
  test('stand under its title, with its path beside it', async () => {
    await openForm({ calls: [] })
    expect(await screen.findByRole('heading', { level: 2, name: 'Contact us' })).toBeTruthy()
    expect(screen.getByText('/f/contact')).toBeTruthy()
  })
})

describe('what belongs to the server', () => {
  // It listed every form's deliveries from inside one form, and was the same in each.
  test('webhooks are in the list on the left, with no form open', async () => {
    const user = userEvent.setup()
    serve({ calls: [] })
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Webhooks' }))

    expect(screen.getByRole('button', { name: 'Webhooks' }).getAttribute('aria-current')).toBe('true')
    expect(await screen.findByRole('heading', { name: 'Webhooks' })).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Destinations' })).toBeTruthy()
    expect(screen.queryByText('No form open')).toBeNull()

    await user.click(await screen.findByRole('button', { name: /Contact us/ }))
    expect(screen.queryByRole('heading', { name: 'Webhooks' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Webhooks' }).getAttribute('aria-current')).not.toBe('true')
  })
})

describe('a form somebody is working on', () => {
  const type = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    fireEvent.change(await screen.findByLabelText('Schema'), { target: { value: JSON.stringify({ ...SCHEMA, title }) } })
  }
  // By its role, which what is out of sight has not.
  const editor = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' })

  // It was closed with whatever stood in it, and came back as it was published, with not a word of it. A form
  // never published was gone altogether, since only its path had been typed.
  test('is still there after a look at the webhooks, or at another form', async () => {
    const user = await openForm({ calls: [] }, [...forms, { path: 'leave', title: 'Leave', version: 1, schemaHash: 'hash-leave' }])
    await type(user, 'Reach us')

    for (const elsewhere of ['Webhooks', /^Leave/]) {
      await user.click(screen.getByRole('button', { name: elsewhere }))
      expect(editor(), String(elsewhere)).toBeNull()
      await user.click(screen.getByRole('button', { name: /^Contact us/ }))
      expect(editor()?.value, String(elsewhere)).toContain('Reach us')
      expect(screen.getByRole('button', { name: 'JSON' }).getAttribute('aria-pressed')).toBe('true')
    }
  })

  const signIn = async (user: ReturnType<typeof userEvent.setup>, email: string) => {
    await user.type(await screen.findByRole('textbox', { name: /email/i }), email)
    await user.type(screen.getByLabelText(/password/i), 'secret')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
  }

  // Somebody who went away and came back before the answer was in had asked twice. The second answer was
  // written over what they had typed since the first, and with it the version a publish is compared with: what
  // another person had published in between was replaced without a word.
  test('is loaded once, whatever is pressed meanwhile', async () => {
    const stub: Stub = { calls: [], heldBack: [] }
    const user = await openForm(stub, [...forms, { path: 'leave', title: 'Leave', version: 1, schemaHash: 'hash-leave' }])
    await user.click(screen.getByRole('button', { name: /^Leave/ }))
    await user.click(screen.getByRole('button', { name: /^Contact us/ }))
    for (const [nth, answer] of stub.heldBack!.entries()) {
      answer({ version: nth + 2, title: 'Contact us' })
      await screen.findByText('Version 2')
      if (nth === 0) await type(user, 'Reach us')
    }
    await user.click(screen.getByRole('button', { name: /^publish$/i }))

    await waitFor(() => expect(stub.calls.find(({ method }) => method === 'POST')).toBeTruthy())
    const sent = stub.calls.find(({ method }) => method === 'POST')!
    expect(sent.headers['x-formancy-schema-hash']).toBe('hash-of-2')
    expect(sent.body).toMatchObject({ schema: { title: 'Reach us' } })
  })

  const listed = [...forms, { path: 'leave', title: 'Leave', version: 1, schemaHash: 'hash-leave' }]

  // A session lasts fifteen minutes. The next thing somebody pressed failed, and signing in again began with
  // an empty admin.
  test('is still there after the session ran out and they signed in again', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub, listed)
    await type(user, 'Reach us')
    const from = screen.getByRole('button', { name: /^publish$/i })

    stub.sessionOver = true
    await user.click(from)
    // Said, since a page that looks like the first one of the day is closed or loaded again, which does lose it.
    expect(await screen.findByText(/What you were working on is still here/)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /email/i })))
    // Under it there is nothing to see, to hear or to press, and nothing asks the server.
    expect(screen.queryByRole('navigation', { name: 'Reach us' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Webhooks' })).toBeNull()

    await signIn(user, 'ada@example.ch')
    await waitFor(() => expect(editor()?.value).toContain('Reach us'))
    await waitFor(() => expect(document.activeElement).toBe(from))
    // What the old session was refused is not said of the new one.
    expect(screen.queryByText(/not signed in/i)).toBeNull()
    await user.click(from)
    expect(await screen.findByText('Version 3')).toBeTruthy()
  })

  // Out of sight there is nobody to say it to, and each form that did not load asked again with every press.
  test('is asked for again when somebody comes back to it, and not before', async () => {
    const stub: Stub = { calls: [], formRefused: 500 }
    const user = await openForm(stub, listed)
    await screen.findByRole('alert')
    const asked = () => stub.calls.filter(({ url }) => url.endsWith('/f/contact')).length
    await user.click(screen.getByRole('button', { name: /^Leave/ }))
    expect(await screen.findByText('“leave” could not be loaded')).toBeTruthy()
    expect(asked()).toBe(1)

    stub.formRefused = undefined
    await user.click(screen.getByRole('button', { name: /^Contact us/ }))
    expect(await screen.findByText('Version 2')).toBeTruthy()
    expect(asked()).toBe(2)
  })

  test('with what the form’s other panes ask the server for', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await screen.findByText('Version 2')
    const asked = (what: string) => stub.calls.filter(({ url }) => url.endsWith(what)).length
    const before = asked('/examples')
    await user.click(screen.getByRole('button', { name: 'Webhooks' }))
    stub.sessionOver = true
    await user.click(await screen.findByRole('button', { name: 'Refresh' }))
    const webhooks = asked('/webhooks')
    await signIn(user, 'ada@example.ch')

    await waitFor(() => expect(asked('/webhooks')).toBeGreaterThan(webhooks))
    expect(screen.queryByText(/not signed in/i)).toBeNull()
    expect(asked('/examples')).toBeGreaterThan(before)
  })

  // It is theirs. Whose the session is stands in it, so it is known of a page that was loaded with one, too.
  test('and gone once they sign out, or somebody else signs in', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await type(user, 'Reach us')
    stub.sessionOver = true
    await user.click(screen.getByRole('button', { name: 'Responses' }))
    await signIn(user, 'grace@example.ch')
    expect(await screen.findByText('No form open')).toBeTruthy()

    await user.click(await screen.findByRole('button', { name: /^Contact us/ }))
    await type(user, 'Reach us')
    localStorage.setItem('formancy.draft.contact', '{"id":"d1","token":"k"}')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(localStorage.length).toBe(0)
    expect(screen.queryByText(/still here/)).toBeNull()
    await signIn(user, 'grace@example.ch')
    expect(await screen.findByText('No form open')).toBeTruthy()
  })
})

describe('what each shows', () => {
  test('build is what you land on, because it is what the form is for', async () => {
    const stub: Stub = { calls: [] }
    await openForm(stub)

    const build = await screen.findByRole('button', { name: 'Build' })
    expect(build.getAttribute('aria-pressed')).toBe('true')
  })

  test('fill in opens the published form, so the draft flow is reachable', async () => {
    // The point of this one is reachability, not the flow: `fill-pane.test.tsx`
    // holds the debounce, the token and the read-only path. A pane nobody can
    // open is the documented-but-inert failure this repository has shipped once,
    // and a tab that exists in a file and not in the titlebar is exactly that.
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)

    await user.click(await screen.findByRole('button', { name: 'Try it' }))

    expect(await screen.findByRole('button', { name: /submit/i })).toBeTruthy()
  })

  test('translations opens the pane, so a form can be translated at all', async () => {
    // Reachability, like the fill-in tab: the pane's own behaviour is held in
    // `translations-pane.test.tsx`, and a pane that exists in a file and not in
    // the titlebar is the documented-but-inert failure in another costume.
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)

    await user.click(await screen.findByRole('button', { name: 'Languages' }))

    expect(await screen.findByRole('button', { name: /make this form translatable/i })).toBeTruthy()
  })

  test('versions lists what has been published, newest and oldest alike', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)

    await user.click(await screen.findByRole('button', { name: 'History' }))

    const table = await screen.findByRole('table')
    expect(within(table).getByText('v1')).toBeTruthy()
    expect(within(table).getByText('v2')).toBeTruthy()
    // Truncated, like the titlebar's: enough to compare, not enough to fill
    // the column with sixty-four characters of hex.
    expect(within(table).getByText(/1111111111111111/)).toBeTruthy()
  })

  test('submissions lists them and offers the export', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)

    await user.click(await screen.findByRole('button', { name: 'Responses' }))

    expect(await screen.findByText('ada@example.ch', { selector: 'dd' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Download CSV/ })).toBeTruthy()
  })

  // The columns are unioned across schema versions, which is why the server writes the file. It
  // was a link to it, and a link carries no session, so every press was a 401: the case here asked
  // that there be a link, and there was.
  test('the export is fetched with the session, and saved under the form’s name', async () => {
    const saved: { name: string; text: Promise<string> }[] = []
    let made: Blob | undefined
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (blob: Blob) => ((made = blob), 'blob:csv'), revokeObjectURL: () => undefined }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({ name: this.download, text: made!.text() })
    })
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))

    await user.click(screen.getByRole('button', { name: /Download CSV/ }))

    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]!.name).toBe('contact-submissions.csv')
    expect(await saved[0]!.text).toBe('id,email\ns1,ada@example.ch')
    expect(stub.calls.find(({ url }) => url.endsWith('/export.csv'))?.headers['authorization']).toMatch(/^Bearer /)
    click.mockRestore()
  })

  test('and says so where it may not be fetched', async () => {
    const stub: Stub = { calls: [], exportRefused: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))

    await user.click(screen.getByRole('button', { name: /Download CSV/ }))

    expect(await screen.findByText(/could not be fetched/)).toBeTruthy()
  })

  // The listing was every submission of the form in one reply (0222). The pane asks for a page,
  // and for the next only when the person asks for more.
  test('submissions are listed a page at a time, the next when asked for', async () => {
    const stub: Stub = { calls: [], pagedByOne: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))

    expect(await screen.findByText('ada@example.ch', { selector: 'dd' })).toBeTruthy()
    expect(screen.queryByText('old@example.ch', { selector: 'dd' })).toBeNull()
    const listings = () => stub.calls.filter((call) => call.url.includes('/f/contact/submissions?'))
    expect(listings().map((call) => call.url.split('?')[1])).toEqual(['limit=50'])

    await user.click(screen.getByRole('button', { name: 'Show more responses' }))

    expect(await screen.findByText('old@example.ch', { selector: 'dd' })).toBeTruthy()
    expect(screen.getByText('ada@example.ch', { selector: 'dd' })).toBeTruthy()
    expect(listings().map((call) => call.url.split('?')[1])).toEqual(['limit=50', 'limit=50&after=s1'])
    // The last page says so, and offers no more.
    expect(screen.queryByRole('button', { name: 'Show more responses' })).toBeNull()
  })

  // A submission read back under its question, not as its JSON (0193) — each through the version
  // it was made on (0207): version 1's under the question as version 1 asked it.
  test('a submission is shown question by question, through the version it answered', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))

    const current = (await screen.findByText('ada@example.ch', { selector: 'dd' })).closest('.wb-answers')!
    expect(within(current as HTMLElement).getByText('Email', { selector: 'dt' })).toBeTruthy()
    const older = (await screen.findByText('old@example.ch', { selector: 'dd' })).closest('.wb-answers')!
    expect(within(older as HTMLElement).getByText('E-mail address', { selector: 'dt' })).toBeTruthy()
  })

  // The responses together before any one of them (0206), version by version, each against the
  // questions it answered.
  test('the current version’s responses are summarised question by question', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))

    const current = await screen.findByRole('region', { name: 'Summary of version 2' })
    expect(within(current).getByText(/1 response to version 2/)).toBeTruthy()
    expect(within(current).getByRole('heading', { name: 'Email' })).toBeTruthy()
    expect(within(current).getByText('1 answered')).toBeTruthy()
    // Each version on its own, against its own questions (0207), and as the server counted it
    // (0223): 41 responses where the listing holds one.
    const older = await screen.findByRole('region', { name: 'Summary of version 1' })
    expect(within(older).getByRole('heading', { name: 'E-mail address' })).toBeTruthy()
    expect(within(older).getByText(/41 responses to version 1/)).toBeTruthy()
    expect(stub.calls.some((call) => call.url.endsWith('/f/contact/summary'))).toBe(true)
  })

  test('switching away and back does not lose an unpublished edit', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    fireEvent.change(editor, { target: { value: '{"title": "edited"}' } })

    await user.click(screen.getByRole('button', { name: 'History' }))
    await user.click(screen.getByRole('button', { name: 'Form' }))

    // The source lives above the places on purpose. Held in the pane, every
    // switch would silently discard whatever was being written.
    expect(screen.getByLabelText<HTMLTextAreaElement>('Schema').value).toContain('edited')
  })
})

describe('publishing', () => {
  test('sends what is in the editor, and says the version it made', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    await user.click(await screen.findByRole('button', { name: /Publish/i }))

    await waitFor(() => expect(screen.getByText('Version 3')).toBeTruthy())

    const sent = stub.calls.find((call) => call.method === 'POST' || call.method === 'PUT')
    expect(sent?.body).toMatchObject({ schema: { id: 'contact' } })
  })

  // With the hash it opened, the second was told that somebody else had published, and that was itself.
  test('and a second one declares the version the first one made', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: /^publish$/i }))
    await screen.findByText('Version 3')
    await user.click(screen.getByRole('button', { name: /^publish$/i }))

    const declared = () =>
      stub.calls.filter(({ method, url }) => method === 'POST' && url.endsWith('/forms')).map(({ headers }) => headers['x-formancy-schema-hash'])
    await waitFor(() => expect(declared()).toEqual(['hash-abcdef012345', 'hash-published9999']))
  })

  test('a refusal is shown, not swallowed', async () => {
    const stub: Stub = { calls: [], publishFails: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    await user.click(await screen.findByRole('button', { name: /Publish/i }))

    // A publish that fails quietly leaves an operator believing the form they
    // are looking at is the one their users are filling in.
    expect(await screen.findByText(/canton is not a field/)).toBeTruthy()
    expect(screen.getByText('Version 2')).toBeTruthy()
  })

  test('source that is not JSON at all is refused before it is sent', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    fireEvent.change(editor, { target: { value: 'not json' } })
    await user.click(screen.getByRole('button', { name: /Publish/i }))

    await waitFor(() => {
      expect(stub.calls.some((call) => call.method === 'POST' || call.method === 'PUT')).toBe(false)
    })
  })
})

describe('the editor pane', () => {
  test('a schema the spec refuses is listed as problems rather than previewed', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    // A field with no type: valid JSON, not a valid document.
    fireEvent.change(editor, {
      target: {
        value: JSON.stringify({
          specVersion: '2',
          id: 'x',
          title: 'x',
          model: { fields: [{ key: 'a' }] },
        }),
      },
    })

    // A preview of an invalid document is a blank box with no explanation.
    // The problems are the preview, until there is something to draw.
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0))
  })

  test('a valid schema previews as a real form', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    // The same renderer a consumer gets, against the document in the editor.
    expect(await screen.findByLabelText(/Email/)).toBeTruthy()
  })

  test('a form that asks who is filling it in previews for somebody holding no role, and can be published', async () => {
    // The editor's Publish waits for its preview, which was built with no roles at all: the engine
    // refused a sound document calling hasRole, and the button stayed disabled for one a server
    // with its senders' roles publishes (0263). Nobody is filling a preview in, so it says no role.
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    fireEvent.change(editor, {
      target: {
        value: JSON.stringify({
          ...SCHEMA,
          specVersion: '7',
          model: { fields: [...SCHEMA.model.fields, { key: 'note', type: 'text', label: 'Note' }] },
          logic: { rules: [{ target: 'note', kind: 'disabled', cel: '!hasRole("reviewer")' }] },
        }),
      },
    })

    expect((await screen.findByLabelText<HTMLInputElement>('Note')).disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /Publish/i }).disabled).toBe(false)
  })
})

describe('publishing a form somebody else has published meanwhile', () => {
  /*
   * The builder is the one thing that OPENS a version, so it is the one thing
   * that can declare which version it opened — which is why declaring is
   * optional on the route and sent here. A script composes a document and has
   * nothing to declare; this held `serverHash` all along and never sent it.
   *
   * Without it the second of two editors silently wins: no error, no diff, and
   * nothing says anybody else had the form open. The first editor's work is not
   * destroyed — a published version is immutable — but `current_version_id` now
   * points past it and nobody was told.
   */
  test('declares the version it opened, so the server can tell it apart', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)

    // Awaited, not assumed: the workspace loads the form and its panes lazily,
    // so the button arrives a tick after `openForm` returns. Written with
    // `getByRole` these passed alone and failed about half the time in the full
    // suite, which is a timing assumption rather than a test.
    await user.click(await screen.findByRole('button', { name: /^publish$/i }))

    const published = stub.calls.find((call) => call.method === 'POST' && call.url.endsWith('/forms'))
    expect(published?.headers?.['x-formancy-schema-hash']).toBe('hash-abcdef012345')
  })

  test('and when it has been overtaken, says so with the version that won', async () => {
    // "Publish failed" would make somebody press it again. What they need is
    // that the form moved, and to what.
    const stub: Stub = { calls: [], publishConflicts: true }
    const user = await openForm(stub)

    await user.click(await screen.findByRole('button', { name: /^publish$/i }))

    const said = await screen.findByText(/somebody else published/i)
    expect(said.textContent).toMatch(/version 7/)
  })

  test('and does not pretend the publish worked', async () => {
    const stub: Stub = { calls: [], publishConflicts: true }
    const user = await openForm(stub)

    await user.click(await screen.findByRole('button', { name: /^publish$/i }))
    await screen.findByText(/somebody else published/i)

    // The header still names the version this editor opened: nothing was
    // published, so nothing about what is current has changed.
    expect(screen.getByText('Version 2')).toBeTruthy()
  })
})
