# 0249 — A field can suggest a value until somebody answers it, and spec 7 opens for it

- **Status:** accepted; its refusal of two suggestions reading each other, and its field released
  for good, superseded in part by [0250](0250-two-suggestions-that-read-each-other-are-a-pair.md); its
  first-pass residual, a computed rule keeping what it computed from a value a new form starts with
  in a branch that pass hides, superseded in part by
  [0251](0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md),
  which closes it
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **History:** on 2026-12-12 [0250](0250-two-suggestions-that-read-each-other-are-a-pair.md) allowed
  two suggestions reading each other, alone in their loop, which this record refused with every
  cycle through a suggestion. A write to one of such a pair takes the other back, the one exception
  to *any write releases the field for good*. The case *two suggestions reading each other* is now
  the pair's, and *a cycle through a suggestion is refused* is *every other loop through a
  suggestion is refused*. Later the same day
  [0251](0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md) made a computed rule that
  cannot be evaluated remove its field's value, which closes the first-pass residual below: the case
  pinning it, *a suggestion in a branch the first pass hides is read by a computed rule before the
  hiding clears it*, now expects `{}` in the browser as on the replay, under *in a branch the first
  pass hides*. A suggestion that stops evaluating still keeps its last value.
- **Verified by:** `packages/core/src/suggest.test.ts`. Against an engine that does not release a
  field when it is written, *a person writing the field releases it for good* fails in every case —
  a value of their own, the one suggested, `null` and `''`, the group around it written whole and the
  whole form written at once — the group also against one releasing only a write aimed at the field
  itself, and the whole form against one matching the root's empty path to no field. The residuals
  are pinned as they are, under *residuals, pinned as they are*: the first pass's read of a
  suggestion it then hides fails against an engine whose replay suggests too, and the kept value of
  a suggestion that stops evaluating against one that clears the field instead. Against
  one that owns the fields of a value handed over, *a value handed over is filled by no suggestion*
  fails, client and server, with an answer and without, and an empty value; so do the walks in
  `packages/core/src/replay.test.ts`, on their form *a field suggested from another, typed over,
  hidden and shown again, and read by the rules*, and the three cases under *a suggestion is stored
  only as the response sent it* in `packages/server-core/src/submitting.test.ts`. *Is filled again, as a
  default is* fails without the field becoming the rule's again when it is shown, and *but not while
  a value handed over first settles* when it does so while the value settles. *In a branch a hiding
  clears* fails against an engine that writes a suggestion there as it writes a computed value, and
  the walks found that one. *Before a computed rule reading it, and after one it reads, in one pass*
  fails with the suggestions run before every computed rule or after them, and *a cycle through a
  suggestion is refused* with them run outside that order. `packages/spec/src/suggest-errors.test.ts`
  fails with any one refusal removed, and `packages/spec/src/version-ledger.test.ts` with the kind
  given no version. `packages/builder-core/src/logic.test.ts`, *where a suggestion is offered*,
  fails while the kind is offered everywhere or nowhere, and a case in each builder's `logic-panel`
  test while it is offered nowhere.
  The `suggested-value` conformance fixture, which draws a text box, a number box, a select and a
  date, fails on a React text control that writes its value back on its own, as it mounts or after
  each write, on a React number box, select and date doing it after each write, and on an Angular
  text control doing it after each write. `apps/docs/src/claims.test.ts` fails while
  `MIGRATIONS.md` calls version 7 frozen or any older one open, and
  `apps/playground/src/starter.test.ts` while the demo holds no suggestion a person can type over.
  The footer is held by *and the newest frozen spec version* in `apps/site/src/chrome.test.tsx`,
  which failed before the version was derived, and by *the spec version on the landing page* in
  `apps/docs/src/counts.test.ts`, which fails when the derivation names a version below or above
  the newest frozen.

## Context

A field could be given a value two ways. A `default` fills a new form, a new row and a field shown
again, once, and is the author's fixed answer
([0197](0197-a-default-is-where-something-fresh-starts.md)). A `computed` rule writes the field
from what it reads, for good, and the field is the engine's: read-only, its value never taken from
anybody ([0181](0181-a-computed-value-is-the-engines.md)). 0181 named what that cost: "a 'computed
default' somebody could change" — a date of a visit that starts as today, a name on a badge that
starts as the name given — was ruled out, and no other construct offered it.

What such a field needs is a value worked out from the form that the person can then make their
own. Neither construct can be stretched to it. A default is a literal, so it cannot read today's
date or another answer. A computed rule cannot leave the field to the person without becoming a
second construct inside the first: whether it writes would depend on something no computed rule
has, and every guarantee 0181 makes would hold only sometimes.

And the server has to agree. The replay of a submission starts from what the browser sent
([0030](0030-never-trust-client-state.md)); it cannot know which of those answers the person typed
and which they kept.

## Decision

**A new rule kind, `suggest`**, opening spec version 7. Its CEL result is written into its target
while the engine owns the target, through the writer a computed rule uses, so a result that errors
or that is not an answer the field holds is not written
([0189](0189-every-answer-has-the-shape-its-type-says.md)).

- **Ownership is fresh only.** In a form opened with nothing handed in, every suggested field is the
  rule's; in a value handed over — a draft, a prefill, the server's replay — none is, so what was
  handed is kept, and a suggested value the person kept reaches the server, and is stored, as an
  answer. That is also why the replay agrees with the browser: neither side suggests into what the
  browser sent.
- **Any write releases the field for good**: `setValue` on it, or on a group written whole around
  it, or on the whole form, even with the suggested value and even with nothing. A field shown
  again after its hiding cleared it is the rule's again, under the guard the default refill uses, so not while a value
  handed over first settles, where what [0248](0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)
  gives back must win.
- **A suggestion takes part in the computed order** ([0240](0240-a-computed-rule-depends-on-the-fields-it-reads.md)):
  a total computed from a suggested value is computed after it in the same pass, and every cycle
  through a suggestion is refused. A form with no suggestion keeps 0240's order unchanged.
- **The validator refuses one** on a field in a repeater's rows, where ownership would have to be
  kept row by row; on a group or a repeater, which hold other fields' answers; on a static field,
  which has none; beside a `default`, which fills the same new form; beside a `computed` rule on the
  field or one writing a field around it, which would write over the answer; and in a document
  declaring a version below 7.
- **The builders offer it only where the validator would take it**, asked of the document with the
  rule added, in `@formancy/builder-core`, so both builders offer it in the same places.
- **The landing page's footer says which spec version is the newest frozen**, read from
  `MIGRATIONS.md` when the site is built, and pairs no spec version with the packages' version. It
  named the version the code writes, which is now open and in no release: "Spec version 7 ·
  packages 0.14.0" would say a release speaks it. Nor is the newest frozen version always the
  packages': spec 5 froze on 2026-10-27 and 0.8.0, the first release to write it, came the next
  day.

**Not as it was first designed, in one respect.** The design had a suggestion behave as a
computed write in [0247](0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)'s reruns and
end-of-pass strip: written into a branch a hiding cleared, read by the pass, then stripped. Built
that way, the walks in `replay.test.ts` found a one-step disagreement: with the field hidden, a
suggestion from `source` decided a fee in the browser, while the replay, which owns nothing, read
the field empty and computed none. **Once a hiding has cleared a field, nothing is suggested into
it**; once the branch is shown, the field is filled and the pass runs again. In the pass in which
the hiding happens, the form's first pass among them, the suggestion is still written before that
pass's `visible` rules run, as a default is filled, and read before it is cleared. 0247's rerun
then reads the field cleared, which repairs what read it unless the reader cannot be evaluated over
the emptied field: that one keeps what it computed. It is SAFETY-ANALYSIS A3's residual, which a
default in the same branch reaches on `main` without this record; keeping a suggestion out of the
pass that hides it would need the pass to know its hidings before it writes, which it does not.

## Consequences

**What it buys.** A value worked out from the form — today's date, an answer copied from another
question — that the person can change, and that stays theirs once they do, with the server storing
exactly what was sent. 0181's cost sentence is answered without weakening 0181: a computed field is
still the engine's alone.

**What it costs.**

- **A suggested value is an answer nobody gave until somebody keeps it, and is stored as theirs.** A
  submission does not record that a value was suggested, and a client can send anything for the
  field, as for any answer (SAFETY-ANALYSIS A3, A10).
- **A suggestion that stops being evaluated keeps the last value it wrote**, which is submitted as
  the person's answer: an estimate worked out from a quantity a hiding then clears stays at what it
  was, and the server stores it without the quantity (SAFETY-ANALYSIS A10). Clearing the field
  instead would take away what the person saw and may have meant to keep.
- **A value a new form starts with, in a branch its first pass hides, is read before it is
  cleared**, as a default is: a computed rule that cannot be evaluated over the emptied branch keeps
  what it computed from it, and the browser stores what the replay does not (SAFETY-ANALYSIS A3).
- **A draft or a prefill is never filled**, even where it holds nothing for the field: a person who
  resumes a draft saved before they reached the question finds it empty. Filling an empty field in
  a value handed over would make the replay store a value the response never held.
- **A field shown again is filled again**, for somebody who answered it before it was hidden too,
  since the hiding cleared that answer.
- **A control that writes its value back on its own releases every suggestion it draws.** The
  `suggested-value` fixture holds the shipped renderers' text box, number box, select and date to
  not doing so; their other controls were read, not driven, and a host's own control is not held
  at all.
- **Spec 7 opens**, so a document a builder on this code writes is refused by every released reader
  until a release speaks it, as at every version before
  ([0051](0051-spec-2-adds-types.md)).
- **Core grows by 0.264 kB**, to 18.354 kB brotli, measured 2026-12-12, inside the 18.5 kB §9.3
  gives it; 0.146 kB is left. `engine.ts` does not grow: what a host hands the engine and gets back
  moved to `engine-contract.ts`, and the ownership to `suggestions.ts`.

**What it forecloses.** A suggestion in a repeater's rows, until ownership is kept row by row; and a
suggestion written where a hiding cleared the field, which the replay could not agree with.

## Alternatives considered

**A computed rule with a flag that lets the person type over it.** One kind meaning two things: the
read-only control, the dropped value handed in and the server's recomputation of 0181 would each
hold only for some computed rules, and a reader of the document would have to find the flag to know
which.

**An expression as a `default`.** A default is filled once and is a literal the validator checks as
an answer before the form opens (0197); one that reads other answers would have to be recomputed as
they change, which is a rule, kept in a property.

**Own the fields of a value handed over that hold nothing.** A resumed draft would be filled where
the person had not yet answered, but the server's replay would then suggest into what the browser
sent, and store a value the response never held.

**Behave as a computed write in a cleared branch**, as first designed: above, the browser and the
replay disagree.
