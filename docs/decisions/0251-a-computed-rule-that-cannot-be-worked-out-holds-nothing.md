# 0251 — A computed rule that cannot be worked out holds nothing

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0054](0054-expressions-that-never-work.md)'s *the previous value stands
  until the inputs make sense*; [0181](0181-a-computed-value-is-the-engines.md)'s *what the rule
  last wrote still stands while it cannot be evaluated*, and its rejection of emptying the field;
  [0189](0189-every-answer-has-the-shape-its-type-says.md)'s computed result of another shape left
  unwritten over what the field held; and the first-pass residual
  [0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md) accepted, which this closes
- **Verified by:**
  - **`packages/core/src/computed-targets.test.ts`**, *a computed rule that cannot be worked out
    holds nothing, as the replay does*: a group typed into and then hidden; a body no browser sends,
    with an answer in a branch its rules hide, stored by the server with nothing worked out from it;
    a host writing a whole group with a computed member in it; a result of the wrong shape after a
    good one; a row member emptied, which empties its own row's total and no other; a receipt
    required while the fee is above nothing, which the browser refused and the replay accepted; and
    a chain, `fee = qty * 10.0` and `total = fee + 5.0`, emptied link by link in the one pass that
    emptying `qty` starts. Beside them *once an input it reads is emptied,
    and the total has emptied with it*, which replaced *the value the rule wrote last stays* and
    still sets `999` on the emptied total, and *and holds no row once its expression cannot be
    evaluated, after it could*, for a repeater a rule computes whole. Each failed against the
    engine before. Against one that removes without reading the value back into what the pass reads,
    the receipt and the chain fail; against one that removes at the top level and keeps in a row,
    the row member.
  - **`packages/core/src/suggest.test.ts`**, *in a branch the first pass hides*, the residual
    0249 pinned with `{ "fee": 60 }` in the browser and `{}` on the replay, now inverted to `{}` on
    both; and **`packages/core/src/default.test.ts`**, *in a branch the first pass hides leaves no
    value computed from it*, the same with a `default`. Both failed against the engine before. As
    controls, *a suggestion that stops evaluating keeps the last value it wrote* in the first file,
    and 0250's *leaves the other at its last conversion*, passed before as after, and fail against an
    engine that removes a suggestion's value too.
  - **`packages/core/src/replay.test.ts`**: `null` among the answers a walk gives a number, which
    alone made the payment page, the rows of a list in a group and the two numbers suggested from
    each other fail against the engine before, each within its first walks, and a new form, *a group hidden as the form opens, its default and suggestion read by rules that
    err once it is cleared*, which failed against it on a walk of one step that changes nothing.
    Against this engine every form agreed at 300 runs and twice at 4,000, measured 2026-12-12. The
    new form fails against an engine that removes without reading back, and *rows of a list in a
    group* against one that keeps in a row.
  - **A guard of [0248](0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md) this
    would have left passing for the wrong reason.** *A rule reads every shown list with its first
    rows as the form opens*, in `packages/core/src/repeater.test.ts`, failed against lists topped up
    after the first pass, or one at a time, because a computed rule erring over the row the top-up
    writes kept what it had computed over no rows. Against this engine it holds nothing, and the
    case passed against both. A suggestion reading the same list, which still keeps what it wrote,
    is added to its form and expected to write nothing, and the case fails against both again.
  - The **`calculated-value` conformance fixture** empties its quantity and expects the total
    drawn empty, then answers it again; under the React driver against the engine before it failed
    with *step 6 (expectValue) failed: values differ*. *What logic.md says a computed field holds
    while an input it reads is empty* in `apps/docs/src/list-totals.test.ts` runs the plain rule and
    the rule the page offers for counting an empty input as nothing, and fails against the engine
    before and against a page whose offered rule does not guard.

## Context

A computed rule that could not be evaluated wrote nothing, and its field kept what the rule wrote
last. [0054](0054-expressions-that-never-work.md) decided it for `qty * unitPrice` while
`unitPrice` is still empty, where writing a garbage number would be worse than writing nothing.
[0181](0181-a-computed-value-is-the-engines.md) kept it when it made a computed value the engine's,
and named the price: the server's replay drops every computed value it is handed and works each out
again, so where it cannot it stores nothing, while the browser showed the last one computed. It
rejected emptying the field because that "blanks a total on every keystroke that leaves an input
briefly empty", and accepted the disagreement. [0189](0189-every-answer-has-the-shape-its-type-says.md)
sent a result of the wrong shape the same way. Every release through `0.14.0` does this, read from
`0.1.0`'s and `0.14.0`'s engines.

The price was named as a screen that disagreed with the stored record. It was larger, because a
computed field is read by the rules. A `required`, a `validate` or a `skip` reading a value kept in
the browser judged by a value the replay never had, so the two disagreed about the verdict too
(SAFETY-ANALYSIS A2), and the random walks in `replay.test.ts` were kept from emptying a number so
as not to find it. Given `null`, they failed against `main` on 2026-12-12 on each form that reads
a number into a computed rule. On the payment page, a quantity of 0 and then emptied: the browser
walked past the page by a total kept at 0 and accepted, while the replay, which works out no total,
showed the page and refused the response for want of a card number on a page the browser had not
shown.

And an emptied input was one road of several to the same disagreement:

- **A value a new form starts with, in a branch its first pass hides.** A `default`, or a
  suggestion ([0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)), is written
  before the pass's `visible` rules run, so its computed rules read it; the hiding clears it and the
  pass runs again ([0247](0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)), and a rule
  reading into the cleared group, `g.code == 'X123' ? 60.0 : 0.0` with `g` read as `{}`, cannot be
  evaluated and kept the 60 it computed from a value the browser never sends. 0249 pinned it as
  A3's residual: keeping the value out of the pass that hides it would need the pass to know its
  hidings before it writes, which it does not.
- **A group somebody typed into and then hid**, by the same rerun.
- **A result of the wrong shape after a good one**, which 0189 leaves unwritten over the good one.
- **A host writing a whole group or row** with `setValue`, whose computed member stood until its
  rule could be evaluated.
- **On the server**, a body no browser sends with an answer in a branch its own rules hide: the
  replay's first pass worked a fee out from it, then stripped it, and stored the fee beside nothing
  it could have come from.

## Decision

**A `computed` rule whose result is not written — because it cannot be evaluated, or because its
result is not an answer its field holds — removes its target's value**, at the top level and in
each row. What the pass reads is read back after a removal as after a write, so a rule later in the
same pass reads the field empty, as the replay does.

**Suggestions are unchanged.** A suggestion that cannot be worked out keeps the last value it
wrote, which is sent as the person's answer and stored as sent, so the browser and the replay agree
on it already ([0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md), SAFETY-ANALYSIS
A10, B13).

## Consequences

**What it buys.** A computed value is a function of the other answers, in the browser as on the
replay, by construction rather than by road: whatever state the browser reached, a rule that
cannot be worked out holds what the replay holds from the same answers, which is nothing. Every
road above closes at once, the first pass's among them, and a rule reading such a field reads one
value on both sides. The walks now empty numbers. What this does not reach is the order the rules
run in: inside a group, a row's whole read of rows a rule computes can still be a pass behind in the
browser, which SAFETY-ANALYSIS A5 keeps as debt.

**What it costs.**

- **A total empties while an input it reads is empty**, and fills again as soon as the input is
  answered — the flicker 0181 rejected this for. It is smaller than that record feared. Both
  renderers write a number box's answer as `null` when the browser reports no number in it, and
  measured in Chromium on 2026-12-12, typing `12.5`, `-3` and `1e2`, it reports none only while the
  box is empty, holds a lone minus sign or an exponent not yet finished, and a number at every digit,
  the decimal point included; other browsers were not run. So a total is empty while an input it
  reads is, and not while digits are typed, which is what the `calculated-value` fixture's *never
  briefly wrong* had promised. An author who wants an empty input counted as nothing says so in the
  rule, `(qty == null ? 0.0 : qty) * 10.0`, which `concepts/logic.md` shows.
- **The value a host reads loses the key** rather than holding `null`, as a hiding removes an
  answer. A host or a hook reading `value()` sees no total rather than a stale one; one that read
  a stale one as current now reads nothing.
- **A repeater a rule computes whole loses its rows** while its rule cannot be evaluated, where it
  kept the rows the rule last wrote.
- **The server stores less for a body no browser sends** with an answer in a branch its rules hide:
  no value worked out from the answer it strips. What a browser sends is stored as before, since the
  replay already stored nothing where it could not work a value out. Responses stored before keep
  what they were stored with, and are never migrated.
- **A computed field cannot show its last good figure while an input is being corrected.** Nothing
  offers that now; a form that relied on it shows an empty total there.
- **Core grows by 0.011 kB**, to 18.690 kB brotli, measured 2026-12-12, inside the 19 kB §9.3
  gives it, which leaves 0.310 kB. `engine.ts` does not grow: the write and the removal share the
  read-back, which now runs after every computed or suggest rule at the top level, whether it wrote
  or not.

**What it forecloses.** A computed value that outlives what it was worked out from, by design or
by road.

## Alternatives considered

**Keep the last value, and accept the disagreement**, as 0054 and 0181 did. The disagreement was
about the verdict as well as the screen, by more roads than the one accepted, and the replay
cannot keep a value it never had.

**A pre-pass that hides branches before a new form's defaults and suggestions are read**, so the
first pass never reads what its hiding then clears. A hiding that depends on a computed value cannot
be known before the computed rules run, so the first-pass road narrows but stays open; and every
other road — an emptied number, a group hidden after typing, a wrong shape after a good one, a
host's write — stays open beside it.

**Open a new form as its own replay**: settle it, then build it again from its own `value()` as the
server would. It agrees at the moment the form opens and at no moment after; every road an answer
takes stays open.

**Write `null` where the rule cannot be worked out**, instead of removing the value. The replay
holds the field absent, not `null`, so the browser would store `{ "total": null }` where the server
stores `{}`, and a rule asking `has()` of a computed field in a group would answer differently on
the two sides.

**Remove a suggestion's value too.** A suggestion is sent as an answer and stored as sent, so the
browser and the replay already agree on it; emptying it would take away a value the person saw and
may have meant to keep, and empty one field of a pair whenever its partner is emptied, which 0250
pins as it is.
