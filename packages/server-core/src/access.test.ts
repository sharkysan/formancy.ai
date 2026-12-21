import { describe, expect, test } from 'vitest'
import { accessChangeDetail, maySubmit } from './access.js'
import type { AuditEntry } from './audit.js'
import type { Actor } from './auth.js'
import type { ServerDeps } from './deps.js'
import type { FormAccess, FormRecord, Storage } from './ports.js'
import { publishForm } from './publishing.js'
import { createMemoryStorage } from './testing/memory-storage.js'
import { setFormAccess, StorageLostFormError } from './use-cases.js'

/**
 * What a change of a form's access leaves behind for whoever reviews it: an audit entry, kept with
 * the change, naming the access the form was left with and the access it had, and an origin
 * allowlist written so that its two empties — no list, and a list of none — cannot be read as each
 * other ([0279](../../../docs/decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).
 */
const CLINIC = 'https://clinic.example'
const ELSEWHERE = 'https://elsewhere.example'
const ADMIN: Actor = { kind: 'user', id: 'user-1', role: 'admin' }

const SCHEMA = { specVersion: '2', id: 'contact', title: 'Contact', model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] } }

const deps = (): ServerDeps => {
  let counter = 0
  return {
    storage: createMemoryStorage(),
    newId: () => `id-${String(++counter)}`,
    draftSecret: 'a-test-signing-key-of-adequate-length',
    nowIso: () => '2026-12-21T10:00:00.000Z',
    capabilities: { now: () => 0, today: () => '2026-12-21', random: () => 0.5 },
  }
}

/** Deps with the contact form published, private and with no allowlist. */
async function published(): Promise<ServerDeps> {
  const d = deps()
  expect((await publishForm(d, { path: 'contact', schema: SCHEMA })).ok).toBe(true)
  return d
}

const publicWith = (allowedOrigins: string[] | null): FormAccess => ({ accessSubmit: 'public', allowedOrigins })

/** What the audit log says of an allowlist. */
const inWords = (allowedOrigins: string[] | null): string => accessChangeDetail(publicWith(null), publicWith(allowedOrigins)).allowedOrigins

/** Whether `maySubmit` lets `actor` submit from each of the clinic, another site and no `Origin` at all. */
const answers = (allowedOrigins: string[] | null, accessSubmit: FormAccess['accessSubmit'], actor: 'anonymous' | 'authenticated'): boolean[] =>
  [CLINIC, ELSEWHERE, undefined].map((origin) => maySubmit({ id: 'f', path: 'contact', currentVersionId: null, accessSubmit, allowedOrigins }, actor, origin))

describe("a form's origin allowlist, as the audit log words it", () => {
  // The words are a claim about enforcement, so each case holds the claim to `maySubmit` as well as
  // the spelling, under both values of `submit`, since the entry writes the allowlist beside either.
  // Were `maySubmit` to read an empty list as no list, or the words to swap the two, a log reviewed
  // after a form was opened to every site would say it was closed to all of them.

  test('no list: no origin, and no Origin sent, decides who may submit', () => {
    expect(inWords(null)).toBe('no allowlist: any origin, or none sent')
    for (const submit of ['public', 'authenticated'] as const) {
      for (const actor of ['anonymous', 'authenticated'] as const) {
        expect(new Set(answers(null, submit, actor)).size, `${submit}, ${actor}`).toBe(1)
      }
    }
  })

  test('an empty list: every anonymous response is refused, whatever its origin', () => {
    // Not "no origin", which reads as a request that sends none.
    expect(inWords([])).toBe('empty allowlist: every anonymous response refused')
    for (const submit of ['public', 'authenticated'] as const) {
      expect(answers([], submit, 'anonymous'), submit).toEqual([false, false, false])
    }
  })

  test('a list: an anonymous response to a public form is taken from the origins on it and no other', () => {
    expect(inWords([CLINIC])).toBe(`allowlist: ${JSON.stringify([CLINIC])}`)
    expect(answers([CLINIC], 'public', 'anonymous')).toEqual([true, false, false])
  })

  test('writes a list so that it reads back as the list stored, whatever its items hold', () => {
    // The route takes any strings. Joined with spaces, as every release through 0.15.0 joined them,
    // one item holding a space read back as two origins, and a list of one empty string as an empty
    // list.
    for (const stored of [['https://a.example b'], [''], ['"', ',']]) {
      const words = inWords(stored)

      expect(words.startsWith('allowlist: ')).toBe(true)
      expect(JSON.parse(words.slice('allowlist: '.length))).toEqual(stored)
    }
  })
})

describe('setFormAccess', () => {
  test('records the access its write replaced, not the access its own lookup of the form found', async () => {
    // The lookup by path is made before the write, so a change landing between the two is in the
    // storage's answer and not in the lookup. Built from the lookup, the entry recorded this change
    // from an access the form no longer had, and the change in between went unseen; here the lookup
    // answers one the form never had, as it would after such a change.
    const d = await published()
    await setFormAccess(d, { path: 'contact', submit: 'public', allowedOrigins: [CLINIC] })
    const stored = d.storage
    const storage: Storage = {
      ...stored,
      getFormByPath: async (path) => {
        const form = await stored.getFormByPath(path)
        return form && { ...form, accessSubmit: 'authenticated', allowedOrigins: [ELSEWHERE] }
      },
    }

    expect(await setFormAccess({ ...d, storage }, { path: 'contact', submit: 'public' })).toEqual({ ok: true })

    const [entry] = (await stored.listAudit(10)).filter(({ action }) => action === 'form.access.changed')
    expect(entry?.detail).toEqual({
      submit: 'public',
      allowedOrigins: 'no allowlist: any origin, or none sent',
      submitBefore: 'public',
      allowedOriginsBefore: `allowlist: ["${CLINIC}"]`,
    })
  })

  test('writes its audit entry with the change: who, in which request, and the access it left and found', async () => {
    // The entry used to be appended by the route once the change was made, so one that failed to be
    // written left a permission change in force and in no log. Handed to the storage, it is kept
    // with the change, and names the actor and the request as a publish's entry does.
    const d = await published()
    await setFormAccess(d, { path: 'contact', submit: 'public', allowedOrigins: [CLINIC] })

    await setFormAccess(d, { path: 'contact', submit: 'public', actor: ADMIN, requestId: 'req-7' })

    const [entry] = (await d.storage.listAudit(10)).filter(({ action }) => action === 'form.access.changed')
    expect(entry).toEqual({
      id: expect.any(String),
      at: '2026-12-21T10:00:00.000Z',
      action: 'form.access.changed',
      subject: 'contact',
      actorKind: 'user',
      actorId: 'user-1',
      requestId: 'req-7',
      detail: {
        submit: 'public',
        allowedOrigins: 'no allowlist: any origin, or none sent',
        submitBefore: 'public',
        allowedOriginsBefore: `allowlist: ["${CLINIC}"]`,
      },
    } satisfies AuditEntry)
  })

  test('makes no change whose audit entry cannot be made', async () => {
    // The memory storage's half of the atomicity PostgreSQL's transaction gives: the entry is made
    // before the form is touched, so an entry that cannot be made leaves the form as it was.
    const d = await published()
    await setFormAccess(d, { path: 'contact', submit: 'public', allowedOrigins: [CLINIC] })
    const refusing: ServerDeps = {
      ...d,
      newId: () => {
        throw new Error('no id to give the entry')
      },
    }

    await expect(setFormAccess(refusing, { path: 'contact', submit: 'public' })).rejects.toThrow('no id to give the entry')

    expect(await d.storage.getFormByPath('contact')).toMatchObject(publicWith([CLINIC]))
  })

  test('throws an error of its own when the storage finds no form where it had just found one', async () => {
    // A storage built wrong, or a form deleted around the server in between. Answered as an unknown
    // form, it was a 404 with no entry and no line in the log, while the change may have been made;
    // thrown, it is a 500 whose line names it. By its class: the log keeps an error's kind and never
    // its message (0168), and a plain `Error` names nothing.
    const d = deps()
    const gone: FormRecord = { id: 'gone', path: 'contact', currentVersionId: null, accessSubmit: 'authenticated', allowedOrigins: null }
    const storage = { ...d.storage, getFormByPath: () => Promise.resolve(gone) }

    const changed = setFormAccess({ ...d, storage }, { path: 'contact', submit: 'public' })

    await expect(changed).rejects.toBeInstanceOf(StorageLostFormError)
    await expect(changed).rejects.toMatchObject({ name: 'StorageLostFormError' })
  })

  test('throws the same where a storage written in JavaScript answers nothing at all', async () => {
    // The shape every storage had through 0.15.0, which TypeScript now refuses and JavaScript cannot:
    // it makes the change and keeps no entry. Taken for a change made, that is a 204 and a change of
    // access in no entry; thrown, it is the 500 above, and its line names it.
    const d = await published()
    const answersNothing = (() => Promise.resolve(undefined)) as unknown as Storage['updateFormAccess']

    const changed = setFormAccess({ ...d, storage: { ...d.storage, updateFormAccess: answersNothing } }, { path: 'contact', submit: 'public' })

    await expect(changed).rejects.toBeInstanceOf(StorageLostFormError)
  })
})

describe("the memory storage's updateFormAccess", () => {
  const entry = (detail: Record<string, string>): AuditEntry => ({
    id: 'a-1',
    at: '2026-12-21T10:00:00.000Z',
    action: 'form.access.changed',
    subject: 'contact',
    detail,
  })

  test('answers the access the form had, and keeps the one it was given', async () => {
    // The second implementation of the port, which every unit test of the route runs on: one that
    // answered the new access, or nothing, would let the route record a widening as no change.
    const storage = createMemoryStorage()
    await storage.createForm({ id: 'f', path: 'contact', currentVersionId: null, ...publicWith([CLINIC]) })

    expect(await storage.updateFormAccess('f', publicWith([]))).toEqual(publicWith([CLINIC]))
    expect(await storage.getFormByPath('contact')).toMatchObject(publicWith([]))
  })

  test('keeps the entry it is handed the access it replaced to build, with the change', async () => {
    // The entry's detail needs the access replaced, which only the write knows, so the storage
    // builds it; one that dropped the builder would keep a permission change with no entry at all.
    const storage = createMemoryStorage()
    await storage.createForm({ id: 'f', path: 'contact', currentVersionId: null, ...publicWith([CLINIC]) })

    await storage.updateFormAccess('f', publicWith(null), (before) => entry({ was: JSON.stringify(before) }))

    expect(await storage.listAudit(10)).toEqual([entry({ was: JSON.stringify(publicWith([CLINIC])) })])
  })

  test('keeps neither the change nor an entry when the entry cannot be built', async () => {
    // What this double promises where PostgreSQL rolls the transaction back: the entry is built
    // before the form is touched, and kept after it with no await between, so either both are kept
    // or neither is. Its own list of entries cannot refuse one, so a builder that throws is the
    // one failure it has to stand in for an insert PostgreSQL refuses.
    const storage = createMemoryStorage()
    await storage.createForm({ id: 'f', path: 'contact', currentVersionId: null, ...publicWith([CLINIC]) })

    const changed = storage.updateFormAccess('f', publicWith(null), () => {
      throw new Error('the entry could not be made')
    })

    await expect(changed).rejects.toThrow('the entry could not be made')
    expect(await storage.getFormByPath('contact')).toMatchObject(publicWith([CLINIC]))
    expect(await storage.listAudit(10)).toEqual([])
  })

  test('answers nothing for a form it does not have, makes none, and keeps no entry', async () => {
    // As the UPDATE matching no row: an access answered for a form that is not there, or an entry
    // kept for it, would be recorded as a change.
    const storage = createMemoryStorage()
    let built = 0

    const changed = await storage.updateFormAccess('ghost', publicWith(null), () => {
      built += 1
      return entry({})
    })

    expect(changed).toBeNull()
    expect(built).toBe(0)
    expect(await storage.listForms()).toEqual([])
    expect(await storage.listAudit(10)).toEqual([])
  })
})

describe("Storage's updateFormAccess, as a type", () => {
  test("refuses a storage that answers nothing, in the shape both of formancy's storages are written", () => {
    // Through 0.15.0 the write answered nothing, and a storage written then is an object literal
    // whose method has no `return`. Were "no such form" `undefined`, it would still compile:
    // TypeScript reads such a body as answering `undefined` where the type admits it, and the
    // server would make every change, keep no entry, and answer 500. `null` has to be written.
    // A class is refused either way; an object literal only by this.
    const written: Pick<Storage, 'updateFormAccess'> = {
      // @ts-expect-error -- answers nothing, where the port asks for the access replaced or null
      async updateFormAccess() {
        await Promise.resolve()
      },
    }

    expect(written.updateFormAccess).toBeTypeOf('function')
  })
})
