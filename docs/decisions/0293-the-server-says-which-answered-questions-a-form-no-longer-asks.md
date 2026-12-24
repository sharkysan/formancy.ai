# 0293 — The server says which answered questions a form no longer asks, in their words

- **Status:** accepted
- **Date:** 2026-12-24
- **Extends:** [0027](0027-lazy-draft-migration.md), whose report of a rebind this adds to
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server-core/src/set-aside.test.ts` — which questions are told, and which are not, over
  documents the validator accepts. *an answer whose question became something that asks nothing moves aside as well*
  in `use-cases.test.ts`. `resume-notice.test` in both renderers — what the notice names, from what `diffSchemas`
  reports, which failed on the notices before.

## Context

A draft resumed after its form was republished comes back with a report: how severe the change was, and every
difference between the two versions. The renderers' notice read that list to the respondent as the questions "no longer
on this form", by their paths in the schema. So a question that was new was told as one that had gone.

A renderer cannot do much better alone. The list says a field was removed and not whether anybody had answered it,
and the question's words are in a version the browser was never sent.

## Decision

**The report says what to tell the respondent, beside what changed**: `migration.setAside`, each question's path and its
words, with those of the group or list it stood in. The server works it out from both versions and the draft.
Both renderers name these through one function in core, and from an older server, which sends the changes
alone, what was removed.

**A question is gone when the form asks it nowhere.** A key is one question's in a document, so one that moved into a
group is found there, and one that says what it was renamed from is that question. The diff goes by path, and
says of both that something was removed.

**Only what the person answered is named.** Not what a rule computed, nor a question a rule may hide while its
answer is kept.

**An answer whose question became text on the form, or a group, moves aside** as a removed question's does. Where it
stood it was dropped with the first and refused with the second.

## Consequences

**The words are in the form's default language**, whatever the person reads the form in, since the server is not told
which that is. A host that knows gives its own by path.

**A question that moved comes back empty**, its answer set aside, and the notice says only that questions may be
different. Carrying the answer along would be a guess about what the author meant, which `renamedFrom` exists to say.

## Alternatives considered

**Only filter the list in the renderers.** It would name what was removed, answered or not, by its key.

**Send the old version's schema with the report.** The renderer could then say all of this itself, twice over, and each
resume would carry a document for the sake of a few words.
