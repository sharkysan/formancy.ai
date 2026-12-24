# 0271 — A saved draft holds the files it names, and a draft expires

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0270](0270-the-collector-takes-a-file-before-it-removes-its-bytes.md), whose take
  decides a pass against a claim on the file's row and now decides it against a save the same way,
  and whose *What it does not do* named the case this closes; and
  [0062](0062-a-draft-carries-its-own-key.md), whose key was "good until the draft is collected"
  by a draft sweeper that did not exist
- **Supersedes in part:** [0055](0055-files-are-claimed.md)'s *a file nobody claimed within a day
  is rubbish*, which counted the day from the offer whatever a saved draft said
- **Deciders:** Daniel Bacher
- **Verified by:** the cases below, each run before the change against `main`'s code at `73ea7930`
  (`0.15.0` with 0270) in the commit that adds them, `a547c85f`, and after it; the server's
  integration cases on real PostgreSQL through Testcontainers. Each guard of the fix was then taken
  out again, one at a time, and the case it names failed.
  - **`packages/server/src/drafts-hold-files.integration.test.ts`**, new. All 31 of its cases failed
    before the change.
    - *The defect, reproduced through the routes.* A file offered two days ago, named by a saved
      draft, was gone after one pass of the collector — `{ row: undefined, bytes: false }` — so the
      resumed draft could not be sent with it. A re-save without the file left it to be taken at the
      next pass, a day after its offer rather than its release. A save naming a file already taken
      answered `{ version: 1 }` and said nothing about it.
    - *The upgrade.* A database taken back to `0.15.0`'s tables, with a draft last saved a year ago
      naming a stored file offered two days ago, beside two drafts whose answers name no file a
      column can hold, started by this release through `openDatabase`: the first pass removed the
      file. With the holds made but the expiry's default `now()` rather than a lifetime from it, the
      first sweep deleted all three drafts (`expected 3 to be +0`); with the reading of the drafts
      left out, the file went again.
    - *The races*, at each level a deployment's sessions can start at, the other request's write
      held open: a save in flight as a pass runs, and its rollback; a pass's take in flight as a
      save names the file, and its rollback; a claim in flight as the sweep runs, and its rollback;
      the sweep in flight as the draft's response claims, and its rollback. Before, each failed
      at `expires_at`, which did not exist, or because the save took no lock a take could meet
      (`no update "files" waited for a lock`). With the sweep's stamp waiting rather than skipping,
      the claim in flight failed at each level, the sweep reported waiting for the open write.
    - *Two first starts at once* had a case here, for the upgrade's own advisory lock: without it
      the second failed `23505 duplicate key value violates unique constraint
      "pg_type_typname_nsp_index"`. The review of this record found the rest of the start failing
      the same way, and 0272 put the whole start behind one lock; the case is
      `concurrent-starts.integration.test.ts`'s now.
    - Added after the others, and failing with the release taken out of `insertSubmission`: a file
      the draft's response left out was still held a day after the save that took hold of it.
    - With the take reading no release stamp — `NOT EXISTS` alone — three route cases failed: a
      file let go of by a re-save, by the response, and by the expiry each went before its day.
    - Added in review, with the hold's stamp two days old, so that it cannot pass for the release's:
      a re-save releasing a file, which with the release's stamp taken out of the save went at the
      next pass. Before it, every release case held and released seconds apart, and passed without
      that stamp.
    - Added in review, and failing on the code before it: a re-save keeping a file left the file's
      row as it was, where every save wrote it again (`expected { version: '810', … } to deeply
      equal { version: '809', … }`, its `xmin`).
    - Added in the review's second round, and failing at each level on the code before it: a
      re-save keeping a file, held between its reading of the file and its commit by a second file
      another request has locked, while the draft's response lets go of the file and a pass runs.
      With the kept file read without a lock the pass took it, and the save answered `500`, its
      hold failing the foreign key on the row the pass had deleted (`expected { status: 500, … } to
      deeply equal { status: 200, body: { version: 1 } }`).
    - Added in review, for what only the memory storage had covered, each failing with one guard of
      the PostgreSQL storage taken out: two drafts naming one file (a release taking every draft's
      hold on it); a file put back within the day (no hold written); every kind of file a save
      cannot hold (a file held whatever its state; and, asked with an id in no shape a uuid takes,
      a `500`); a rebind keeping its expiry and releasing the file whose field went (an expiry
      renewed by every write); and the upgrade reading past its first page, across forms (a cursor
      comparing ids without their form, and a reading of one page only).
  - **`packages/server/src/racing-writes.integration.test.ts`**, its draft saved twice at once, now
    through `keepDraft` and asserting the later save's holds: three of three levels failed,
    `keepDraft is not a function`. The other 104 cases pass unchanged.
  - **`packages/server-core/src/draft-files.test.ts`**, new, on the memory storage, which models the
    same holds: thirteen of fourteen failed. The fourteenth, a save naming only files it holds says
    nothing about files, is the twin of the save that names one it cannot hold. A fifteenth, added in
    review, failed on the code before it: a file kept by a re-save and left out of the response went
    a day after the save that took hold of it, not a day after the last autosave.
  - **`packages/server/src/background-work.test.ts`**: three of four failed with the draft sweeper
    not started. **`draft-sweeper.test.ts`** and **`draft-settings.test.ts`**, new, failed to load;
    once the sweeper existed, its case for a failed pass failed until `drafts.sweep.failed` was an
    event the log writes, since an unlisted one is not written.

## Context

A respondent attaches a file, saves the draft, and comes back two days later. Through `0.15.0` the
collector took every file nobody had claimed a day after it was offered, whatever a saved draft
said: the resumed draft showed the file, and sending it was refused `422 unknown_file` until it was
uploaded again. 0270 made that refusal certain rather than a race it could lose, and said in *What
it does not do* that it changed nothing about which files are rubbish. The drafts page said it too:
a draft picked up a month later submits, "unless it names a file".

Nothing deleted a draft, either. 0062 gave each draft a key with no expiry of its own and said the
draft sweeper bounds it; there was no draft sweeper. A draft and its answers stayed for ever.

The two meet: a draft that holds its files for ever holds the disk for ever. A hold needs a bound,
and the bound is the draft's lifetime.

## Decision

**A saved draft holds the files its answers name.** `draft_files` has a row for each draft and
file; a save writes the draft and replaces its rows in one transaction. The files are read by
`namedFileIds`, the schema-driven walk a response's claim reads them by — one function, which both
call — so a draft holds exactly what its response would claim. It holds a file of its own form that
is `stored`, and nothing else; the save's answer names the ids it could not hold as `unknownFiles`.

**The collector never takes a held file, and its day counts from the later of the offer and the
release.** The take's condition, still one statement and `FOR UPDATE SKIP LOCKED`, adds: no row in
`draft_files` names the file, and `files.last_held_at` is null or older than the day. A save writes
`last_held_at` on every file it takes hold of anew and every file it lets go of, in one `UPDATE`,
and does not write a file it held already and still names: it locks it, `FOR KEY SHARE`, which a
take's `FOR UPDATE SKIP LOCKED` skips. Its hold keeps the file from a take only while the hold's
row is there, and the draft's response deletes that row without waiting for the save; read
without a lock, the file could be let go of by the response and taken by a pass before the save
committed, and the save answered that it held a file the collector had — and, once the pass had
deleted the row, failed on the hold's foreign key, a `500`. A take that began before the hold was
made was decided by the stamp the hold was made with. The stamp is on the file's own row because
that is what PostgreSQL tests again when a save that held the file commits while a take waits to
lock it, at `READ COMMITTED` (0267); a row in another table it reads only as the take's statement
began.

**A file is released by a re-save without it, from the save; by the draft's expiry, from the sweep;
and by the response sent with the draft's token, unstamped.** The response's release does not
restart the day: a file it left out is rubbish from its last stamp, the save that took hold of it.

**A save naming a file it cannot hold is kept**, and its answer names the file. The respondent's
answers since the last save are worth more than a refusal about a file they have to upload again
either way; the response's `422` is unchanged. The answer discloses nothing the `422` does not: a
file's id is a random UUID, and the response route already tells a sender which of the ids it sent
are files it can claim.

**A draft expires a lifetime after its last save**: thirty days unless the deployment says
otherwise — `FORMANCY_DRAFT_LIFETIME_DAYS` in the image, `draftLifetimeDays` for `createApp`, a
whole number from 1 to 36,500, refused at start otherwise. Each save writes `drafts.expires_at`;
a resume does not, and a rebind on resume keeps the expiry it found. From that moment the resume is
a `404 unknown_draft`, what a draft that never existed gets, whether or not the sweep has reached
it; a save sent with its key is kept as a draft that was never there would be. The **draft
sweeper**, which `startBackgroundWork` starts hourly beside the others, deletes expired drafts in
batches of 500, one statement a batch: the drafts, their holds, and the stamp on the files they
held, `SKIP LOCKED` on the drafts and on the files.

**An upgraded database counts its drafts' lifetime from the upgrade.** `expires_at` is added with
the default `now()` plus thirty days, which PostgreSQL evaluates once, at the `ALTER`, for every row
already there; the default stays, for a replica of the release before saving drafts during a
rolling upgrade. `draft_files` is made and filled from every draft's answers, read by the same walk
against the version each draft is bound to, in one transaction, so the table exists if and only if
it is filled; two first starts make it once because every start takes turns
([0272](0272-starts-that-make-the-schema-at-once-take-turns.md)). Its foreign keys come last,
`NOT VALID`, so the reading holds back no write.

**The races, each decided:**

| At once | Outcome |
|---|---|
| A save naming a file, and a pass | Whichever reaches the file's row first has it. A pass never waits for a save; a save waits for a take, and holds the file only if the take rolls back. A save that comes second is kept, and names the file in `unknownFiles`. |
| The draft's expiry, and its response's claim | The claim has the file. The sweep never waits for a claim's file: it releases it unstamped. A claim waits for the sweep's stamp, then claims. |
| Two saves of one draft | The later's draft and holds stand, as two saves one after another; the earlier's holds it lost are released by the later's stamp. |
| A re-save keeping a file, the draft's response letting go of it, and a pass | The save has it: it locks the file as it reads it, the response deletes the hold without waiting, and the pass skips the locked file. Once the save commits, its hold keeps the file. Added in review: read without the lock, the pass took the file and the save answered `500`. |

## Consequences

**What it buys.** A draft resumed within its lifetime is sent with its files, however long after
their upload. A file a respondent takes out of a draft and puts back within the day is still there.
A draft that is never finished goes, with its answers, its orphaned answers and its files, a bounded
time after it was last touched; a key that leaks after that reads nothing of it. A page learns a file
is gone when it saves,
while the respondent is still there to upload it again.

**What it costs.** **Drafts are deleted**: a draft nobody saves for thirty days is gone, with what
was typed into it — the hazard this adds (SAFETY-ANALYSIS B16). A save is a transaction of up to
five statements where it was one `INSERT … ON CONFLICT`, not measured. A file a draft names is kept
for as long as the draft, up to thirty days and a day where it was one, for every draft that is
abandoned rather than finished. The first start of this release reads every draft: measured
2026-12-18, on a database of 100,000 drafts each naming one stored file, 7.0–8.4 s over three runs,
during which a write to `files` from another connection was answered in 13–50 ms (an Intel
i9-10900K, 20 threads, 32 GiB, PostgreSQL 17 in Docker), with the upgrade's own lock, before 0272
put the whole start behind one; the reading's statements are the same. The table's first form made
its keys with it, and took 22.9–26.0 s, holding a lock that refuses every write to `files` for that
long — the lock read from PostgreSQL's documentation, not measured. A drafts table in the millions
is a start of minutes, once. **The port changes**, and the CHANGELOG has it as Breaking for a host
implementing `Storage`: `upsertDraft` is `keepDraft(record, files)`, which answers what it held;
`DraftRecord` has `expiresAt`; `deleteExpiredDrafts` is new; `takeAbandonedFiles` leaves held files
and counts from the release; `insertSubmission` releases the holds of the draft whose id is the
submission's. A database from before is given every draft's lifetime from the upgrade at the
default, whatever `FORMANCY_DRAFT_LIFETIME_DAYS` says; the setting applies from each draft's next
save, and `MIGRATIONS.md` has the statement that applies it at once. **A rolling upgrade leaves the
defect open** until the last `0.15.0` replica stops: its collector reads no hold, and a draft it
saves holds nothing until a replica of this release saves it again. A draft such a replica saves
again keeps the expiry it had, since its write sets the answers and not the expiry; one it saves for
the first time gets thirty days from the column's default.

**What it does not do.** The stamp on a file a save takes hold of decides a take whose statement
began before the save committed and reaches the file after it. That window can be held open — a
take over enough files older than a day lasts long enough for a save to commit inside it — and no
case here holds it: what decides it is PostgreSQL testing the file's own row again before it locks
it, as documented for `READ COMMITTED`, observed once by hand in review and not run as a case. The
release stamp beside it is held by the cases above. The sweep waits, briefly, for a response sent
from an expiring draft to commit its release of that draft's holds, since both delete the same rows;
the response waits on nothing the sweep holds by then, so the two cannot deadlock — read from the
code, not raced. A claim whose file the sweep released unstamped and that then rolls back leaves the
file's day counting from its last stamp. A save and a claim of the same two files still lock them
each in the order of its own plan, as two claims do (0270) — the files a save only keeps as well as
those it stamps, since a claim's write changes `submission_id`, which a unique index reads, and so
waits even for `FOR KEY SHARE`. A lossy rebind moves an answer whose field was removed to
`__orphaned`, which no file field reads, so its file is released and collected a day later; a
republish that brings the field back does not bring back the answer, which stays in `__orphaned`. A draft deleted by an
operator's `DELETE` takes its holds by the foreign key's cascade, unstamped. The key still has no
expiry of its own, and the lifetime bounds only what it reads: a save is accepted under it whether
or not a draft is kept, so a leaked key writes at any time — over the draft, and after it expired as
a new draft the person's page resumes as theirs (SAFETY-ANALYSIS C5). There is no route to delete a
draft. And the sweeper, like the collector, is not a distributed job: two replicas sweeping at once
skip the drafts the other holds.

## Alternatives considered

**Scan the drafts' answers in the take**: `NOT EXISTS (SELECT 1 FROM drafts WHERE data @> …)`, no
new table. It needs a second parser of answers, in SQL — one that knows the schema's file fields,
groups and repeaters cannot be written as a JSON path, and one that does not recognises a file as
"an object with an id", the reading `referencedFileIds` exists to refuse. It reads every draft on
every pass. And PostgreSQL does not test a subquery again when the row it locks has changed, so it
would decide nothing against a save committing during the take; a stamp on the file's row would
still be needed.

**A column on `files` naming the draft that holds it.** Two drafts can name one file — two tabs, or
a draft and a copy of its answers — and one re-save would release the other's hold. A count instead
is a number two saves change at once. A table is the shape the fact has.

**A longer fixed window**, a month from the offer for every file. Every abandoned upload kept a
month, and a draft resumed on day thirty-one refused as before. It moves the defect.

**No expiry.** Holds for ever, so disk for ever, for every draft nobody finishes; and 0062's key
good for ever.

**Expiry computed when it is read**, `updated_at` plus the setting, no column. Changing the setting
would change every draft's lifetime at once, deleting drafts a save had promised a month; and on
the upgrade every draft a month old would go at the first sweep, unless the code kept a special
case for drafts from before. A stored expiry is the lifetime the save promised.

**Refuse a save naming a file it cannot hold**, `422` as the response is. The answers typed since
the last save are lost for a file the respondent uploads again either way.

**Release on a response by stamping the files it left out**, as a re-save does. Their day would
start again at the send, a day more for files nobody will claim; and the claim would lock rows a
save also locks, in a second order.

**A sweep that waits**, without `SKIP LOCKED`. The sweep would sit behind every save and every claim
it met, and could be one half of a deadlock with a respondent, whose loser is a `500`.
