# 0294 — One match says which field is which, and a draft's answers follow it

- **Status:** accepted
- **Date:** 2026-12-24
- **Extends:** [0011](0011-declared-renames.md), [0027](0027-lazy-draft-migration.md) and
  [0293](0293-the-server-says-which-answered-questions-a-form-no-longer-asks.md)
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server-core/src/draft-migration.test.ts` — each case is published, saved, published again,
  resumed and sent, and whatever the draft held has to be in the response. 18 of its first 22 failed before.
  `packages/spec/src/diff.test.ts`, *a field renamed twice …*, *a rename onto the key of a deleted field …*, *a rule of
  the deleted field …*, *a field is one of the next version at most* and *a group renamed in an earlier version keeps its
  children*.

## Context

When a form is published over a saved draft, three places decided which field of the old version is which of the
new: the diff, by path; the rename of the draft's keys, by what the draft happened to hold; and the words for the
notice, by key. They disagreed, and an answer paid for it:

- Delete one question and give its key to another by a rename, and the deleted one's answer stood under the other.
- A builder declares the *first* key a field had, so the draft of a version in between matched neither, and its answer
  was set aside over the box that asks for it.
- The declaration of a renamed group stays in the document. At the next publish the diff took everything in the
  group for removed and added.
- An answer whose question became text on the form or a group, in a list or renamed at once, stayed where it was, and
  was dropped when the form was sent or had it refused.

## Decision

**`matchFields` in `spec` says which field is which**, level by level, and the diff and the draft's move both read it. A
declared rename comes first, also where the old version has the new key as well. Two fields that declare the same first
key are one field, unless the earlier one is still there under its own. The rest go by key, and none is matched twice.

**`migrateDraft` in `server-core` carries each answer along its match.** Where the field went, or has a type the answer
does not fit, the answer moves to `__orphaned`: the draft's own, by its path, or its row's, where it stood in a list. It
goes beside what an earlier version left there, never over it.

**What the notice names is read from what moved**, so the two cannot disagree.

**A resume on the same version does it too.** A page still open on the old version saves by the old keys, and the save
is bound to the new one.

## Consequences

**A removed column's answer moves within its row**, from its old key to the row's `__orphaned`. Whoever read it there under
the old key finds it one level down.

**An answer of another type is set aside even where a person might have mended it**: text where a date is asked now, or a
choice that is not offered. Both renderers draw an empty box over most of those, and refuse the form for them.

**Two documents do not always say which field is which**, and these are left as they are:

- **A field renamed back to its first key** says nothing of the key in between, and a rename declared by hand from the
  last key nothing of the first. The answer of a draft under the key that is not said is set aside, and its question may be
  told as gone.
- **A key given on is taken by a draft from before the renamed question was there.** `phone`, then `phone` and `mobile`,
  then `phone` deleted and `mobile` renamed to it: a draft of the first version has its phone number under the last one's.
- **Publishing an earlier version again** looks like the edits that would lead to it, and an answer goes where those would
  take it.

A rename is made in a document, or by a host that calls `renameField`: no screen of the builders offers it.

**A save does not say which version its page had open**, and is bound to the current one. The resume finds an answer
under the key its field says it was renamed from, and under no other: not one saved from between two renames, not one
whose key another question has now, and not one whose question changed its type. A save that names its version would
end that, and is not built.

**Moving a question into a group still leaves its box empty**, as 0293 says.

## Alternatives considered

**Apply only the renames the diff reports.** It mends the disagreement and keeps the diff's mistakes: the group
renamed once, and the key given on.

**Have a builder declare the key in between when a field is renamed back.** Tried, and taken back in review: a draft from
before both renames then read it as a deleted question's key given on, and had that one's answer under it.

**Walk the versions in between.** It would settle all of these but the open page, at the cost of reading every version since the
draft, and of a second answer to "what changed" beside the diff of two documents an author is shown. Not ruled out.
