# 0267 — Every write names `READ COMMITTED`, so a database's default level changes no answer

- **Status:** accepted
- **Date:** 2026-12-17
- **Extends:** [0266](0266-a-publish-moves-a-form-only-from-the-version-it-read.md), which named the
  level on a publish's transaction and left the adapter's other writes at the session's; and
  [0170](0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md), whose counter's own
  connections now name it as they connect, and refuse an address that would replace it
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/server/src/racing-writes.integration.test.ts`**, on real PostgreSQL through
    Testcontainers, once for each level a session can start at — `READ COMMITTED`,
    `REPEATABLE READ` and `SERIALIZABLE` — each checked with `SHOW`. In each case another
    request's write holds the row, uncommitted, on a connection of its own; the write under test is
    started, and the case waits until PostgreSQL reports that statement blocked by that
    transaction; then the other commits. A response sent again while its first send is uncommitted
    is answered `409 submission_token_spent` through `POST /f/:path/submissions`, and
    `insertSubmission` answers false with no delivery and no audit row written; a challenge spent
    twice, a file's bytes leased twice, and a lease taken over while its old holder settles or
    releases it are each refused; a draft saved twice, a form's examples kept twice, a form's access
    changed and `setCurrentVersion` called while a publish holds the form's row, a delivery and a
    webhook's health recorded by two workers, a file deleted by two collectors, a spent challenge
    forgotten by two sweepers and a key revoked twice are each written, the later write standing.
    The rate limits' counter is connected as a role whose sessions start at the level: two counts
    of one key at once are both counted, and a sweep that meets a count starting a new window
    leaves the counter and does not fail. Seventeen cases at each level. At `REPEATABLE READ` and
    at `SERIALIZABLE`, with the adapters of `01bb5b71`, all seventeen failed at both and none at
    `READ COMMITTED`: `40001`, *could not serialize access due to concurrent update* — *concurrent
    delete* for the two deletes — reaching the route's case as a `500`, the counter's count as
    `503 RATE_LIMIT_UNAVAILABLE` and the sweep as `ratelimit.sweep.failed` in the log. An
    eighteenth, an account made for an email another is being made for, is refused `23505` at all
    three levels, before and after: it describes the race this record does not decide. Six guards
    roll the other back instead, and the waiting write is made: waiting is not refusing.
  - **`packages/server/src/isolation.test.ts`**: what the adapters are handed writes only through a
    transaction naming the level — the level removed, the case failed — and offers no `update`,
    `delete`, `insert`, `transaction` or `execute` beside `select`. That is held by the type
    checker: with `read` widened to the whole database, `pnpm typecheck` failed on all five
    `@ts-expect-error` lines, and a `read.update` planted in `updateFormAccess` failed it with
    `TS2339`.
  - **`packages/server/src/rate-limit-store.test.ts`**: an address naming
    `default_transaction_isolation` or `statement_timeout` — in capitals, or inside `options` — is
    refused as the counter is made, by the parameter's name and without the address, and one
    naming what the counter names anyway, or neither, is not. The five refusals failed before.
  - **`packages/server/src/publish-race.integration.test.ts`**, 0266's, now on the same harness,
    `packages/server/src/testing/in-flight.ts`. With the publish's level taken out again, its two
    cases waiting on a commit failed `40001` at both stricter levels on the shared harness, as they
    had on their own.
  - **What it costs**, measured by `packages/server/bench/isolation.mjs`, under *Consequences*.

## Context

0266 found that a publish was right only at PostgreSQL's default level, and named `READ COMMITTED`
on the publish's transaction. Leaving the level to the session, it said, would make the publish
right only where nothing had changed that default, and nothing would say so where something had —
and it left it to the session, as the adapter's other transactions do, everywhere else.

At `READ COMMITTED`, an `UPDATE` or a `DELETE` that waited for a row another transaction was
changing tests its condition again against the row as the other committed it, and an
`INSERT … ON CONFLICT` that waited for a key another transaction was inserting finds that row. Every
write here that decides between two requests is argued from that: the lease's comment says the
second request *re-reads the row once that commits, finds it held and matches nothing*. At
`REPEATABLE READ` and `SERIALIZABLE` PostgreSQL does neither. It refuses the write that waited with
`40001` and rolls its transaction back. A single statement outside a transaction is a transaction
of its own at the session's level, and meets the same refusal: its snapshot is taken as it starts,
before the other commits.

A deployment decides the level without anybody reading the adapter: `postgresql.conf`,
`ALTER DATABASE`, `ALTER ROLE` and a connection string can each set
`default_transaction_isolation`. Nothing in the server's configuration names it, and the failure
appears only when two requests meet on one row.

So, at either stricter level, on `main` at `01bb5b71`, whose code for every write but the publish's
is `0.14.0`'s:

| Two at once | Answered | At `READ COMMITTED` | Since |
|---|---|---|---|
| A response sent again while its first send is stored | `500` | `409 submission_token_spent` | `0.5.0` |
| A challenge's solution sent twice | `500` | `400 challenge_spent` | `0.2.0` |
| A file's bytes sent by two requests | `500` | `409 busy` | `0.5.0` |
| A lease's settle after another request took the file over | `500` | `409 busy`, outlasted | `0.5.0` |
| A lease's release after another request took the file over | logged `upload.unreleased` | not released | `0.5.0` |
| A draft saved twice | `500` | saved, the later standing | `0.1.0` |
| A form's examples kept twice | `500` | kept, the later standing | `0.5.0` |
| A form's access changed while a publish moves it | `500` | both written | `0.2.0` |
| One client's two requests counted on one route | `503` or admitted uncounted, as the route declares | both counted | `0.5.0` |
| The counter's sweep meeting a count that starts a new window | sweep failed, nothing swept | the counter left | `0.5.0` |
| Two replicas' workers recording one delivery or one webhook's health | pass failed, the rest of its batch left | both written | `0.2.0` |
| Two replicas' collectors, or sweepers, deleting one row | pass failed | deleted once | `0.2.0` |

What each write did was run, at the storage, for every row; the response's `500` through its route
as well. That a route answers what its storage threw with a `500`, and a background pass with its
`failed` line, is read from the code. Each `Since` is the first release with the write, read from
each tag's code; none before `0.14.0` was run. The first five need nothing unusual — a double press,
a retry behind a slow answer, a proxy resending a `PUT` — and the counter's needs only a page that
sends two limited requests at once.

Fourteen writes in three adapter files had each been written without naming a level, by the same
miss 0266 had fixed once. Nothing would have stopped a fifteenth.

## Decision

**Every write the server makes names `READ COMMITTED`.** The constant is `RETESTED_AFTER_A_WAIT` in
`packages/server/src/isolation.ts`, which holds the argument.

- **In the storage adapters, every write goes through one function, `write`, which runs it in a
  transaction naming the level, and nothing else they are handed can write.** `tablesOver` gives them
  the database narrowed to `select`, and `write`; a `db.update`, a `db.delete`, an insert, an upsert
  or a transaction naming no level does not compile. The adapter is handed a pool it does not own —
  `createPostgresStorage(sql)` is exported, and a host configures its own pool — so the level is
  named where the write is, and `SET TRANSACTION` outranks every default, a connection string's
  included.
- **Every write, not only those whose answer the level decides**, because no type tells them apart:
  an upsert is an insert, and a plain insert can wait too, on another request's uncommitted row with
  the same unique key. Of those the server makes, the email two accounts are made for at once is
  the one that can; there the second fails `23505` at every level, which this record does not
  change. A consequence is that `SERIALIZABLE` has nothing of the server's to refuse: it watches only
  serializable transactions, and refuses one only where serializable transactions read what other
  serializable transactions wrote, and none of the server's writes at that level. That is an
  argument from PostgreSQL's documented model, not a test: a refusal without a wait cannot be placed
  by holding another transaction open.
- **Not on reads**, which never wait. At `SERIALIZABLE` a read takes predicate locks, which block
  nothing.
- **In the rate limits' counter, on its connections**: `default_transaction_isolation` as a startup
  parameter beside the `statement_timeout` already there. The counter owns its connections (0170)
  and sends one statement a count, pipelined; a transaction around each count would hold a
  connection for its length. The sweep runs on the same connections and is covered by the same
  parameter. **And the counter refuses to start on an address that would replace either.**
  postgres.js lays the parameters of an address's own query string over the ones its caller
  names — read from postgres.js 3.4.9's option parsing — so `?default_transaction_isolation=…` in
  `DATABASE_URL` would bring back the refused counts, and `?statement_timeout=…` would void 0170's
  bound, as it could since `0.5.0`. The check reads the driver's own merge, `sql.options.connection`,
  so it follows whatever precedence the installed postgres.js has rather than parsing the address a
  second way; it compares names in any case, as PostgreSQL reads them, and refuses either name
  inside `options`, which PostgreSQL parses as its command line.
- **No write here needs a stronger level.** Each decision between two requests is a single
  conditional statement whose row count is the answer, which is what `READ COMMITTED` finishes
  correctly. One pair does not decide that way, and is not this record's: the collector reads the
  files nobody claimed and then deletes them by id, and a submission can claim one between the two
  (SAFETY-ANALYSIS B10). The level does not change it; `racing-writes.integration.test.ts` asserts
  it, so that closing it is deliberate.

## Consequences

**What it buys.** A database whose sessions default to `REPEATABLE READ` or `SERIALIZABLE` answers
every race above as one at the default does, and the comments that argue from a write tested again
after its wait are true at every level. A write added tomorrow cannot inherit the session's level
without somebody widening a type that says why it is narrow. The ports and their answers do not
change; at `READ COMMITTED` nothing changes but the cost.

**What it costs.** A write that was one statement is now four — `BEGIN`, `SET TRANSACTION`, the
write, `COMMIT`, as drizzle 0.45.2 sends a transaction with a level — on a connection held for
their length. Measured on 2026-12-17 by `packages/server/bench/isolation.mjs` (`pnpm build`, then
`pnpm bench:isolation` in `packages/server`) on an Intel Core i9-10900K (20 threads, 32 GiB) under
Windows 11, with PostgreSQL 17.11 in Docker Desktop and Node 24.21.0: the median of 9 runs of 200
writes, run twice with the adapters of `01bb5b71` and twice with these, each figure the range of
the two runs.

| Per write | `01bb5b71`, one after another | now | `01bb5b71`, 200 at once on the pool of ten | now |
|---|---|---|---|---|
| `spendChallenge`, a new solution | 2.27–2.30 ms | 3.93–3.95 ms | 0.38 ms | 0.69–0.71 ms |
| `upsertDraft`, over its last save | 2.33 ms | 3.97–3.98 ms | 0.41–0.42 ms | 0.73 ms |
| `leaseFile`, an upload taking its file | 2.43–2.51 ms | 4.07 ms | 0.42 ms | 0.72–0.73 ms |
| `recordAudit`, a plain insert | 2.16–2.18 ms | 3.82–3.83 ms | 0.37–0.38 ms | 0.67–0.68 ms |

One round trip, a `SELECT 1`, measured 0.574 ms in a third run, so the 1.6 to 1.7 ms each write
gained is the three round trips added. Sent together, a pool of ten takes about 1.8 times as long
per write. The cost is round trips, so it is larger the further the database is: Docker Desktop's
forwarded port makes this one long, and no other setup was measured. A deployment implementing
`Storage` itself over PostgreSQL gets none of this unless it names the level too (`MIGRATIONS.md`).

**A deployment can be refused at start.** One whose `DATABASE_URL` names
`default_transaction_isolation` or `statement_timeout` did not fail before and does now, with a line
naming the parameter and saying to take it out. That is the point: the alternative was a counter
silently counting wrong.

**What it does not do.** It does not change a race whose answer does not depend on the level: two
accounts for one email, refused `23505`; two different responses naming one file, whose loser's
claim matches no row and throws to roll its submission back — read from the code, not run here; and
the collector deleting a file a submission has just claimed (B10). It says nothing about a host's own
queries on the database.

## Alternatives considered

**Name the level only on the writes whose answer depends on it**, as this record first did. Fourteen
writes in three files, each needing its author to see that it could wait; an upsert reads like an
insert, and the type system could not hold the line between them. Every write costs the same three
round trips, measured above, and the line is one a reader can check.

**Leave the counter's address to the documents.** The first version of this record said, in six
places, to leave `default_transaction_isolation` out of `DATABASE_URL`. A sentence an operator meets
after the fact, against a failure that shows only when two requests meet; and the same hole had held
`statement_timeout` since `0.5.0` with no sentence anywhere. **Refusing the address at start, chosen
instead**, needs no second parser and cannot drift from the driver's own precedence.

**Name the level on the server's pool, in `main.ts`, and leave the adapters as they were.** One
line, and every statement on that pool at `READ COMMITTED` with no round trip more. But the adapter
is exported over a pool somebody else makes, and would be right only on the one `main.ts` makes.

**`BEGIN ISOLATION LEVEL READ COMMITTED` in one statement**, which postgres.js's own `begin` can
send: one round trip of the three saved. drizzle sends `SET TRANSACTION` after its `BEGIN`, so it
would mean writing through the driver's transaction rather than drizzle's, in every adapter. Not
taken now; the measurement above is what it would be judged against.

**Retry a write refused with `40001`.** Correct for one statement, and what PostgreSQL's
documentation asks of an application at the stricter levels. But it is a loop where a level does
the same in one statement; under contention the retry can wait and be refused again; a transaction
must be retried whole, the submission's with its deliveries and its audit row; and it would also
swallow the refusals a level exists to raise, were one ever chosen on purpose.

**Run at `SERIALIZABLE` and read the answer from `40001`.** Rejected by 0266 for the publish, for
the same reasons here: an error code as the port's answer, which the memory storage has no
equivalent of, and one that does not say which of its causes it was.

**Require `READ COMMITTED` of the deployment, and check it at start.** A `SHOW` at start sees the
default as it is then; an `ALTER ROLE` or `ALTER DATABASE` afterwards applies to every connection the
pool opens later, and the check would have passed. It also turns a setting the server can override
into an outage it cannot.
