# 0274 — An upgraded database checks a form's access as a new one does, and a start that cannot add the check is refused

- **Status:** accepted
- **Date:** 2026-12-20
- **Extends:** [0044](0044-access-outside-the-document.md), whose *Verified by* names the check on
  `forms.access_submit` as part of the guarantee, and which a database first made by `0.1.0` never
  had
- **Deciders:** Daniel Bacher
- **Verified by:** on real PostgreSQL through Testcontainers, 17.11 in CI and once, by hand, 18.6.
  - **`packages/server/src/form-access-check.integration.test.ts`.** Each case takes `forms` to the
    shape a release left it in, by that release's own statements, and starts this one on it.
    - *Upgraded through `0.15.0`* and *still in `0.1.0`'s shape*: after a start, an `INSERT` and an
      `UPDATE` of an access the server does not know are refused `23514`, every value is kept, and
      the check is a new database's, validated. On the code before the change both failed, the
      `INSERT` of `'Public'` accepted (`promise resolved "[]" instead of rejecting`).
    - *A second start* leaves the check as it is, the same in the catalogue.
    - *A start on one holding an access it does not know*, with a form open to the public among
      them, is refused with `UnknownFormAccessError` naming the two stray forms by path and not the
      open one, in `paths` and in the message, which gives the section's address; PostgreSQL's
      refusal is its cause. It leaves no check and the rows as they were, and a publish's write to
      that row still goes through. *A start after the values are corrected* — one by the write
      `PUT /f/:path/access` makes, one by hand — makes the check and keeps the form's allowlist.
    - *Made by `0.2.0` through `0.15.0`*, by their own `CREATE` with the check inline and unnamed:
      a start adds none and leaves it as it is. *Made new by this release*: one check, the
      `CREATE`'s, which every start leaves.
  - **`packages/server/src/form-access-upgrade.test.ts`**, with no database. Over a connection that
    fails the step as it is told: a failure that is not this check's refusal — a connection lost, a
    lock not had in time, another check — is passed on as it came, and nothing more is read; where
    reading the forms after the refusal fails as well, the start is still refused with
    `UnknownFormAccessError`, PostgreSQL's refusal its cause, `paths` `undefined`, the failure kept
    as `unread` and named in the message by its code alone, not by its words, which name the
    database's address. Of the error itself: its message names each form and the section's address;
    past `PATHS_NAMED` forms it names that many and counts the rest, with `paths` holding all; with
    none left it prints no empty list. The address's anchor stands once in `MIGRATIONS.md`, directly
    above this section's heading, no other element's `id` and no heading's own anchor has its name,
    and the address is in the repository `@formancy/server`'s `package.json` names.
  - **`packages/server/src/access-route.test.ts`**, through `createApp` with the memory storage: on a
    form with an origin allowlist, `PUT /f/:path/access` sent the list again keeps it, and in force —
    a response from the site on it is taken, one from another refused; sent none, it clears it, and
    a response from any site is taken. That is this release's route. `MIGRATIONS.md` sends an
    operator to the route of the release they upgrade from, where it is the same in every release
    from `0.2.0` through `0.15.0` — read from each tag's `setFormAccess`, which writes
    `allowedOrigins ?? null`, and its route, which passes the list only when sent — not run against
    them.
  - Each part of the change was then bent, one at a time, and a case failed. The check added
    whether or not it is there: six cases, `constraint "forms_access_submit_check" for relation
    "forms" already exists`. Dropped and added again by each start: the second start's, the new
    database's and `0.2.0`–`0.15.0`'s, the check's identity moved. Added `NOT VALID` and validated
    by a second statement: the refused start's case, the check left behind. The refusal not
    caught, or caught whatever it was: the cases naming the forms, or the ones passing another
    failure on. The start correcting the value itself: the cases of a refused start. The check's name
    changed in the `CREATE` and the step together: `0.2.0`–`0.15.0`'s case alone, two checks. The
    read after the refusal taking every form, its `WHERE` gone: the refused start's case alone, the
    open form among those named. The message replaced by one naming nothing: four cases of the unit
    file and the refused start's. A failure reading the forms thrown as it came, the list not cut
    short, no message for an empty list, another anchor in the address, the anchor set above another
    section or twice, the read failure's words in the message, the failure not kept as `unread`, an
    `id` of the anchor's name elsewhere in the file, a heading whose own anchor is that name: one
    case each. The heading renamed as a release renames it: every case still passes, as it should. In the route, the allowlist kept when left out: the case that clears it;
    the list sent dropped: all three.
  - Read, not run: that every release from `0.2.0` through `0.15.0` adds the column by the same
    statement, with no check, and makes `forms` new by the same `CREATE`, from each tag's `db.ts`.

## Context

A form's access, `forms.access_submit`, arrived in `0.2.0`
([0044](0044-access-outside-the-document.md)). A new database has it from the `CREATE TABLE`, with
`CHECK (access_submit IN ('authenticated', 'public'))`, so that a row a migration or a fixture
writes is private unless it says otherwise and says it in a word the server knows. A database first
made by `0.1.0` already has a `forms` table, so its `CREATE TABLE IF NOT EXISTS` does nothing there,
and the column comes from the `ALTER TABLE … ADD COLUMN IF NOT EXISTS` beside it, which carries no
check. Every release from `0.2.0` through `0.15.0` ran that statement unchanged. Putting the check
on the `ADD COLUMN` would not reach those databases either: on a column that exists, PostgreSQL
skips the whole clause, check and all — run on PostgreSQL 17.11.

So on such a database a value typed by hand — `'Public'`, `'everyone'` — is kept. The server reads
anything but `public` as `authenticated`, so such a row opened no form: it fails closed. What it
broke is the database's half of the guarantee, which 0044 and the DDL's own comment state of every
database, on exactly the databases that have existed longest.

Read from each tag's `CREATE` statements: no other table an earlier release made gained a constraint
in its `CREATE` alone, except `files.state`'s check, which the first start of 0270 replaces.

## Decision

**Every start gives `forms` the check a new database has, under the name it has there, in one
statement that adds it and validates it.** A `DO` block adds `forms_access_submit_check` where no
constraint has that name; the `ADD` reads every row before it commits. The `CREATE` now writes the
name out — the one PostgreSQL gives the inline check anyway, which a database made by `0.2.0`
through `0.15.0` has — so that the step and the `CREATE` agree by a name the code states.

**A start on a database holding a value the check refuses is refused, and leaves the database as it
found it.** PostgreSQL refuses the `ADD` whole, so no check is left behind. The start reads which
forms hold such a value and throws `UnknownFormAccessError`, with PostgreSQL's refusal as its `cause`
and every such form's path in `paths`. Its message names them — the first few, and how many more,
where there are many, so that thousands of rows do not make a message thousands of paths long — and
gives the address of the section of `MIGRATIONS.md` to read next: neither the package nor the image
ships that file, so the address is the repository's, by an anchor the file sets above the section,
since the heading's own changes when a release writes its version over `(Unreleased)`. Read after the
refusal, the forms may be none by then, corrected in between, and the message then names none and
says to start again; where reading them fails, `paths` is `undefined`, `unread` holds what failed, the
message names it by its code alone, since a driver's words name the database's address, as the log
never writes them ([0168](0168-the-log-is-built-from-a-list-of-fields.md)), and the refusal stays the
cause. `@formancy/server` exports the error for a host that calls `bootstrapSchema` itself to catch;
only the start makes one, and its constructor is not part of the API. The start does not correct the
value. Only that refusal is named so; any other failure of the statement is passed on as it came.

**No `duplicate_object` is caught**, unlike 0270's step. That catch was written for two starts at
once, which since [0272](0272-starts-that-make-the-schema-at-once-take-turns.md) take turns; this
step runs only under that lock, so a second start finds the check and adds none.

## Consequences

**What it buys.** A database first made by `0.1.0` refuses an access it does not know, written by
any path, as a new one does, and its catalogue says the same: one check, of the same name and
definition, validated. The DDL's "private by default in the database" holds of every database a
start of this release has made or upgraded. A refused start costs nothing to go back from: the
database is in the shape the release before left it.

**What it costs.** A database holding a stray value does not start on this release until somebody
corrects the value. **With one replica, the upgrade does not come up**, and the deployment serves
nothing until the value is corrected or the release before is started again; with replicas of the
release before still running, they go on serving. `MIGRATIONS.md` has the query that finds such a
value before the upgrade, and two ways to correct one. The first start on such a database — once,
since a later start finds the check — holds an `ACCESS EXCLUSIVE` lock on `forms` while the `ADD`
reads every row, holding back every read and every write of the table — every request that opens,
submits to or publishes a form: measured on 2026-12-20, PostgreSQL
17.11 under Docker Desktop on Windows, at 14–24 ms over eight runs for 100,000 forms, as the time
of the statement, which holds the lock throughout. A later start's step reads the catalogue and
takes no lock on `forms`, observed in `pg_locks`.

**What it does not do.** It does not say what a stray value meant, nor correct one. It does not
compare the rest of an upgraded database's catalogue with a new one's: no test does, and that no
other constraint differs is read from the tags, above. A replica of `0.15.0` or earlier does not run
it. It does not correct what the audit log records when the access route clears an allowlist, which
the remedy through that route meets: the entry says `unchanged`, in every release from `0.2.0` and
on `main` as it is, a known anomaly the SOUP declaration lists.

> **Corrected on 2026-12-21.** "On `main` as it is" held when this was written, and no longer: the
> entry was fixed after `0.15.0`, so `unchanged` is written by `0.2.0` through `0.15.0` only. Since
> then the entry names the access a change left and the access it found, and commits with the
> change, held by `packages/server/src/access-route.test.ts` and, on PostgreSQL,
> `packages/server/src/server.integration.test.ts`
> ([0279](0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)). An entry
> already written keeps what it says; `MIGRATIONS.md` says how to read one.

## Alternatives considered

**Add the check `NOT VALID`, then validate it by a statement of its own** — the shape this change
had first, and the one PostgreSQL's documentation gives for a table in use. The `ADD` would read no
row under its lock, and the validation would read them under one that holds back no read or write.
But a refused validation leaves the check behind, unvalidated and in force, and an unvalidated check
refuses every later write whose row keeps a value it refuses — a publish of that form, which writes
`current_version_id`. That outlives the refused start, on whichever release runs next: an operator
who goes back to the release before finds that form's publish failing with a check that release
never made. For `forms`, a table of one row per form, the lock it saves was measured above at tens
of milliseconds; the state it leaves was not worth that.

**Validate, and when the validation fails, start anyway with the check left `NOT VALID` and the
forms' paths written to the log.** No upgrade would stop. But it leaves the same half-applied
check, whose refusals then surface as that form's publishes failing. And the log is not always
there to say it: the image writes one, at `info` unless told otherwise
([0168](0168-the-log-is-built-from-a-list-of-fields.md)), but `bootstrapSchema` is given none, so a
host that calls it is told nothing, nor is a deployment with `FORMANCY_LOG_LEVEL=off`. A refused
start cannot be missed.

**Leave the check `NOT VALID` for good.** No start would fail, and nothing would be read. But a
stray row would refuse every later write keeping its value — the same failing publish, at whatever
moment somebody publishes — and the catalogue would say unvalidated where a new database's says
validated.

**Correct a stray value at the start**, to `authenticated`. The server already reads it so, and the
rewrite would change nothing it does. But it rewrites an operator's data unasked, and somebody who
typed `'Public'` more likely meant public than private: that is not the start's to decide.

**Refuse with PostgreSQL's error alone.** It names the check and the table, not the row, so the
operator's next step would be the query `MIGRATIONS.md` gives; the start runs that query itself.

**Add the check again when the forms, read after the refusal, are none any longer.** A second try
would then likely succeed and save a restart. But it is a loop on a race, run once in a great while,
and starting again — which an orchestrator does anyway, and the message asks for otherwise — does the
same with nothing new to test.

**Point at the section by the anchor its heading makes.** No change to `MIGRATIONS.md`. But that
anchor carries `(Unreleased)`, which the release writes over with its version, so the address in
every image built before would open the file at its top, hundreds of lines above the section.

**Catch `duplicate_object`**, as 0270's step does. Under 0272's lock nothing reaches it, so it would
be a path no test can take; and 0272 turned down catching each statement's failure as a way of
making starts safe beside each other.
