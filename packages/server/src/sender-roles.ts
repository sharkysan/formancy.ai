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
 * the server's replay alike (0261). Asked once a request, awaited, and kept as a frozen copy.
 */
export type SenderRoles = (sender: Sender) => readonly string[] | Promise<readonly string[]>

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
 * strings or the function fails: no role is a real answer, the narrowest viewer, and a directory
 * that is down is not that viewer. The request then fails with a 500 that says nothing (0172).
 */
export async function rolesOfSender(senderRoles: SenderRoles, sender: Sender): Promise<readonly string[]> {
  let answered: unknown
  try {
    answered = await senderRoles(sender)
  } catch (error) {
    throw new SenderRolesError("The deployment's senderRoles failed.", { cause: error })
  }
  // Copied before it is checked, so a gap in the list is read as the `undefined` it is.
  const roles: unknown[] = Array.isArray(answered) ? [...(answered as unknown[])] : [answered]
  if (!Array.isArray(answered) || !roles.every((role): role is string => typeof role === 'string')) {
    throw new SenderRolesError("The deployment's senderRoles must answer a list of strings.")
  }
  return Object.freeze(roles)
}

/**
 * The dependencies one request's use case is handed: the deployment's, judging as `roles`.
 *
 * Composed per request rather than read from the request inside `roles()`, because server-core's use
 * cases take their dependencies on every call (0261) and asking the deployment is asynchronous,
 * where `roles()` is asked synchronously once a pass.
 */
export function judgedAs(deps: ServerDeps, roles: readonly string[]): ServerDeps {
  return { ...deps, capabilities: { ...deps.capabilities, roles: () => roles } }
}

/** Nobody viewing: the narrowest viewer, which a check of a document with nobody filling it in judges as (0261). */
export const NOBODY: readonly string[] = Object.freeze([])
