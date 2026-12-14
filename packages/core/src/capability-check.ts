import type { CapabilitySource } from '@formancy/expressions'
import type { Preparation } from './prepared-form.js'

/**
 * Refuses to build an engine whose host cannot answer what the document's rules ask: a source for
 * the clock and the draw whenever there is a rule or a skip, and the viewer's roles whenever one
 * calls `hasRole` (0261).
 *
 * When the engine is built rather than when a rule runs, because a late failure is not a loud one: a
 * `disabled` rule that errors leaves its field enabled (0022), so `!hasRole("reviewer")` over a host
 * that never said who is viewing would enable the control it was written to lock. Asked of each
 * engine, never of the prepared form, which serves hosts with different sources (0260); handed
 * what the preparation found, so that the document is read once.
 */
export function assertCapabilities(
  id: string,
  { compiledRules, skips, readsRoles }: Pick<Preparation, 'compiledRules' | 'skips' | 'readsRoles'>,
  source: CapabilitySource | undefined,
): void {
  // A skip reads them as the form opens, so it counts as a rule does.
  if (compiledRules.length + skips.length > 0 && source === undefined) {
    throw new Error(
      `Schema "${id}" has logic rules, so createFormEngine needs a capabilities source: ` +
        `now()/today()/random() are injected, never ambient, or the server could not replay a submission.`,
    )
  }
  if (readsRoles && source?.roles === undefined) {
    throw new Error(
      `Schema "${id}" calls hasRole(), so createFormEngine needs capabilities.roles: a host that cannot say who is filling the form in must not guess.`,
    )
  }
}
