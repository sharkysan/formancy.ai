import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { diffSchemas, schemaHash } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { App } from './app.js'
import { setToken } from './api.js'
import type { ResponsesTried } from './api.js'

/**
 * What a publish would come to, between the button and the version that is there for good (0306).
 *
 * Against a small server that behaves as the real one does: it knows which version is out, refuses a publish made from another, and
 * compares the two documents with the real comparison. So what the page says is about the form that is in it.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value?: string; onChange?: (next: string) => void }) => (
    <textarea aria-label="Schema" value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} />
  ),
}))

const V2: FormSchema = {
  specVersion: '1',
  id: 'contact',
  title: 'Contact us',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email' },
      { key: 'phone', type: 'text', label: 'Telephone' },
    ],
  },
}
const withField = (key: string, label: string): FormSchema => ({ ...V2, model: { fields: [...V2.model.fields, { key, type: 'text', label }] } })
const REQUIRED: FormSchema = { ...V2, model: { fields: [V2.model.fields[0]!, { ...V2.model.fields[1]!, required: true }] } }

const NONE: ResponsesTried = { tried: 0, more: false, refused: 0, refusedEitherWay: 0, because: [] }

/** The server: what is out, what was asked of it, and what it is told to say of the responses. */
function serve(
  more: { answers?: ResponsesTried; warnings?: string[]; fails?: 404 | 500 | 504 | 'unreachable'; beforeEachLook?: () => void; losesAnswer?: boolean } = {},
) {
  const server = {
    out: { version: 2, schema: V2 },
    asked: [] as Array<{ url: string; schema: FormSchema; basedOn: string | undefined }>,
    /** What it says of a document that can be published over nothing, where it is asked with the version that is out. */
    refuse: undefined as object | undefined,
    /** Something that happens while it works on a publish. */
    beforeAnswer: undefined as (() => void) | undefined,
  }
  const json = (value: unknown, status = 200): Response => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
  const current = () => ({ version: server.out.version, schemaHash: schemaHash(server.out.schema), schema: server.out.schema })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && url.includes('/forms')) {
        const { schema } = JSON.parse(init.body as string) as { schema: FormSchema }
        const basedOn = (init.headers as Record<string, string>)['x-formancy-schema-hash']
        server.asked.push({ url: url.replace(/^.*\/forms/, '/forms'), schema, basedOn })
        const looking = url.endsWith('/preview')
        if (looking && more.fails === 'unreachable') throw new TypeError('Failed to fetch')
        if (looking && typeof more.fails === 'number') return new Response('<h1>Something else</h1>', { status: more.fails })
        if (looking) more.beforeEachLook?.()
        else server.beforeAnswer?.()
        if (basedOn !== current().schemaHash && schemaHash(schema) !== current().schemaHash)
          return json({ error: 'FORM_VERSION_CHANGED', current: current() }, 409)
        if (server.refuse !== undefined) return json(server.refuse, 409)
        if (looking) {
          const answers = more.answers ?? NONE
          // As the real one: the document that is out is out, whichever version it says it was made from.
          if (schemaHash(schema) === current().schemaHash)
            return json({ version: server.out.version, alreadyOut: true, schemaHash: schemaHash(schema), warnings: [], changes: [] })
          return json({
            version: server.out.version + 1,
            schemaHash: schemaHash(schema),
            warnings: more.warnings ?? [],
            changes: diffSchemas(server.out.schema, schema),
            answers,
          })
        }
        if (schemaHash(schema) !== current().schemaHash) server.out = { version: server.out.version + 1, schema }
        if (more.losesAnswer === true) {
          more.losesAnswer = false
          throw new TypeError('Failed to fetch')
        }
        return json({ version: server.out.version, schemaHash: schemaHash(schema) }, 201)
      }
      if (url.endsWith('/forms')) return json({ forms: [{ path: 'contact', title: 'Contact us', version: 2, schemaHash: 'x' }] })
      if (url.endsWith('/f/contact')) return json(current())
      return json({}, 404)
    }),
  )
  return server
}

const source = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' })
const write = (schema: FormSchema) => fireEvent.change(source(), { target: { value: JSON.stringify(schema) } })
const publishButton = () => screen.getByRole('button', { name: 'Publish' })
const panel = (name: RegExp) => screen.findByRole('region', { name })
const lines = (within_: HTMLElement) =>
  within(within_)
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent)

/** The form open in the view that shows its document, which a test can write in one go. */
async function open() {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: /Contact us/ }, { timeout: 5000 }))
  await user.click(await screen.findByRole('button', { name: 'JSON' }))
  await screen.findByRole('textbox', { name: 'Schema' })
  return user
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  setToken(`e30.${btoa(JSON.stringify({ sub: 'ada@example.ch' }))}.sig`)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('publishing a form that is out already', () => {
  test('says what would change first, and publishes nothing until it is told to', async () => {
    // A version is there for good, and the first to see what it did were the people who opened the form next.
    const server = serve()
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())

    const asked = await panel(/^Publish version 3\?$/)
    expect(lines(asked)).toEqual(['New question: “Note”.'])
    expect(asked.textContent).toContain('What changes against version 2:')
    expect(document.activeElement).toBe(within(asked).getByRole('heading', { name: 'Publish version 3?' }))
    expect(server.out.version).toBe(2)

    await user.click(within(asked).getByRole('button', { name: 'Publish version 3' }))
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /Publish version/ })).toBeNull()
    expect(server.asked.map(({ url }) => url)).toEqual(['/forms/preview', '/forms'])
    expect(server.out.schema.model.fields).toHaveLength(3)
    // The button that was pressed is gone, and with it the place of whoever pressed it with a key.
    expect(document.activeElement).toBe(publishButton())
  })

  test('can be left for now, and what was shown goes with the next change', async () => {
    const server = serve()
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    await user.click(within(await panel(/Publish version 3/)).getByRole('button', { name: 'Not yet' }))
    expect(screen.queryByRole('region', { name: /Publish version/ })).toBeNull()
    expect(document.activeElement).toBe(publishButton())

    // Pressed under a list of changes that is not the form's any more, the button would publish what nobody was shown.
    await user.click(publishButton())
    await panel(/Publish version 3/)
    write(withField('fax', 'Fax'))
    expect(screen.queryByRole('region', { name: /Publish version/ })).toBeNull()
    expect(server.out.version).toBe(2)
  })

  test('asks nothing where nothing has changed', async () => {
    const server = serve()
    const user = await open()
    await user.click(publishButton())
    await waitFor(() => expect(server.asked.map(({ url }) => url)).toEqual(['/forms']))
    expect(screen.queryByRole('region', { name: /Publish version/ })).toBeNull()
  })

  // It published at once then, over somebody else's as well, or could not be got to publish at all: the look is a help and no condition.
  test.each([404, 500, 504, 'unreachable'] as const)('says what it knows where the server cannot be asked, and can be published: %s', async (fails) => {
    const server = serve({ fails })
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    const asked = await panel(/^Publish version 3\?$/)
    expect(lines(asked)).toEqual(['New question: “Note”.'])
    expect(asked.textContent).toContain('How the responses there are would fare could not be found out.')
    expect(server.out.version).toBe(2)
    await user.click(within(asked).getByRole('button', { name: 'Publish version 3' }))
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
  })

  test('and shows both even so where somebody else was first', async () => {
    const server = serve({ fails: 404 })
    const user = await open()
    server.out = { version: 3, schema: withField('fax', 'Fax') }
    write(withField('note', 'Note'))
    await user.click(publishButton())
    await user.click(within(await panel(/^Publish version 3\?$/)).getByRole('button', { name: 'Publish version 3' }))
    const asked = await panel(/^Somebody else has published version 3/)
    expect(lines(asked)).toEqual(['New question: “Fax”.', '“Fax” is no longer asked. The answers given so far are kept.', 'New question: “Note”.'])
    expect(server.out.version).toBe(3)
  })

  test('says that it is published where it was, and only the answer was lost', async () => {
    // "Press Publish again", it says then, and there it offered version 4 of what was version 3 already, with nothing that would change.
    const server = serve({ losesAnswer: true })
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    await user.click(within(await panel(/Publish version 3/)).getByRole('button', { name: 'Publish version 3' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/not known whether it was published/))
    await user.click(publishButton())
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
    expect(server.out.version).toBe(3)
  })

  test('is published by the same button too, once somebody has had time to read', async () => {
    // Whoever corrects a word five times a day presses the button they know, and it showed them the same again.
    const server = serve()
    const user = await open()
    write(withField('note', 'Note'))
    await user.dblClick(publishButton())
    await panel(/Publish version 3/)
    await user.click(publishButton())
    expect(server.out.version).toBe(2)
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 1_500)
    await user.click(publishButton())
    expect(await screen.findByText('Version 3 is published.')).toBeTruthy()
    vi.restoreAllMocks()
  })

  test('is put away with Escape, and says to a screen reader what its button does', async () => {
    serve({ answers: { ...NONE, tried: 3 } })
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    const button = within(await panel(/Publish version 3/)).getByRole('button', { name: 'Publish version 3' })
    // From the heading the next stop is the button, past every sentence: it was agreed to without having been heard.
    const said = button
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
    expect(said.join(' ')).toMatch(/All 3 responses would still be accepted.*New question: “Note”/)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: /Publish version/ })).toBeNull()
    expect(document.activeElement).toBe(publishButton())
  })

  test('folds a long list, and keeps what the server thinks worth checking in sight', async () => {
    serve({ warnings: ['A rule reads a field that is not there.'] })
    const user = await open()
    write({ ...V2, model: { fields: [...V2.model.fields, ...'abcdefghi'.split('').map((key) => ({ key, type: 'text' as const, label: key.toUpperCase() }))] } })
    await user.click(publishButton())
    const asked = await panel(/Publish version 3/)
    expect(within(asked).getByText('3 more, which matter to no answer').closest('details')!.open).toBe(false)
    expect(within(asked).getByText('A rule reads a field that is not there.').closest('details')).toBeNull()
  })
})

describe('what it would mean for the responses there are', () => {
  const said = async (answers: ResponsesTried) => {
    serve({ answers })
    const user = await open()
    write(REQUIRED)
    await user.click(publishButton())
    return (await panel(/Publish version 3/)).textContent
  }

  test('is said with how many, and for which question, in words', async () => {
    const text = await said({ ...NONE, tried: 200, more: true, refused: 3, because: [{ path: 'phone', code: 'required', responses: 3 }] })
    expect(text).toContain(
      '3 of the newest 200 responses would no longer be accepted. They stay as they are, but whoever answers like that from now on is stopped:',
    )
    expect(text).toContain('“Telephone”: This question needs an answer. 3 responses.')
  })

  test.each<[ResponsesTried, string]>([
    [NONE, 'Nobody has answered yet, so no response is affected.'],
    [{ ...NONE, tried: 1 }, 'The one response there is would still be accepted.'],
    [{ ...NONE, tried: 34 }, 'All 34 responses would still be accepted.'],
    [{ ...NONE, tried: 200, more: true }, 'The newest 200 responses would still be accepted.'],
    // Refused today whatever is published, for a day that has gone by: that they would be accepted is not so.
    [{ ...NONE, tried: 20, refusedEitherWay: 4 }, 'None of the 20 responses would be refused for what changes.'],
    [{ ...NONE, more: true }, 'How the responses there are would fare could not be found out.'],
    [
      { ...NONE, tried: 1, refused: 1, because: [{ path: 'phone', code: 'required', responses: 1 }] },
      'The one response there is would no longer be accepted. It stays as it is,',
    ],
    [
      { ...NONE, tried: 5, refused: 5, because: [{ path: 'phone', code: 'required', responses: 5 }] },
      'None of the 5 responses would be accepted any more. They stay',
    ],
    [
      {
        ...NONE,
        tried: 9,
        refused: 3,
        because: [
          { path: 'phone', code: 'required', responses: 3 },
          { path: 'email', code: 'email', responses: 2 },
        ],
      },
      'Some of them for more than one reason.',
    ],
  ])('and for %o', async (answers, sentence) => {
    expect(await said(answers)).toContain(sentence)
  })
})

describe('a form that somebody else has published meanwhile', () => {
  const overtaken = async () => {
    const server = serve()
    const user = await open()
    server.out = { version: 3, schema: withField('fax', 'Fax') }
    write(withField('note', 'Note'))
    await user.click(publishButton())
    return { server, user, asked: await panel(/^Somebody else has published version 3 since you opened this form$/) }
  }

  // It said that somebody had, and to compare the two before publishing again. There was nothing to compare them with, and each
  // further press said the same: the one way on was to load the page again and lose what one had written.
  test('is shown with what they changed, and what publishing this would undo', async () => {
    const { asked } = await overtaken()
    expect(lines(asked)).toEqual(['New question: “Fax”.', '“Fax” is no longer asked. The answers given so far are kept.', 'New question: “Note”.'])
  })

  test('can be published over theirs, by somebody who has seen it', async () => {
    const { server, user, asked } = await overtaken()
    await user.click(within(asked).getByRole('button', { name: 'Publish mine as version 4' }))
    expect(await screen.findByText('Version 4 is published.')).toBeTruthy()
    expect(server.out.schema.model.fields.map(({ key }) => key)).toEqual(['email', 'phone', 'note'])
  })

  test('or gone on with as theirs, and what one had can be had back', async () => {
    const { server, user, asked } = await overtaken()
    await user.click(within(asked).getByRole('button', { name: 'Go on with theirs' }))
    expect(source().value).toContain('Fax')
    expect(source().value).not.toContain('Note')
    // By what it was: whoever wants to do it again in theirs would have to know it by heart.
    const aside = screen.getByRole('region', { name: 'Set aside' })
    expect(lines(aside)).toEqual(['New question: “Note”.'])

    await user.click(within(aside).getByRole('button', { name: 'Bring it back' }))
    expect(source().value).toContain('Note')
    expect(screen.queryByRole('region', { name: 'Set aside' })).toBeNull()
    // Compared with theirs from here on, which was seen: no second refusal for the same publish of somebody else's.
    await user.click(publishButton())
    expect(lines(await panel(/^Publish version 4\?$/))).toEqual(['“Fax” is no longer asked. The answers given so far are kept.', 'New question: “Note”.'])
    expect(server.out.version).toBe(3)
  })

  test('is theirs in the builder as well, which holds a document of its own', async () => {
    // It went on showing the one it had been opened with, under the title and the version of theirs, and the next change there would have
    // put all of it over theirs without a word.
    const { server, user, asked } = await overtaken()
    await user.click(screen.getByRole('button', { name: 'Build' }))
    const fields = () =>
      within(screen.getByRole('tree'))
        .getAllByRole('treeitem')
        .map(({ textContent }) => textContent)
    await waitFor(() => expect(fields()).toEqual(['Email', 'Telephone', 'Note']))
    await user.click(within(asked).getByRole('button', { name: 'Go on with theirs' }))
    await waitFor(() => expect(fields()).toEqual(['Email', 'Telephone', 'Fax']))
    await user.click(screen.getByRole('button', { name: 'Bring it back' }))
    await waitFor(() => expect(fields()).toEqual(['Email', 'Telephone', 'Note']))
    expect(server.out.version).toBe(3)
  })

  test('and nothing that was written is lost on the way: the two change places, and leaving is asked about', async () => {
    // Brought back, what one had took the place of what had been written since in theirs, which was gone with its undo. And with one's own
    // set aside the page could be closed and the session ended without a question.
    const { server, user, asked } = await overtaken()
    await user.click(within(asked).getByRole('button', { name: 'Go on with theirs' }))
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(closing()).toBe(true)

    write({ ...server.out.schema, title: 'Reach us' })
    await user.click(screen.getByRole('button', { name: 'Bring it back' }))
    expect(source().value).toContain('Note')
    expect(lines(screen.getByRole('region', { name: 'Set aside' }))).toEqual(['The form is called “Reach us” now. It was “Contact us”.'])
    await user.click(screen.getByRole('button', { name: 'Bring it back' }))
    expect(source().value).toContain('Reach us')

    // And a third version in between puts a second one beside the first.
    server.out = { version: 4, schema: withField('pager', 'Pager') }
    await user.click(publishButton())
    await user.click(within(await panel(/^Somebody else has published version 4/)).getByRole('button', { name: 'Go on with theirs' }))
    expect(screen.getAllByRole('region', { name: 'Set aside' })).toHaveLength(2)

    // Dropped for good by whoever presses twice, and not by one press.
    const drop = screen.getAllByRole('button', { name: 'Drop it' })[0]!
    await user.click(drop)
    expect(screen.getAllByRole('region', { name: 'Set aside' })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Drop it for good' }))
    expect(screen.getAllByRole('region', { name: 'Set aside' })).toHaveLength(1)
  })

  test('nor what is half written in the JSON view, which is no document yet', async () => {
    // It was no form to compare, so nothing of it was kept, and the text was gone with one press.
    const { server, user, asked } = await overtaken()
    await user.click(within(asked).getByRole('button', { name: 'Go on with theirs' }))
    for (const half of ['{ "title": "Half', '{ "title": "No questions" }']) {
      fireEvent.change(source(), { target: { value: half } })
      await user.click(screen.getByRole('button', { name: 'Bring it back' }))
      expect(source().value).toContain('Note')
      expect(lines(screen.getByRole('region', { name: 'Set aside' }))).toEqual(['What you had in the JSON view, which is not a form yet.'])
      await user.click(screen.getByRole('button', { name: 'Bring it back' }))
      expect(source().value).toBe(half)
    }
    expect(server.out.version).toBe(3)
  })

  test('is shown for what it is to somebody who has changed nothing, or whose form was a version before', async () => {
    // "It is version 2 again, word for word", it said, and not that there was a version 3 of somebody else's.
    const server = serve()
    const user = await open()
    server.out = { version: 3, schema: withField('fax', 'Fax') }
    const before = server.refuse
    server.refuse = { error: 'already_published', version: 2 }
    await user.click(publishButton())
    const asked = await panel(/^Somebody else has published version 3/)
    expect(asked.textContent).toContain('It is version 2 again, word for word')
    expect(within(asked).queryByRole('button', { name: /^Publish/ })).toBeNull()
    await user.click(within(asked).getByRole('button', { name: 'Go on with theirs' }))
    expect(source().value).toContain('Fax')
    // Nothing of one's own was in it.
    expect(screen.queryByRole('region', { name: 'Set aside' })).toBeNull()
    server.refuse = before
  })

  test('is said to somebody who has gone on writing while theirs was refused', async () => {
    // The page went back to "with changes not published", which is how it looks when a publish has worked and one writes on.
    const server = serve()
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    const asked = await panel(/^Publish version 3\?$/)
    server.out = { version: 3, schema: withField('fax', 'Fax') }
    server.beforeAnswer = () => write(withField('note', 'Notes'))
    await user.click(within(asked).getByRole('button', { name: 'Publish version 3' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Somebody else published this form while you were editing it/))
  })

  test('is shown anew where they publish between the look and the button', async () => {
    const server = serve()
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    const asked = await panel(/^Publish version 3\?$/)
    server.out = { version: 3, schema: withField('fax', 'Fax') }
    await user.click(within(asked).getByRole('button', { name: 'Publish version 3' }))
    expect(await panel(/^Somebody else has published version 3/)).toBeTruthy()
    expect(server.out.version).toBe(3)
  })

  test('and is not looked at for ever where one publish follows the other', async () => {
    let version = 2
    const server = serve({
      beforeEachLook: () => {
        version += 1
        server.out = { version, schema: withField('fax', `Fax ${String(version)}`) }
      },
    })
    const user = await open()
    write(withField('note', 'Note'))
    await user.click(publishButton())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Somebody else published this form/))
    expect(server.asked.length).toBeLessThan(6)
  })
})
