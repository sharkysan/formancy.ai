# 0250 — Two suggestions that read each other are a pair, the one loop a form may have

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Extends:** [0240](0240-a-computed-rule-depends-on-the-fields-it-reads.md), whose cycle gate
  this opens for one shape and no other, and
  [0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md), whose field written once is
  released for good except where it is one of a pair
- **Verified by:**
  - **`packages/core/src/computed-order.test.ts`.** *Two suggestions reading each other, alone in
    their loop* — accepted, the earlier in the model run first however the document lists the rules,
    in a group or across two, and two pairs sharing no field both pairs — fails against an order that
    drops the later field's edge instead of the earlier's, and *in a group, or across two* against one
    that takes "earlier" from the document's order. *Every other loop through a suggestion is
    refused* holds a ring of three, a suggestion and a computed rule reading each other, a pair with
    a longer loop through the edge it would drop, a field a computed rule writes beside a suggestion,
    and two pairs sharing a field: the longer loop and the two pairs fail against an order that drops
    the edge before asking the whole graph whether the pair is alone; the two pairs alone against one
    that excuses, in that question, a field paired with the pair's earlier one; and the computed rule
    beside a suggestion, and the suggestion and computed rule reading each other, against one that
    counts a field a suggestion when any rule on it is. *A form with no pair is ordered and refused
    alike whichever of its rules are suggestions*, a property over random rules on top-level fields
    and a group's fields, loops among them, fails against one that pairs two suggestions of which only
    one reads the other. That property compares this code with itself; that a form with no pair is
    ordered as before is held by the cases of 0240 in the file, whose expectations did not change,
    and was measured once against `main` on 2026-12-12: of 30,000 random forms over top-level fields,
    groups, rows and rows in a group, the 29,125 in which no pair was found were ordered and refused
    exactly as `main` did, and `main` refused every one that held a pair.
  - **`packages/core/src/suggest.test.ts`**, under *two suggestions reading each other fill each
    other, whichever is typed (0250)*, *a field of a pair shown again after its hiding cleared it* and
    *one of a pair emptied*:
    - against an engine that owns both of a pair, *in a new form only the later is the rule's*, *is
      filled from the other, which is let go*, *and when both are shown again at once, in a group*
      and *but shown by two rules in one pass* fail;
    - against one that takes nothing back on typing, *every time*, the new form, *and typing one
      there fills the other*, *in groups, as at the top level*, *typing a field with the value it
      already holds takes the other back*, *a computed rule reading one of the two reads what the pair
      wrote* and *is filled from the other, which is let go*;
    - against one that takes a field back when it is shown without letting its partner go, the
      cases of a field shown again; against one keeping the earlier of two taken at once, the new
      form and the pair shown again at once in a group;
    - against one that, for a write holding both, takes back the partner of each, *a write holding
      both answers both, and takes neither back*;
    - against one whose replay owns the later of a pair, *in a value handed over, in server mode,
      neither is the rule's*;
    - against one handed the top-level names alone, as the order was before pairs, the groups, *a
      write holding both*, the pair shown again at once in a group and *a pair in a repeater's rows*,
      which opens and writes neither, where the engine before refused it as a loop;
    - against one that empties a suggested field whose rule cannot be evaluated, *leaves the other at
      its last conversion, which is sent as an answer, pinned as it is*; and against one that writes
      no `null` a rule returns, *but a pair whose rules suggest nothing for nothing, `dyn(null)`,
      empties the other*.

    *A pair with a longer loop through it* holds the engine to asking the whole graph. Two changes
    to `suggestions.ts` pass every test and change nothing a person can do: taking back, for a write
    holding both, the partner of a field the write did not reach — there is none — and taking a
    partner back without letting go of its own partner, which is the field just written, already let
    go, since two pairs share no field.
  - **`packages/core/src/replay.test.ts`**, the form *two numbers suggested from each other, neither
    the inverse of the other, one in a group hidden and shown again, read by a fee and a requirement*,
    walked from a draft as well as from a new form. Against an engine whose replay owns the later
    field of a pair it fails, measured 2026-12-12, with a one-step walk from a draft and a two-step
    walk from a new form, each as fast-check shrank it; against this engine the walks agreed at 300
    runs and once at 4,000 the same day. It replaced a litres-and-cubic-metres form,
    which could not fail: one of the two was always worked out from the other, so a replay working
    either out again stored the same figure.
  - The **`suggested-pair` conformance fixture**, under React, Angular and Material, fails against
    the engine before this change with `Dependency cycle: litres -> glasses -> litres`; *demonstrates
    a pair* in `apps/playground/src/starter.test.ts` failed before the demo held one, and *a pair it
    demonstrates empties one field when the other is emptied* before its rules suggested nothing for
    nothing; *two suggestions reading each other are a pair, handed back rather than refused as a
    loop* in `packages/builder-core/src/authoring.test.ts` fails against the engine before; and *the
    pair logic.md shows* in `apps/docs/src/logic-dependencies.test.ts` builds the pairs the page
    shows, types them both ways and empties each field, and fails against the engine before and
    against a guard on the page that writes `0.0` for nothing. `packages/spec/src/suggest-errors.test.ts`
    and `packages/builder-core/src/logic.test.ts` hold, as controls that passed before as after, that
    neither the validator nor the builders refuse a suggestion reading one that reads it back.

## Context

[0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md) put suggestions in the
computed order and refused every loop through one, two suggestions reading each other among them:
each would be written from the other on every pass, and a pair whose rules can start from nothing
counts up with every keystroke anywhere in the form. That refused the commonest reason to want two
suggestions that read each other — two fields that are one quantity in two units, litres and cubic
metres, francs and euros, where a person types whichever figure they have and expects the other
worked out. Refused, that is host code, which the server's replay does not run (SAFETY-ANALYSIS A2).

Three things make the loop safe where a loop of computed rules is not. A suggestion writes only
while its field is the rule's, so the engine can let one of the two write at a time. Typing a field
is a moment the engine sees, so it can decide which of the two the person meant. And since
[0240](0240-a-computed-rule-depends-on-the-fields-it-reads.md) a node of the graph is a field rather
than its top-level name, so two fields of one group are two nodes, and the loop between them is
seen for what it is.

## Decision

**Two suggestions, each reading the other's field, with nothing else in a loop with them, are a
pair: the one loop a form may have.**

- **Found in `computed-order.ts`, from the graph of fields**: two suggestion nodes, each waiting for
  the other, that nothing else both waits for and is waited for by. A field a computed rule writes
  is no suggestion, even with a suggestion beside it, which validation refuses.
- **The earlier field's edge to the later one is dropped**, earlier in the model's order, before the
  graph is built and the order taken (`buildGraph`, `inPlace`), so the later waits for the earlier
  and the pair is written in the model's order. `computedOrder` returns the order and the pairs, each
  as its earlier field and its later.
- **Whether a pair is alone is asked of the whole graph before any edge is dropped.** Dropped first,
  the edge takes a longer loop through it with it — `a -> b -> c -> a` runs through `a -> b` — and of
  two pairs sharing a field each excuses the other. So a ring of three suggestions, a suggestion and a
  computed rule that reads it back, a pair with a longer loop through it and two pairs sharing a field
  are refused with `GraphCycleError`, as before. A form with no pair is ordered and refused exactly as
  it was.
- **In groups as at the top level.** A pair's fields are never in a repeater's rows, where 0249
  refuses a suggestion; an engine handed one there anyway writes neither, and so opens the pair
  rather than refuse two rules that never write.
- **At most one of a pair is the rule's at a time**, so the two cannot write each other round. In a
  new form, where both start unanswered, only the later is, written from the earlier. A field shown
  again after its hiding cleared it is taken back as 0249 says, and lets its partner go; two shown
  again at once, in one group, are as in a new form.
- **A person writing one of a pair takes the other back**, so whichever is typed fills the other,
  every time, in a draft or a prefill too, where nothing is the rule's until somebody types. The write
  is any 0249 releases on — at the field, around it or at the root — and the partner is taken back
  unless the same write holds it, which answers both. Typing a field with the value it already holds
  takes its partner back as well.
- **The server's replay never writes a field, so it owns neither of a pair** and stores both as the
  browser sent them, one worked out from the other there.

## Consequences

**What it buys.** One quantity in two units, filled whichever the person types, written in the
format: the replay stores what the browser showed without host code, and a builder or a model can
write one. Of 0249's cases only *two suggestions reading each other* changes, from refused to the
pair.

**What it costs.**

- **Typing the second field writes over the first**, even where the person typed the first
  themselves: litres answered, then cubic metres typed, and the litres are the rule's again and
  worked out from the cubic metres. That is intended — the field typed last is the figure the person
  means — and it is the one exception to 0249's field released for good (SAFETY-ANALYSIS B13).
- **A pair handed in with both values keeps both, agreeing or not.** A draft, a prefill or a body
  an integrator posts owns neither, so two figures that disagree are stored as they were sent. That
  they agree is a `validate` rule for the author to write; nothing writes it for them.
- **A pair that can start from nothing fills only its later field in a new form**, from the earlier,
  empty. Litres and cubic metres compute nothing from empty, so nothing shows.
- **Shown by two rules in one pass, the field shown last is the rule's**, not the later of the two:
  each field taken back lets its partner go. Both were cleared, so the one written is written from
  nothing, and a conversion shows nothing either way. Pinned as it is.
- **Typing a field with the value it already holds fills its partner at the next change**, not at
  once: the store hears no change, so no pass runs. Pinned as it is.
- **Emptying one field of a pair leaves the other at its last conversion**, and that is sent as an
  answer: two litres worked out to eight glasses, the litres emptied, and
  `{ "litres": null, "glasses": 8 }` is submitted. A rule over an empty field cannot be evaluated,
  and writes nothing (0189), as for any suggestion that stops evaluating (SAFETY-ANALYSIS A10). An
  author who wants the other emptied writes each rule to suggest nothing for nothing,
  `litres == null ? dyn(null) : litres * 4.0` — a plain `null` branch is refused by the type check —
  which `concepts/logic.md` shows and the playground's pair uses; in a new form that writes `null`
  into the later field. Pinned as it is.
- **A refused form is named by the first loop the walk meets**, which for a pair with a longer loop
  through it is the pair's own, `a -> b -> a`: a loop the author can break, though not the one that
  made the pair not alone.
- **Core grows by 0.312 kB, to 18.666 kB brotli, measured 2026-12-12, which was past the 18.5 kB
  §9.3 gave it**, and *hold every budget they have* in `apps/docs/src/bundles.test.ts` failed on it.
  Taken out alone, measured 2026-12-12 against 18.679 kB, finding the pairs is 0.181 kB and keeping
  one of each owned 0.100 kB. Compressed together, the two do not add up to what the pair costs. The owner chose to raise the budget to 19 kB rather than shrink code that has
  nothing to do with pairs to make room, so 0.334 kB is left; the figure is chosen, rounded up
  rather than set at what the pair measured, as 0208 says a raise is.
  `engine.ts` does not grow.

**What it forecloses.** A loop of three or more suggestions, where typing one field has no single
field to give back; two pairs sharing a field, for the same reason; and a pair in a repeater's rows,
until 0249's ownership is kept row by row.

## Alternatives considered

**Keep refusing every loop through a suggestion**, as 0249 did. Litres and cubic metres stay host
code, which the replay does not run.

**Own both of a pair.** Each is written from the other on every pass, and a pair that can start
from nothing counts up with each keystroke anywhere in the form, measured by *in a new form only the
later is the rule's*.

**Drop the edge first, then ask the graph.** Cheaper, and wrong: the longer loop through the dropped
edge is gone by the time anything asks, and a computed field inside a loop of suggestions opens.

**Order a pair as the document lists its rules.** The same form would run two ways by how its rules
happen to be listed; the model's order is the one a person meets.

**Release a field of a pair for good on a write, as 0249 releases any field.** The second field
typed fills the first once and never again.

**Take back the partner of a write holding both.** The whole form, or a group holding both, written
at once is both answers; taken back, one is written over at the next pass.

**Refuse a pair in a repeater's rows as a loop.** A suggestion there never writes, so the refusal
would be of two rules that do nothing, and an engine handed the document unvalidated would treat it
otherwise than one suggestion there.
