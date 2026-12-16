import type { FastifyRequest } from 'fastify'
import type { Actor, ServerDeps } from '@formancy/server-core'

/**
 * Who sent a request on the public plane, as this server established it
 * ([0263](../../../docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
 */
export interface Sender {
  /**
   * The principal this server verified — a session it signed, or an API key whose secret it
   * checked — or `undefined` for anybody else, a credential that does not verify included, which
   * the public plane treats as none. Only the deployment's own users and keys sign in: nobody
   * registers, and both are created by an administrator.
   */
  readonly actor: Actor | undefined
  /**
   * The request, for a deployment that reads its own context from it. **Nothing in it is checked
   * here**: a header, a cookie, the query or the body is whatever reached the server, which is the
   * browser's to write unless something the deployment controls set it and nothing else can reach
   * the server (SAFETY-ANALYSIS A18).
   */
  readonly request: FastifyRequest
}

/**
 * The roles a deployment says a sender holds: what `hasRole` reads, in the browser's engine and in
 * the server's replay alike (0261). Asked once a request, and only about a form that asks who is
 * filling it in; awaited for at most `SENDER_ROLES_BOUND_MS`, and kept as a frozen copy.
 */
export type SenderRoles = (sender: Sender) => readonly string[] | Promise<readonly string[]>

/**
 * How long the deployment's answer is waited for before the request fails, as one that throws does.
 *
 * Chosen, not measured: well past what a directory on the same network takes, and short of the
 * minute a reverse proxy commonly waits before giving up on the server itself, so the person reading
 * the form is told something rather than nothing. A deployment whose directory may take longer
 * bounds its own call below this and answers for itself what a slow directory means.
 */
export const SENDER_ROLES_BOUND_MS = 5_000

/** What the race against the bound resolves to when the bound comes first: nothing a deployment can answer. */
const STALLED = Symbol('stalled')

/**
 * A deployment's `senderRoles` that threw, or answered something other than a list of strings.
 *
 * A class of its own so the log's line names it: the log keeps a fault's kind and code, never its
 * message (0168), and a `TypeError` from somewhere would not say whose. What the deployment threw is
 * the cause, whose code — a directory's `ECONNREFUSED` — the line keeps.
 */
export class SenderRolesError extends Error {
  override readonly name = 'SenderRolesError'
}

/**
 * The sender's roles, from the deployment, as a frozen copy.
 *
 * **A copy**, so a deployment changing the list it answered cannot change whom a request is judged
 * as part-way through it. **Refused, never read as no role**, when the answer is not a list of
 * strings, the function fails, or it has not answered within the bound: no role is a real answer,
 * the narrowest viewer, and a directory that is down or stalled is not that viewer. The request then
 * fails with a 500 that says nothing (0172).
 */
export async function rolesOfSender(senderRoles: SenderRoles, sender: Sender): Promise<readonly string[]> {
  let bound: ReturnType<typeof setTimeout> | undefined
  const stalled = new Promise<typeof STALLED>((resolve) => {
    bound = setTimeout(resolve, SENDER_ROLES_BOUND_MS, STALLED)
  })
  let answered: unknown
  try {
    // Called inside the async function so that a function throwing is a rejection like a promise's.
    answered = await Promise.race([(async () => senderRoles(sender))(), stalled])
  } catch (error) {
    throw new SenderRolesError("The deployment's senderRoles failed.", { cause: error })
  } finally {
    clearTimeout(bound)
  }
  if (answered === STALLED) {
    throw new SenderRolesError(`The deployment's senderRoles did not answer within ${String(SENDER_ROLES_BOUND_MS)} ms.`)
  }
  if (!Array.isArray(answered)) throw new SenderRolesError("The deployment's senderRoles must answer a list of strings.")
  // Copied before it is checked, so a gap in the list is read as the `undefined` it is.
  const roles: unknown[] = [...(answered as unknown[])]
  if (!roles.every((role): role is string => typeof role === 'string')) {
    throw new SenderRolesError("The deployment's senderRoles must answer a list of strings.")
  }
  return Object.freeze(roles)
}

/**
 * The dependencies a use case is handed to judge as `roles`: the publish gate's, with nobody viewing.
 *
 * Composed rather than read from the request inside `roles()`, because server-core's use cases take
 * their dependencies on every call (0261). A response's replay is handed its sender's roles as its
 * input instead, which it asks for only once it knows the document asks (0263).
 */
export function judgedAs(deps: ServerDeps, roles: readonly string[]): ServerDeps {
  return { ...deps, capabilities: { ...deps.capabilities, roles: () => roles } }
}

/** Nobody viewing: the narrowest viewer, which a check of a document with nobody filling it in judges as (0261). */
export const NOBODY: readonly string[] = Object.freeze([])
