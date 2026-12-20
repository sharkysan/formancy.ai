# 0274 — An upgraded database checks a form's access as a new one does, and a start validates the check

- **Status:** accepted
- **Date:** 2026-12-20
- **Extends:** [0044](0044-access-outside-the-document.md), whose *Verified by* names the check on
  `forms.access_submit` as part of the guarantee, and which a database first made by `0.1.0` never
  had
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/form-access-check.integration.test.ts`, on real PostgreSQL
  17.11 through Testcontainers, run before the change in the commit that adds it, `8080c85a`, and
  after it. `forms` is taken to the shape `0.1.0`'s start made, and to the one every start from
  `0.2.0` through `0.15.0` left after it, by those releases' own statements.
  - Before, four of its five cases failed. On both shapes, after a start, an `INSERT` of `'Public'`
    was accepted (`promise resolved "[]" instead of rejecting`); after a second start there was still
    no check where a new database has one; and a start on a database holding `'Public'` started. The
    case on a new database — one check, the `CREATE`'s, which every start leaves as it is — passed,
    as it should.
  - Then each part of the change was taken out or bent, one at a time, and a case failed. The check
    added whether or not it is there: every case, `constraint "forms_access_submit_check" for
    relation "forms" already exists`. The check dropped and added again by each start: the second
    start's case and the new database's, the check's identity moved. The validation left out: four
    cases, the check left `NOT VALID` and the start on a stray value starting. Another name for the
    check in the `CREATE`: every case, two checks. The start correcting the stray value itself: the
    case on a stray value.
  - Read, not run: that every release from `0.2.0` through `0.15.0` adds the column by the same
    statement, with no check, from each tag's `db.ts`.

## Context

A form's access, `forms.access_submit`, arrived in `0.2.0`
([0044](0044-access-outside-the-document.md)). A new database has it from the `CREATE TABLE`, with
`CHECK (access_submit IN ('authenticated', 'public'))`, so that a row a migration or a fixture
writes is private unless it says otherwise and says it in a word the server knows. A database first
made by `0.1.0` already has a `forms` table, so its `CREATE TABLE IF NOT EXISTS` does nothing there,
and the column comes from the `ALTER TABLE … ADD COLUMN IF NOT EXISTS` beside it, which carries no
check. Every release through `0.15.0` ran that statement unchanged. Putting the check on the `ADD
COLUMN` would not reach those databases either: on a column that exists, PostgreSQL skips the whole
clause, check and all — run on PostgreSQL 17.11.

So on such a database a value typed by hand — `'Public'`, `'everyone'` — is kept. The server reads
anything but `public` as `authenticated`, so such a row opened no form: it fails closed. What it
broke is the database's half of the guarantee, which 0044 and the DDL's own comment state of every
database, on exactly the databases that have existed longest.

Read from each tag's `CREATE` statements: no other table an earlier release made gained a constraint
in its `CREATE` alone, except `files.state`'s check, which the first start of 0270 replaces.

## Decision

**Every start gives `forms` the check a new database has, under the name it has there, and validates
it.** A `DO` block adds `forms_access_submit_check` `NOT VALID` where no constraint has that name;
a statement of its own then validates it. The `CREATE` now writes the name out — the one PostgreSQL
gave it anyway — so that the step and the `CREATE` agree by a name the code states rather than by
PostgreSQL's convention.

**A start on a database holding a value the check refuses fails**, `23514`, naming the check, and
does not correct the value. The check, added by then, stays in force, and the next start after
somebody corrects the value validates it and starts.

**No `duplicate_object` is caught**, unlike 0270's step. That catch was written for two starts at
once, which since [0272](0272-starts-that-make-the-schema-at-once-take-turns.md) take turns; this
step runs only under that lock, so a second start finds the check and adds none.

## Consequences

**What it buys.** A database first made by `0.1.0` refuses an access it does not know, written by
any path, as a new one does, and its catalogue says the same: one check, of the same name and
definition, validated. The DDL's "private by default in the database" holds of every database a
start of this release has made or upgraded.

**What it costs.** A database holding a stray value does not start on this release until somebody
corrects the value: a deployment that ran on `0.15.0` stops at the upgrade, with PostgreSQL's
`check constraint "forms_access_submit_check" of relation "forms" is violated by some row`.
`MIGRATIONS.md` has the query that finds such a row before the upgrade. From that start on, the
check is in force unvalidated, so a write to that form's row — its next publish, which writes
`current_version_id` — is refused, from a replica of an earlier release still running too, until
the value is corrected. The first start on such a database reads every row of `forms` once, under
a lock that holds back no read or write; how long that takes was not measured. Every later start
runs the validation again, which reads no row — a check whose function raised a notice for each row
it read raised none — and takes `SHARE UPDATE EXCLUSIVE` on `forms` for that statement, a weaker lock
than the `ACCESS EXCLUSIVE` the start's `ADD COLUMN IF NOT EXISTS` already takes there. Each was
observed by hand on PostgreSQL 17.11, the locks in `pg_locks`, not by a test.

**What it does not do.** It does not say what a stray value meant, nor correct one. It does not
compare the rest of an upgraded database's catalogue with a new one's: no test does, and that no
other constraint differs is read from the tags, above. A replica of `0.15.0` or earlier does not run
it. The test runs on PostgreSQL 17 in CI; it was run once on 18.6, which the server is declared for
too, by hand.

## Alternatives considered

**Leave the check `NOT VALID`.** No start would fail. But a row an unvalidated check refuses is
refused every write to it, of any column, so a stray value would surface later as its form's next
publish failing, naming a check nobody on that deployment added, at whatever moment somebody
publishes; and the catalogue would say unvalidated where a new database's says validated. It moves
the failure from the upgrade, where somebody is watching, to a publish.

**Correct a stray value at the start**, to `authenticated`. The server already reads it so, and the
rewrite would change nothing it does. But it rewrites an operator's data unasked, and somebody who
typed `'Public'` more likely meant public than private: that is not the start's to decide.

**Add the check validated, in one statement.** Nothing left behind by a start that fails, and one
statement fewer. But the `ADD` reads every row under `ACCESS EXCLUSIVE`, holding back every request
that reads a form for as long as it takes. `forms` holds one row per form, so the difference is
probably small; it was not measured. The two steps are the way PostgreSQL's documentation gives for
adding a check to a table in use, and 0270's step adds its own `NOT VALID` for the same reason.

**Catch `duplicate_object`**, as 0270's step does. Under 0272's lock nothing reaches it, so it would
be a path no test can take; and 0272 turned down catching each statement's failure as a way of
making starts safe beside each other.
