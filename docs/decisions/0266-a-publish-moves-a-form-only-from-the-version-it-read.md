# 0266 — A publish moves a form only from the version it read, and one overtaken starts again from a fresh read

- **Status:** accepted; its level, named on the publish's transaction alone with the adapter's other
  writes left at the session's, superseded in part by
  [0267](0267-the-servers-connections-start-at-read-committed.md), which has every connection the
  server writes on ask for it as it starts and names it on no transaction. That is a trade: the level
  named here held whatever the session said, and the publish now holds at a stricter default only if
  the connection's request reaches PostgreSQL and nothing sets the level after it — a connection
  pooler that drops the parameter, a login trigger — which the server checks once, at start, on one
  connection. With the parameter taken off the pool and the storage's refusal with it,
  `publish-race.integration.test.ts` fails the two cases waiting on a commit at both stricter levels
- **Date:** 2026-12-17
- **Extends:** [0092](0092-publishing-declares-what-it-opened.md), whose comparison was made before
  the write and is now made good by it, and [0025](0025-immutability-in-the-database.md), which is why
  a version written by a publish that loses is never written at all rather than written and undone
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/server-core/src/publish-race.test.ts`**, on the memory storage. Another author's
    publish is placed by the storage the publish under test reads through, landing just after it
    reads one of the four things it reads between its read of the current version and its write:
    the form, the form's versions, the latest number and the form's examples. A publish declaring
    its base is refused `version_changed`, naming the other's version, and the other stays current
    with no audit row saying otherwise; one declaring nothing lands as version 3, with no number
    taken twice; the same document published by both is one version, declared or not; two first
    publishes of one path are one form; and one overtaken on every attempt is refused naming what is
    current, with nothing of its own stored. Three cases hold the port: a version replacing one no
    longer current is not written, a new form at a path another holds is not written, and a form
    read from the storage is a copy. On `main` at `0a1201cc`, 16 of its 21 cases failed: the declared
    publish answered `ok: true` as version 3 or as a second version 2, the undeclared one took
    version 2 a second time, the same document made two versions 2 or a version 3, the first
    publishes made a second form at the path, and the port answered nothing where it now answers
    whether it wrote. Of the five that passed, two are the undeclared publish whose other landed
    before the number was taken, which already landed as version 3; and three passed only because
    the memory storage handed out the record it kept, so the publish's read moved with the other's
    write. With that copy made, the declared case among them failed with the storage's condition
    taken out, and the two same-document ones with the read made again before `already_published`
    taken out. The case overtaken on every attempt asserts it was overtaken `ATTEMPTS` times, the
    constant its loop runs to, so the bound is said once, in code; with the loop run one attempt
    past it, the case failed.
  - **`packages/server/src/publish-race.integration.test.ts`**, on real PostgreSQL through
    Testcontainers. The same interleavings through `POST /forms`, the other author's request placed
    by the storage `createApp` is given; and two writes in flight in the database at once, another
    publish's transaction holding the form's row, or a new row at the path, uncommitted while
    `publishVersion` waits on it, then committing or rolling back. On `main`, 15 of the 17 cases it
    had then failed: the declared publish answered `201` over the other's version where the other landed
    before the number was taken, and `500` after, as the undeclared one did; the same document was
    `409 already_published` naming the version that was current, or a `500`; two first publishes of
    one path were a `500`; and the publish waiting on the other's transaction failed `23505` on
    `form_versions_form_id_version_key` and on `forms_path_key`. With the adapter's conditional
    UPDATE replaced by a `SELECT` of the pointer and an unconditional `UPDATE` in the same
    transaction, *one that waited on the other is not written once the other commits* failed with
    `23505`: the `SELECT` read version 1 past the other's uncommitted row. The two rollback cases are
    the guards on the in-flight ones: waiting is not refusing. The in-flight cases run once for each
    level a pool's sessions default to — `READ COMMITTED`, `REPEATABLE READ` and `SERIALIZABLE` —
    each checked with `SHOW`. At the two stricter levels, with the transaction naming no level, the
    two that wait on a commit failed with `40001`, on the `UPDATE` and on the `INSERT`, and they pass
    with the level named. A version for a form that is gone is not written: with the
    `UPDATE`'s row count ignored, its insert failed on the foreign key, a `500`.

## Context

A publish compares and then works. Since [0092](0092-publishing-declares-what-it-opened.md), in
`0.3.0`, `publishForm` reads the form's current version, answers the republish that changes
nothing, and refuses a declared base that is no longer current. Then it lists the form's versions,
for the older version that already holds the document; takes the next number; and runs the form's
examples against both versions
([0166](0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)) — the form's own
rules over the deployment's sample, the slowest thing a publish does. Only then does it write, and
the write moved `current_version_id` whatever had happened since the read.

The review of [0264](0264-mcps-server-tools-are-tested-against-the-real-server.md) found it on
2026-12-16 and reproduced it on the memory storage: a publish declaring version 1's hash became
version 3 over another author's version 2, and answered `201`. On PostgreSQL it was read from the
code, not run. Run now, the same interleaving does the same where the other publish lands before
the number is taken; landing after, the insert meets the other's number on
`UNIQUE (form_id, version)` and the route answers `500`. So do two publishes that declared nothing,
two publishes of one document — on the number or on `UNIQUE (form_id, schema_hash)` — and two first
publishes of one path, on the path's unique index. The `500`s are older than the declaration: the
three indexes and a number taken before the write are in `0.1.0`'s code.

The memory storage hid part of it. It handed a publish the very record it kept, so the publish's
read of the current version moved when the other's write did, and the earliest point of the span
looked closed in memory while it was open in PostgreSQL. A storage that is the second
implementation keeping the port honest cannot alias what a table copies.

## Decision

**`publishVersion` is a conditional write, and answers whether it wrote.** It takes `replacing`,
the version the publisher read as current, and moves the form only while it still points there; a
new form is created only while no form holds its path. Otherwise it returns false and writes nothing
— no form, no version, no audit row. The two shapes are a union, `Publication`, because their
conditions differ: a call cannot both create a form and name the version it replaces.

**On PostgreSQL the form's row is written first, and the condition with it.** For an existing form,
`UPDATE forms SET current_version_id = … WHERE id = … AND current_version_id = <replacing>` (or
`IS NULL`), and its row count is the answer. The UPDATE takes the row's lock, so a second publish of
the form waits for the first to commit, and PostgreSQL then tests the condition again against the
row the first wrote, which it no longer meets. For a new form, `INSERT … ON CONFLICT (path) DO
NOTHING`, pointing at the version about to be inserted, which no foreign key forbids. Only then is
the version inserted: a publish that loses leaves before it writes one, so the unique indexes never
see two. The memory storage checks the same conditions before it writes, with no await between, and
hands out copies.

**The transaction names `READ COMMITTED`, rather than inherit the session's level.** Testing the
condition again against the row the other publish committed is what `READ COMMITTED` does with a
write that waited. At `REPEATABLE READ` or `SERIALIZABLE` PostgreSQL refuses that write with `40001`
instead, which reaches the client as a `500`, and a database, a role or a connection string can make
either the default without anybody reading this adapter. Named, the answer does not depend on the
deployment's configuration.

**The use-case reads optimistically, and starts again when the storage says it was overtaken.**
Everything from the read of the current version to the write is one attempt. An attempt the storage
refused is started again from a fresh read, so the publish is answered as though the two had come
one after the other:

| The publish | Overtaken by another document | Overtaken by the same document |
|---|---|---|
| declared its base (0092) | `409 FORM_VERSION_CHANGED`, `current` unchanged in shape, naming the other's version | the republish: `201` with the version that holds it |
| declared nothing | lands as the next version | the republish: `201` with the version that holds it |

**An undeclared publish is attempted again, not refused.** 0092's rule for it is that it replaces
what is current, because a script or an agent composes a document rather than opening one and has
nothing to be told. Overtaken, it does what it would have done arriving a moment later. Refusing it
would give a client that never asked to be told a `409` depending on timing, which is the failure a
deploy script handles worst; and every answer a publish now gives is one some order of the two would
have given.

**A bounded number of attempts, then `version_changed` naming what is current.** The bound is
`ATTEMPTS` in `packages/server-core/src/publishing.ts`, chosen, not measured, and said only there.
Each attempt after the first means another publish of the same form landed while this one worked,
and each runs the form's examples again. Two authors at once need two attempts, and each further
author one more; past a few, the form is published faster than one publish completes, and what is
there now is a better answer than holding the request. A declared publish cannot use more than two:
its second read refuses it or finds its own document.

**A refusal made from two reads is confirmed.** `already_published` is decided from the versions
listed after the current version was read, and a refusal writes nothing, so no condition vouches for
it. A version holding the document that landed since is the current one now, and refused it would be
*already published* of the current version; so the form is read again, and if it has moved the
attempt starts again.

## Consequences

**What it buys.** A publish that declared its base is never answered `201` over a version published
after the one it compared — anywhere in the span, on either storage — and two publishes of one form
at once are never a `500`: version numbers stay unique and gapless, a document is one version, a path
is one form. Nothing about the answers changes for a publish nobody overtakes, and the `409`'s body
is the one 0092 sends.

**What it costs.** An overtaken publish reads the form again and runs its examples again, up to the
bound. A publish that declared nothing can now be refused, `409 FORM_VERSION_CHANGED`, which it never
could; it takes another publish of the same form landing on every one of its attempts. The port
changed: a deployment implementing `Storage` itself must make `publishVersion` the conditional write
and return whether it wrote, or the use-case's attempt to start again never happens and the window
stays open there (`MIGRATIONS.md`). And `already_published` costs one more read of the form.

**It needs no migration.** The condition reads `current_version_id` and the unique index on `path`,
both of which every database has. No version row is updated: the trigger of 0025 is untouched, and a
version that would lose is never inserted, so there is nothing for it to refuse.

**What it does not do.** It does not tell an author that somebody else is editing before either
publishes, and it does not merge: SAFETY-ANALYSIS E4's residual stands for both. A publish that
declares nothing still replaces what is current, as 0092 decided. The answers made from the first
read — the republish of the current document, 0092's refusal — name the version as read, which may
itself be overtaken by the time the client sees it, as before.

**`setCurrentVersion` and `insertVersion` stay on the port, unconditional.** Nothing in the server or
the use-cases calls them; tests use them to stage a version no route publishes.
They are the one way left to move a form without the condition, so a revert, an import or an
unpublish written over them would reopen this window for itself, and should go through
`publishVersion`. Removing them would fail every deployment's storage that returns its methods as a
literal, for no defect.

## Alternatives considered

**`SELECT … FOR UPDATE` on the form's row around the whole publish.** Rejected. It holds a lock, a
transaction and a pooled connection across the examples — a form's rules run over the deployment's
sample, of whatever length the author wrote — and every other write to the form's row waits on them,
its access settings among them. And the use-case would need a transaction from the port: a
unit-of-work handle leaking a connection into server-core, or a callback running user code inside the
adapter's transaction. Optimistic reading fails only at the moment of writing, which is what 0092
chose over a lock for the same reasons.

**Hand the declared hash to the storage and compare there.** That moves 0092's decision — the
republish first, then the declared base — into each adapter, two implementations of one decision that
could disagree. The storage compares the one thing only it can see, whether the pointer moved; what a
moved pointer means stays in the use-case.

**Let `UNIQUE (form_id, version)` decide.** It sees only a publish that landed after the number was
taken; one landing before takes a fresh number and replaces the other — the reviewer's case. And it
would make a PostgreSQL error code, `23505`, the port's answer, which the memory storage has no
equivalent of.

**A counter on the form row.** The pointer already changes on every publish, and no publish points a
form back at an older version, so comparing it is comparing a counter. A column would cost a
migration and say nothing more.

**Run the transaction at `SERIALIZABLE`.** PostgreSQL would refuse the loser with `40001`, which is
again an error code to translate, and asks for the reads inside the transaction, which brings back
the lock across the examples. **Or leave the level to the session**, as the adapter's other
transactions do. The publish would then be right only where nothing has changed PostgreSQL's
default, and nothing would say so where something had.

**Refuse an overtaken publish that declared nothing.** See above: an answer depending on timing, to a
client that asked not to be told.

**Attempt again without a bound.** Each lost attempt means another publish landed, so the system
progresses, but a single request could run the examples indefinitely while a form is published in a
loop.
