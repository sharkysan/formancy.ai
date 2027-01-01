<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/server

The self-hostable formancy backend: Fastify routes and Postgres storage over
`@formancy/server-core`.

```bash
docker compose up -d postgres     # on :5439
DATABASE_URL=… FORMANCY_AUTH_SECRET=… pnpm --filter @formancy/server dev
# FORMANCY_CHALLENGE_SECRET unset: an ephemeral one is generated, the challenge is on, and the server warns.
```

## Two load-bearing decisions

**Invariants live in the database, because application code can be bypassed.**
A published `form_versions` row can never be updated — a trigger raises instead
— and a submission's foreign key to its version is `ON DELETE RESTRICT`, so
orphaning a submission from the schema that produced it is structurally
impossible. Both are proven by integration tests that try to break them against
a real Postgres.

**Two planes, split on purpose.** The public plane (resolve, submit, drafts)
is what a person filling in a form needs. Reading a form needs no identity, and
sending needs none once the form is opened with `PUT /f/:path/access`: a new one
takes responses only from people who are signed in. The
management plane (publish, catalog, submissions, export, users, keys) requires a
session token or an API key. `401` means you have no identity; `403` means you
have one that lacks the permission. An admin lists and revokes keys, disables
an account and changes a password; a session is judged against the user record
on each request, and still lives fifteen minutes.

## Tests

Integration tests run against a disposable Postgres via Testcontainers rather
than mocks — versioning and submission bugs only manifest under real SQL
semantics. Docker must be running.

## Status

Beta. Has authentication, role-based authorization, per-IP rate limiting, a
per-form origin allowlist, a request body cap, file uploads, drafts that carry
their own key, audit logging, a proof-of-work challenge, and a token
every form is handed out with, so that a response sent twice is stored once —
an anonymous submission sends it back in `X-Formancy-Submission-Token`. Behind
a reverse proxy the rate limits count the proxy unless `FORMANCY_TRUST_PROXY`
names it; behind several replicas they count once, in the database the replicas
share. Evaluate it; do not expose it publicly.

A form whose rules ask who is filling it in, `hasRole`, needs the roles of whoever
sends a response. `createApp` takes them from `senderRoles`, a function the
deployment supplies, given the user or API key the server verified and the
request; the server asks it once a request, only about a form that asks, hands the
list out with the form, and replays the response with the list it resolves for it.
An answer that is not a list, a throw, or no answer within five seconds fails the
request with a `500`. The list reaches the browser whole, so answer the roles your
forms ask about rather than every group a person holds. Without it — and the image
has no setting for it — such a form is refused at publish. Answer it from the
principal the server verified, or from what something you control set where
nothing else can reach the server: a header the browser can write is the
browser's word, the server cannot tell it from one your proxy set, and
`request.ip` is only as good as `FORMANCY_TRUST_PROXY`
([0263](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).

A deployment that composes `createApp` itself starts the server as the image does, with two more
calls. `openDatabase` opens the database: it refuses an address that would change what the
server's connections ask for, confirms they start at `READ COMMITTED`, and makes the schema; a pool
of your own must ask for that level with `SESSIONS_AT_READ_COMMITTED`
([0267](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0267-the-servers-connections-start-at-read-committed.md)).
`startBackgroundWork` starts what `createApp` does not — the outbox worker, without which no webhook
is delivered, the file collector, the challenge sweeper, and the draft sweeper, which deletes drafts
past the lifetime `createApp` was given as `draftLifetimeDays`, thirty days unless set
([0268](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md),
[0271](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
The self-hosting page's *Composing the server yourself* has the snippet, with the log and the order
of shutdown.

Docs: `apps/docs` (Quickstart: self-hosting) for the full endpoint walk-through.
