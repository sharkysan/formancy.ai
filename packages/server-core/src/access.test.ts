import { describe, expect, test } from 'vitest'
import { accessChangeDetail, maySubmit } from './access.js'
import type { ServerDeps } from './deps.js'
import type { FormAccess, FormRecord } from './ports.js'
import { publishForm } from './publishing.js'
import { createMemoryStorage } from './testing/memory-storage.js'
import { setFormAccess } from './use-cases.js'

/**
 * What a change of a form's access leaves behind for whoever reviews it: the access the form was
 * left with and the access it had, and an origin allowlist written so that its two empties — no
 * list, and a list of none — cannot be read as each other.
 */
const CLINIC = 'https://clinic.example'
const ELSEWHERE = 'https://elsewhere.example'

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

const publicWith = (allowedOrigins: string[] | null): FormAccess => ({ accessSubmit: 'public', allowedOrigins })

/** What the audit log says of a public form's allowlist. */
const inWords = (allowedOrigins: string[] | null): string => accessChangeDetail(publicWith(null), publicWith(allowedOrigins)).allowedOrigins

describe("a form's origin allowlist, as the audit log words it", () => {
  test.each([
    { stored: null, origins: 'every' },
    { stored: [], origins: 'none' },
    { stored: [CLINIC], origins: 'the listed' },
  ] as const)('says what `maySubmit` does with $stored: an anonymous response from $origins', ({ stored }) => {
    // The words are a claim about enforcement, so they are held to it rather than to a spelling: were
    // `maySubmit` to read an empty list as no list, or the words to swap the two, a log reviewed
    // after a form was opened to every site would say it was closed to all of them.
    const form: FormRecord = { id: 'f', path: 'contact', currentVersionId: null, ...publicWith(stored === null ? null : [...stored]) }
    const admitted = [CLINIC, ELSEWHERE, undefined].filter((origin) => maySubmit(form, 'anonymous', origin))

    const words = inWords(stored === null ? null : [...stored])

    if (admitted.length === 3) expect(words).toBe('no allowlist: any origin')
    else if (admitted.length === 0) expect(words).toBe('empty allowlist: no origin')
    else expect(words).toBe(`allowlist: ${JSON.stringify(admitted)}`)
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
  test('answers the access it replaced beside the one it wrote', async () => {
    // What the audit entry is built from. Without the access replaced, a list left out of the
    // request reads the same as a list that was never there, and a form opened to every site is
    // recorded as no change to where it may be submitted from.
    const d = deps()
    const published = await publishForm(d, { path: 'contact', schema: SCHEMA })
    expect(published.ok).toBe(true)
    await setFormAccess(d, { path: 'contact', submit: 'public', allowedOrigins: [CLINIC] })

    const changed = await setFormAccess(d, { path: 'contact', submit: 'public' })

    expect(changed).toEqual({ ok: true, before: publicWith([CLINIC]), after: publicWith(null) })
  })

  test('answers an unknown form when the storage wrote nothing', async () => {
    // A form gone between the read of its path and the write: an answer of `ok` would be a 204, and an
    // audit entry for a change of access that was never made.
    const d = deps()
    const gone: FormRecord = { id: 'gone', path: 'contact', currentVersionId: null, accessSubmit: 'authenticated', allowedOrigins: null }
    const storage = { ...d.storage, getFormByPath: () => Promise.resolve(gone) }

    expect(await setFormAccess({ ...d, storage }, { path: 'contact', submit: 'public' })).toEqual({ ok: false })
  })
})

describe("the memory storage's updateFormAccess", () => {
  test('answers the access the form had, and keeps the one it was given', async () => {
    // The second implementation of the port, which every unit test of the route runs on: one that
    // answered the new access, or nothing, would let the route record a widening as no change.
    const storage = createMemoryStorage()
    await storage.createForm({ id: 'f', path: 'contact', currentVersionId: null, ...publicWith([CLINIC]) })

    expect(await storage.updateFormAccess('f', publicWith([]))).toEqual(publicWith([CLINIC]))
    expect(await storage.getFormByPath('contact')).toMatchObject(publicWith([]))
  })

  test('answers nothing for a form it does not have, and makes none', async () => {
    // As the UPDATE matching no row: an access answered for a form that is not there would be
    // recorded as a change.
    const storage = createMemoryStorage()

    expect(await storage.updateFormAccess('ghost', publicWith(null))).toBeUndefined()
    expect(await storage.listForms()).toEqual([])
  })
})
