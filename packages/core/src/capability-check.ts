import type { CapabilitySource } from '@formancy/expressions'

/**
 * Refuses to build an engine whose host cannot answer what the document's rules ask: a source for
 * the clock and the draw whenever there is a rule or a skip — `rules` counts both — and the viewer's
 * roles whenever one calls `hasRole` (0261).
 *
 * A concern of its own, the meeting of the two: what the document asks is the preparation's, read
 * once (0260), and what the host can answer is this engine's options — neither the passes the
 * engine runs nor the preparation, which serves hosts with different sources. When the engine is
 * built rather than when a rule runs, because a late failure is not a loud one: a `disabled` rule
 * that errors leaves its field enabled (0022), so `!hasRole("reviewer")` over a host that never said
 * who is viewing would enable the control it was written to lock.
 */
export function assertCapabilities(id: string, rules: number, readsRoles: boolean, source: CapabilitySource | undefined): void {
  if (rules > 0 && source === undefined) {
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
