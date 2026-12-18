# 0270 — The collector takes a file before it removes its bytes, and a claim that finds it taken is refused

- **Status:** accepted
- **Date:** 2026-12-18
- **Supersedes in part:** [0055](0055-files-are-claimed.md), whose collector removed the bytes and
  then the rows of the files it had only read as unclaimed, and whose claim that matched fewer files
  than it named rolled its submission back by throwing. 0055's order, bytes before rows, stands,
  behind a step that comes before both
- **Extends:** [0267](0267-the-servers-connections-start-at-read-committed.md), whose
  `READ COMMITTED` is what both conditional writes below are argued from
- **Deciders:** Daniel Bacher
- **Verified by:** the cases below, each run before the change against `main`'s code at `c713eff0`
  (`0.15.0`) with only the pass moved, unchanged, into a function a test can call (`21f15b84`), and
  after it; the server's integration cases on real PostgreSQL through Testcontainers.
  - **`packages/server/src/racing-writes.integration.test.ts`**, at each level a deployment's
    sessions can start at, the other request's write held open on the file. Thirteen cases at each
    level and one that is not a level's: forty of the file's 107 failed before the change, and all
    pass after it.
    - *The defect, reproduced.* A response sent while a pass is held at its file's bytes was
      answered `201`, its submission and audit row written, and the file's row and bytes gone once
      the pass went on. A claim in flight as a pass runs, and the same rolled back: the pass waited
      for it — at its `DELETE`, after removing the bytes. Of two responses naming one file, the one
      that waited was a `500`, and the storage threw rather than answering. Five cases, failing at
      every level.
    - *A state the database did not know.* A pass's take in flight as a response claims, and the
      same rolled back; a pass that died after its take; another pass's take, not waited for; and
      two passes deleting one taken file: each failed setting a file `collecting`, on the check
      `files_state_check`.
    - *The port's answer.* The response sent again that the storage refuses on its id (0169) was
      answered `false` where the case reads `{ stored: false, reason: 'id_taken' }`, and two cases of
      the webhook workers failed at their setup, which stores a submission and reads `{ stored: true }`.
    - *Two first starts at once*, the one case outside the levels: the widening the second start
      waits for, then finds done, did not exist as a function. With it, and without the catch of
      `duplicate_object`, it failed `42710 constraint "files_state_known" … already exists`.
    - *Passed before, as a twin should*: of two responses naming one file, the one that waited is
      stored with the file when the other rolls back. The code before claimed a file it found
      still `stored`, as it does now.
    - *The take does not wait.* With `FOR UPDATE SKIP LOCKED` taken out of the take, the change's
      own first form, the claim in flight as a pass runs, its rollback, and another pass's take all
      failed at each level, the pass reported waiting for the open write: nine cases.
  - **`packages/server/src/server.integration.test.ts`**, its uploaded files: four of fourteen
    failed before. A response naming one file twice was a `500`; a database with the check every
    release through `0.15.0` made still refused `collecting` once the server had started on it,
    `23514`; `deleteFiles`
    named a claimed file deleted its row; and bytes sent for a taken file failed at setting it
    taken. With the route's own condition taken out, that last answered `409 already_uploaded`.
    Two responses naming one file at once, one `201` and one `422`, passed before: its loser lost
    at the check made before the claim, which is as timing decides, and the race cases above place
    it.
  - **`packages/server-core/src/claim-race.test.ts`** and **`uploads.test.ts`**, on the memory
    storage, the other write placed by the storage just after the check reads the file: eleven of
    43 failed before. A response whose file another response or the collector took first was
    stored, `ok: true`; the collector took nothing it returned, and did not take again a file left
    taken; `deleteFiles` deleted a claimed row; the claim of a file claimed, taken or still offered
    was stored; a file named twice was named twice by the check. Two more failed on the port's
    answer, `true` where `{ stored: true }` is read. The case of the same response sent twice — told
    it was sent, not that its file is unknown — passed before and after; with the memory storage's
    two refusals swapped, it failed.
  - **`packages/server/src/file-collector.test.ts`** and **`background-work.test.ts`**: a pass takes
    its files before it removes any bytes. Eight of fourteen failed before, every one on the port's
    method, which the fake offered under its new name.
  - That removing bytes that are not there is success, which a pass finishing another's rests on,
    is held for both stores by `file-store.test.ts` and `s3-file-store.test.ts`.

## Context

0055 had the collector read the files nobody claimed that were a day old, remove their bytes one at
a time, and then delete their rows by id; and a submission claim the files it names inside its own
transaction, matching only rows that are `stored`. Nothing held the two apart. The claim asks only
that a file be `stored`, at any age — a draft resumed the next day names files uploaded the day
before — and the collector's read takes no lock. So a submission that committed at any moment
between a pass's read and the commit of its delete was answered `201` and lost its attachment: the
bytes first, then the row, which the delete removed by its id, the one condition it had to test
again. The window was the whole pass, open on each replica every fifteen minutes, in every release
from `0.2.0` through `0.15.0`. It was found while writing 0267 and reproduced at the storage then,
and through the route for this record (*Verified by*). Nothing said so: the submission named the
file, and the file was missing only when somebody asked for it.

A condition on the delete alone, `AND state <> 'claimed'`, would not have fixed it. The bytes go
first, so it would leave a claimed row whose bytes are gone — a submission whose attachment answers
`404`.

Beside it, the claim's own shortfall was a throw. A submission naming a file another claimed first
rolled back on an exception, which the route answered `500`; 0267 listed it among the races the
level does not decide.

## Decision

**A pass takes its files before it removes anything.** One conditional `UPDATE` moves every file
that is neither claimed nor already taken and was created more than a day ago to a fourth state,
`collecting`, and returns it. Then the bytes go, one file at a time, and then the rows, by id and
only while `collecting`. A claim takes only a file that is `stored`.

**The collector yields to a respondent.** The take chooses its rows `FOR UPDATE SKIP LOCKED`: a
file another transaction is writing is left out, never waited for.

- A claim that reaches a file first keeps it. The pass does not wait to see whether it commits: if
  it does, the file is its submission's; if it rolls back, the file is still `stored`, and the next
  pass takes it.
- A take that reaches a file first is waited for by the claim, which tests its condition again
  once the take commits, finds the file `collecting`, and matches nothing.

Each is one statement whose answer is what it matched, the shape 0267 argued every decision between
two requests from. The take waiting for nothing is what keeps the two from deadlocking. A take that
waited locks rows in the order of its plan — by age, through the index on unclaimed files, once the
table is large enough to use it — and a claim of two files locks them in the order of its own; each
can hold the row the other wants next, and PostgreSQL then ends one of the two with `40P01`. Ended
there, the claim is a respondent's `500`. That is a failure the collector's read never had, since
it took no lock. Both endings were reproduced while this change was reviewed, in SQL on PostgreSQL
17 with the index plan forced; no case here forces a plan, and the cases instead show that the take
does not wait. A pass that skips a file loses nothing: a fifteen-minute wait for rubbish.

- **A pass that dies after its take is finished by the next.** `takeAbandonedFiles` returns, with
  the files it takes, every file already `collecting`, whatever its age: a pass with a shorter day
  may have taken it, so its age is no longer the question. Removing bytes that are not there is
  success in both stores. A taken file never becomes claimable again, since its bytes may be partly
  gone.
- **A claim that matches fewer files than it names is an answer, not a fault.** `insertSubmission`
  returns what it did: stored; not stored because the id is taken (0169), decided first; or not
  stored because these files are no longer `stored`. The use-case refuses the last as it refuses a
  file its own check finds unclaimable, `422` with `unknown_file:<ids>` — what a retry is told — and
  the transaction rolls back, so nothing of the response is written. The two responses naming one
  file are this case. A file named twice in one response is one file, claimed once: comparing the
  count with the names took the second naming for a file another response had claimed.
- **The state is the database's.** The check on `files.state` admits `collecting`. A database from
  before it has its check replaced on start, once, `NOT VALID`: every row there satisfies the
  narrower check it replaces, so the replacement reads none under the lock it takes.

## Consequences

**What it buys.** A submission answered `201` has its files, whatever a pass is doing, and one
refused names the file it could not claim, as its retry would. A pass interrupted anywhere leaves
nothing claimable that may have lost bytes, and nothing the next pass will not find. A pass never
waits for a respondent, so it is never half of a deadlock with one. Two responses naming one file
are a `422`, not a `500`. Bytes sent for a file a pass has taken are refused `404`, `unknown_file`,
as they are once its row is gone, rather than `409 already_uploaded`, which told a client its bytes
were kept.

**What it costs.** A write for every file a pass takes, where the pass read. A response naming a
file a pass has taken is refused where it used to be accepted and then lose the file, and the
respondent uploads it again. For a host implementing `Storage` itself the port changes, and the
CHANGELOG has it as Breaking: `abandonedFiles` is `takeAbandonedFiles` and writes, `deleteFiles`
deletes only taken files, `insertSubmission` returns an `InsertOutcome` rather than a boolean,
and `FileRecord.state` has a fourth value. A caller that read `insertSubmission`'s boolean as
`if (!stored)` still compiles and is never told it was refused, since an object is never false. The
release's first start takes a lock on `files` to replace its check, which holds back uploads and
claims while it lasts; `NOT VALID` means it reads no row, so the table's size does not lengthen it —
not measured. The check stays `NOT VALID` on a database that had the old one, which PostgreSQL still
enforces on every row written; only the rows already there were never read against it. Two replicas
making their first start at once both start: the one that waited for the other's lock finds the
check it was about to add, and takes that for the work done. **A rolling upgrade keeps the window
open** until the last `0.15.0` replica stops, since its collector still reads and deletes by id;
`MIGRATIONS.md` says how to close it at once.

> **Corrected on 2026-12-18 by [0272](0272-starts-that-make-the-schema-at-once-take-turns.md).** Two
> replicas making their first start at once did not both start: this step was safe beside itself,
> and the start's other statements were not, so one of the two failed at another — on a database
> already made, at the trigger every start drops and makes again. From 0272 a start takes one lock
> for the whole schema, every other start waits for it, and both start.

**What it does not do.** It changes nothing about which files are rubbish: a file is taken a day
after it was offered, whether or not a saved draft names it, as before. An upload still receiving
bytes for a file offered more than a day ago is taken like any other; its settle is then refused
`409`, as it was when the pass deleted the row, and bytes it writes after the pass removed them
have no row — read from the code, not run. And the collector is still not a distributed job: two
passes at once take different files, since each skips the other's, but a pass that starts after
another's take has committed takes those files again, and both remove them, which is doing it once.
Two claims of the same two files still lock them each in the order of its own plan; that is not
this record's, and is not raced here.

> **Closed on 2026-12-18 by [0271](0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)**,
> after `0.15.0`, for the first sentence of the paragraph above: a saved draft holds the files it
> names, the take leaves a held file and counts a file's day from the later of its offer and its
> last stamp — when a draft last took hold of it or let go of it — and a draft expires so that what
> it holds does not stay for ever. The take is still one statement, `SKIP LOCKED`, and meets a save
> on the file's row as it meets a claim. The rest of the paragraph stands.

## Alternatives considered

**A condition on the delete alone**, `AND state <> 'claimed'`. Not a fix: the bytes go before the
delete, so a claim committed during the pass keeps its row and loses its bytes.

**Delete first, conditionally, and then remove the bytes** — `DELETE … WHERE … AND state = 'stored'
RETURNING storage_key`. One statement, no fourth state and no schema change, and the claim's race
decided the same way. Rejected because it turns 0055's order round: a pass that dies, or a store
that refuses, after the delete leaves bytes with no row, which nothing will ever look for — the
failure 0055 chose its order to avoid, because it is the one nobody finds out about. The take keeps
every row until its bytes are gone, at the price of a state.

**Hold the rows for the whole pass**, `SELECT … FOR UPDATE` in a transaction around the removals. A
transaction open across the object store's removals — a request each, given up only after 30
seconds of silence — with every claim of a file in the batch waiting as long; and a claim that
waited would still need to see that the file had gone.

**Lock in one order in both statements**, by id: the take's subquery `ORDER BY id FOR UPDATE`, the
claim's likewise. It removes the deadlock between a take and a claim as surely, and keeps the take
waiting, so a pass would sit behind every claim it met. It also binds every future statement that
locks files to the same order, a rule nothing enforces. Skipping asks nothing of the claim, and
the collector is the side that can afford to wait fifteen minutes.

**A longer day.** Fewer files a resumed draft names would be old enough, and the window would be as
open for those that are.

**Throw a typed error for the shortfall**, which the use-case catches. The port answers every other
decision between two requests by value — `publishVersion`, `leaseFile`, `spendChallenge`, and
`insertSubmission`'s own taken id — and a class a host's storage must import to throw is a second
channel for one answer; 0267 rejected an error code as a port's answer for the same reason. The
PostgreSQL storage does throw inside its transaction, since a throw is how drizzle rolls one back,
and turns it into the answer at the transaction's edge.
