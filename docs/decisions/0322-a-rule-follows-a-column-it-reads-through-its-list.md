# 0322 — A rule follows a column it reads through its list

- **Status:** accepted
- **Date:** 2026-12-27
- **Extends:** [0093](0093-a-rule-follows-the-path-it-reads.md), which follows a path that stands in the rule;
  [0319](0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md), which left this out by name; [0097](0097-a-publish-may-warn.md), whose warning did not see it
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/expressions/src/reads-through.property.test.ts`: expressions put together by chance out of what the language can do with a list, each worked out before a rename and after it over
  the same rows, and the two say the same. `reads-through.test.ts` beside it: each way by itself, what is refused, and what is left alone. *'a rule that reads a column through its list'* and *'unwrapField
  and a rule about the group itself'* in `packages/builder-core/src/rules-follow-paths.test.ts`: a rename, a move and an unwrapping, and that a refusal changes nothing. *'a column that is read through its
  list'* in `packages/core/src/unknown-paths.test.ts`, and `apps/docs/src/unknown-path-table.test.ts`, which publishes each row of the two tables that say what a publish tells.

## Context

A rule reads the column of a list through the list: `items.exists(i, i.qty > 0.0)`, `items[0].qty`. In the first, `i` is a name the rule gave to a row, so the path `items[].qty` stands nowhere
in it. 0093 looks for what stands there. So a rename of the column, a move of it and an unwrapping of its group left such a rule as it was, and the builder said nothing. A rule that was to show a question only
sometimes showed it always, and one that was to check an answer refused every response. A publish warned of the second form and not of the first.

## Decision

- **`rewriteReadsThrough` in `@formancy/expressions` follows a value from where it is read**: into a row by its number or by the name a macro gives it, through `filter`, `map`, `+`, a list or a map the rule
  writes, a condition with two outcomes, and `dyn`. What is read of it has a path of the model then, and is rewritten as 0093 does it: by splicing the source, and by reading the outcome again. So is
  a column asked for by its name, `"qty" in i`.
- **What it cannot follow it refuses, and names the rule**: a member of what may be a row of this list and may be something else, one whose name is worked out, `i["q" + "ty"]`, and the names of a row gone
  through one by one.
- **A column that a rule reads through its list stays in the list**, as one that a rule reads by its path does (0319).
- **A group that a rule asks about itself cannot be unwrapped**, `has(i.dims)` or `address == null`. What was in it was followed, and the question about it had another answer from then on.
- **A publish warns of it as well**, where a rule reads what the list does not have, and no longer of a row's id, a whole row or the part of an answer that has parts, which it said that no field provides.

It is a walk of its own beside `chains.ts`. That one answers what a rule depends on, for the engine's order, and there `items` is right: a rule that goes through the rows waits for all of them.

## Consequences

**A rename that went through may be refused now**, where a rule is written in a way that cannot be followed. The rule was broken by it before, and nobody was told.

**A form that is out there is not mended.** The warning at its next publish names a rule that was left behind, where what it reads is written out. One that asks by a name that is worked out it does
not see, and nothing does.

**What is in an answer that is no group and no row is not looked at**: the size of a file in a list of files is no field of the form.

**0093's own check compared what is read as a set**, and so did not see that a new name captured one of two reads. It counts each read now.

## Alternatives considered

**Refuse each rename of a column that a rule's list has.** Two lines, and it would make the commonest rule about a list a reason not to be able to correct a typing error.

**Take the name apart with a pattern.** `i.qty` where `i` was bound for another list looks the same. 0093 has the argument, and four cases that show it.
