import { expect, test } from 'vitest'
import { challengeSecretFrom } from './challenge-settings.js'

/**
 * How the image's start decides the challenge secret.
 *
 * The image is what a compose file and `docker run` start. Through 0.21.0 a
 * missing `FORMANCY_CHALLENGE_SECRET` left the challenge off, and public forms
 * were defended by the rate limits, an optional origin allowlist and a body
 * cap. Local development without a secret must still start: an ephemeral one
 * is generated, and the warning is the contract.
 */
test('a secret of at least 32 characters is taken as it stands', () => {
  const secret = 'a-challenge-secret-long-enough-to-sign-with'
  expect(challengeSecretFrom({ FORMANCY_CHALLENGE_SECRET: secret }, () => 'generated-and-not-used-here-at-all')).toEqual({
    secret,
    ephemeral: false,
  })
})

test('unset, an ephemeral secret is generated so the process still starts with the challenge on', () => {
  // `pnpm --filter @formancy/server dev` is how a checkout is tried. Refusing
  // to start without the variable would break that path; leaving the challenge
  // off would leave the public plane as it was.
  const generated = 'an-ephemeral-challenge-secret-of-length'
  expect(challengeSecretFrom({}, () => generated)).toEqual({ secret: generated, ephemeral: true })
})

test('shorter than 32 characters, the start is refused', () => {
  expect(() => challengeSecretFrom({ FORMANCY_CHALLENGE_SECRET: 'too-short' }, () => 'unused')).toThrow(
    'FORMANCY_CHALLENGE_SECRET must be at least 32 characters, or unset.',
  )
})

test('an empty string is refused as shorter than 32, not treated as unset', () => {
  // `${FORMANCY_CHALLENGE_SECRET:-}` resolves to the empty string. Read as
  // unset, compose would start a server that then generated a different secret
  // on every restart, and nobody would have been told to set one.
  expect(() => challengeSecretFrom({ FORMANCY_CHALLENGE_SECRET: '' }, () => 'unused')).toThrow(
    'FORMANCY_CHALLENGE_SECRET must be at least 32 characters, or unset.',
  )
})
