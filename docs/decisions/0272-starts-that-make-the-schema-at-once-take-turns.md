# 0272 — Starts that make the schema at once take turns

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0271](0271-a-saved-draft-holds-its-files-and-a-draft-expires.md), whose upgrade took a
  lock of its own for the one table it made, and [0270](0270-the-collector-takes-a-file-before-it-removes-its-bytes.md),
  whose check on `files.state` caught the one error its own statement raised: each made its step safe
  for two starts at once and left the rest of the start as it was
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/concurrent-starts.integration.test.ts`, on real PostgreSQL
  through Testcontainers, run before the change in the commit that adds it, `d361f00a`, and after
  it. Two starts at once, each on a pool of its own, three rounds a case. Before, each case failed,
  one start refused at whichever statement the two met on, which a race decides — what this run
  showed, for example:
  - *on a new database* — `duplicate key value violates unique constraint
    "pg_type_typname_nsp_index"`;
  - *on a database already made* — `trigger "form_versions_immutable" for relation "form_versions"
    already exists`; the review saw `tuple concurrently updated` there instead;
  - *on a database in `0.15.0`'s shape, both through `openDatabase`* — `duplicate key value violates
    unique constraint "pg_class_relname_nsp_index"`; after, both start and the draft's file is held
    once.
  - Each case asks, once both have started, that no advisory lock is left on the database. With the
    release taken out, the case on a new database timed out at 120 s: the second start waited for
    a lock kept by an idle connection of the first one's pool.
  - `packages/server/src/schema-start.test.ts`, added in review, over a connection that fails the
    statements it is told to: a start whose schema fails and whose unlock fails after it fails with
    the schema's error, and an upgrade whose rollback fails after it with the upgrade's. Before,
    both failed with the second error (`expected 'the unlock failed' to be 'the schema failed'`,
    `expected 'the rollback failed' to be 'the upgrade failed'`); a start whose schema was made and
    whose unlock fails still fails with the unlock's, the twin.

## Context

Every start of the server runs `bootstrapSchema`, which makes the schema, or brings a database from
an earlier release to this one. Its statements are written to be run again — `CREATE TABLE IF NOT
EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, a trigger dropped and made again —
so that a start on a database that has what they make changes nothing. They were never safe beside
themselves. Two starts at once can both find a table missing and both make it, and PostgreSQL
refuses the second on its catalogue once the first commits; both drop the trigger and both make it,
and the second is told it already exists; both replace one function, `tuple concurrently updated`.
Which, if any, depends on how the two interleave. The
review of 0271 found it: one of two starts failed in each of ten rounds on a database being upgraded,
and in each of six on one already made.

It is in every release. `0.1.0`'s start already made its tables with `CREATE TABLE IF NOT EXISTS`,
and dropped and made the trigger again, by statements every release since has unchanged — read from
each tag, not run against it. And it is the case this release's own upgrade notes advise — every
replica upgraded together (0270, 0271) — as well as a first deployment of two replicas, and any two
restarts at once. 0270 and 0271 had each made their own step safe, and the start failed at the
statement before or after it.

## Decision

**A start takes one lock every start waits on, and lets it go when the schema is made.**
`bootstrapSchema` reserves a connection from the pool it is given, takes `pg_advisory_lock` on it,
runs every statement of the schema on that connection, then `pg_advisory_unlock`, and hands the
connection back. In `bootstrapSchema` rather than `openDatabase`, because a host composing the server
calls it itself.

**A lock of the session, not of a transaction.** Each statement still commits on its own, as it
always has.

**0271's upgrade gives up its own lock**, which the start's covers, and opens its transaction with a
`BEGIN` on the start's connection: `sql.begin` takes another connection from the pool, outside the
lock, and on a pool of one would wait for ever. The schema's functions take postgres.js's `ISql`,
which has no `begin`, so that a transaction on another connection does not compile.

## Consequences

**What it buys.** Two replicas started at once both start: on a new database, on one already made,
on one being upgraded — and with whatever statements the schema gains later, since each is behind
the same lock. No start holds a table's lock past its own statement, as before.

**What it costs.** A start waits for the whole of another's. On the first start of 0271 that is as
long as the reading of every draft takes, measured at 7.0–8.4 s for 100,000 drafts (0271), and a
replica waiting meanwhile serves nobody. A `statement_timeout` set on the server's role ends a start
that waits longer than it. One connection of the pool is reserved while a start runs. **Behind a
connection pooler that hands out a server connection per transaction**, the lock and its release can
land on different server connections: the lock then stays with the one it was taken on until the
pooler closes it, and every later start waits for it — not run, and no pooler was run for 0267
either. PostgreSQL fails an unlock only when the connection is lost. A connection closed takes its
lock with it at once; one cut off — the start's host gone, the network split — leaves its session,
and the lock, on the server until TCP keepalive finds the client gone, about two hours by the
operating system's default since `tcp_keepalives_idle` is 0 unless a deployment sets it, and every
start waits that long. Read from PostgreSQL's documentation, not run. When the schema failed first,
the start throws that failure, not the unlock's, and the upgrade's failure rather than a rollback's,
held by `schema-start.test.ts`.

**What it does not do.** A replica of `0.15.0` or earlier takes no lock: during a rolling upgrade,
an old replica restarting as a new one starts can still meet it. The trigger that keeps a published
version from changing is still dropped and made again on every start, in two statements that each
commit alone, so for the moment between them a version row has no trigger (SAFETY-ANALYSIS B3).
Taking turns does not change that; `CREATE OR REPLACE TRIGGER`, in PostgreSQL 17 and 18, would.
Nothing tells an operator what a waiting start waits for.

> **Closed on 2026-12-20**, after `0.15.0`, and not by this decision: every start replaces the
> version's trigger, and the audit log's append-only trigger, which was dropped and made again the
> same way, in place with `CREATE OR REPLACE TRIGGER`, so no moment between two of its statements
> leaves either missing. Held by `packages/server/src/guards-through-starts.integration.test.ts`: a
> probe on the database at the start and the end of every statement that changes the schema tries the
> writes the two triggers refuse, and failed the start at the end of the `DROP TRIGGER` before
> (SAFETY-ANALYSIS B3). A replica of `0.15.0` or earlier that starts during a rolling upgrade still
> drops both as it starts.

## Alternatives considered

**One transaction for the whole start, with a transaction's lock.** The shape 0271's upgrade already
had, and it would have made the trigger's drop and creation one. But an `ALTER TABLE … ADD COLUMN IF
NOT EXISTS` takes its table's `ACCESS EXCLUSIVE` lock whether or not the column is there, and a
`CREATE INDEX IF NOT EXISTS` a `SHARE` lock whether or not the index is — read from PostgreSQL's
code, not measured — and in one transaction each is held until the end: `forms`, `webhooks`, `files`
and `drafts` closed to every request of every live replica for the whole start, through 0271's
reading of every draft. And a start taking those locks one after another, while a live replica's
request holds one of them and waits for the next, is half of a deadlock, whose loser is the start or
the request.

**Catching each statement's failure and going on**, as 0270 did for its check. Each statement fails
its own way — `23505` on the catalogue, `XX000` for the function, `42710` for the trigger — and each
new statement would bring its own case to catch; and a statement whose failure was caught has not
done its work, which the start must then trust the other start to have done.

**A lock for each step that needs one**, as 0271 had for its table. It left the other statements
open, and the start failed at the one before.

**Making the schema outside the server**, by a migration run once before the replicas start. The
server makes its own schema on start, which a self-hosted deployment of one container relies on; a
migration pipeline is the lifecycle work's, and would leave the start as it is for every host that
composes the server itself.
