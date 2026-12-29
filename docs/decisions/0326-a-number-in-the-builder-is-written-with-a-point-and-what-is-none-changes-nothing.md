# 0326 — A number in the builder is written with a point, and text that is none changes nothing

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Changes:** [0325](0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md), which left the builders' own boxes as they were.
- **Verified by:** `packages/builder-core/src/number-box.test.ts`: what a number typed in the builder is, and that a comparison with a number cannot be added without one. `number-box.test.tsx` in `builder-react` and `number-box.test.ts` in
  `builder-angular`, the same cases against each: a bound and a column's width typed with a comma, text that is no number, a number the document refuses, an undo, a column taken away, and the value of a condition. Each failed in both builders before.

## Context

The builder takes a number in three places: a property of a field, such as its lowest answer, the width of a column, and the value a condition compares with. All three were the browser's number input, which 0325 took out of the forms: an
English Chrome leaves the comma of `0,5` out, and a lowest answer of 5 was written into the form, or a rule that compares with 5.

What the browser could not read it handed over as nothing, and the builder read nothing as "take it away". So half a number took away the bound a form had, while the box still showed something. In a condition it became a comparison of a number
with a text, which can never be worked out. It could be added like any other, and was refused only when the form was published.

## Decision

- **The three are boxes of text**, read by one function in `@formancy/builder-core`, `numberTyped`, on 0325's terms: a point or a comma, where only one number can be meant.
- **What was read is shown with a point**, once the box is left, in every language the builder speaks. It is how the document writes it and the rule that is shown beside it, and an author who reads `0.5` there would have to know a `0,5`
  above it for the same.
- **Text that is no number leaves the form with what it had as the typing began, and so does a number the document refuses**, 21 places or a width of nought. Every number on the way is offered to the document, so that the form beside the builder
  follows, and `1,234` passes through 1.23, and 21 through 2: what was there is put back. Emptying the box takes the number away, as before, where the document can do without one. A sign alone is the beginning of a number, and forgotten if nothing follows.
- **A sentence says so as it is typed**, and not once the box is left, when it would move the button that is being pressed. It is named by the box and no live region, since it may come and go within one number.
- **Once the box is left, a number that was taken is shown as the document writes it**, and a text that was not stays, with its sentence.
- **A comparison with a number needs one.** The rule cannot be added without it.

## Consequences

The boxes have no arrows and no longer count by the arrow keys. An author with a German keyboard sees the comma they typed become a point. `1,234` is refused in a German builder too, where it would be 1.234 to most, since the box's own mark is the
point.

Each number on the way is a step of its own to undo, as each letter of a word is, so the first undo after `1,234` over 500 shows 1.23.

A host that draws the logic panel itself hands `fields` to `draftIsComplete` for the last of these. Without them it answers as before.

## Alternatives considered

**Write the number as the builder's language does.** It would read better in the box, and differ from the same number in the rule under it, in the document, and in every error that names it.

**Take unreadable text as an empty box**, as before. The bound is gone without anybody having taken it away.
