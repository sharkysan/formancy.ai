import type { Storage } from './ports.js'

/**
 * The management plane's identity and authorization, framework-free.
 *
 * Hashing and randomness are injected — this package cannot reach a CSPRNG or
 * argon2 on its own, the composition root hands them in — which keeps every
 * behaviour here testable with deterministic fakes while the real server gets
 * real cryptography.
 */
export type Role = 'admin' | 'editor' | 'viewer'

export interface Actor {
  kind: 'user' | 'apiKey'
  id: string
  role: Role
}

export interface AuthDeps {
  storage: Storage
  newId(this: void): string
  nowIso(this: void): string
  /** At least 160 bits of entropy, URL-safe. Injected, never Math.random. */
  randomToken(): string
  hashSecret(secret: string): Promise<string>
  verifySecret(secret: string, hash: string): Promise<boolean>
}

const MIN_PASSWORD_LENGTH = 10

export type CreateUserOutcome = { ok: true; id: string } | { ok: false; message: string }

export async function createLocalUser(deps: AuthDeps, input: { email: string; password: string; role: Role }): Promise<CreateUserOutcome> {
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, message: `A password needs at least ${MIN_PASSWORD_LENGTH} characters.` }
  }
  if ((await deps.storage.getUserByEmail(input.email)) !== undefined) {
    return { ok: false, message: 'That email is already in use.' }
  }

  const id = deps.newId()
  await deps.storage.insertUser({
    id,
    email: input.email,
    passwordHash: await deps.hashSecret(input.password),
    role: input.role,
    createdAt: deps.nowIso(),
    disabledAt: null,
    credentialsVersion: 0,
  })
  return { ok: true, id }
}

export type AuthOutcome = { ok: true; actor: Actor } | { ok: false }

/** A local login, with the credentials version of the snapshot whose password was verified. */
export type LocalAuthOutcome = { ok: true; actor: Actor; credentialsVersion: number } | { ok: false }

/**
 * What an email nobody has is checked against: a hash no password was made into, made once for the deployment's dependencies, which a server has one of.
 *
 * Made for each such login instead, it costs a hash more than a known email does, and the time an answer takes tells the two apart.
 */
const decoys = new WeakMap<AuthDeps, Promise<string>>()

function decoyOf(deps: AuthDeps): Promise<string> {
  const made = decoys.get(deps)
  if (made !== undefined) return made
  const making = deps.hashSecret(`decoy:${deps.randomToken()}`)
  decoys.set(deps, making)
  // One that failed is not kept, or every login after it fails with it.
  making.catch(() => decoys.delete(deps))
  return making
}

/**
 * A wrong password and an unknown email answer identically, and BOTH run one
 * hash verification and nothing else — the difference in shape or timing would
 * be a user-enumeration oracle. The decoy is asked for before anybody is looked
 * up, so the login that makes it is the first one, whoever's it is.
 */
export async function authenticateLocal(deps: AuthDeps, input: { email: string; password: string }): Promise<LocalAuthOutcome> {
  const decoy = await decoyOf(deps)
  const user = await deps.storage.getUserByEmail(input.email)
  const verified = await deps.verifySecret(input.password, user?.passwordHash ?? decoy)
  // A disabled account answers as a wrong password does, after the same verification,
  // so a login is not a way to learn that an address is registered and locked.
  if (user === undefined || !verified || user.disabledAt !== null) return { ok: false }
  // The version of this snapshot, not a later reload: a password change between
  // the two would otherwise mint a session that survives the change.
  return { ok: true, actor: { kind: 'user', id: user.id, role: user.role }, credentialsVersion: user.credentialsVersion }
}

/**
 * The actor a session stands for now, not the one the token was issued as.
 *
 * The JWT still has to verify, and still lives fifteen minutes. After that the
 * user record decides: gone or disabled is nobody, the role is the row's, and a
 * credentials version that has moved on — a password change, a disable — refuses
 * the token even if the account is enabled again.
 */
export async function actorFromSession(storage: Pick<Storage, 'getUserById'>, claimed: { id: string; credentialsVersion: number }): Promise<Actor | undefined> {
  const user = await storage.getUserById(claimed.id)
  if (user === undefined || user.disabledAt !== null) return undefined
  if (user.credentialsVersion !== claimed.credentialsVersion) return undefined
  return { kind: 'user', id: user.id, role: user.role }
}

export type ListedUser = { id: string; email: string; role: Role; createdAt: string; disabledAt: string | null }

export async function listUsers(storage: Storage): Promise<ListedUser[]> {
  const users = await storage.listUsers()
  return users.map(({ id, email, role, createdAt, disabledAt }) => ({ id, email, role, createdAt, disabledAt })).sort((a, b) => a.email.localeCompare(b.email))
}

export type ListedApiKey = { id: string; name: string; prefix: string; role: Role; createdAt: string; revokedAt: string | null }

export async function listApiKeys(storage: Storage): Promise<ListedApiKey[]> {
  const keys = await storage.listApiKeys()
  return keys
    .map(({ id, name, prefix, role, createdAt, revokedAt }) => ({ id, name, prefix, role, createdAt, revokedAt }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

export type IdentityChange = { ok: true } | { ok: false; kind: 'unknown' | 'rejected'; message?: string }

export async function revokeApiKey(deps: AuthDeps, id: string): Promise<IdentityChange> {
  const key = await deps.storage.getApiKey(id)
  if (key === undefined) return { ok: false, kind: 'unknown' }
  if (key.revokedAt === null) await deps.storage.revokeApiKey(id, deps.nowIso())
  return { ok: true }
}

async function enabledAdmins(storage: Storage): Promise<number> {
  return (await storage.listUsers()).filter((user) => user.role === 'admin' && user.disabledAt === null).length
}

export async function disableUser(deps: AuthDeps, id: string): Promise<IdentityChange> {
  const user = await deps.storage.getUserById(id)
  if (user === undefined) return { ok: false, kind: 'unknown' }
  if (user.disabledAt !== null) return { ok: true }
  if (user.role === 'admin' && (await enabledAdmins(deps.storage)) <= 1) {
    return { ok: false, kind: 'rejected', message: 'The last enabled admin cannot be disabled.' }
  }
  await deps.storage.setUserDisabled(id, deps.nowIso())
  return { ok: true }
}

export async function enableUser(deps: AuthDeps, id: string): Promise<IdentityChange> {
  const user = await deps.storage.getUserById(id)
  if (user === undefined) return { ok: false, kind: 'unknown' }
  if (user.disabledAt !== null) await deps.storage.setUserDisabled(id, null)
  return { ok: true }
}

export async function changeUserPassword(deps: AuthDeps, id: string, password: string): Promise<IdentityChange> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, kind: 'rejected', message: `A password needs at least ${MIN_PASSWORD_LENGTH} characters.` }
  }
  const user = await deps.storage.getUserById(id)
  if (user === undefined) return { ok: false, kind: 'unknown' }
  await deps.storage.setUserPassword(id, await deps.hashSecret(password))
  return { ok: true }
}

/** The visible prefix of an API key: enough to index and to name in a UI
 *  ("fmc_tok_a2c…"), never enough to authenticate. */
const KEY_PREFIX_LENGTH = 12

export type CreateApiKeyOutcome = { ok: true; id: string; secret: string } | { ok: false; message: string }

export async function createApiKey(deps: AuthDeps, input: { name: string; role: Role }): Promise<CreateApiKeyOutcome> {
  if (input.name.trim() === '') return { ok: false, message: 'An API key needs a name.' }

  // The secret exists in full exactly once — in this return value. Storage
  // holds the prefix (for lookup and display) and a hash (for verification).
  const secret = `fmc_${deps.randomToken()}`
  const id = deps.newId()
  await deps.storage.insertApiKey({
    id,
    name: input.name,
    prefix: secret.slice(0, KEY_PREFIX_LENGTH),
    secretHash: await deps.hashSecret(secret),
    role: input.role,
    createdAt: deps.nowIso(),
    revokedAt: null,
  })
  return { ok: true, id, secret }
}

export async function authenticateApiKey(deps: AuthDeps, presented: string): Promise<AuthOutcome> {
  const candidates = await deps.storage.findApiKeysByPrefix(presented.slice(0, KEY_PREFIX_LENGTH))
  for (const candidate of candidates) {
    if (candidate.revokedAt !== null) continue
    if (await deps.verifySecret(presented, candidate.secretHash)) {
      return { ok: true, actor: { kind: 'apiKey', id: candidate.id, role: candidate.role } }
    }
  }
  return { ok: false }
}

/**
 * The whole authorization model, in one table a reviewer can read top to
 * bottom. Deliberately NOT Postgres RLS in this phase: RLS couples the app to
 * per-request database roles and hides authorization from the test suite.
 * An unknown action is denied — permissions are granted by presence, never by
 * omission.
 */
export type Action = 'form.read' | 'form.publish' | 'submission.read' | 'submission.export' | 'draft.write' | 'user.create' | 'apiKey.create'

const VIEWER_ACTIONS: readonly Action[] = ['form.read', 'submission.read']
const EDITOR_ACTIONS: readonly Action[] = [...VIEWER_ACTIONS, 'form.publish', 'submission.export', 'draft.write']
const ADMIN_ACTIONS: readonly Action[] = [...EDITOR_ACTIONS, 'user.create', 'apiKey.create']

const PERMISSIONS: Record<Role, ReadonlySet<Action>> = {
  viewer: new Set(VIEWER_ACTIONS),
  editor: new Set(EDITOR_ACTIONS),
  admin: new Set(ADMIN_ACTIONS),
}

export function can(actor: Actor, action: Action): boolean {
  return PERMISSIONS[actor.role].has(action)
}
