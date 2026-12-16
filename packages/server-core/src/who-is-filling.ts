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
 * **Kept by the schema hash**, because building an engine costs milliseconds a read — 3.2 ms for the
 * playground's starter, measured 2026-12-16 — where the read otherwise costs a lookup, and the
 * answer is the content's. One entry for each version this process has handed out or replayed,
 * which only a publish adds; nothing is evicted.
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
