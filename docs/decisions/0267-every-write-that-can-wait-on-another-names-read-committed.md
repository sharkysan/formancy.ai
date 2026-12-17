# 0267 — Every write that can wait on another request's names `READ COMMITTED`, so a database's default level changes no answer

- **Status:** accepted
- **Date:** 2026-12-17
- **Extends:** [0266](0266-a-publish-moves-a-form-only-from-the-version-it-read.md), which named the
  level on a publish's transaction and left the adapter's other writes at the session's; and
  [0170](0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md), whose counter's own
  connections now name it as they connect
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/server/src/racing-writes.integration.test.ts`**, on real PostgreSQL through
    Testcontainers, once for each level a session can start at — `READ COMMITTED`,
    `REPEATABLE READ` and `SERIALIZABLE` — each checked with `SHOW`. For every write that can wait
    on another request's, another request's write holds the row, uncommitted, on a connection of
    its own; the write under test is started, and the case waits until PostgreSQL reports that
    statement waiting for a lock; then the other commits. A response sent again while its first
    send is uncommitted is answered `409 submission_token_spent` through
    `POST /f/:path/submissions`, and `insertSubmission` answers false with no delivery and no
    audit row written; a challenge spent twice, a file's bytes leased twice, and a lease taken over
    while its old holder settles or releases it are each refused; a draft saved twice, a form's
    examples kept twice, a form's access changed and `setCurrentVersion` called while a publish
    holds the form's row, a delivery and a webhook's health recorded by two workers, a file deleted
    by two collectors, a spent challenge forgotten by two sweepers and a key revoked twice are each
    written, the later write standing. The rate limits' counter is connected as a role whose
    sessions start at the level: two counts of one key at once are both counted, and a sweep that
    meets a count starting a new window leaves the counter and does not fail. Seventeen cases at
    each level. At `REPEATABLE READ` and at `SERIALIZABLE`, before the level was named, all
    seventeen failed at both: `40001`, *could not serialize access due to concurrent update* —
    *concurrent delete* for the two deletes — reaching the route's case as a `500`, the counter's
    count as `503 RATE_LIMIT_UNAVAILABLE` and the sweep as `ratelimit.sweep.failed` in the log. At
    `READ COMMITTED` all seventeen passed before and pass after. Five guards — the response, the
    challenge, the lease, the settle and the release — roll the other back instead, and the waiting
    write is made: waiting is not refusing.
  - **`packages/server/src/publish-race.integration.test.ts`**, 0266's, now on the same harness,
    `packages/server/src/testing/in-flight.ts`. With the publish's level taken out again, its two
    cases waiting on a commit failed `40001` at both stricter levels on the shared harness, as they
    had on their own.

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
each tag's code; none before `0.14.0` was run. The first five need nothing unusual — a double press, a retry behind a slow answer, a proxy
resending a `PUT` — and the counter's needs only a page that sends two limited requests at once.

## Decision

**Every write the server makes that can wait on another request's names `READ COMMITTED`, through
one constant**, `RETESTED_AFTER_A_WAIT` in `packages/server/src/isolation.ts`, which holds the
argument. That is every `UPDATE`, every `DELETE` and every upsert, and every transaction holding one.

- **In the storage adapter, on the write's own transaction.** A transaction that already existed —
  the publish, the submission, the examples — takes the level as 0266's did; a single statement is
  put in a transaction of its own to carry it. The adapter is handed a pool it does not own —
  `createPostgresStorage(sql)` is exported, and a host configures its own pool — so the level is
  named where the write is, and `SET TRANSACTION` outranks every default, a connection string's
  included.
- **In the rate limits' counter, on its connections**: `default_transaction_isolation` as a startup
  parameter beside the `statement_timeout` already there. The counter owns its connections (0170)
  and sends one statement a count, pipelined; a transaction around each count would hold a
  connection for its length and undo the throughput 0170 measured. The sweep runs on the same
  connections and is covered by the same parameter.
- **Not on reads, and not on a plain `INSERT`.** A read takes no lock. An insert's fresh id meets
  no row another request holds, and the foreign-key check it makes takes a key-share lock on the
  form, which a publish or a change of access, writing no key, does not block. Where its other
  unique key can be another request's — two accounts made for one email at once — the loser fails
  at `READ COMMITTED` too, a race this record does not change. `SERIALIZABLE` can also refuse a
  transaction that waited on nothing, but only where one serializable transaction both read what
  another wrote and wrote what a third read. Of what the server now leaves at that level, the only
  writes that read are those foreign-key checks, and they read forms, which the server writes only
  at `READ COMMITTED`. That is an argument, not a test: a refusal without a wait cannot be placed by
  holding another transaction open, and none was seen.
- **No write here needs a stronger level.** Each decision between two requests is a single
  conditional statement whose row count is the answer, which is what `READ COMMITTED` finishes
  correctly; none reads and then writes inside one transaction on the strength of what it read.

## Consequences

**What it buys.** A database whose sessions default to `REPEATABLE READ` or `SERIALIZABLE` answers
every race above as one at the default does, and the comments that argue from a write tested again
after its wait are true at every level. The ports and their answers do not change; at
`READ COMMITTED` nothing changes at all.

**What it costs.** A write that was one statement is now four on the wire — `BEGIN`,
`SET TRANSACTION`, the write, `COMMIT` — on a connection held for their length, where the statement
was pipelined with others. Not measured. It is the draft's save, a lease's three writes, a
challenge's spend, a change of access, a key's revocation and the background passes' writes; the
submission, the publish and the examples were transactions already, and gain only the
`SET TRANSACTION`. A deployment implementing `Storage` itself over PostgreSQL gets none of this
unless it names the level too (`MIGRATIONS.md`).

**What it does not do.** **A `default_transaction_isolation` written into the counter's connection
string still reaches the counter.** postgres.js lays the parameters of an address's query string
over the ones its caller names — read from postgres.js 3.4.9's option parsing — so
`DATABASE_URL=…?default_transaction_isolation=serializable` sets the counter's connections to that
level, and its counts at once fail as the table says. The storage is not affected: `SET TRANSACTION`
outranks it. A level set on the server, the database or the role is outranked by the counter's own
parameter, which is what the counter's cases test. It does not change a race whose answer is a `500`
at every level, which is not this one's: two different responses naming one file, whose loser's claim
matches no row and throws to roll its submission back — read from the code, not run here. And it
says nothing about a host's own queries on the database.

## Alternatives considered

**Name the level on the server's pool, in `main.ts`, and leave the adapter as it was.** One line,
and every statement on that pool at `READ COMMITTED` with no round trip more. But the adapter is
exported over a pool somebody else makes, and would be right only on the one `main.ts` makes; and a
parameter in `DATABASE_URL`'s query string replaces one the code names, the hole the counter keeps.

**Retry a write refused with `40001`.** Correct for one statement, and what PostgreSQL's
documentation asks of an application at the stricter levels. But it is a loop where a level does
the same in one statement; under contention the retry can wait and be refused again; a transaction
must be retried whole, the submission's with its deliveries and its audit row; and it would also
swallow the refusals a level exists to raise, were one ever chosen on purpose.

**Run at `SERIALIZABLE` and read the answer from `40001`.** Rejected by 0266 for the publish, for
the same reasons here: an error code as the port's answer, which the memory storage has no
equivalent of, and one that does not say which of its causes it was.

**Require `READ COMMITTED` of the deployment, and check it at start.** A `SHOW` sees the level of
the connection that asked, not of every role and database a pool's connections may reach, and
turns a setting the server can override into an outage it cannot. A requirement in the
documentation alone is one nobody meets until two requests meet on a row.

**Name the level on every statement, reads and fresh inserts included.** It costs the round trips
where nothing can wait, and claims a protection no case could show.
