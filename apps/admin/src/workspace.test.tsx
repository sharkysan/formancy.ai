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
  /** Holds the answer to a publish back until the test lets it go. */
  publishHeld?: Promise<void>
  /** A publish whose answer is lost on its way. */
  publishLost?: boolean
  /** The current version, where it is another than the second, as it is once somebody has published. */
  current?: { version: number; schema: object }
  /** Holds the next page of responses back until the test lets it go. */
  pageHeld?: Promise<void>
  /** Nobody has answered the form. */
  unanswered?: boolean
  /** The form's document, where it is not the usual one. */
  document?: object
  /** What the server cannot answer for: any address that ends so is a 500. */
  failing?: readonly string[]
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
      if (stub.failing?.some((end) => url.split('?')[0]!.endsWith(end)) === true) return Promise.resolve(json({ error: 'internal' }, 500))
      if (url.endsWith('/forms') && method === 'GET') return Promise.resolve(json({ forms: listed }))
      // One version's document (0207): version 1 as it was worded, version 2 as it is now.
      const versionAsked = /\/versions\/(\d+)$/.exec(url)?.[1]
      if (versionAsked === '1') return Promise.resolve(json({ version: 1, schemaHash: '1111111111111111aaaa', schema: SCHEMA_V1 }))
      if (versionAsked === '2') return Promise.resolve(json({ version: 2, schemaHash: '2222222222222222bbbb', schema: SCHEMA }))
      if (url.includes('/versions')) {
        return Promise.resolve(
          json({ versions: stub.current === undefined ? versions : [{ version: 3, title: 'Contact us', schemaHash: '3333' }, ...versions] }),
        )
      }
      if (stub.unanswered === true && url.endsWith('/summary')) return Promise.resolve(json({ versions: [] }))
      if (stub.unanswered === true && url.includes('/submissions?')) return Promise.resolve(json({ submissions: [], next: null }))
      if (url.endsWith('/summary')) return Promise.resolve(json(summary))
      if (url.endsWith('/export.csv'))
        return Promise.resolve(stub.exportRefused === true ? json({ error: 'forbidden' }, 403) : new Response('id,email\ns1,ada@example.ch'))
      if (url.includes('/submissions')) {
        if (stub.pagedByOne !== true) return Promise.resolve(json({ submissions, next: null }))
        return (stub.pageHeld ?? Promise.resolve()).then(() =>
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
        if (stub.publishLost === true) return Promise.reject(new TypeError('Failed to fetch'))
        if (stub.publishFails === true) return Promise.resolve(json({ error: 'schema_invalid', message: 'canton is not a field' }, 422))
        if (url.endsWith('/forms')) stub.current = { version: 3, schema: (body as { schema: object }).schema }
        return (stub.publishHeld ?? Promise.resolve()).then(() => json({ version: 3, schemaHash: 'hash-published9999' }))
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
        stub.formMissing === true
          ? json({ error: 'unknown_form' }, 404)
          : json({ version: stub.current?.version ?? 2, schemaHash: 'hash-abcdef012345', schema: stub.current?.schema ?? stub.document ?? SCHEMA }),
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

/** Publishes a form that is out already and has been changed: what would change is shown first, and a second button does it (0306). */
const publishChanged = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.click(screen.getByRole('button', { name: 'Publish' }))
  await user.click(await screen.findByRole('button', { name: /^Publish version \d$/ }))
}

/** Whether the browser would ask before the page is closed. */
const asksBeforeClosing = (): boolean => {
  const closing = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(closing)
  return closing.defaultPrevented
}

describe('opening a form', () => {
  test('loads it and says which version is published', async () => {
    const stub: Stub = { calls: [] }
    await openForm(stub)

    // The version, as the list on the left and a respondent's answers name it. It was twelve letters of
    // a hash, which say nothing to whoever does not compute one. History has the start of each.
    expect(await screen.findByText('Version 2')).toBeTruthy()
  })

  // The list may be a while old. What is gone was opened as a new form, by the path of the old one.
  test('one that is no longer there says so', async () => {
    await openForm({ calls: [], formMissing: true })
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(/no form at this address any more/))
    expect(screen.queryByText('Not published yet')).toBeNull()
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
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
    // The button is gone, and whoever pressed it with a key was at the start of the page.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Contact us' })))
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
    // What the old session was refused is not said of the new one, but that nothing was published is.
    expect(screen.queryByText(/not signed in/i)).toBeNull()
    expect(screen.getByRole('alert').textContent).toMatch(/not published.*Publish again/i)
    await publishChanged(user)
    expect(await screen.findByText('Version 3')).toBeTruthy()
    expect(screen.queryByText(/Publish again/)).toBeNull()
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
    await user.click(within(screen.getByRole('group', { name: 'Sign out?' })).getByRole('button', { name: 'Sign out' }))
    expect(localStorage.length).toBe(0)
    expect(screen.queryByText(/still here/)).toBeNull()
    await signIn(user, 'grace@example.ch')
    expect(await screen.findByText('No form open')).toBeTruthy()
  })
})

describe('work that is not published', () => {
  const other = { path: 'leave', title: 'Leave', version: 1, schemaHash: 'hash-leave' }
  const write = async (user: ReturnType<typeof userEvent.setup>, document: object) => {
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    fireEvent.change(await screen.findByLabelText('Schema'), { target: { value: JSON.stringify(document) } })
  }

  // The bar said "Version 2" and the list "v2" over a form that was no longer version 2, and the author took
  // the change for published.
  test('is said in the bar and in the list, until it is published or taken back', async () => {
    const user = await openForm({ calls: [] }, [...forms, other])
    // Opening the builder writes the document anew, in its own order and spacing, which is no change.
    expect(await screen.findByText('Version 2')).toBeTruthy()
    await write(user, { ...SCHEMA, title: 'Reach us' })
    expect(screen.getByText('Version 2, with changes not published')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Contact us changed' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Leave v1' })).toBeTruthy()

    await write(user, SCHEMA)
    expect(screen.getByText('Version 2')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Contact us v2' })).toBeTruthy()

    await write(user, { ...SCHEMA, title: 'Reach us' })
    await publishChanged(user)
    expect(await screen.findByText('Version 3')).toBeTruthy()
  })

  // A reload is one key away and a phone does it by itself. What was written went without a word.
  test('is asked about before the page is closed, and nothing else is', async () => {
    const user = await openForm({ calls: [] })
    await screen.findByText('Version 2')
    expect(asksBeforeClosing()).toBe(false)
    await write(user, { ...SCHEMA, title: 'Reach us' })
    expect(asksBeforeClosing()).toBe(true)
    await publishChanged(user)
    await screen.findByText('Version 3')
    // The page takes the question back a moment after it says so, and the answer came from the server, so
    // nothing here waits for that.
    await waitFor(() => expect(asksBeforeClosing()).toBe(false))
  })

  // Signing out throws it away for good, which is right for whoever comes next, and stood one press from it.
  test('and before somebody signs out, who is asked nothing where all is published', async () => {
    const user = await openForm({ calls: [] })
    await write(user, { ...SCHEMA, title: 'Reach us' })
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const asked = screen.getByRole('group', { name: 'Sign out?' })
    expect(asked.textContent).toContain('“Contact us” has changes that are not published')
    expect(document.activeElement).toBe(within(asked).getByRole('button', { name: 'Stay' }))
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('group', { name: 'Sign out?' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sign out' }))

    // Escape is staying as well.
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Sign out?' })).toBeNull()

    // Published while it stands, the question is none: "0 forms have changes", and it came back with the next one.
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await publishChanged(user)
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Sign out?' })).toBeNull())
    await write(user, { ...SCHEMA, title: 'Reach us here' })
    expect(screen.queryByRole('group', { name: 'Sign out?' })).toBeNull()

    await write(user, { ...SCHEMA, title: 'Reach us' })
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('textbox', { name: /email/i })).toBeTruthy()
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

  // Build drew the author's arrangement, and Try it and JSON drew the questions in a row under none of its
  // headings: two forms, and nothing to say which of them people would get.
  test('the form is arranged the same wherever it is drawn', async () => {
    const arranged = {
      ...SCHEMA,
      layouts: [{ name: 'web', nodes: [{ kind: 'section', label: 'Who you are', children: [{ kind: 'field', path: 'email' }] }] }],
    }
    const user = await openForm({ calls: [], document: arranged })
    for (const view of ['Build', 'JSON', 'Try it']) {
      await user.click(await screen.findByRole('button', { name: view }))
      expect(await screen.findByRole('group', { name: 'Who you are' }), view).toBeTruthy()
    }
  })

  // It is what is published, and somebody who had just changed a question looked for the change in it.
  // And it is the version the server handed out, which was called the one the form was opened at.
  test('and Try it says so where what is being written is not in it', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Try it' }))
    await screen.findByLabelText(/Email/)
    expect(screen.queryByText(/not in it/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'JSON' }))
    fireEvent.change(await screen.findByLabelText('Schema'), { target: { value: JSON.stringify({ ...SCHEMA, title: 'Reach us' }) } })
    await user.click(screen.getByRole('button', { name: 'Try it' }))
    expect(await screen.findByText(/This is version 2.*not in it/)).toBeTruthy()

    // Somebody else has published since.
    stub.current = { version: 5, schema: SCHEMA }
    await user.click(screen.getByRole('button', { name: 'JSON' }))
    await user.click(screen.getByRole('button', { name: 'Try it' }))
    expect(await screen.findByText(/This is version 5.*not in it/)).toBeTruthy()
  })

  // Publish stands over them, and each had asked the server before it: the old form stood under "Version 3 is
  // published.", and the server refused what was filled in there.
  test('Try it and History are of the version that has just been published', async () => {
    const user = await openForm({ calls: [] })
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    const wider = { ...SCHEMA, model: { fields: [...SCHEMA.model.fields, { key: 'phone', type: 'text', label: 'Phone' }] } }
    fireEvent.change(await screen.findByLabelText('Schema'), { target: { value: JSON.stringify(wider) } })
    await user.click(screen.getByRole('button', { name: 'Try it' }))
    await screen.findByLabelText(/Email/)
    expect(screen.queryByLabelText('Phone')).toBeNull()
    await publishChanged(user)
    expect(await screen.findByLabelText('Phone')).toBeTruthy()

    cleanup()
    const again = await openForm({ calls: [] })
    await again.click(await screen.findByRole('button', { name: 'History' }))
    const listed = async () =>
      within(await screen.findByRole('table'))
        .getAllByText(/^v\d$/)
        .map(({ textContent }) => textContent)
    expect(await listed()).toEqual(['v1', 'v2'])
    await again.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByText('Version 3')
    expect(await listed()).toEqual(['v3', 'v1', 'v2'])
  })

  // "No responses yet." stood over a form with answers while they were on their way, and for good where the
  // server had failed. Somebody who reads that goes and asks people to fill it in again.
  test.each([
    ['Responses', '/submissions', 'The responses could not be loaded.', 'No responses yet.', 'ada@example.ch'],
    ['History', '/versions', 'The versions could not be loaded.', /Nothing published yet/, 'v1'],
  ] as const)('%s that did not load are not called none', async (place, address, failed, none, there) => {
    const stub: Stub = { calls: [], failing: [address] }
    const user = await openForm(stub)
    await screen.findByText('Version 2')
    fireEvent.click(screen.getByRole('button', { name: place }))
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByText(none)).toBeNull()
    expect((await screen.findByText(failed)).closest('[role="alert"]')).toBeTruthy()
    expect(screen.queryByText(none)).toBeNull()

    stub.failing = []
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    // The button goes, and the focus stays where the answer comes.
    expect(document.activeElement).not.toBe(document.body)
    const came = await screen.findByText(there)
    expect(document.activeElement?.contains(came)).toBe(true)
    expect(screen.queryByText(failed)).toBeNull()
  })

  // The counts are a second question to the server, and each can fail alone.
  test('and responses that could not be counted, or continued, say so beside those that are there', async () => {
    const stub: Stub = { calls: [], pagedByOne: true, failing: ['/summary'] }
    const user = await openForm(stub)
    await screen.findByText('Version 2')
    await user.click(screen.getByRole('button', { name: 'Responses' }))
    expect(await screen.findByText('ada@example.ch')).toBeTruthy()
    expect((await screen.findByText('The responses could not be counted.')).getAttribute('role')).toBe('alert')
    await user.click(screen.getByRole('button', { name: 'Together' }))
    expect(screen.getAllByText('The responses could not be counted.')).toHaveLength(1)
    stub.failing = []
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Summary of version 2' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'One by one' }))

    stub.failing = ['/submissions']
    await user.click(screen.getByRole('button', { name: 'Show more responses' }))
    expect(await screen.findByText('The next responses could not be loaded.')).toBeTruthy()
    expect(screen.getByText('ada@example.ch')).toBeTruthy()
    stub.failing = []
    await user.click(screen.getByRole('button', { name: 'Show more responses' }))
    expect(await screen.findByText('old@example.ch')).toBeTruthy()
    expect(screen.queryByText('The next responses could not be loaded.')).toBeNull()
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

    await user.click(await screen.findByRole('button', { name: /Download CSV/ }))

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

    await user.click(await screen.findByRole('button', { name: /Download CSV/ }))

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
    // The last page says so, and offers no more. The button went with it, so the focus goes to the first of
    // the new ones, where the reading goes on.
    expect(screen.queryByRole('button', { name: 'Show more responses' })).toBeNull()
    expect(document.activeElement).toBe(screen.getAllByRole('heading', { level: 3 })[1])
  })

  // The answers came after a count of every question, a window further down, under a time as a machine writes
  // it. Somebody who opens this place has come to read what was answered.
  test('the answers come first, each under the day it was sent', async () => {
    const user = await openForm({ calls: [] })
    await user.click(await screen.findByRole('button', { name: 'Responses' }))
    const [newest, older] = within(await screen.findByRole('list', { name: 'Responses, the newest first' })).getAllByRole('listitem')
    // On whatever day and at whatever hour that was where the reader is, and the exact moment for a machine.
    expect(within(newest!).getByRole('heading', { level: 3 }).textContent).toMatch(/^(19|2[01]) September 2026 at \d\d:\d\d$/)
    expect(newest!.querySelector('time')?.dateTime).toBe('2026-09-20T10:00:00Z')
    expect(within(newest!).getByText('ada@example.ch')).toBeTruthy()
    expect(within(older!).getByText('Version 1')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /^Summary/ })).toBeNull()
    // All there are, where the list holds what has been asked for so far.
    expect(await screen.findByText('42 responses')).toBeTruthy()
  })

  // A file with a heading and nothing in it, and a choice between two ways to read nothing.
  test('and a form nobody has answered offers nothing to read them with', async () => {
    const stub: Stub = { calls: [], unanswered: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))
    expect(await screen.findByText('No responses yet.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Download CSV/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Together' })).toBeNull()

    // The page asks when it is opened, and one that came since was not there until it was loaded again.
    stub.unanswered = false
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('ada@example.ch')).toBeTruthy()
    expect(document.activeElement).not.toBe(document.body)
  })

  // Two presses brought the same page twice, over a number that said otherwise. And whoever had gone on reading was
  // taken away from it when the page came.
  test('the next page comes once, and takes nobody with it who has gone elsewhere', async () => {
    const stub: Stub = { calls: [], pagedByOne: true }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))
    const more = await screen.findByRole('button', { name: 'Show more responses' })
    await screen.findByText('42 responses')
    let release = (): void => undefined
    stub.pageHeld = new Promise((resolve) => (release = resolve))
    fireEvent.click(more)
    fireEvent.click(more)
    expect(more.textContent).toBe('Loading…')
    const elsewhere = screen.getByRole('button', { name: 'Download CSV' })
    elsewhere.focus()
    release()
    expect(await screen.findByText('old@example.ch')).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
    expect(document.activeElement).toBe(elsewhere)

    // They are still there after a look at the counts, which had put them back to the first page.
    await user.click(screen.getByRole('button', { name: 'Together' }))
    await user.click(screen.getByRole('button', { name: 'One by one' }))
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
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

  // The responses together (0206), version by version, each against the questions it answered.
  test('and together, each version’s summarised question by question', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'Responses' }))
    await user.click(await screen.findByRole('button', { name: 'Together' }))

    const current = await screen.findByRole('region', { name: 'Summary of version 2' })
    // In the place of the responses, and not over them.
    expect(screen.queryByRole('list', { name: 'Responses, the newest first' })).toBeNull()
    expect(within(current).getByText(/1 response to version 2/)).toBeTruthy()
    expect(within(current).getByRole('listitem').textContent).toBe('Email 1 answered')
    // Each version on its own, against its own questions (0207), and as the server counted it
    // (0223): 41 responses where the listing holds one.
    const older = await screen.findByRole('region', { name: 'Summary of version 1' })
    expect(within(older).getByRole('listitem').textContent).toBe('E-mail address 41 answered')
    expect(within(older).getByText(/41 responses to version 1/)).toBeTruthy()
    expect(stub.calls.some((call) => call.url.endsWith('/f/contact/summary'))).toBe(true)
    // It is asked for once, however often somebody goes from one to the other.
    await user.click(screen.getByRole('button', { name: 'One by one' }))
    await user.click(screen.getByRole('button', { name: 'Together' }))
    expect(stub.calls.filter((call) => call.url.endsWith('/f/contact/summary'))).toHaveLength(1)

    // Whoever looks at the counts and has them counted again went back to the first response.
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('region', { name: 'Summary of version 2' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Together' }).getAttribute('aria-pressed')).toBe('true')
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

    // Said where a screen reader hears it, and under the bar the button stands in: it stood at the end of a
    // column that is longer than the window, and people pressed again.
    await waitFor(() => expect(screen.getByRole('status', { name: 'Publishing' }).textContent).toBe('Version 3 is published.'))
    expect(screen.getByText('Version 3')).toBeTruthy()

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
    expect((await screen.findByRole('alert')).textContent).toMatch(/canton is not a field/)
    expect(screen.getByText('Version 2')).toBeTruthy()

    // Read, and put away, with the focus back on what brought it.
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(/canton is not a field/)).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Publish' }))
  })

  // It stood in Build and in JSON, and whoever had just translated the form went looking for it.
  test('is one press from every view and place, and there once', async () => {
    const user = await openForm({ calls: [] })
    await screen.findByText('Version 2')
    for (const where of ['Build', 'Languages', 'Try it', 'JSON', 'Responses', 'History']) {
      await user.click(screen.getByRole('button', { name: where }))
      expect(screen.getAllByRole('button', { name: 'Publish' }), where).toHaveLength(1)
    }
  })

  // What people do next, each from where it is said, and the focus with them: the button they pressed is gone.
  test.each([
    ['Try it', 'Try it'],
    ['See responses', 'Responses'],
  ])('offers what comes next: %s', async (offered, where) => {
    const user = await openForm({ calls: [] })
    await screen.findByText('Version 2')
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    const said = await screen.findByText('Version 3 is published.')
    await user.click(within(said.closest('section')!).getByRole('button', { name: offered }))
    const there = screen.getByRole('button', { name: where })
    expect(there.getAttribute(where === 'Responses' ? 'aria-current' : 'aria-pressed')).toBe(where === 'Responses' ? 'page' : 'true')
    expect(document.activeElement).toBe(there)
    expect(screen.queryByText('Version 3 is published.')).toBeNull()
  })

  // "Version 3 is published." over a form that has been written in since says something else.
  test('and is no longer said once the form is another', async () => {
    const user = await openForm({ calls: [] })
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByText('Version 3 is published.')
    fireEvent.change(await screen.findByLabelText('Schema'), { target: { value: JSON.stringify({ ...SCHEMA, title: 'Reach us' }) } })
    expect(screen.queryByText('Version 3 is published.')).toBeNull()
  })

  // The list is asked for again after a publish. That it did not come was said as "It was not published", of a form
  // that was.
  test.each(['fails', 'finds the session over'])('worked, whatever the list does: it %s', async (how) => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await screen.findByText('Version 2')
    let release = (): void => undefined
    stub.publishHeld = new Promise((resolve) => (release = resolve))
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    // And it is seen that something is under way.
    expect(screen.getByRole('status', { name: 'Under way' }).textContent).toBe('Publishing…')
    expect(screen.getAllByText('Publishing…')).toHaveLength(2)
    if (how === 'fails') stub.failing = ['/forms']
    else stub.sessionOver = true
    release()
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
    expect(screen.queryByText(/not published/)).toBeNull()
  })

  // An answer can be lost when the form has been stored already, so that it was not is more than the page knows.
  test('is not called refused where no answer came', async () => {
    const user = await openForm({ calls: [], publishLost: true })
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/No answer came, so it is not known/)
  })

  // The form was another by the time the answer came, and the answer was not shown at all.
  test('is said to whoever went on writing meanwhile, until the next change', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    let release = (): void => undefined
    stub.publishHeld = new Promise((resolve) => (release = resolve))
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    const write = (title: string) => fireEvent.change(screen.getByLabelText('Schema'), { target: { value: JSON.stringify({ ...SCHEMA, title }) } })
    write('Reach us')
    release()
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
    expect(screen.getByText('Version 3, with changes not published')).toBeTruthy()
    write('Reach us here')
    expect(screen.queryByText('Version 3 is published.')).toBeNull()
    // Nor does it come back with the document that was published.
    fireEvent.change(screen.getByLabelText('Schema'), { target: { value: JSON.stringify(SCHEMA) } })
    expect(screen.queryByText('Version 3 is published.')).toBeNull()
  })

  // Pressed again while the server was at it, it published twice, and the second was told that somebody else had.
  test('is sent once, however often it is pressed', async () => {
    const stub: Stub = { calls: [] }
    await openForm(stub)
    const publish = await screen.findByRole('button', { name: 'Publish' })
    fireEvent.click(publish)
    fireEvent.click(publish)
    await screen.findByText('Version 3')
    expect(stub.calls.filter(({ method, url }) => method === 'POST' && url.endsWith('/forms'))).toHaveLength(1)
  })

  test('source that is not JSON at all is refused before it is sent', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))

    const editor = await screen.findByLabelText<HTMLTextAreaElement>('Schema')
    fireEvent.change(editor, { target: { value: 'not json' } })
    await user.click(screen.getByRole('button', { name: /Publish/i }))

    // The button was grey, which says that something is wrong and not what.
    expect(screen.getByRole('alert').textContent).toMatch(/cannot be published as it is.*JSON/)
    expect(stub.calls.some((call) => call.method === 'POST' || call.method === 'PUT')).toBe(false)
  })

  test('nor is a document the spec refuses, which is told by what is wrong with it', async () => {
    const stub: Stub = { calls: [] }
    const user = await openForm(stub)
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    fireEvent.change(await screen.findByLabelText('Schema'), { target: { value: JSON.stringify({ ...SCHEMA, model: { fields: [{ key: 'a' }] } }) } })
    await user.click(screen.getByRole('button', { name: 'Languages' }))
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(screen.getByRole('alert').textContent).toMatch(/cannot be published as it is.*\/model\/fields/)
    expect(stub.calls.some((call) => call.method === 'POST')).toBe(false)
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
    // The preview was built with no roles at all: the engine refused a sound document calling hasRole,
    // which a server with its senders' roles publishes (0263). Nobody is filling a preview in, so it says
    // no role.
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
    await publishChanged(user)
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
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
