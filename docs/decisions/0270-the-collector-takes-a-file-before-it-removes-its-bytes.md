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
- **Verified by:**
  - **`packages/server/src/racing-writes.integration.test.ts`**, on real PostgreSQL through
    Testcontainers, at each level a deployment's sessions can start at, the other request's write
    held open on the file and the write under test reported blocked by it before the other ends. A
    claim in flight as a pass starts keeps its file, the file's bytes and its submission, and the
    pass collects the file once the claim rolls back instead. A pass's mark in flight as a response
    claims the file has the response refused `422`, `unknown_file`, with no submission and no audit
    row written, and stored once the mark rolls back instead. Of two responses naming one file, the
    one that waited is refused the same rather than `500`, and stored once the other rolls back;
    the storage writes no submission, delivery or audit row for it, and names the file. A response
    sent while a pass is held at the file's bytes is refused. Files a pass took and did not finish
    cannot be claimed, and the next pass finishes them, one whose bytes were already gone and one
    younger than its day among them. Two passes taking one file both take it, and two deleting it
    delete it once. Ten cases at each level. On `0.15.0`'s server code — run at `7f0bf179`, whose
    server sources the release did not change — with the pass moved into a function of its own
    unchanged, all thirty failed: the response sent while the pass
    was held at the bytes was answered `201` and stored with its audit row, and its file's row and
    bytes were gone once the pass went on; the response that waited for another's claim was a `500`,
    and the storage threw; the pass met a claim in flight only at its `DELETE`, after removing the
    bytes, so the case's wait for the mark ran out, and with the wait taken to any statement the
    claimed file's row and bytes were gone; and every case holding a file taken failed on the
    database's check, which knew no such state. With the fix, taking out the take's condition for
    files already taken failed the case of the pass that died.
  - **`packages/server/src/server.integration.test.ts`**: two responses naming one file sent at once
    are one `201` and one `422`, `unknown_file`, whichever way the second lost; a response naming
    one file twice is stored, the file claimed once; a database whose check is the one every
    release through `0.15.0` made gains the state on start, twice over, and still refuses any other;
    and `deleteFiles` named a claimed file leaves its row. Before, the second was a `500` and the
    third failed `23514` on the state; the first passed, its loser having lost at the check made
    before the claim, which is as timing decides. The fourth was written with the fix, and failed
    with `deleteFiles`' condition on the state taken out.
  - **`packages/server-core/src/claim-race.test.ts`** and **`uploads.test.ts`**, on the memory
    storage, the other write placed by the storage just after the check reads the file: a response
    whose file another response or the collector takes first is refused `unknown_file`, with
    nothing of it stored; the collector takes the files it returns, takes again one taken before
    whatever its age, and takes no other; `deleteFiles` deletes only a taken file; and the claim of
    a file claimed, taken or still offered writes nothing and names it. Before, ten of the new cases
    failed: the memory storage claimed the file again under the second response, `ok: true`, and
    the collector took nothing. The case of the same response sent twice — told it was sent, not
    that its file is unknown — passed before and after; with the memory storage's two refusals
    swapped, it failed.
  - **`packages/server/src/file-collector.test.ts`**: a pass takes its files before it removes any
    bytes. Before, it failed on the port's method, which did not exist.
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
only while `collecting`. A claim takes only a file that is `stored`, so whichever reaches the row
second waits for the other and tests its condition again against what the other committed:

- a claim that reaches it first is waited for by the mark, which finds the file `claimed` and leaves
  it, its bytes and its submission;
- a mark that reaches it first is waited for by the claim, which finds the file `collecting` and
  matches nothing.

Each is one statement whose answer is what it matched, the shape 0267 argued every decision between
two requests from.

- **A pass that dies after its mark is finished by the next.** `markAbandonedFiles` returns, with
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
nothing claimable that may have lost bytes, and nothing the next pass will not find. Two responses
naming one file are a `422`, not a `500`.

**What it costs.** A write for every file a pass takes, where the pass read. A response naming a
file a pass has taken is refused where it used to be accepted and then lose the file, and the
respondent uploads it again. For a host implementing `Storage` itself the port changes, and the
CHANGELOG has it as Breaking: `abandonedFiles` is `markAbandonedFiles` and writes, `deleteFiles`
deletes only taken files, `insertSubmission` returns an `InsertedSubmission` rather than a boolean,
and `FileRecord.state` has a fourth value. A caller that read `insertSubmission`'s boolean as
`if (!stored)` still compiles and is never told it was refused, since an object is never false. The
release's first start takes a lock on `files` to replace its check, which holds back uploads and
claims while it lasts; `NOT VALID` means it reads no row, so the table's size does not lengthen it —
not measured. Two replicas making their first start on one database at once can have one refused as
the other replaces the check, read from the statements and not run; it starts on its next try.

**What it does not do.** It changes nothing about which files are rubbish: a file is taken a day
after it was offered, whether or not a saved draft names it, as before. An upload still receiving
bytes for a file offered more than a day ago is taken like any other; its settle is then refused
`409`, as it was when the pass deleted the row, and bytes it writes after the pass removed them
have no row — read from the code, not run. And the collector is still not a distributed job: two
replicas take the same files and both remove them, which is doing it once.

## Alternatives considered

**A condition on the delete alone**, `AND state <> 'claimed'`. Not a fix: the bytes go before the
delete, so a claim committed during the pass keeps its row and loses its bytes.

**Delete first, conditionally, and then remove the bytes** — `DELETE … WHERE … AND state = 'stored'
RETURNING storage_key`. One statement, no fourth state and no schema change, and the claim's race
decided the same way. Rejected because it turns 0055's order round: a pass that dies, or a store
that refuses, after the delete leaves bytes with no row, which nothing will ever look for — the
failure 0055 chose its order to avoid, because it is the one nobody finds out about. The mark keeps
every row until its bytes are gone, at the price of a state.

**Hold the rows for the whole pass**, `SELECT … FOR UPDATE` in a transaction around the removals. A
transaction open across the object store's removals — a request each, given up only after 30
seconds of silence — with every claim of a file in the batch waiting as long; and a claim that
waited would still need to see that the file had gone.

**A longer day.** Fewer files a resumed draft names would be old enough, and the window would be as
open for those that are.

**Throw a typed error for the shortfall**, which the use-case catches. The port answers every other
decision between two requests by value — `publishVersion`, `leaseFile`, `spendChallenge`, and
`insertSubmission`'s own taken id — and a class a host's storage must import to throw is a second
channel for one answer; 0267 rejected an error code as a port's answer for the same reason. The
PostgreSQL storage does throw inside its transaction, since a throw is how drizzle rolls one back,
and turns it into the answer at the transaction's edge.
