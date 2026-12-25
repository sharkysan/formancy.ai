# 0313 — A list holds at most a thousand rows

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** *a repeater without maxItems holds as many rows as maxItems can say* in `packages/core/src/repeater-bounds.test.ts`;
  *with more rows than any list holds is refused before a rule is worked out* in `packages/server-core/src/repeater-bounds.test.ts`, which counts
  what the rules ask for; `packages/spec/src/most-rows.test.ts`, that the number is the schema's; and
  `packages/core/src/row-cost.test.ts`, that ten times the rows do not take a hundred times as long.

## Context

A rule for a row is worked out for every row, so the length of a list decides what a response costs. That length should be known to be bounded, in
every form, and what a row costs should not depend on what else is in the form.

## Decision

- **A list holds 1000 rows at most.** That is the most `maxItems` can say, and now also what a list holds whose author says nothing. The
  engine offers no row past it and refuses a response with more, with the code `maxItems`, in a browser as on the server.
- **The server refuses a longer list before it builds the engine**, whether the list is shown or not. One within the thousand and over its own
  `maxItems` is the engine's to refuse, as before.
- **An expression is handed what it reads.** The other answers are not looked at, and what several expressions of one pass read is looked at
  once, whether it is within the limits or not (`capturePass` in `@formancy/expressions`).
- **What a write reaches is looked up** and not compared with every field.

## Consequences

A form that took more than 1000 rows in one list takes them no longer. Rows by the thousand are a file, and there is a field for one.

An answer over a limit of the expression language, a text of more than 16,384 characters for one, no longer stops the rules that do not read it. It
stopped every rule of the form.

What a response costs still grows with its rows, with the rules for a row, and with the number of lists the form has, up to the budget of a pass
([0314](0314-the-rules-of-a-form-share-one-budget-a-pass.md)). A thousand rows of six
fields with four rules took between 0.2 and 1.0 seconds on a machine busy with other work (Node 26.15.1, 2026-12-25).

## Alternatives considered

**A limit the operator sets.** Whether a form can be sent would then depend on where it is published, and the browser would not know.

**Refuse by `maxItems` alone, before the engine.** A list that is not shown is cleared and not judged, whatever it holds. The server would refuse
a response the browser sends in good faith.

**A smaller body.** 256 kB is what a long text needs, and holds many thousand empty rows.
