# 0311 — A document is nested a hundred levels at most

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/spec/src/nested-too-deep.test.ts`: groups, an arrangement and a value that is no form, each nested thousands of levels, are
  refused with the reason, one of 48 groups inside one another is not and one of 49 is, and a document that leads back to itself is refused as well. The
  first fails with a `RangeError` where the depth is not asked first.

## Context

`validateSchema` answers with a list of reasons, and whoever calls it relies on that: a server that publishes, a build script, a builder. It
follows a document down by calls inside calls. Where those end is up to the machine and how much of the stack is used already, so some 180
groups inside one another, or 600 containers of an arrangement, threw where they should have been refused, and fewer did elsewhere.

## Decision

A document is refused with `document.tooDeep` if it is nested more than 100 levels deep, counting each list and each object. The levels are
counted one after the other and without a call for each, before anything else in `validateSchema` looks at the document. A group is two levels, itself and the list
it stands in, so 48 groups inside one another are the most.

## Consequences

The answer is the same on every machine, and it is a reason in the reader's language and not an exception.

A form with more than 48 groups inside one another validated where the stack was large enough, and does not any more, so it is not published any
more. One that is published already is handed out and answered as before: nothing checks a published version again.

A builder copies a document before it checks it, by calls inside calls, so one nested thousands of levels deep still ends in an exception there.

`@formancy/spec` exports the number as `DEEPEST_DOCUMENT`.

## Alternatives considered

**Catch the exception.** The bound would stay the machine's: one document, published here and refused there. And an exception for want of stack can
come up in any place, in the middle of anything.

**Follow the document without calls.** The check is code that ajv writes, and it calls itself.
