# 0310 — A challenge is signed whole, for one form

- **Status:** accepted; what the signature of [0059](0059-proof-of-work-not-a-captcha.md) is over
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** *one solved for a form is good for that form* and *the signature is over the salt* in
  `packages/challenge/src/challenge.test.ts`, and `packages/server/src/challenge-route.test.ts`, which solves one for a form and sends it to
  two. Each of the first two fails where the signature leaves its part out.

## Context

A solved challenge is taken by three things it says: which puzzle it is, until when it is good, and that this server gave it out. The first is
the hash, the second is in the salt, the third is the signature. A solution is worth the work it cost only while the three belong together.

## Decision

The signature is an HMAC over the form, the salt and the hash, written as a JSON list, so that where one part ends is in what is signed. The
form is the path it was asked for at and is sent to. `mintChallenge` and `verifySolution` take it, and neither works without. The expiry is
read from the salt only where it stands as it was written: digits, to the end.

What a browser gets and sends back is unchanged, and so is the search.

## Consequences

A challenge asked for before a server is upgraded is refused after it, as `challenge_forged`, for the ten minutes one is good for. While
replicas of both versions run, one given out by the one is refused by the other. A page that asks for another when it is refused is through.

A form that is moved to another path takes no solution for the old one.

## Alternatives considered

**A mark between the salt and the number in what is hashed.** It holds the salt together as well. Every solver there is would have to change
with the server, and a page that is open has an old one.

**The form in the salt.** It is signed with it then, and it is one more thing to read out of a text a stranger sends. The server knows which form
it is asked about.
