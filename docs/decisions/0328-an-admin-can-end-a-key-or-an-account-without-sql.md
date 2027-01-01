# 0328 — End a key or an account without SQL, and judge a session against the account as it is now

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/identity-lifecycle.test.ts` (list and revoke a key, disable and enable an account, change a password, a session taking the role the record has now, the last admin refused); `packages/server-core/src/auth.test.ts` (*a disabled account does not sign in, even with the right password*, *a session is the account as it is now: missing, disabled, or a version that moved is nobody*, *a revoked key stops authenticating*); `packages/server/src/self-hosting-page.test.ts` (the endpoint table). The lifecycle cases failed before the routes existed, with `404`, and the role case failed with `400` from a publish the JWT still allowed.

## Context

Storage already had `revokeApiKey` and `listApiKeys`. The HTTP server offered only `POST /users` and `POST /api-keys`. A leaked editor or admin key stayed valid until somebody wrote `api_keys`. A compromised password stayed valid the same way. Rotating `FORMANCY_AUTH_SECRET` ended sessions, drafts and submission tokens, and did not end an API key, which is an argon2 hash.

A session JWT carried the user id and the role. `createSessionTokens.verify` checked the signature, the algorithm, the fifteen-minute expiry and the shape of those claims, and built the `Actor` from the payload. A role changed in the table, a deleted account, or a disable that did not yet exist, took effect for sessions only when the token expired. API keys were already looked up on every request.

## Decision

- **An admin lists and revokes API keys, lists users, disables and re-enables an account, and changes a password**, each mutation audited. The lists carry no secret and no password hash. The last enabled admin cannot be disabled.
- **A session is verified, then judged against the user record.** The token still lives fifteen minutes. After the signature, the user is loaded: missing or disabled is nobody, the role is the record's, and `credentialsVersion` must match the token. A password change and a disable bump that version, so re-enabling an account does not revive a session issued before the disable.
- **A disabled account cannot sign in.** The login answer is the same `401` as a wrong password, after the same verification.
- **Rotating `FORMANCY_AUTH_SECRET` is unchanged**, and is no longer the incident-response path for one session, one password or one key.

## Consequences

Every management request that presents a session now reads the user row. That is one lookup the API-key path already paid in another form. A stolen token still works until the account is disabled, the password is changed, or the fifteen minutes end — there is no per-session revoke list. Two admins disabling each other at once can still race the last-admin check; the check is a read then a write, not a constraint. During a rolling upgrade, a replica of the release before this one still trusts the JWT alone.

The admin UI still has no screen for these routes. An operator uses the HTTP API the self-hosting page names.

Creating a user or a key is still not audited, and a file download still is not: those stay as they were.

## Alternatives considered

**Keep judging the JWT alone, and shorten the lifetime.** A one-minute token still leaves a window, and a stolen token in that window is the incident. Reloading the record closes disable, role and password without changing the fifteen minutes.

**Put the password hash, or a digest of it, in the token and compare.** That ties session validity to a secret stored for another purpose, and a hash upgrade would end every session.

**Revoke by deleting the user or the key row.** The audit log and any later investigation want the row, with `revoked_at` or `disabled_at` saying when.

**End every session by rotating `FORMANCY_AUTH_SECRET`.** That still works, and it also drops every draft and every form's submission token. It is the wrong tool for one leaked key.
