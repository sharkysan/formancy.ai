import { createFormEngine } from '@formancy/core'
import type { CapabilitySource } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

/** A clock and a draw, for engines built only to see whether they are refused. */
const CLOCK: CapabilitySource = { now: () => 0, today: () => '1970-01-01', random: () => 0 }
/** The same, saying the viewer holds no role. */
const NOBODY_VIEWING: CapabilitySource = { ...CLOCK, roles: () => [] }

/** Each answer, by the hash of the document it is about. */
const answers = new Map<string, boolean>()

/**
 * The sender's roles, as a server's composition resolves them for one request: what `formToFill`,
 * `resumeDraft` and `createSubmission` take, and call only for a form that asks who is filling it in
 * ([0263](../../../docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
 * What it reads to answer — a session, a key, the request — stays with the caller.
 */
export type ResolveSenderRoles = () => Promise<readonly string[]>

/**
 * The roles to judge `form` by: asked of `senderRoles` when the form asks and there is somebody to
 * ask, and otherwise none, so the engine is built with whatever the dependencies say. A failure is
 * the caller's, and propagates: no role is an answer, and a directory that is down is not it.
 */
export async function rolesFor(
  form: { readonly schema: FormSchema; readonly schemaHash: string },
  senderRoles: ResolveSenderRoles | undefined,
): Promise<readonly string[] | undefined> {
  return senderRoles !== undefined && asksWhoIsFilling(form) ? await senderRoles() : undefined
}

/**
 * Whether a form asks who is filling it in: whether a rule or a skip of its document calls
 * `hasRole` (0261), so that an engine for it, the browser's or the replay's, needs the sender's
 * roles. A server asks its deployment for them only then
 * ([0263](../../../docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
 *
 * **Asked of the engine**, which decides it when it prepares a document and refuses an engine with
 * no roles for exactly such a one: a document it builds with roles and not without asks. Read here
 * from the rules instead, it would be a second reading of the same calls, and one that missed a
 * spelling would hand the form out without roles, which every browser then refuses. Core keeps the
 * fact on its prepared form and exports it nowhere; a way to it from the authoring entry would add
 * a name to the chunk the budgeted entry loads.
 *
 * **Kept by the schema hash**, because building the engines costs milliseconds a read where the read
 * otherwise costs a lookup, and the answer is the content's. The hash is the one stored with the
 * version, never one a client sent, and it must be the hash of the schema handed with it: the
 * answer is kept for the life of the process, so a hash paired with another document's schema would
 * answer for the first one asked. One entry for each version this process has handed out or
 * replayed, which only a publish adds; nothing is evicted. Internal to server-core for that reason:
 * the use cases that hand out or replay a form pair the two themselves.
 */
export function asksWhoIsFilling(form: { readonly schema: FormSchema; readonly schemaHash: string }): boolean {
  const known = answers.get(form.schemaHash)
  if (known !== undefined) return known
  const asks = !builds(form.schema, CLOCK) && builds(form.schema, NOBODY_VIEWING)
  answers.set(form.schemaHash, asks)
  return asks
}

function builds(schema: FormSchema, capabilities: CapabilitySource): boolean {
  try {
    createFormEngine({ schema, capabilities })
    return true
  } catch {
    // Refused. What for is what the two builds answer together: a document refused with roles as
    // well asks nothing the sender's roles could answer.
    return false
  }
}
