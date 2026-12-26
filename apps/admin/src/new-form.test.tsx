import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { CURRENT_SPEC_VERSION } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import { App } from './app.js'
import { setToken } from './api.js'
import { TEMPLATES, documentFor } from './templates.js'

/** Whether a template's file can be had. */
const files = vi.hoisted(() => ({ gone: false }))
vi.mock('./templates.js', async (original) => {
  const real = await original<typeof import('./templates.js')>()
  return {
    ...real,
    documentFor: (wanted: Parameters<typeof real.documentFor>[0]) => (files.gone ? Promise.reject(new TypeError('Failed to fetch')) : real.documentFor(wanted)),
  }
})

/**
 * Starting a form.
 *
 * It took a path typed into a box, which is a word of the server's, and gave one question called
 * Email. Eighteen forms people really use were in the repository, in three languages, and the one
 * place a form is made did not know of them.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value?: string; onChange?: (next: string) => void }) => (
    <textarea aria-label="Schema" value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} />
  ),
}))

interface Sent {
  path: string
  schema: { id: string; title: string }
  /** The version it says it was made from. */
  basedOn: string | undefined
}

/** A server with one form, `contact`, that takes what is published where it is free. */
function serve(): { published: Sent[]; publishedByOthers: (path: string, title: string) => void; hold: () => () => void; noList: () => void } {
  const published: Sent[] = []
  const forms = [{ path: 'contact', title: 'Contact us', version: 2, schemaHash: 'h2' }]
  let held: Promise<void> = Promise.resolve()
  let listed = true
  const documentAt = (path: string, title: string) => ({
    specVersion: '1',
    id: path,
    title,
    model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
      if (url.endsWith('/auth/login')) return json({ token: sessionOf((JSON.parse(init!.body as string) as { email: string }).email) })
      if (url.endsWith('/forms') && init?.method === 'POST') {
        const { path, schema } = JSON.parse(init.body as string) as Sent
        const basedOn = (init.headers as Record<string, string>)['x-formancy-schema-hash']
        const there = forms.find((form) => form.path === path)
        if (there !== undefined && basedOn !== there.schemaHash) {
          return json(
            { error: 'FORM_VERSION_CHANGED', current: { version: there.version, schemaHash: there.schemaHash, schema: documentAt(path, there.title) } },
            409,
          )
        }
        published.push({ path, schema, basedOn })
        forms.push({ path, title: schema.title, version: 1, schemaHash: 'h1' })
        return json({ version: 1, schemaHash: 'h1' }, 201)
      }
      if (url.endsWith('/forms')) return listed ? json({ forms }) : json({ error: 'internal' }, 500)
      const asked = /\/f\/([^/]+)$/.exec(url)?.[1]
      if (asked !== undefined) {
        await held
        const form = forms.find(({ path }) => path === asked)
        if (form !== undefined) return json({ version: form.version, schemaHash: form.schemaHash, schema: documentAt(asked, form.title) })
      }
      return json({ error: 'unknown_form' }, 404)
    }),
  )
  return {
    published,
    publishedByOthers: (path, title) => forms.push({ path, title, version: 1, schemaHash: 'theirs' }),
    noList: () => {
      listed = false
    },
    hold: () => {
      let release = (): void => undefined
      held = new Promise((resolve) => (release = resolve))
      return release
    },
  }
}

const sessionOf = (who: string): string => `e30.${btoa(JSON.stringify({ sub: who }))}.sig`

async function begin(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('button', { name: /^Contact us/ })
  await user.click(screen.getByRole('button', { name: 'New form' }))
  return user
}

const name = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'What is it called?' })
const address = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Its address' })
const create = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Create' })
const language = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'In which language?' })
const written = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'JSON' }))
  return JSON.parse(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' }).value) as Record<string, unknown> & {
    i18n?: { defaultLocale: string }
  }
}

beforeEach(() => {
  sessionStorage.clear()
  setToken(sessionOf('ada@example.ch'))
  files.gone = false
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a new form', () => {
  test('is named, and its address follows the name until somebody writes one', async () => {
    serve()
    const user = await begin()
    expect(create().disabled).toBe(true)

    await user.type(name(), 'Über uns & Größe')
    expect(address().value).toBe('ueber-uns-groesse')
    await user.clear(address())
    await user.type(address(), 'about')
    await user.type(name(), '!')
    expect(address().value).toBe('about')

    await user.click(create())
    const heading = await screen.findByRole('heading', { level: 2, name: 'Über uns & Größe!' })
    // Put there: the page they pressed the button on is gone, and on a phone they stood at its end.
    await waitFor(() => expect(document.activeElement).toBe(heading))
    expect(screen.getByText('Not published yet')).toBeTruthy()
    // At the version this build speaks: at an older one the builder refuses what came since.
    expect(await written(user)).toMatchObject({ id: 'about', title: 'Über uns & Größe!', specVersion: CURRENT_SPEC_VERSION })
  })

  // Rewritten under the hand, the cursor went to the end of the box with every letter that was changed.
  test('takes an address as it is typed, and puts it in order after', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Leave request')
    await user.type(address(), 'S Day', { initialSelectionStart: 5, initialSelectionEnd: 5 })
    expect(address().value).toBe('leaveS Day-request')
    expect(screen.getByText(/the form will be at \/f\/leaves-day-request\./)).toBeTruthy()
    await user.tab()
    expect(address().value).toBe('leaves-day-request')
    // Left empty, it is the name's again: it said so and stayed empty, and nothing could be created.
    await user.clear(address())
    await user.tab()
    expect(address().value).toBe('leave-request')
  })

  test('says why a name gives no address', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'お問い合わせ')
    expect(create().disabled).toBe(true)
    expect(screen.getByText(/The name has no letters an address can have/)).toBeTruthy()
  })

  // A path the server has is that form. Created over it, the template would have been refused at the
  // publish, or, by somebody who declares nothing, have taken its place.
  test('takes no address another form has, and offers that form', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Contact')
    expect(create().disabled).toBe(true)
    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Open “Contact us”' }))
    expect(await screen.findByText('Version 2')).toBeTruthy()
  })

  // The list is as old as the page. The other's form opened in its place, and the template was gone unsaid.
  test('nor one that somebody else has taken since the list was asked for', async () => {
    const { publishedByOthers } = serve()
    const user = await begin()
    publishedByOthers('leave-request', 'Leave, by Grace')
    await user.click(screen.getByRole('radio', { name: /^Leave request/ }))
    await user.click(create())
    expect(within(await screen.findByRole('alert')).getByRole('button', { name: 'Open “Leave, by Grace”' })).toBeTruthy()
    expect(name().value).toBe('Leave request')
  })

  // Everybody who starts from one template has one address. Whoever published second had declared nothing, and
  // their form became the next version of the other's, with no word to either (0298).
  test('nor does it replace one that came there first, and it can go elsewhere', async () => {
    const { published, publishedByOthers } = serve()
    const user = await begin()
    await user.click(screen.getByRole('radio', { name: /^Leave request/ }))
    await user.click(create())
    publishedByOthers('leave-request', 'Leave, by Grace')
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/There is a form at this address now, “Leave, by Grace”/)).toBeTruthy()
    expect(published).toEqual([])
    // Theirs is in the list beside this one, and each opens its own.
    await user.click(await screen.findByRole('button', { name: 'Leave, by Grace v1' }))
    expect(await screen.findByText('Version 1')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Leave request new' }))
    expect(screen.getByText('Not published yet')).toBeTruthy()

    // From wherever that was said, and with the box open: "below" there was nothing outside the form itself.
    await user.click(screen.getByRole('button', { name: 'Responses' }))
    await user.click(screen.getByRole('button', { name: 'Give it another address' }))
    const box = screen.getByRole('textbox', { name: 'Its address' })
    expect(document.activeElement).toBe(box)
    await user.clear(box)
    await user.type(box, 'contact{Enter}')
    expect(await screen.findByText('There is a form at /f/contact already.')).toBeTruthy()
    await user.clear(box)
    await user.type(box, 'Leave of ours{Enter}')
    expect(await screen.findByText('/f/leave-of-ours')).toBeTruthy()
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(published).toMatchObject([{ path: 'leave-of-ours', basedOn: 'none', schema: { id: 'leave-of-ours', title: 'Leave request' } }]))
  })

  test('starts from a template, in the language it is asked in', async () => {
    serve()
    const user = await begin()
    await user.click(screen.getByRole('radio', { name: /^Leave request/ }))
    expect(name().value).toBe('Leave request')

    // The name was the template's and nobody's, so it follows the language, and so do the templates to choose from.
    await user.selectOptions(language(), 'Deutsch')
    expect(name().value).toBe('Abwesenheitsantrag')
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Abwesenheitsantrag/ }).checked).toBe(true)
    expect(screen.queryByRole('radio', { name: /^Leave request/ })).toBeNull()
    expect(address().value).toBe('abwesenheitsantrag')

    await user.click(create())
    expect((await screen.findAllByText('Vor- und Nachname')).length).toBeGreaterThan(0)
    expect(await written(user)).toMatchObject({
      id: 'abwesenheitsantrag',
      title: 'Abwesenheitsantrag',
      // And the others stay in it.
      i18n: { defaultLocale: 'de', messages: { en: { fullName: 'Full name' }, fr: { fullName: 'Prénom et nom' } } },
      specVersion: CURRENT_SPEC_VERSION,
    })
  })

  // The language was asked for after the template, which stood there in English: whoever makes a German form looked for theirs in another
  // language, and one that starts empty was not asked at all, and had an English question and an English button.
  test('asks for the language before anything else, and an empty form has it too', async () => {
    serve()
    const user = await begin()
    const [first] = screen.getByRole('form', { name: 'New form' }).querySelectorAll('input, select')
    expect(first).toBe(language())
    await user.selectOptions(language(), 'Français')
    await user.type(name(), 'Contact')
    await user.clear(address())
    await user.type(address(), 'nous-ecrire')
    await user.click(create())
    await screen.findByText('Not published yet')
    const document = await written(user)
    expect(document).toMatchObject({ i18n: { defaultLocale: 'fr' }, model: { fields: [{ label: 'E-mail' }] } })
    expect(validateSchema(document).valid).toBe(true)
  })

  test.each([
    ['de-CH', 'de'],
    ['fr', 'fr'],
    ['it-IT', 'en'],
  ])('and begins with the browser’s where it has it: %s', async (browsers, asked) => {
    serve()
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browsers)
    await begin()
    expect(language().value).toBe(asked)
  })

  test('and a name somebody wrote is not changed by choosing one', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Ferien')
    await user.click(screen.getByRole('radio', { name: /^Leave request/ }))
    expect(name().value).toBe('Ferien')
    // Taken away, it is nobody's again.
    await user.clear(name())
    await user.click(screen.getByRole('radio', { name: /^Expense claim/ }))
    expect(name().value).toBe('Expense claim')
  })

  // What a browser says of a file it did not get names the file, and stood there after another was chosen.
  test('says so when its template cannot be had', async () => {
    serve()
    files.gone = true
    const user = await begin()
    await user.click(screen.getByRole('radio', { name: /^Leave request/ }))
    await user.click(create())
    expect((await screen.findByRole('alert')).textContent).toBe('The template could not be fetched. Try again, and if it goes on, load this page again.')
    expect(create().disabled).toBe(false)
    await user.click(screen.getByRole('radio', { name: /^Expense claim/ }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // Each press made one, and whoever had gone on to another form was taken out of it when the answer came.
  test('is begun once, and leaves alone whoever has gone elsewhere meanwhile', async () => {
    const release = serve().hold()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Creating…' }).disabled).toBe(true)
    await user.type(name(), '{Enter}')
    await user.click(screen.getByRole('button', { name: 'Webhooks' }))
    release()
    expect(await screen.findAllByRole('button', { name: 'Parking new' })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: 'Webhooks' })).toBeTruthy()
  })

  test('and keeps what is written in it when somebody looks at another form', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(screen.getByRole('button', { name: /^Contact us/ }))
    await user.click(screen.getByRole('button', { name: 'New form' }))
    expect(name().value).toBe('Parking')
  })

  // It is theirs, as every form that is open is (0297), and one that was still being made came after the sign-out.
  test('is gone with whoever began it', async () => {
    const release = serve().hold()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    release()
    expect(screen.queryByText(/still here/)).toBeNull()
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'ada@example.ch')
    await user.type(screen.getByLabelText(/password/i), 'secret')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('No form open')).toBeTruthy()
    await screen.findByRole('button', { name: /^Contact us/ })
    expect(screen.queryByRole('button', { name: /Parking/ })).toBeNull()
  })

  // Two forms are at the address then, this one and the other's, and the button names the other's.
  test('and the other’s is what opens, where both are at the address', async () => {
    const { publishedByOthers } = serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    publishedByOthers('parking', 'Parking, by Grace')
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    await screen.findByRole('button', { name: 'Parking, by Grace v1' })

    await user.click(screen.getByRole('button', { name: 'New form' }))
    await user.type(name(), 'Parking')
    await user.click(screen.getByRole('button', { name: 'Open “Parking, by Grace”' }))
    expect(await screen.findByText('Version 1')).toBeTruthy()
  })

  // What they have to do stood there and was replaced by "GET /forms failed", which is nothing they can do.
  test('and is told so where the list cannot be had', async () => {
    const { publishedByOthers, noList } = serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    publishedByOthers('parking', 'Parking, by Grace')
    noList()
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/There is a form at this address now, “Parking, by Grace”/)).toBeTruthy()
  })

  const moving = async () => {
    const server = serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    await user.click(await screen.findByRole('button', { name: 'JSON' }))
    const release = server.hold()
    await user.click(screen.getByRole('button', { name: 'Change its address' }))
    await user.clear(screen.getByRole('textbox', { name: 'Its address' }))
    await user.type(screen.getByRole('textbox', { name: 'Its address' }), 'bays{Enter}')
    return { user, release }
  }

  // The server takes its time to say that an address is free, and the form can be written in meanwhile.
  test('moves with what was written in it while the server was asked', async () => {
    const { user, release } = await moving()
    const text = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' })
    fireEvent.change(text, { target: { value: text.value.replace('"Parking"', '"Parking bays"') } })
    release()
    expect(await screen.findByText('/f/bays')).toBeTruthy()
    expect(await written(user)).toMatchObject({ id: 'bays', title: 'Parking bays' })
  })

  // An answer that comes after it was thrown away, or after its author signed out, brought it back.
  test.each(['Leave it', 'Sign out'])('and does not when that was called off meanwhile: %s', async (off) => {
    const { user, release } = await moving()
    await user.click(screen.getByRole('button', { name: off }))
    // A form that is not published is one more reason to be asked.
    if (off === 'Sign out') {
      const asked = screen.getByRole('group', { name: 'Sign out?' })
      expect(asked.textContent).toContain('“Parking” is not published yet. It will be gone.')
      await user.click(within(asked).getByRole('button', { name: off }))
    }
    release()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText('/f/bays')).toBeNull()
    if (off === 'Leave it') expect(screen.getByText('/f/parking')).toBeTruthy()
    else expect(screen.queryByText(/still here/)).toBeNull()
  })

  // The server knows of neither, so it cannot say that the address is another's.
  test('takes no address of another that is begun', async () => {
    serve()
    const user = await begin()
    for (const called of ['Parking', 'Bicycles']) {
      await user.type(name(), called)
      await user.click(create())
      await screen.findByRole('heading', { level: 2, name: called })
      if (called === 'Parking') await user.click(screen.getByRole('button', { name: 'New form' }))
    }
    await user.click(screen.getByRole('button', { name: 'Change its address' }))
    const box = screen.getByRole('textbox', { name: 'Its address' })
    await user.clear(box)
    await user.type(box, 'parking{Enter}')
    expect(await screen.findByText('There is a form at /f/parking already.')).toBeTruthy()
  })

  // Begun by mistake, or at the wrong address, it stood in the list until the page was loaded again.
  test('can be thrown away until it is published, and is asked about first', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    await user.click(await screen.findByRole('button', { name: 'Discard this form' }))
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('button', { name: 'Parking new' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Discard this form' }))
    await user.click(screen.getByRole('button', { name: 'Discard it' }))
    expect(screen.queryByRole('button', { name: 'Parking new' })).toBeNull()
    expect(screen.getByText('No form open')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'New form' }))
  })

  // The second of two presses threw the form away: the question came with the focus on yes. And what was
  // pressed is gone afterwards, which left whoever works with the keyboard at the start of the page.
  test('is kept by whoever presses Enter twice, and leaves the focus where it was', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    const discard = () => screen.getByRole('button', { name: 'Discard this form' })
    const move = () => screen.getByRole('button', { name: 'Change its address' })
    await screen.findByText('Not published yet')
    discard().focus()
    await user.keyboard('{Enter}{Enter}')
    expect(screen.getByRole('button', { name: 'Parking new' })).toBeTruthy()
    expect(document.activeElement).toBe(discard())

    move().focus()
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Its address' }))
    await user.click(screen.getByRole('button', { name: 'Leave it' }))
    expect(document.activeElement).toBe(move())
  })

  // The server knows of no such form, and "could not be loaded" with a "Try again" would send its author looking
  // for a fault. There is none: nobody can have answered it.
  test('has no responses and no versions before it is published, and nobody is asked for them', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    await screen.findByText('Not published yet')
    const asked = vi.mocked(fetch).mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Responses' }))
    expect(screen.getByText(/No responses yet.*once it is published/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByText(/Nothing published yet/)).toBeTruthy()
    expect(vi.mocked(fetch).mock.calls.length).toBe(asked)
  })

  // "This form could not be loaded (404)", and a "Try again" that never could: the server has none to show.
  // Trying a form out before others get it is the order people do it in.
  test('can be tried before it is published, and nothing of that is sent', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    await user.click(await screen.findByRole('button', { name: 'Try it' }))
    expect(screen.getByText(/not published yet.*nothing is sent/i)).toBeTruthy()
    const asked = vi.mocked(fetch).mock.calls.length
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'ada@example.ch')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/Everything it asks for is filled in/)).toBeTruthy()
    expect(vi.mocked(fetch).mock.calls.length).toBe(asked)
    // It is not once an answer is taken out again.
    await user.clear(screen.getByRole('textbox', { name: 'Email' }))
    expect(screen.queryByText(/Everything it asks for is filled in/)).toBeNull()

    // And it is the real one as soon as there is one.
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(screen.queryByText(/nothing is sent/i)).toBeNull())
  })

  // A template is somebody else's form. What has to be changed in it stood in a catalogue no part of the admin showed, and then in one list with what
  // is only good to know, in English, whatever language the form is in.
  test('says what is still to do before it is published, apart from what is good to know, in the form’s language', async () => {
    const { published } = serve()
    const user = await begin()
    const registration = TEMPLATES.find(({ id }) => id === 'events-registration')!
    await user.selectOptions(language(), 'Deutsch')
    await user.click(screen.getByRole('radio', { name: new RegExp(`^${registration.title.de}`) }))
    await user.click(create())
    const note = await screen.findByRole('complementary', { name: 'Before you publish' })
    const said = (list: string) =>
      within(within(note).getByRole('list', { name: list }))
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent)
    expect(said('Still to do')).toEqual(registration.toDo.map(({ de }) => de))
    // On each task and not on the list, whose own name is in English and was read out as German.
    const list = within(note).getByRole('list', { name: 'Still to do' })
    expect(list.closest('[lang="de"]')).toBeNull()
    expect(
      within(list)
        .getAllByRole('listitem')
        .map(({ lang }) => lang),
    ).toEqual(registration.toDo.map(() => 'de'))
    await user.click(within(note).getByText('Good to know'))
    expect(said('Good to know')).toEqual(registration.goodToKnow.map(({ de }) => de))

    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(published).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull())
  })

  // "Before you publish" stood over it with nothing under it but a way to throw it away.
  test('and says nothing is to do where nothing is: of an empty form', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    const note = await screen.findByRole('complementary', { name: 'Not published yet' })
    expect(within(note).queryByRole('list')).toBeNull()
    expect(screen.queryByText('Before you publish')).toBeNull()
    expect(within(note).getByRole('button', { name: 'Discard this form' })).toBeTruthy()
  })

  // It was open and in no list, so somebody who went to another form could not go back to it.
  test('is in the list from the start, and once it is published as any other', async () => {
    serve()
    const user = await begin()
    await user.type(name(), 'Parking')
    await user.click(create())
    await screen.findByText('Not published yet')

    await user.click(screen.getByRole('button', { name: /^Contact us/ }))
    await screen.findByText('Version 2')
    await user.click(screen.getByRole('button', { name: 'Parking new' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Parking' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('button', { name: 'Parking v1' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Parking new' })).toBeNull()
  })
})

// A task in one language alone would stand in a list of another, and one without words as a point with nothing beside it.
test('every template says what is to do in each language it has', () => {
  for (const { id, locales, toDo, goodToKnow } of TEMPLATES) {
    for (const said of [...toDo, ...goodToKnow]) for (const locale of locales) expect(said[locale]?.trim(), `${id}, ${locale}`).toBeTruthy()
  }
})

// Each of them, in each language, as this admin would put it in front of somebody.
test('every template makes a form that can be published, in every language it has', async () => {
  expect(TEMPLATES.length).toBeGreaterThan(10)
  for (const template of TEMPLATES) {
    for (const language of template.locales) {
      const checked = validateSchema(await documentFor({ template, language, path: 'one', title: 'One' }))
      expect(checked.valid ? [] : checked.errors.map(({ message }) => message), `${template.id}, ${language}`).toEqual([])
    }
  }
})
