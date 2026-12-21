# 0279 — A change of a form's access is audited with what it replaced, in the same commit

- **Status:** accepted
- **Date:** 2026-12-21
- **Extends:** [0057](0057-the-audit-log-records-reads.md), whose rule that an audit row joins the
  transaction wherever there is one a change of access never followed, and whose consequences, which
  name the rows appended after the fact, did not name it
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/server/src/access-route.test.ts`**, through `createApp` and `GET /audit`: the entry
    for a list left out of the request, for a list and for an empty one, each of which failed on the
    detail every release through `0.15.0` writes; a change whose entry the storage cannot keep is
    not made and answers `500`, where it answered `204` with the form opened to every site; a
    storage that finds no form where it had just found one answers `500`, where it answered `404`,
    and the log's line names `StorageLostFormError`, which failed with a plain `Error` thrown.
  - **`packages/server-core/src/access.test.ts`**: the allowlist's words held to what `maySubmit`
    does under both values of `submit`; `setFormAccess` keeps its entry with the change, naming the
    actor and the request, makes no change whose entry cannot be made, and throws
    `StorageLostFormError` where the storage finds no form it had just found, or a storage written
    in JavaScript answers nothing at all; the memory storage builds the row from the access it
    replaced before it touches the form, and builds none for a form it does not have. Each failed on
    this change's first version, which appended the entry from the route; the words, on its first
    wording. The entry built from the access the storage replaced, not from the use-case's own
    lookup of the form, failed with the lookup's access given to the builder. A storage of the shape
    every release through `0.15.0` had, an object literal whose method answers nothing, is a
    compile error held by `@ts-expect-error`, which `tsc` reported unused while "no such form" was
    `undefined`.
  - **On PostgreSQL 17, through Testcontainers.** `packages/server/src/server.integration.test.ts`:
    two entries read back from `audit_log`; a row PostgreSQL refuses — an id that is no uuid —
    takes the change with it, which failed, by hand on 2026-12-21, with the row inserted after the
    transaction committed; an unknown id answers `null` beside a known one answering what it
    replaced, which failed on `main`'s storage before this change, answering nothing for either.
    `packages/server/src/racing-writes.integration.test.ts`: at each of the three isolation levels
    a session can default to, a change made through `setFormAccess` while another change of the
    form is in flight records, in `audit_log`, the access that change committed as the one it
    replaced — failed at all three, by hand on 2026-12-21, with the subquery's lock taken out, with
    the new row returned for the old, and with the entry built from the use-case's own lookup.

## Context

`PUT /f/:path/access` sets the whole of a form's access: a body without `allowedOrigins` is no
allowlist, which on a public form takes an anonymous response from any site. Every release from
`0.2.0` through `0.15.0` recorded such a change as `allowedOrigins: 'unchanged'`, and an empty list,
which refuses every anonymous response, as `''`; no entry said what the access had been. An entry
that shows a widening as one needs the access the change replaced, and only the write that
replaces it can say what that was: a read made before it answers the access as it stood before any
change that lands in between.

And the route appended its entry after the change had committed, through `audit-trail.ts`, so a row
that could not be written left a permission change in force, recorded nowhere but as an
`audit.unwritten` line in the server's log. 0057 decided that the row joins the transaction wherever
there is one, and lists the rows appended after the fact — a read's, and once a publish's. A change
of access was a third, appended after a write that a transaction could have held, and never named.

## Decision

**`Storage.updateFormAccess(formId, access, audit?)` answers the access it replaced, or `null` where
no form has the id, and takes the audit row as a function of it**, `(before: FormAccess) => AuditEntry`, which, when given, it calls inside the
step that makes the change and commits with it. A function and not a row, as a publish's is,
because the row's detail names the access replaced, which only that step knows; and in that step,
because a change whose row cannot be written must not be made. `setFormAccess` builds the row — a
new id and time, the actor and request id the route hands it as the publish route does, and
`accessChangeDetail(before, after)` from `server-core`, beside `maySubmit`, whose meaning its words
state — and throws `StorageLostFormError`, a class the log's line names, where the storage finds
no form it had just found. The route appends nothing.

**The detail is the access the change left and the access it found**: `submit` and `allowedOrigins`,
beside `submitBefore` and `allowedOriginsBefore`. The allowlist is written in words true to
`maySubmit` whatever `submit` says: `no allowlist: any origin, or none sent`,
`empty allowlist: every anonymous response refused`, or `allowlist: ` and the list as JSON, since
the route takes any strings and only an encoding that escapes reads back as the list stored.

**On PostgreSQL the access replaced is read by the `UPDATE` itself**: `UPDATE forms … FROM (SELECT …
FOR NO KEY UPDATE) was … RETURNING was.*`, then the row's `INSERT`, in one transaction. The subquery
locks the row as the `UPDATE` would, so another change of access in flight is waited for and, at
`read committed`, the row it committed is the one read and replaced. `NO KEY UPDATE` is the lock the
`UPDATE` takes anyway, so a submission's foreign key check on the form still does not wait on it.

## Consequences

A change of access is in force only with an entry saying so, and the entry shows a widening as one:
the access it found, which is the access it overwrote even when another change landed while it
waited.

**What it costs.**

- **The port breaks.** A storage implemented outside formancy must answer the access it replaced,
  read in its write, and call the builder, when given, once, inside the commit of the change, after reading the
  form and only for a form it has, or `null`. Written in TypeScript, one whose method still answers
  nothing fails to compile, an object literal's included: `null` rather than `undefined`, because
  TypeScript reads a method with no `return` as answering `undefined` wherever the type admits it,
  which a type-level case in `access.test.ts` holds. Written in JavaScript, it makes the change,
  keeps no row, and the request is a `500` whose log line names `StorageLostFormError`, since the
  use-case finds no form where it had just found one. Calling the builder
  once, in the commit, is a contract in prose that two implementations and their tests hold;
  nothing in the type stops a storage calling it twice or after committing.
- **A row the log refuses now refuses the change.** A deployment whose role lost `INSERT` on
  `audit_log` can no longer change a form's access, where before the change went through and the
  log said `audit.unwritten`. That is the point, as it is for a publish, and it is a `500` an
  operator meets.
- **The form's row stays locked for the `INSERT` as well** as the `UPDATE`, a statement longer than
  before. Not measured.
- **The memory storage is atomic by its order alone.** It builds the row before it touches the form
  and keeps it after with no await between; its list cannot refuse a row, so a builder that throws
  is what stands in, in a unit test, for an insert PostgreSQL refuses.
- **What is already stored stays as written.** The log is append-only
  ([0025](0025-immutability-in-the-database.md)): entries of `0.2.0` through `0.15.0` keep
  `unchanged` and `''`, and `MIGRATIONS.md` says how to read them. During a rolling upgrade, a
  replica of `0.15.0` or earlier still writes them, and still appends them after its change.
- **The subquery is there for PostgreSQL 17**, which has no `RETURNING old`. Once the server no
  longer supports 17, PostgreSQL 18's `RETURNING old.*` says it in the `UPDATE` alone; nothing will
  fail to say the subquery has become unnecessary.

## Alternatives considered

**The entry appended after the change, with the access before and after** — this change's first
version. It recorded the widening, and left the change in force whenever the row could not be
written, with a log line saying a row was missing rather than which change it was.

**The access before read by a `SELECT` before the `UPDATE`**, in the use-case or the storage. A
change landing between the two is skipped: the entry records this change from an access the form no
longer had. With the subquery's lock taken out, which is the same read, the race case answered the
access from before the other change at all three levels.

**A `SELECT … FOR NO KEY UPDATE`, then the `UPDATE`, in the transaction.** As correct. Two
statements where one says it, and the first version's single statement, which the race harness
waits on as `update "forms"`, was kept.

**A unit-of-work port** — the storage handing the use-case a transaction to read, build and write
in. It would let the use-case read the access itself, but it hands a use-case a connection's
lifetime, where a use-case here takes storage, and every other write that carries its row —
`publishVersion`, `keepExamples`, `insertSubmission` — is one method of the port. A second shape of
atomic write, for one method.

**The storage building the detail itself.** Two adapters would each hold the audit's vocabulary
for access, two copies of one decision that would disagree unseen
([0091](0091-a-second-builder-is-a-binding.md)'s concern). The builder keeps it in `server-core`.

**A `404` where the storage finds no form it had just found** — the first version's answer. A
storage built wrong, or a form deleted around the server between the two, may have made the
change; a `404` put it in no entry and no log line.
