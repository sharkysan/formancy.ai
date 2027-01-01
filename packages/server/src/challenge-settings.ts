/**
 * The challenge secret the image starts with.
 *
 * Unset, one is generated, as `FORMANCY_AUTH_SECRET` is: a checkout tried with
 * `pnpm --filter @formancy/server dev` still starts, and the challenge is on.
 * Compose does not take this path — it refuses to start without the variable —
 * so a deployment's secret survives a restart. A secret shorter than 32
 * characters, the empty string among them, is refused: that is what
 * `${FORMANCY_CHALLENGE_SECRET:-}` would hand the process.
 */
export function challengeSecretFrom(env: NodeJS.ProcessEnv, generate: () => string): { readonly secret: string; readonly ephemeral: boolean } {
  const given = env['FORMANCY_CHALLENGE_SECRET']
  if (given === undefined) return { secret: generate(), ephemeral: true }
  if (given.length < 32) {
    throw new Error('FORMANCY_CHALLENGE_SECRET must be at least 32 characters, or unset.')
  }
  return { secret: given, ephemeral: false }
}
