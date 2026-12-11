# 0247 — A pass runs again over an answer a hiding cleared, at most once more for each place a rule runs

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/core/src/replay.test.ts` — *a rule reading an answer a hiding clears
  in the same pass*, four cases that reach each state answer by answer in the browser, replay
  exactly what `value()` hands over in server mode and ask for the same verdict and readings, each
  of which fails against the engine before this; and the eighth form the random walks take,
  *answers a hiding clears and a default refills*, with a fee shown only while it is more than
  nothing, which fails within its first few walks against that engine and against one that writes
  nothing into a hidden branch. `packages/core/src/engine-logic.test.ts` — *an answer a hiding
  clears, read by the rules reading it*: a chain four hidings long settles in the answer that started
  it, which fails with a bound of two passes again; a chain a link a row down five rows settles, which
  fails with the bound counting a row rule once; the replay of a value no browser sent takes as many
  passes for forty rows as for five, which fails when the server counts the rows; a rule reading what
  its own hiding clears, against a default that refills it, stops, which fails out of stack without a
  bound; a value handed over is filled with no default its settling shows again, which fails when it
  is; two questions each shown while the other is unanswered settle; and an answer a host sets into a
  field a hiding cleared, and one a row carries into a place its rule hides, are cleared in that
  answer with what they decided undone, each failing when a pass that began with one does not run
  again. And *a computed field in a
  branch a rule hides and clears*: not stored by the server, not carried by the value a later answer
  leaves, shown once its own rule finds it holds something, and, with `clearOnHide: false`, computed
  on as the replay computes it — each failing when its part of the decision is taken out.

## Context

The rules of a pass read the answers as the pass began. A `visible` rule that hides a field
clears its answer ([0013](0013-hidden-field-semantics.md)), but in the store, not in what the pass
reads — so the order the rules run in did not matter — and every rule reading the answer decided
as though it were still there. A pass already ran again when it filled a default as a field was
shown, or topped a list up to its minimum rows; not when it cleared an answer. So nothing read the
clear until the next answer.

The random walks of hazard A2 found it on 2026-11-27, against `main`; read from `0.1.0`'s engine,
the pass has had that shape since the first release. In the browser whatever the cleared answer
decided stayed decided, while the server's replay, built once from what the browser sends, started
without it ([0006](0006-one-engine-build.md)). Both ways round: the browser refused what the server
accepted and showed a computed fee the server did not store; or it accepted and sent what the
server refused, and where the cleared answer had hidden a required field, the error was on a field
the browser did not show, which left the person nothing to answer. A form that opens with a default
on a field hidden from the start read the default before the first pass cleared it.

Four versions were built before this one, and each was measured wrong by review on 2026-12-11.
The first ran the pass again over a clear, bounded by the number of rules. Its pass run again
computed a value into the branch the pass before had hidden and cleared, so the server stored it
(hazard A4) — the browser had always done so at the next answer, and sent it; a row rule runs once
for each row, so a chain down the rows of a list, a link a row, outran a bound that counted it once;
and the replay, a field hidden and shown again within its first settling, filled the field's
default, an answer nobody sent (hazard A10). The second wrote nothing into a hidden branch: a fee
shown only while it is more than nothing, hidden while it was nought, was never computed again and
never shown, while the replay computed it, showed it and asked for the card it made required. The
third counted the rows on the server too, where they are the client's to choose: a chain down
400 rows a client sent took 20.5 s to settle, against 0.3 s now, measured 2026-12-11. The fourth
removed what a hidden branch held at the end of the pass, after its rules had read it, and ran
nothing again over that: an answer a host set into a hidden field, or that a row carried as it was
moved into a place whose field was hidden, decided what the browser showed and was gone from what
it sent, so the replay decided otherwise — where `main` agreed, the browser and its one-pass replay
both reading it.

## Decision

**A pass that changed the answers runs again**: one that cleared an answer as it hid a field, as
one that filled a default or topped a list up did; and one that began with an answer in a field a
hiding cleared — set there by a host, or carried by a row moved into a place whose field is hidden —
which it reads and then removes. A field hidden with nothing in it changes nothing a rule reads and
runs nothing again.

**At most once more for each place a rule runs.** In the browser a rule at the top counts once and
a row rule once for each row, counted again before each pass, since a list topped up gains rows. A
chain of rules, each reading what the one before it changed, settles one link a pass, so that many
settle every form whose rules do not reach, through each other, what they change themselves. A form
whose rules do would otherwise never return — a field shown only while it does not hold its own
default is hidden, cleared, shown empty and refilled, for ever — so it stops where its last pass
left it. **On the server each rule counts once**, rows or none: what a browser sends has settled
already, so its replay needs no pass for each row — the walks find it agreeing within that bound —
and the rows of a value no browser sent are not allowed to buy it passes.

**A branch a `visible` rule hides, and whose hiding clears it, keeps nothing a pass finds or puts
there**: the rules of the pass read what it computes into it, and what a host or a moved row put
there, and the pass removes it before it ends. A hidden branch carries no data, and a rule reading
a computed field still reads what it computes, hidden or not, as it always did. One whose hiding
keeps its answer, `clearOnHide: false`, keeps what is computed or set into it.

**A value handed over is filled with no field's default while it first settles**, a field its
settling shows again included ([0197](0197-a-default-is-where-something-fresh-starts.md)): a draft,
a prefill and the server's replay start as handed in. After that first settling, a draft or a
prefill is a form somebody is filling, and a field shown again opens with its default as in a new
one.

## Consequences

**What it buys.** The browser decides what the server's replay decides on the road the walks
found, and the walks find no other disagreement through eight forms. A branch a rule hides and
clears holds no computed value in the browser, in what it sends, in a draft, or in what the server
stores. No form is refused at publish that was not before, so there is no breaking line.

**What it costs.**

- **A pass can run once more for each place a rule runs, on every answer, in the browser.** A chain
  costs a pass a link, each over every row. The bound is what a form whose rules loop costs on every
  answer, and it grows with the rows — on the person's own device.
- **A value no browser sent is judged after a pass for each rule, not settled.** Where its form has
  a chain down the rows, a row a full settling would hide can still show, and keep, the answer it was
  sent — as on `main`, whose replay ran one pass. Pinned as it is.
- **A form whose rules reach what they change themselves stops in a state its rules do not agree
  with**, and the server's replay, which starts from what the browser sends rather than from where
  the browser stood, can stop in another: measured, two fields each shown only while the other is
  empty, both with a default and one required, are accepted by the browser with both hidden and
  refused by the replay with an error on the required one, which it shows. So it was before. Such a
  form is not refused, because the refusal would also refuse forms that settle (below). A residual
  of hazard A2, pinned as it is, and a row in arc42 §11.
- **The core bundle grows by 0.151 kB**, to 17.902 of its 18 kB, measured 2026-12-11.
- **From the upgrade, a field shown by an answer that a hiding clears is hidden with it**, a value
  computed from it is computed without it, and a `required` it switched is switched back, in the
  same answer rather than the next; a computed field a rule hides and clears is in no value the
  browser sends; and an answer a host's `setValue` puts into a field a rule hides and clears is
  removed in that answer, as one handed in when the form opens always was. On the server the replay of a submission the browser of an earlier release sent
  can decide otherwise than that browser did, which is the disagreement this ends; a response stored
  before keeps what it was stored with.

**What it forecloses.** Reading a cleared answer within the pass that cleared it, which would make
the outcome depend on the order the rules run in; and a computed value kept in a branch whose
hiding clears it.

## Alternatives considered

**Clear the answer in what the pass reads as well as in the store.** The rules after the hiding
would read it cleared and the ones before it would not, so the outcome would depend on the order
the rules run in, which nothing in a document states: computed rules are ordered by what they read
([0240](0240-a-computed-rule-depends-on-the-fields-it-reads.md)), and `visible`, `required` and
`disabled` rules by nothing.

**Refuse at publish a hiding that reads, directly or through other rules, what a hiding clears**,
as a loop among computed rules is refused. It would refuse forms that settle — two questions, each
shown while the other is unanswered, reach each other that way — and every published version like
them: a breaking change.

**Run the pass again until nothing changes, with no bound.** A form validation accepts would never
return from building its engine; measured, it ran out of stack.

**Bound by the number of rules everywhere**, the first version: a row rule's chain down the rows
outran it in the browser. **Count the rows on the server too**, the third: a client chooses them.

**Write nothing into a branch a rule hides and clears**, the second version: a computed field whose
own `visible` rule reads it could never be shown again, above. **Remove what such a branch holds
without running again**, the fourth: what the pass had decided by it stayed decided.

**Stop when a state repeats.** Exact where the bound is a count, at the price of keeping every
state a settling passed through, in a bundle with 0.098 kB of its budget left, for forms that loop
either way.

**Warn at publish about a hiding that reads, through other rules, what it clears.** It would name
the loop to its author rather than leave it to the bound. Not built here: it is a check of its own,
and it would not change what the engine does with a version already published.
