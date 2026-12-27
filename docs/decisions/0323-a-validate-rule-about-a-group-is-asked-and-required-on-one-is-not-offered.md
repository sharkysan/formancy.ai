# 0323 — A validate rule about a group is asked, and `required` on one is not offered

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/core/src/group-rules.test.ts`: such a rule refuses the form in the browser and on the server, at each question of the group, and is worked out once.
  `required-containers.test.ts` there, and *'required on a group'* in `packages/server-core/src/use-cases.test.ts`: a publish says that `required` on a group or a page asks for
  nothing. `logic.test.ts` and `properties.test.ts` in `@formancy/builder-core`, and the tests of both builders' property panel and rule panel: neither is offered, also to a rule that was being
  written for another field, and what is there can be taken away.

## Context

The engine puts what a rule finds wrong on a question or on a list. A group is neither, so a `validate` or a `required` rule about one was compiled and never asked, and `"required": true`
on it was never read, in every release. The validator takes them and both builders offered them. What they were to refuse was stored.

A `check` about a group has been asked since `0.18.0`, and what it finds is said at each of the group's fields
([0086](0086-a-check-is-named-and-answered-elsewhere.md)).

## Decision

- **A `validate` rule about a group is asked**, where the rule says it runs, and what it finds is said at each question and list in the group that is shown. A text or a hidden answer says it only where
  none of those is: a list of errors would send somebody to where there is nothing to mend. So does a `check` now. The sentence of the rule goes along, and where a question has a rule of its own with
  the same code, the one that failed is said. The condition editor gave every rule one code, and gives a rule about a group another from here on.
- **It is not asked where nothing of the group is shown**: the group is hidden, or each thing in it is. That is how a rule about a question is treated, and a `check`. Where a text or a hidden answer is
  left when each question is hidden, it is asked, and said there.
- **`required` on a group or on a page still asks for nothing, and nobody is offered it.** It could mean that one of the questions has to be answered, or each of them. The format says
  neither. "One of them" is a `validate` rule on the group, which works now, and "each of them" is `required` on each.
- **A publish warns of `required` where it asks for nothing**, and takes the form, as it does with a rule that reads what is not there ([0097](0097-a-publish-may-warn.md)). A builder shows the box where
  it is ticked already, so that it can be taken away.

## Consequences

**A form that is out there refuses what it took.** A rule about a group in a version published before is asked from the upgrade on, so a response it would have stored is refused, for the reason
its author wrote down. Responses that are stored stay as they are.

**The engine weighs about 1 kB more**, compressed, and its budget is 21 kB for it (arc42 §9.3).

**What is wrong is said several times.** A group with ten questions says it ten times, in the summary of errors too. A group has no place of its own to say it, and one question picked for it
would be blamed for what stands in another.

**A rule about a group has to allow for a group nobody has touched**, as one about two questions does: `has(contact.phone)` before `contact.phone`, and for a group in a group
`has(trip.stay)` before that. One that cannot be worked out refuses, and none of those that are out there has ever been run.

**Whoever sends a response can answer so that all that is in a group is hidden**, and then the rule about it is not asked. What they hold is not stored, unless a field keeps its answer while
it is hidden (`clearOnHide: false`).

**What the server said of a group goes with an edit in it, and what it said of a question for another reason stays.** Which of the two a code is from is told by the rule's code. A rule that works its code
out may have said any, so an edit beside it takes back all.

## Alternatives considered

**`required` means that one of them has to be answered.** An author who meant each of them would have a form that takes half an address, and would not be told.

**`required` means each of them.** The second line of an address would have to be filled in. A question that may stay empty could not be in such a group.

**The validator refuses both.** Documents that are valid would not be any more, and what a version of the format takes is fixed.
