import { beforeEach, describe, expect, test } from 'vitest'
import { createMemoryStorage } from './testing/memory-storage.js'
import {
  actorFromSession,
  authenticateApiKey,
  authenticateLocal,
  can,
  changeUserPassword,
  createApiKey,
  createLocalUser,
  disableUser,
  enableUser,
  listApiKeys,
  listUsers,
  revokeApiKey,
} from './auth.js'
import type { AuthDeps } from './auth.js'

function djb2(text: string): string {
  let hash = 5381
  for (const char of text) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0
  return hash.toString(16)
}

let deps: AuthDeps
beforeEach(() => {
  let counter = 0
  deps = {
    storage: createMemoryStorage(),
    newId: () => `id-${++counter}`,
    nowIso: () => '2026-09-20T12:00:00Z',
    // Deterministic "randomness" for tests; the composition root injects the
    // real CSPRNG. The fake hash must be ONE-WAY like the real thing, or the
    // "storage never contains the secret" assertions test nothing: djb2 is
    // plenty for a behaviour test.
    randomToken: () => 'tok_' + 'a'.repeat(40),
    hashSecret: async (secret) => 'h' + djb2(secret),
    verifySecret: async (secret, hash) => hash === 'h' + djb2(secret),
  }
})

describe('local users', () => {
  test('a short password is refused, so an account is not stored with one', async () => {
    // The minimum is the only bar a password has. Without it, disable and a
    // change would still leave a one-character secret able to sign in.
    expect(await createLocalUser(deps, { email: 'short@b.ch', password: 'short', role: 'editor' })).toMatchObject({ ok: false })
    expect(await deps.storage.getUserByEmail('short@b.ch')).toBeUndefined()
  })

  test('creating a user stores a HASH, never the password', async () => {
    const user = await createLocalUser(deps, {
      email: 'admin@b.ch',
      password: 'correct horse',
      role: 'admin',
    })

    expect(user.ok).toBe(true)
    const stored = await deps.storage.getUserByEmail('admin@b.ch')
    expect(stored).toBeDefined()
    expect(JSON.stringify(stored)).not.toContain('correct horse')
  })

  test('authenticates with the right password, refuses the wrong one, same-shaped answers', async () => {
    await createLocalUser(deps, { email: 'admin@b.ch', password: 'correct horse', role: 'admin' })

    const good = await authenticateLocal(deps, { email: 'admin@b.ch', password: 'correct horse' })
    const bad = await authenticateLocal(deps, { email: 'admin@b.ch', password: 'wrong' })
    const ghost = await authenticateLocal(deps, { email: 'ghost@b.ch', password: 'correct horse' })

    expect(good).toMatchObject({ ok: true, actor: { kind: 'user', role: 'admin' }, credentialsVersion: 0 })
    // A wrong password and an unknown email must be indistinguishable — the
    // difference is a user-enumeration oracle.
    expect(bad).toEqual({ ok: false })
    expect(ghost).toEqual({ ok: false })
  })

  test('an email nobody has costs what a known one does', async () => {
    // One hashes and one does not, and how long an answer takes says whether somebody has an account here.
    await createLocalUser(deps, { email: 'admin@b.ch', password: 'correct horse', role: 'admin' })
    let work: string[] = []
    const { hashSecret, verifySecret } = deps
    deps = {
      ...deps,
      hashSecret: (secret) => (work.push('hash'), hashSecret(secret)),
      verifySecret: (secret, hash) => (work.push('verify'), verifySecret(secret, hash)),
    }
    const workOf = async (email: string) => {
      work = []
      expect(await authenticateLocal(deps, { email, password: 'wrong' })).toEqual({ ok: false })
      return work
    }
    // What a decoy costs to make is paid by the first login there is, whoever's it is.
    expect(await workOf('admin@b.ch')).toEqual(['hash', 'verify'])
    expect(await workOf('ghost@b.ch')).toEqual(['verify'])
    expect(await workOf('admin@b.ch')).toEqual(['verify'])
    expect(await workOf('another@b.ch')).toEqual(['verify'])
  })

  test('a decoy that could not be made is made the next time', async () => {
    // Kept as it failed, one moment without memory would refuse every login until the server is started again.
    await createLocalUser(deps, { email: 'admin@b.ch', password: 'correct horse', role: 'admin' })
    const { hashSecret } = deps
    let failing = true
    deps = { ...deps, hashSecret: (secret) => (failing ? Promise.reject(new Error('no memory')) : hashSecret(secret)) }
    await expect(authenticateLocal(deps, { email: 'admin@b.ch', password: 'correct horse' })).rejects.toThrow('no memory')
    failing = false
    expect(await authenticateLocal(deps, { email: 'admin@b.ch', password: 'correct horse' })).toMatchObject({ ok: true })
  })

  test('a disabled account does not sign in, even with the right password', async () => {
    // Without this, disable would stop sessions and leave the password able to mint a new one.
    const created = await createLocalUser(deps, { email: 'admin@b.ch', password: 'correct horse', role: 'admin' })
    if (!created.ok) throw new Error('create failed')
    await deps.storage.setUserDisabled(created.id, deps.nowIso())

    expect(await authenticateLocal(deps, { email: 'admin@b.ch', password: 'correct horse' })).toEqual({ ok: false })
  })

  test('a session is the account as it is now: missing, disabled, or a version that moved is nobody', async () => {
    // Without this the JWT payload was the actor for fifteen minutes, so a disable, a password
    // change or a lowered role took effect only when the token expired.
    const created = await createLocalUser(deps, { email: 'editor@b.ch', password: 'correct horse', role: 'editor' })
    if (!created.ok) throw new Error('create failed')
    const user = await deps.storage.getUserById(created.id)
    if (user === undefined) throw new Error('user missing')

    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 0 })).toEqual({
      kind: 'user',
      id: created.id,
      role: 'editor',
    })
    expect(await actorFromSession(deps.storage, { id: 'nobody', credentialsVersion: 0 })).toBeUndefined()

    await deps.storage.insertUser({ ...user, role: 'viewer' })
    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 0 })).toMatchObject({ role: 'viewer' })

    await deps.storage.setUserPassword(created.id, user.passwordHash)
    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 0 })).toBeUndefined()
    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 1 })).toMatchObject({ role: 'viewer' })

    await deps.storage.setUserDisabled(created.id, deps.nowIso())
    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 1 })).toBeUndefined()
    await deps.storage.setUserDisabled(created.id, null)
    // Enable must not revive a token issued before the disable.
    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 1 })).toBeUndefined()
    expect(await actorFromSession(deps.storage, { id: created.id, credentialsVersion: 2 })).toMatchObject({ role: 'viewer' })
  })

  test('a second user with the same email is refused', async () => {
    await createLocalUser(deps, { email: 'a@b.ch', password: 'x'.repeat(12), role: 'editor' })
    const second = await createLocalUser(deps, { email: 'a@b.ch', password: 'y'.repeat(12), role: 'viewer' })

    expect(second.ok).toBe(false)
  })
})

describe('api keys', () => {
  test('creation returns the secret ONCE; storage holds only prefix and hash', async () => {
    const created = await createApiKey(deps, { name: 'ci', role: 'editor' })

    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(created.secret.startsWith('fmc_')).toBe(true)
    const rows = await deps.storage.listApiKeys()
    expect(rows).toHaveLength(1)
    expect(JSON.stringify(rows)).not.toContain(created.secret)
    expect(created.secret.startsWith(rows[0]!.prefix)).toBe(true)
  })

  test('authenticates a presented key by prefix lookup plus hash verify', async () => {
    const created = await createApiKey(deps, { name: 'ci', role: 'editor' })
    if (!created.ok) throw new Error('create failed')

    const good = await authenticateApiKey(deps, created.secret)
    const bad = await authenticateApiKey(deps, 'fmc_' + 'z'.repeat(40))

    expect(good).toMatchObject({ ok: true, actor: { kind: 'apiKey', role: 'editor' } })
    expect(bad).toEqual({ ok: false })
  })

  test('a revoked key stops authenticating', async () => {
    const created = await createApiKey(deps, { name: 'ci', role: 'editor' })
    if (!created.ok) throw new Error('create failed')
    const rows = await deps.storage.listApiKeys()
    await deps.storage.revokeApiKey(rows[0]!.id, deps.nowIso())

    expect(await authenticateApiKey(deps, created.secret)).toEqual({ ok: false })
  })
})

describe('ending a key or an account', () => {
  test('lists carry no hash, and revoke, disable and a password change do what they say', async () => {
    // Without these, an operator listed and revoked only in SQL, and a list that
    // returned the hash would leak what storage is for keeping.
    const admin = await createLocalUser(deps, { email: 'admin@b.ch', password: 'correct horse', role: 'admin' })
    const editor = await createLocalUser(deps, { email: 'editor@b.ch', password: 'correct horse', role: 'editor' })
    const key = await createApiKey(deps, { name: 'ci', role: 'editor' })
    if (!admin.ok || !editor.ok || !key.ok) throw new Error('setup failed')

    const users = await listUsers(deps.storage)
    expect(users.map((user) => user.email)).toEqual(['admin@b.ch', 'editor@b.ch'])
    expect(JSON.stringify(users)).not.toMatch(/passwordHash|correct horse/)

    await deps.storage.insertApiKey({
      id: 'id-later',
      name: 'later',
      prefix: 'fmc_laterxxx',
      secretHash: 'not-the-secret',
      role: 'viewer',
      createdAt: '2026-09-21T12:00:00Z',
      revokedAt: null,
    })
    const keys = await listApiKeys(deps.storage)
    expect(keys.map((row) => row.id)).toEqual([key.id, 'id-later'])
    expect(keys[0]).toEqual(expect.objectContaining({ id: key.id, name: 'ci', revokedAt: null }))
    expect(JSON.stringify(keys)).not.toContain(key.secret)
    expect(JSON.stringify(keys)).not.toMatch(/secretHash/)

    expect(await revokeApiKey(deps, 'nobody')).toEqual({ ok: false, kind: 'unknown' })
    expect(await revokeApiKey(deps, key.id)).toEqual({ ok: true })
    expect(await authenticateApiKey(deps, key.secret)).toEqual({ ok: false })
    expect(await revokeApiKey(deps, key.id)).toEqual({ ok: true })

    expect(await disableUser(deps, admin.id)).toEqual({
      ok: false,
      kind: 'rejected',
      message: 'The last enabled admin cannot be disabled.',
    })
    expect(await disableUser(deps, editor.id)).toEqual({ ok: true })
    expect(await authenticateLocal(deps, { email: 'editor@b.ch', password: 'correct horse' })).toEqual({ ok: false })
    expect(await disableUser(deps, editor.id)).toEqual({ ok: true })
    expect(await enableUser(deps, editor.id)).toEqual({ ok: true })
    expect(await authenticateLocal(deps, { email: 'editor@b.ch', password: 'correct horse' })).toMatchObject({ ok: true })
    expect(await enableUser(deps, 'nobody')).toEqual({ ok: false, kind: 'unknown' })
    expect(await disableUser(deps, 'nobody')).toEqual({ ok: false, kind: 'unknown' })

    expect(await changeUserPassword(deps, editor.id, 'short')).toMatchObject({ ok: false, kind: 'rejected' })
    expect(await changeUserPassword(deps, 'nobody', 'a-new-password')).toEqual({ ok: false, kind: 'unknown' })
    expect(await changeUserPassword(deps, editor.id, 'a-new-password')).toEqual({ ok: true })
    expect(await authenticateLocal(deps, { email: 'editor@b.ch', password: 'correct horse' })).toEqual({ ok: false })
    expect(await authenticateLocal(deps, { email: 'editor@b.ch', password: 'a-new-password' })).toMatchObject({
      ok: true,
      credentialsVersion: 2,
    })
  })

  test('a disable timestamp bumps the credentials version every time it is written', async () => {
    // Memory storage is the second implementation Storage is read beside. A
    // second disable that left the version where it was would disagree with
    // PostgreSQL and with MIGRATIONS.md, and a session test against memory
    // would pass for the wrong reason.
    const created = await createLocalUser(deps, { email: 'editor@b.ch', password: 'correct horse', role: 'editor' })
    if (!created.ok) throw new Error('create failed')
    await deps.storage.setUserDisabled(created.id, deps.nowIso())
    expect((await deps.storage.getUserById(created.id))?.credentialsVersion).toBe(1)
    await deps.storage.setUserDisabled(created.id, deps.nowIso())
    expect((await deps.storage.getUserById(created.id))?.credentialsVersion).toBe(2)
    await deps.storage.setUserDisabled(created.id, null)
    expect((await deps.storage.getUserById(created.id))?.credentialsVersion).toBe(2)
  })
})

describe('can()', () => {
  const admin = { kind: 'user', id: 'u1', role: 'admin' } as const
  const editor = { kind: 'user', id: 'u2', role: 'editor' } as const
  const viewer = { kind: 'user', id: 'u3', role: 'viewer' } as const

  test('the role table is legible: admin everything, editor writes forms, viewer reads', () => {
    expect(can(admin, 'form.publish')).toBe(true)
    expect(can(admin, 'user.create')).toBe(true)

    expect(can(editor, 'form.publish')).toBe(true)
    expect(can(editor, 'submission.read')).toBe(true)
    expect(can(editor, 'user.create')).toBe(false)

    expect(can(viewer, 'form.read')).toBe(true)
    expect(can(viewer, 'submission.read')).toBe(true)
    expect(can(viewer, 'form.publish')).toBe(false)
    expect(can(viewer, 'submission.export')).toBe(false)
  })

  test('an unknown action is denied, never allowed by omission', () => {
    expect(can(admin, 'starship.launch' as never)).toBe(false)
  })
})
