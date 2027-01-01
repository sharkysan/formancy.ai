# 0267 — The server's connections start at `READ COMMITTED`, so a database's default level changes no answer

- **Status:** accepted; its check reading only the driver's merge, which followed postgres.js laying an address's query over the connection parameters, superseded in part by 0330
- **Date:** 2026-12-17
- **Extends:** [0266](0266-a-publish-moves-a-form-only-from-the-version-it-read.md), which named the
  level on a publish's transaction and left the adapter's other writes at the session's, and whose
  named level this replaces with the connection's; and
  [0170](0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md), whose counter's own
  connections now ask for it as they connect, and refuse an address giving it, or the
  `statement_timeout` 0170 bounds a count by, another value
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/server/src/racing-writes.integration.test.ts`**, on real PostgreSQL through
    Testcontainers, once for each level a deployment's sessions can start at — `READ COMMITTED`,
    `REPEATABLE READ` and `SERIALIZABLE` — set on a role with `ALTER ROLE … SET`, and checked with
    `SHOW` on a connection of that role that asks for none. The write under test runs on the
    server's pool as `main.ts` makes it, connected as that role. In each case another request's
    write holds the row, uncommitted, on a connection of its own; the write under test is started,
    and the case waits until PostgreSQL reports that statement blocked by that transaction; then the
    other commits. A response sent again while its first send is uncommitted is answered
    `409 submission_token_spent` through `POST /f/:path/submissions`, and `insertSubmission` answers
    false with no delivery and no audit row written; a challenge spent twice, a file's bytes leased
    twice, and a lease taken over while its old holder settles or releases it are each refused; a
    draft saved twice, a form's examples kept twice, a form's access changed and
    `setCurrentVersion` called while a publish holds the form's row, a delivery and a webhook's
    health recorded by two workers, a file deleted by two collectors, a spent challenge forgotten by
    two sweepers and a key revoked twice are each written, the later write standing. The rate
    limits' counter, connected as the same role: two counts of one key at once are both counted,
    and a sweep that meets a count starting a new window leaves the counter and does not fail.
    Seventeen cases at each level. With the adapters of `01bb5b71`, all seventeen failed at both
    stricter levels and none at `READ COMMITTED`: `40001`, *could not serialize access due to
    concurrent update* — *concurrent delete* for the two deletes — reaching the route's case as a
    `500`, the counter's count as `503 RATE_LIMIT_UNAVAILABLE` and the sweep as
    `ratelimit.sweep.failed` in the log. With this record's code and the level taken off the pool
    and the counter's connections, and the storage's refusal below taken out with it, the same
    thirty-four failed again and none at `READ COMMITTED`; with the level taken off the pool and the
    refusal left in, every case on the storage failed at every level, refused as the storage was
    made. An eighteenth, an account made for an email another is being made for, is refused `23505`
    at all three levels, before and after: it describes the race this record does not decide. Six
    guards roll the other back instead, and the waiting write is made: waiting is not refusing.
  - **`packages/server/src/isolation.integration.test.ts`**, PostgreSQL's own precedence, measured
    on 17.11 on 2026-12-17 rather than read: with `ALTER SYSTEM`, `ALTER DATABASE`, `ALTER ROLE`
    and `ALTER ROLE … IN DATABASE` all setting `SERIALIZABLE`, a connection asking for no level
    starts at `serializable` and three of the server's at `read committed`; with a pool started
    first and every one of those defaults then moved to `REPEATABLE READ`, a new connection asking
    for none starts at `repeatable read` and the pool's four — the first opened before the change,
    three after — at `read committed`. An address's `options` naming another level and
    `statement_timeout=0` is taken when it is alone, and outranked by the parameters when they are
    sent. The start check refuses connections that asked for nothing behind a role at
    `SERIALIZABLE`, as a pooler that dropped the parameter would leave them, and passes the
    server's. With the parameter taken out of the test's pool, the first two cases failed; with the
    check made to pass everything, its refusal failed.
  - **`packages/server/src/open-database.integration.test.ts`**, the server's start, `openDatabase`,
    on real PostgreSQL 17: on a database with a login event trigger setting the level to
    `SERIALIZABLE` — which outranks the parameter the server sends, as a session's own setting does,
    and stands in for a pooler that drops it — the start is refused with the check's line, which
    says to keep the database's or the role's default at `read committed` and to take the trigger
    away, and the database has none of the server's tables; on one without, it opens, with them.
    `main.ts` itself, imported with its address set to such a database, is refused the same way with
    nothing made. With the check taken out of `openDatabase` the refusal case failed, the start
    resolving; with the check moved after the schema it failed on the tables; with the remedy taken
    out of the line, on the remedy; and with `main.ts` opening the database inline rather than
    through `openDatabase`, its case failed, the import resolving.
  - **`packages/server/src/open-database.test.ts`**: the start on an address giving the level or
    the counter's `statement_timeout` another value, or `1s` for the counter's `1000`, is refused by
    the parameter's name, without the address, and before anything connects — no `ECONNREFUSED`
    from the address nothing listens on — and one naming neither gets as far as connecting. With the counter made after the schema, as
    `main.ts` first made it, the `statement_timeout` case failed on `ECONNREFUSED`.
  - **`packages/server/src/isolation.test.ts`**: `createPostgresStorage` refuses, as it is made, a
    pool that does not ask for the level, saying to merge `SESSIONS_AT_READ_COMMITTED` into its own
    parameters; one whose own parameters ask for another, without blaming the address; and one whose
    address does, in its own case or in capitals — by the parameter's name and without the address
    — and takes one asking for it, with the same level in another case in its address or other
    parameters beside it. With the refusal taken out, the four refusals failed, and with the earlier
    messages, which blamed `DATABASE_URL` whatever had named the level, so did they.
  - **`packages/server/src/rate-limit-store.test.ts`**: an address giving
    `default_transaction_isolation` or `statement_timeout` another value, in capitals too, is
    refused as the counter is made, by the parameter's name and without the address; one giving
    what the counter asks for anyway, neither, or either inside `options`, is not.
  - **CI's `container` job**, which starts the image against no database and fails unless the server
    gets as far as connecting: a server whose pool did not ask for the level stops at the storage's
    refusal before that. Run on 2026-12-17 with the built server rather than the image, with
    `openDatabase`'s pool made without the parameter: the refusal, and no `ECONNREFUSED`.
  - **`packages/server/src/publish-race.integration.test.ts`**, 0266's, on the same harness,
    `packages/server/src/testing/in-flight.ts`.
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

**Every connection the server writes on asks for `READ COMMITTED` as it starts**, with the startup
parameter `default_transaction_isolation`. The parameters are `SESSIONS_AT_READ_COMMITTED` in
`packages/server/src/isolation.ts`, which holds the argument; the storage's pool and the rate limits'
connections are made with them by `openDatabase` in `open-database.ts`, which is how `main.ts` opens
the database.

- **On the connection, not on each write.** PostgreSQL ranks a parameter sent at connect above every
  default a deployment can set — `postgresql.conf` and `ALTER SYSTEM`, `ALTER DATABASE`,
  `ALTER ROLE`, `ALTER ROLE … IN DATABASE` — and applies it to each connection as it opens, so a
  default changed after the server started reaches none of the connections its pool opens later
  either. That was measured, not read (*Verified by*). Every statement on such a connection is at
  that level — a single write, a transaction, a read — with no round trip more, and a write added
  tomorrow is at it without its author knowing there is a level.
- **The storage refuses a pool that does not ask for it.** `createPostgresStorage(sql)` is exported,
  and a host makes its own pool; it reads the parameters the pool will send as it is handed one, and
  throws, by the parameter's name, when they do not ask for `READ COMMITTED` — saying to merge
  `SESSIONS_AT_READ_COMMITTED` into the pool's own — and when they ask for another. postgres.js lays
  the parameters of an address's own query string over the ones its caller names — read from
  postgres.js 3.4.9's option parsing — so `?default_transaction_isolation=…` in `DATABASE_URL` would
  bring the stricter level back. The check reads the driver's own merge, `sql.options.connection`,
  so it follows whatever precedence the installed postgres.js has rather than parsing the address a
  second way, and it compares names in any case, as PostgreSQL reads them: the same name in other
  capitals is sent as well, and PostgreSQL takes the later. The merge keeps no query string, so the
  storage cannot tell a level named in a host's own parameters from one its address laid over them,
  and its refusal names both. An address's `options` is not refused: PostgreSQL applies it before
  the parameters, which outrank it — measured.
- **The start refuses, before anything connects, an address giving either of the parameters the
  server sends another value**: the level, and the rate limits' counter's `statement_timeout`, which
  `?statement_timeout=…` would void, voiding 0170's bound as it could since `0.5.0`. `openDatabase`
  knows what it gave each pool, so a difference can only be the address's, and the refusal names
  the database's address — `DATABASE_URL`, in the image. An address giving the same value, written
  the same way, starts: values are compared as written, so `1s` for the counter's `1000` is refused,
  which costs a line taken out of the address rather than a second parser of PostgreSQL's units.
- **The server checks the level at start.** Before it makes the schema, `openDatabase` asks one
  connection what it started at, and refuses to start if that is not `read committed`, saying why
  and what holds: the database's or the role's default kept at `read committed`, and no login
  trigger setting the level. Something can set the level after the request, for each connection — a
  connection pooler that drops a startup parameter it does not know, a login event trigger — and
  every write would then run at that level with nothing saying so; the check is that something.
  Before the schema, because no table is needed to ask, and a deployment that is not going to start
  is then left as it was. `confirmReadCommitted` and `openDatabase` are exported for a host to start
  the same way.
- **A transaction keeps its transaction and names no level.** The publish's, the submission's and
  the examples' run at the connection's level like every other write. 0266's level named on the
  publish's transaction is taken off: named on the three transactions, it would guard those three
  against a connection whose level changed under the server — the one case the start check cannot
  see — and leave every single statement, most of the server's writes, exposed to the same, at a
  round trip on every submission and every publish. A defence for a few that reads like one for all;
  one place sets the level, and that is where a reader looks.
- **No write here needs a stronger level.** Each decision between two requests is a single
  conditional statement whose row count is the answer, which is what `READ COMMITTED` finishes
  correctly. One pair does not decide that way, and is not this record's: the collector reads the
  files nobody claimed and then deletes them by id, and a submission can claim one between the two
  (SAFETY-ANALYSIS B10). The level does not change it; `racing-writes.integration.test.ts` asserts
  it, so that closing it is deliberate. And with all of the server's transactions at
  `READ COMMITTED`, `SERIALIZABLE` has nothing of the server's to refuse: it watches only
  serializable transactions. That is an argument from PostgreSQL's documented model, not a test: a
  refusal without a wait cannot be placed by holding another transaction open.

## Consequences

**What it buys.** A database whose sessions default to `REPEATABLE READ` or `SERIALIZABLE` answers
every race above as one at the default does, and the comments that argue from a write tested again
after its wait are true at every level. A write added tomorrow is at the level without naming it.
The ports and their answers do not change; at `READ COMMITTED` nothing changes, the cost included.

**What it costs a write: nothing measurable.** Measured on 2026-12-17 by
`packages/server/bench/isolation.mjs` (`pnpm build`, then `pnpm bench:isolation` in
`packages/server`) on an Intel Core i9-10900K (20 threads, 32 GiB) under Windows 11, with
PostgreSQL 17.11 in Docker Desktop and Node 24.21.0. Each invocation of the bench reports, per write,
the median of 9 passes of 200 writes; it was invoked twice with the adapters of `01bb5b71`, which
named no level on these writes, four times with those of `1a770b97`, this pull request's earlier
revision, which named it on a transaction around every write (*Alternatives*), and three times with
this record's, and each figure is the range of those medians.

| Per write | `01bb5b71`, one after another | `1a770b97` | this | `01bb5b71`, 200 at once on the pool of ten | `1a770b97` | this |
|---|---|---|---|---|---|---|
| `spendChallenge`, a new solution | 2.27–2.30 ms | 3.91–3.95 ms | 2.27–2.29 ms | 0.38 ms | 0.67–0.71 ms | 0.37–0.39 ms |
| `upsertDraft`, over its last save | 2.33 ms | 3.97–3.99 ms | 2.33–2.35 ms | 0.41–0.42 ms | 0.72–0.73 ms | 0.41 ms |
| `leaseFile`, an upload taking its file | 2.43–2.51 ms | 4.06–4.08 ms | 2.39–2.43 ms | 0.42 ms | 0.72–0.73 ms | 0.41–0.42 ms |
| `recordAudit`, a plain insert | 2.16–2.18 ms | 3.81–3.98 ms | 2.19–2.22 ms | 0.37–0.38 ms | 0.67–0.68 ms | 0.37–0.38 ms |

One round trip, a `SELECT 1`, measured 0.57 to 0.61 ms in this record's invocations: the 1.6 to 1.8 ms a
write gained on a transaction of its own is the three round trips it added, and the parameter, sent
once as a connection opens, adds none. Docker Desktop's forwarded port makes a round trip long; no
other setup was measured.

**What it costs a host.** A pool handed to `createPostgresStorage` must now ask for the level —
`postgres(url, { connection: { ...yours, ...SESSIONS_AT_READ_COMMITTED } })` — or the storage throws
as it is made, saying how; `openDatabase(url)` opens the database as the server does instead, and
`startBackgroundWork` starts the rest of what the image starts
([0268](0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md)). A host
whose database stays at `READ COMMITTED` gains nothing from the line and must still write it; the
alternative was a storage that is right only on the pool the server makes.

**A deployment can be refused at start, or not connect.** One whose `DATABASE_URL` gives
`default_transaction_isolation` or `statement_timeout` another value than the server's did not fail
before and does now, before it connects, with a line naming the parameter and saying to take it out.
So does one whose connections start at another level although the server asked — a connection
pooler that drops the parameter in front of a database whose default is stricter, a login trigger
that sets it. That is the point: the alternative was answering `500` when two requests first met on
a row. A pooler that refuses a startup parameter it does not know refuses the storage's connections,
which send one from this record on — one told to let through only the `statement_timeout` the
counter has sent since `0.5.0` among them — and the server cannot connect, with the pooler's error.
No pooler was run. What holds whatever a pooler does with the parameter is the database's or the
role's own default kept at `READ COMMITTED`, which the start check then confirms.

**What it does not do.** The start check asks one connection, once, and one of the storage's. It
cannot see a pooler that passes the parameter on for that connection and not for a later one, a
default changed after start behind a pooler that drops the parameter, a login trigger made after
start, or a server connection another of a pooler's clients has set to another level; and a pooler
dropping the parameter in front of a database at `READ COMMITTED` passes it, rightly, until that
default changes. Of those, only the trigger was run, before start. The rate limits' counter's
connections are not asked: they go to the same address, as the same role, asking for the same
level, and their `statement_timeout` is checked nowhere (*Alternatives*). It does not change a race whose answer does not depend on the level: two accounts for one
email, refused `23505`; two different responses naming one file, whose loser's claim matches no row
and throws to roll its submission back — read from the code, not run here; and the collector
deleting a file a submission has just claimed (B10). It says nothing about a host's own queries on
the database.

> **Noted on 2026-12-18, after `0.15.0`.** Two of those three are now decided as this record's
> writes are, each a single conditional statement whose row count is the answer, at `READ
> COMMITTED`: the collector takes a file before it removes its bytes, and a claim that matches fewer
> files than it names is refused `422`, not thrown
> ([0270](0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)). The account's email is
> the one that remains.

## Alternatives considered

**Name the level on every write, in a transaction of its own, through one function the adapters
can write with** — what this record first decided, shipped in this pull request at `1a770b97`. The
adapters were handed the database narrowed by type to `select`, and a `write` that ran its work in a
transaction naming `READ COMMITTED`; a write anywhere else did not compile. It needed nothing of the
pool, so it was right over any pool a host handed in, and `SET TRANSACTION` outranks whatever the
session says, so it was right behind a pooler that dropped the parameter and on a connection whose
level changed under it — the cases the start check above cannot see. It cost three round trips a
write, measured above: 1.6 to 1.8 ms each one after another, and about 1.8 times as long each with
many at once, on every challenge spent, lease taken and draft saved, for every deployment, to cover
a pooler that drops a startup parameter in front of a database whose default changes after the
server started. Rejected for that. **`BEGIN ISOLATION LEVEL READ COMMITTED` in one statement**, which
postgres.js's own `begin` can send, would have saved one of the three, at the price of writing
through the driver's transaction rather than drizzle's in every adapter.

**Name the level only on the writes whose answer depends on it**, as the record's first draft did.
Fourteen writes in three files, each needing its author to see that it could wait; an upsert reads
like an insert, and nothing could hold the line between them.

**Name it on the pool in `main.ts` and leave a host's pool to the host.** One line, and the reason
the per-write design was first chosen over the pool: the storage would be right only on the pool
`main.ts` makes. The refusal answers that — a host's pool is checked as it is handed in — so the
pool's parameter is the design.

**Leave the counter's address to the documents.** A sentence an operator meets after the fact,
against a failure that shows only when two requests meet; and the same hole had held
`statement_timeout` since `0.5.0` with no sentence anywhere. **Refusing the address at start, chosen
instead**, needs no second parser and cannot drift from the driver's own precedence.

**Refuse an address's `options` too**, as the counter did for a while in this pull request, reading
it as a second way to name the parameters. PostgreSQL applies `options` before the parameters a
client sends, which outrank it — measured, with the guard that `options` alone does set the level.
Refused, an address that changes nothing would have stopped the server.

**Name the level on the transactions as well, as a second defence.** Decided against above: it
covers the three transactions, and none of the single statements, against the case it is for.

**Check the counter's connections at start too, their level and their `statement_timeout`.** The
level would add little: the counter's connections go to the storage's address as its role and ask
for the same level, so what sets the level after the request for one sets it for the other, unless
it tells them apart. The timeout would refuse every deployment whose pooler drops a startup
parameter it does not know — the counter's `statement_timeout`, since `0.5.0`, among them — and
leave it no remedy short of taking the pooler away: a database or role default cannot stand in for
it, because the count's bound, a second, would then bound every query the storage makes. What the
missing bound costs is a count given up on holding one of the counter's four connections until
PostgreSQL answers it, and then counted, where the bound would have ended it; SAFETY-ANALYSIS D19
says it is checked nowhere.

**Retry a write refused with `40001`.** Correct for one statement, and what PostgreSQL's
documentation asks of an application at the stricter levels. But it is a loop where a level does
the same in one statement; under contention the retry can wait and be refused again; a transaction
must be retried whole, the submission's with its deliveries and its audit row; and it would also
swallow the refusals a level exists to raise, were one ever chosen on purpose.

**Run at `SERIALIZABLE` and read the answer from `40001`.** Rejected by 0266 for the publish, for
the same reasons here: an error code as the port's answer, which the memory storage has no
equivalent of, and one that does not say which of its causes it was.

**Require `READ COMMITTED` of the deployment, and only check it at start.** A `SHOW` at start sees
the default as it is then; an `ALTER ROLE` or `ALTER DATABASE` afterwards applies to every
connection the pool opens later, and the check would have passed. Asking for the level outranks
that; the check is kept for what asking cannot reach, the pooler that does not pass it on.
