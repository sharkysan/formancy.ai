# 0290 — The validator is compiled from the schema rewritten to be checked once, and the published schema stays as it is

- **Status:** accepted
- **Date:** 2026-12-24
- **Extends:** [0040](0040-no-eval.md), which has the validator generated ahead of time
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/spec/src/structural-errors.test.ts` — the time to check a form grows with
  the form for twelve faults in many places, for an arrangement nested a dozen deep and for a long
  `optionsReads`, and a mistake inside an arrangement is said where it is. Twelve of its cases failed on the
  validator before. `generate-validator.mjs` stops when the schema or ajv no longer has the shape it
  rewrites.

## Context

`validateSchema` runs what ajv generates from `formancy.schema.json`. The server runs it on a form somebody
publishes, in the thread that answers everybody else, and what ajv generated took time out of all
proportion in three places.

- **A layout node** is one of five things, and the schema says so with `oneOf`. ajv tries every branch of
  one, and three of the five hold nodes themselves, so each level of an arrangement was checked three times
  over by the one around it. A valid form of 792 bytes, 17 levels deep, took 68 seconds. With a mistake inside, each level
  took nine times as long, since each failed branch reported it again: 426 bytes, 8 deep, 66 seconds.
- **The errors of a part** were joined with `concat`, which copies all that was found so far for each part that is
  wrong. 256 KB of empty fields took 24 seconds.
- **A list whose items may not repeat** was compared pair by pair, since ajv does not look behind a `$ref`
  to see that they are text. 24,000 paths took six seconds.

## Decision

**The generator compiles a copy of the schema, and edits one thing ajv writes.** In the copy a layout node is
written as a field already is, each branch behind an `if` on its `kind`, and a list that may not repeat says
beside its `$ref` that it holds text. In ajv's code the errors are appended in place.

**The published schema keeps its `oneOf`.** It is documentation as well, for whoever reads it, for the
reference generated from it, for the builder's panel and for an editor that completes a document, and other
validators run it.

**The generator stops rather than guess.** The two forms of a layout node accept the same documents only as long
as each branch requires a `kind` that no other takes and nothing else is said beside the branches, so that is
checked before the rewrite. If ajv joins its errors some other way after an update, the generator says so.

## Consequences

**A mistake in an arrangement is said where it is.** A property misspelled three levels down was reported three
times, each time as "is not one of the allowed values: ." with nothing after the colon, against the whole
node. It is said at the property now, and once; a `span` that is neither a number of columns nor "all" gets a
sentence for each of the two and one for both. The code and the path of such an error are therefore others than
before, which somebody who matches on them will notice.

**What is compiled is no longer what is published**, letter for letter, and a reader of the schema has to know it.
Somebody who validates with the published schema and ajv themselves still has the old times.

**It does not bound every document.** What is left at 256 KB, measured the same day: a valid form of 2,477 choices that
each read the eight before them takes four to six seconds, and in circles up to eighteen. Mistakes that are
each said in full make an answer of hundreds of megabytes, from skip rules that list every page or from
thousands of wrong nodes deep inside an arrangement, and on a small heap that ends the process. And some 180
groups inside one another, or 600 layout containers, exceed the stack, and the check throws.

## Alternatives considered

**ajv's `discriminator`.** It does the same for a layout node, reports an unknown kind without saying which there
are, and would need a sentence of its own beside the ones `enum` has.

**Changing the published schema.** One form of it and no copy. It would trade five titled branches, which a
reader and an editor use, for conditions that only a validator reads well.

**A limit on depth.** Simple, and a rule of the format that no form needs, there to spare a validator work it does not
have to do.

**A time limit, or a thread of its own, on the server.** It would bound every cause, those left over too, and
leaves the builder, the command line and every host that calls `validateSchema` as they were.
