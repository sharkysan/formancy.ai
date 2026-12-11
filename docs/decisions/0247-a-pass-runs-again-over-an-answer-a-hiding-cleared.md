# 0247 — A pass runs again over an answer a hiding cleared, at most once more for each place a rule runs

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/core/src/replay.test.ts` — *a rule reading an answer a hiding clears
  in the same pass*, four cases that reach each state answer by answer in the browser, replay
  exactly what `value()` hands over in server mode and ask for the same verdict and readings, each
  of which fails against the engine before this; and the eighth form the random walks take,
  *answers a hiding clears and a default refills*, which fails against that engine within its
  first few walks. `packages/core/src/engine-logic.test.ts` — *an answer a hiding clears, read by
  the rules reading it*: a chain four hidings long settles in the answer that started it, which
  fails with a bound of two passes again; a chain a link a row down five rows settles, which fails
  with the bound counting a row rule once; a rule reading what its own hiding clears, against a
  default that refills it, stops, which fails out of stack without a bound; a value handed over is
  filled with no default its settling shows again, which fails when it is; and two questions each
  shown while the other is unanswered settle. And *a computed field in a branch a rule hides and
  clears*: not stored by the server, not written by a later answer in the browser, computed in the
  answer that shows it again, and, with `clearOnHide: false`, computed on as the replay computes
  it — each failing when its part of the decision is taken out.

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

A first version ran the pass again over a clear, bounded by the number of rules, and its review
measured three things wrong with it. The pass run again computed a value into the branch the pass
before had hidden and cleared, so the server stored it (hazard A4) — the browser had always done so
at the next answer, and sent it. A row rule runs once for each row, so a chain down the rows of a
list, a link a row, outran a bound that counted it once, where before a default refilled down the
rows had run without one. And the server's replay, a field hidden and shown again within its first
settling, filled the field's default — an answer nobody sent (hazard A10).

## Decision

**A pass that changed the answers runs again**: one that cleared an answer as it hid a field, as
one that filled a default or topped a list up did, and one that showed a field, for what is computed
in it. A field hidden with nothing in it changes nothing a rule reads and runs nothing again.

**At most once more for each place a rule runs**: a rule at the top once, a row rule once for each
row, counted again before each pass, since a list topped up gains rows. A chain of rules, each
reading what the one before it changed, settles one link a pass, so that many settle every form
whose rules do not reach, through each other, what they change themselves. A form whose rules do
would otherwise never return — a field shown only while it does not hold its own default is hidden,
cleared, shown empty and refilled, for ever — so it stops where its last pass left it.

**A computed rule writes nothing into a branch a `visible` rule hides and whose hiding clears it**,
until it is shown again. One whose hiding keeps its answer, `clearOnHide: false`, is computed on, as
the replay computes it before it hides it.

**A value handed over is filled with no default while it first settles**, a field its settling
shows again included ([0197](0197-a-default-is-where-something-fresh-starts.md)): a draft, a prefill
and the server's replay start exactly as handed in. After that first settling, a draft or a prefill
is a form somebody is filling, and a field shown again opens with its default as in a new one.

## Consequences

**What it buys.** The browser decides what the server's replay decides on the road the walks
found, and the walks find no other disagreement through eight forms. A branch a rule hides holds no
computed value in the browser, in what it sends, or in what the server stores. No form is refused at
publish that was not before, so there is no breaking line.

**What it costs.**

- **A pass can run once more for each place a rule runs, on every answer.** A chain costs a pass a
  link, and a field shown costs one more pass for what is computed in it. The bound is what a form
  whose rules loop costs on every answer, and it grows with the rows.
- **A form whose rules reach what they change themselves stops in a state its rules do not agree
  with**, and the server's replay, which starts from what the browser sends rather than from where
  the browser stood, can stop in another: measured, two fields each shown only while the other is
  empty, both with a default and one required, are accepted by the browser with both hidden and
  refused by the replay with an error on the required one, which it shows. So it was before. Such a
  form is not refused, because the refusal would also refuse forms that settle (below). A residual
  of hazard A2, pinned as it is, and a row in arc42 §11.
- **A computed field a rule hides is empty while it is hidden**, and a rule reading it reads it
  empty, in the browser as on the server. Before, the browser read the value it went on computing.
- **The core bundle grows by 0.134 kB**, to 17.885 of its 18 kB, measured 2026-12-11.
- **From the upgrade, a field shown by an answer that a hiding clears is hidden with it**, a value
  computed from it is computed without it, and a `required` it switched is switched back, in the
  same answer rather than the next. On the server the replay of a submission the browser of an
  earlier release sent can decide otherwise than that browser did, which is the disagreement this
  ends; a response stored before keeps what it was stored with.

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

**Bound by the number of rules**, the first version. A row rule's chain down the rows outran it.

**Stop when a state repeats.** Exact where the bound is a count, at the price of keeping every
state a settling passed through, in a bundle with 0.115 kB of its budget left, for forms that loop
either way.

**Strip a hidden branch's computed values from what is stored, and let the browser go on writing
them.** The value the browser sends and a draft would still carry them, and a rule reading one would
read in the browser what the replay, hiding the branch before the pass after, does not.

**Warn at publish about a hiding that reads, through other rules, what it clears.** It would name
the loop to its author rather than leave it to the bound. Not built here: it is a check of its own,
and it would not change what the engine does with a version already published.
