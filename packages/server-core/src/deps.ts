import type { CapabilitySource, Check } from '@formancy/core'
import type { ServerOptionsSources } from './options-membership.js'
import type { Storage } from './ports.js'
import type { Scanner } from './uploads.js'

/**
 * What a deployment supplies to the use-cases: storage, identity, time, and the
 * answers a document may only name — checks, lists and a scanner.
 *
 * Its own file because it is the one contract every use-case family shares, and
 * `use-cases.ts` is where the families used to live; it moved when that file's size
 * budget refused the scanner.
 */
export interface ServerDeps {
  storage: Storage
  newId(this: void): string
  nowIso(this: void): string
  /**
   * Validators this deployment answers, by the name a `check` rule gives.
   *
   * The same shape `optionsSources` takes, and the same rule: the document names
   * a check, the deployment says how to answer it, and nothing in the engine
   * fetches anything. A check a document names and a deployment has not supplied
   * fails the field closed.
   */
  checks?: Record<string, Check>
  /** How many answers of one response they are asked about at the most, 500 unless given. One that would ask more is refused whole. */
  checksPerResponse?: number
  /**
   * Lets whoever else is waiting have their turn, between two pieces of a long piece of work. A use case here has no timer to wait for,
   * and one that goes through hundreds of responses holds up everybody the process serves. Absent, it does not stop.
   */
  othersFirst?: () => Promise<void>
  /** The clock/randomness the ENGINE sees during replay. */
  capabilities: CapabilitySource
  /**
   * Signs the keys the public plane hands out: the one that proves somebody started a
   * draft, and the token a response is sent with so that it is stored once (0169).
   *
   * The public plane is anonymous, so a draft has no account behind it — which
   * is exactly why it needs a secret of its own. The host's own signing key is
   * reused rather than a second one being configured: a draft token is a
   * server-signed bearer token, which is what that key is already for, and an
   * optional secret would mean drafts are unprotected whenever nobody set it.
   * Named for the first of the two; renaming it would break every host that builds
   * these deps, for a word.
   */
  draftSecret: string
  /**
   * The lists a form document may name with `optionsSource`, and how to check a
   * value against one.
   *
   * A function and never an address: for a real source this is a database query, not
   * a request to somewhere a form author typed. Shipping an HTTP adapter here would
   * add outbound-request and confused-deputy surface to a regulatory set that
   * currently claims neither — for a convenience nobody asked for.
   *
   * Absent entirely means this deployment has no vocabulary: publishing cannot be
   * judged against it, and no submission is checked. Present but without `members`
   * for a name means *this source exists and I cannot check membership* — a
   * legitimate configuration, and the reason the guarantee is written down.
   * `members` is handed the answers a field's `optionsReads` names beside the values,
   * and one that ignores them checks against its whole list (0252).
   */
  optionsSources?: ServerOptionsSources
  /**
   * The deployment's virus scanner, asked about every upload's bytes before they are
   * kept. Absent means none is asked — a supported state, and the documented one.
   */
  scanner?: Scanner
  /**
   * How many days a saved draft is kept after its last save. Absent means `DRAFT_LIFETIME_DAYS`.
   *
   * A draft holds the files it names, so a draft nobody comes back to would keep them for ever; a
   * lifetime is what bounds that, and the token that opens the draft with it
   * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
   * Checked by the host that reads it, as the other limits are.
   */
  draftLifetimeDays?: number
}
