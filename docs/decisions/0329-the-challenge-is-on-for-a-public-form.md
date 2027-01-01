# 0329 — The challenge is on for a public form, and it prices a draft and a file offer

- **Status:** accepted; 0059's *Unset is a supported state* as it applied to a start of the image, and 0063's bare-key spelling of the challenge secret, superseded in part; its note that public rate limits fail open superseded by [0330](0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md)
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/public-challenge.test.ts` (an anonymous draft and a file offer refused without a solved challenge, a solution spent once, a later draft write and a file's bytes bound to the key and the offer, a signed-in start skipping, `createApp` without a secret still leaving the challenge off, `GET /challenge`); `packages/server/src/challenge-settings.test.ts` (a secret kept, an unset one generated, a short or empty one refused); `packages/server/src/compose.test.ts` (both compose files refuse to start without the secret); `packages/server/src/release-image.test.ts` (the published file keeps it mandatory); `apps/admin/src/challenge-status.test.tsx` (the admin says on or off, and nothing of an older server); `packages/server/src/self-hosting-page.test.ts` (the walk and the endpoint table). The public-challenge cases failed on the code through 0.21.0 with `201` where they expect `400`, and `GET /challenge` with `404`.

## Context

Anonymous submissions, drafts, challenges and file offers were defended by per-IP rate limits, an optional origin allowlist and a body cap unless `FORMANCY_CHALLENGE_SECRET` was set. Compose passed the variable through only when it was set, so a deployment that copied `.env.example` and left the line commented started with the challenge off. [0059](0059-proof-of-work-not-a-captcha.md) called unset a supported state: a deployment whose forms all require a session has no anonymous surface. Compose cannot know which forms an operator will open.

When the challenge was on, it was asked only of `POST /f/:path/submissions`. An anonymous client could still start drafts and offer files, filling the database and the store, and the puzzle priced only the last step.

## Decision

- **Compose refuses to start without `FORMANCY_CHALLENGE_SECRET`**, spelled `${FORMANCY_CHALLENGE_SECRET:?…}`, as it refuses without the signing key.
- **A start of the image without the variable generates an ephemeral secret**, warns, and the challenge is on. Local `pnpm --filter @formancy/server dev` still starts. A restart asks everybody filling in a form to solve a new puzzle. A secret shorter than 32 characters, the empty string among them, is refused.
- **`createApp` still takes `challengeSecret` as optional**, so a host whose forms all require a session can leave the challenge off.
- **When the challenge is on, an anonymous start of a draft and an anonymous file offer each spend a solved challenge**, as a submission does. A later write of the draft stays bound to the draft's key; the bytes of a file, to the offer. Somebody signed in skips the challenge.
- **`GET /challenge` tells somebody who may read forms whether it is on**, and the admin says so. A visitor is not told.

## Consequences

A Compose deployment that upgrades must set the secret or it will not start. An operator who started the image without Compose and without the variable now has the challenge on, and anonymous clients must solve it. A host of `createApp` that never set `challengeSecret` keeps the challenge off; that is still a supported embedding, and it is not what the image does.

An ephemeral secret on a start without the variable means a restart invalidates unsolved puzzles, as an ephemeral signing key invalidates sessions. The warning is the contract.

One solution is one write. A form that autosaves a draft still pays once, at the start. A form that offers several files pays once a file. Asking again on every draft save would make autosave unusable, and the key is what says this writer was let begin it.

The rate limits that fail open when the counter cannot answer are unchanged. This decision does not close that.

## Alternatives considered

**Refuse to start `createApp` when a form is public and no secret is given.** Rejected: `createApp` does not know at construction which forms will be opened, and a host whose forms stay authenticated is a supported embedding. Compose is the documented way to run the product, and it can refuse.

**Leave Compose optional and require the secret only when a form is opened to the public.** Rejected: opening a form is a management write, and a server that started without the secret would already be reachable. Refusing the open would leave the operator with a public form they thought they had defended.

**Require the challenge on every draft save and on the byte `PUT`.** Rejected: a save is bound to the draft's key, and the bytes to the offer. Pricing each save would make a form that autosaves unusable.

**One challenge for the first file offer of a visit, then a capability token.** Rejected as extra state for little gain: each offer is a row, and spending a solution a file is the same spend-once the submission already uses.
