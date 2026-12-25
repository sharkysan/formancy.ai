import { describe, expect, test } from 'vitest'
import { CHALLENGE_TTL_SECONDS, decodeSolution, encodeSolution, hashOf, mintChallenge, solveChallenge, verifySolution } from './challenge.js'
import type { Solution } from './challenge.js'

/**
 * The scheme, and the four ways past it somebody would try.
 *
 * The happy path is one test. The rest is the point: a forged challenge, a
 * stale one, a solution to a different challenge, and a number that is simply
 * wrong. Each is a way to submit without paying, and each is refused for its
 * own reason rather than by accident — a test that could not tell the reasons
 * apart would pass on a bug that refused everything.
 */
const SECRET = 'a-signing-key-long-enough-to-be-real'
const NOW = 1_800_000_000
const FORM = 'contact'

/** Deterministic bytes, so a test can mint the same challenge twice. */
const bytesFrom =
  (seed: number) =>
  (length: number): Uint8Array =>
    Uint8Array.from({ length }, (_, at) => (seed + at * 31) % 256)

// A small ceiling: the search here is exhaustive, and a hundred thousand
// hashes per test would make the suite slow to prove nothing extra.
const mint = (seed = 7, maxNumber = 400) => mintChallenge({ secret: SECRET, form: FORM, nowSeconds: NOW, maxNumber, randomBytes: bytesFrom(seed) })

describe('solving one', () => {
  test('the browser finds the number and the server accepts it', async () => {
    const challenge = mint()

    const number = await solveChallenge(challenge)
    expect(number).toBeTypeOf('number')

    expect(verifySolution(SECRET, { ...challenge, number: number as number }, NOW, FORM)).toMatchObject({ ok: true })
  })

  test('the solver and the verifier agree, because there is one definition', async () => {
    // The reason this is a package. A solver written separately would drift,
    // and the symptom would be submissions the server rejects for no visible
    // reason.
    for (const seed of [1, 42, 99]) {
      const challenge = mint(seed)
      const number = await solveChallenge(challenge)
      expect(verifySolution(SECRET, { ...challenge, number: number as number }, NOW, FORM).ok).toBe(true)
    }
  })

  test('progress is reported, so a page can stay responsive', async () => {
    const seen: number[] = []
    // A challenge with no answer, so the loop runs to the end, and a small
    // interval so proving the callback fires costs fifty hashes rather than
    // six thousand. The previous version did the six thousand and timed out
    // on a loaded machine.
    await solveChallenge({ salt: 'x.1', challenge: 'no-answer-here', maxNumber: 50 }, { onProgress: (tried) => void seen.push(tried), progressEvery: 10 })

    // A caller that ignores this gets a busy loop, which is why the advice is
    // a Web Worker — but it has to be offered.
    expect(seen.length).toBeGreaterThan(0)
  })

  test('a challenge from another scheme is answered, not thrown at', async () => {
    expect(await solveChallenge({ salt: 'x.1', challenge: 'not-a-hash-of-anything', maxNumber: 50 })).toBeUndefined()
  })
})

describe('the ways past it', () => {
  const valid = async (): Promise<Solution> => {
    const challenge = mint()
    return { ...challenge, number: (await solveChallenge(challenge)) as number }
  }

  test('a challenge nobody minted cannot be solved into a valid one', async () => {
    const salt = `deadbeef.${String(NOW + 600)}`
    const forged: Solution = {
      salt,
      number: 4,
      // Arithmetically correct on purpose: only the provenance is wrong, so
      // the test proves the signature check and not the hash check.
      challenge: hashOf(salt, 4),
      signature: 'f'.repeat(64),
    }

    expect(verifySolution(SECRET, forged, NOW, FORM)).toMatchObject({ ok: false, reason: 'forged' })
  })

  test('a solution signed with another key is refused', async () => {
    expect(verifySolution('a-different-key', await valid(), NOW, FORM)).toMatchObject({
      ok: false,
      reason: 'forged',
    })
  })

  test('the wrong number is refused before the key is consulted', async () => {
    const solution = await valid()

    const outcome = verifySolution(SECRET, { ...solution, number: solution.number + 1 }, NOW, FORM)

    // `wrong`, not `forged`: no reason to do the key's work for a submission
    // that was never going to be accepted.
    expect(outcome).toMatchObject({ ok: false, reason: 'wrong' })
  })

  test('a stale challenge is refused without a lookup', async () => {
    const outcome = verifySolution(SECRET, await valid(), NOW + CHALLENGE_TTL_SECONDS + 1, FORM)

    // The expiry rides in the salt, so an old one costs nothing to reject.
    expect(outcome).toMatchObject({ ok: false, reason: 'expired' })
  })

  test('and is still good a second before it is not', async () => {
    expect(verifySolution(SECRET, await valid(), NOW + CHALLENGE_TTL_SECONDS, FORM).ok).toBe(true)
  })

  test('one solved for a form is good for that form', async () => {
    // Good for any of them, the work is done once at the form that is asked least and spent where it hurts.
    expect(verifySolution(SECRET, await valid(), NOW, 'another')).toMatchObject({ ok: false, reason: 'forged' })
  })

  test('the signature is over the salt, and so over how long it is good for', async () => {
    // The hash runs the salt and the number together, so another salt with another number can come to the same hash. The solution is taken
    // with the salt it was given out with, or not at all.
    const challenge = mint(11)
    const number = String(await solveChallenge(challenge))
    const moved = { ...challenge, salt: `${challenge.salt}${number.slice(0, 1)}`, number: Number(number.slice(1)) }
    // What makes the case one: a number of a single digit, or with a nought after the first, comes to another hash.
    expect(hashOf(moved.salt, moved.number)).toBe(challenge.challenge)
    expect(verifySolution(SECRET, moved, NOW, FORM)).toMatchObject({ ok: false, reason: 'forged' })
  })

  test('a clock that has fractions of a second gives out a challenge that can be solved', async () => {
    // `Date.now() / 1000` is what a caller has at hand, and the expiry is read as whole seconds.
    const challenge = mintChallenge({ secret: SECRET, form: FORM, nowSeconds: NOW + 0.7, maxNumber: 400 })
    const number = (await solveChallenge(challenge)) as number
    expect(verifySolution(SECRET, { ...challenge, number }, NOW + 1.2, FORM)).toMatchObject({ ok: true, expiresAtSeconds: NOW + CHALLENGE_TTL_SECONDS })
  })

  test('an expiry is read as it was written, and in no other way a number can be', () => {
    // JavaScript reads both as numbers, and far off ones. Neither was ever given out, and each says so before anything is hashed.
    for (const written of ['0x7fffffff', '1e12', '1800000600 ', '-1', '']) {
      expect(verifySolution(SECRET, { salt: `ab.${written}`, number: 1, challenge: 'x', signature: 'y' }, NOW, FORM), written).toEqual({
        ok: false,
        reason: 'malformed',
      })
    }
  })

  test('rubbish is malformed rather than a crash', async () => {
    const cases: unknown[] = [
      { salt: 'no-expiry', number: 1, challenge: 'x', signature: 'y' },
      { salt: `x.${String(NOW + 60)}`, number: -1, challenge: 'x', signature: 'y' },
      { salt: `x.${String(NOW + 60)}`, number: 1.5, challenge: 'x', signature: 'y' },
      { salt: 7, number: 1, challenge: 'x', signature: 'y' },
    ]

    for (const candidate of cases) {
      expect(verifySolution(SECRET, candidate as Solution, NOW, FORM).ok).toBe(false)
    }
  })
})

describe('minting', () => {
  test('two challenges are not the same challenge', async () => {
    // Two visitors solving one puzzle between them would make the work a
    // one-off rather than per submission.
    expect(mint(1).salt).not.toBe(mint(2).salt)
  })

  test('the expiry rides in the salt, and comes back from verification', async () => {
    const challenge = mint()
    const number = (await solveChallenge(challenge)) as number

    const outcome = verifySolution(SECRET, { ...challenge, number }, NOW, FORM)

    // Handed back so the caller can store the spend with the right lifetime
    // rather than inventing one.
    expect(outcome).toMatchObject({ ok: true, expiresAtSeconds: NOW + CHALLENGE_TTL_SECONDS })
  })

  test('the secret number is not in what is published', async () => {
    const challenge = mint()
    const number = await solveChallenge(challenge)

    // Publishing it would make the search free, which is the whole cost.
    expect(challenge.signature).not.toContain(String(number))
  })
})

describe('the header', () => {
  test('survives the round trip', async () => {
    const challenge = mint()
    const solution: Solution = { ...challenge, number: (await solveChallenge(challenge)) as number }

    expect(decodeSolution(encodeSolution(solution))).toEqual(solution)
  })

  test('a header that is not base64 JSON decodes to nothing rather than throwing', () => {
    // It arrives from a stranger. Throwing would turn a malformed header into
    // a 500 on a public endpoint.
    expect(decodeSolution('not base64 at all !!')).toBeUndefined()
    expect(decodeSolution(btoa('still not json'))).toBeUndefined()
  })
})
