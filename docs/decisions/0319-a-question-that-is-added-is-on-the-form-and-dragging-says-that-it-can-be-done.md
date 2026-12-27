# 0319 — A question that is added is on the form, and dragging says that it can be done

- **Status:** accepted; extended by [0322](0322-a-rule-follows-a-column-it-reads-through-its-list.md): a rule that reads a column through its list is seen
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/builder-core/src/placement.test.ts`: a field, a copy and a block that are added stand in every arrangement of the form, beside their
  neighbour, and one undo takes both back. `arrange.test.ts`: the edge of a row. `move.test.ts`: what a move takes along, on the form and in the rules. `spoken.test.ts`: a move in the list says that the form does not follow where an arrangement says how it stands.
  `builder.test` and `arrange-surface.test` of both builders: the hint over the tree and the form, the way to the arrangement, the field that was added is the one
  that is selected, what was dragged is what Delete takes out, and what is held is marked. `scripts/arrange-browser-test.mjs`, in `test:browser`: the whole of a question can be taken hold of, and the mark
  of where it will land can be seen.

## Context

The owner looked at the playground and did not find that questions can be dragged. The word was nowhere, and only the pointer changed over a row. Somebody who had not
built it then dragged, and it looked broken:

- In the list where a visitor lands, a row moved and the form beside it did not. A form with an arrangement draws the arrangement, and its order is not the list's.
- A question that was added there was collected and never asked. It stood in the list, and that the form lacked it was said in another tab.
- On the form itself, the mark of where a question would land was a shadow inside the target, under its box. After seven of the eleven questions measured,
  nothing of it could be seen. And a drag began on the label's edge alone, a sixteenth of a plain question, since none begins inside a box.

A hint alone would have sent people into all three.

A second person tried what came of that, without having been told what had changed, and found what the first had not looked at:

- After a move, **another row was the marked one**. An item of an arrangement has no name and was known by its place, and in that place stood its neighbour now. Delete then took the
  neighbour out. The same held for a question that was moved into another group or page, whose path is another there.
- Somebody who wants a question elsewhere pulls it **on the form**, first of all, and that marked its text.
- On the form there was no place that meant "above these two", since a row is full of its questions.
- On a form drawn by Angular no question was known to stand in a row, since Angular leaves an element round each component and the parent was what was asked.

A third read the code of all that, and found that a move takes nothing along where the address of an answer changes, which is in a group and in a list:

- A rule that read the question went on reading the address it had left. Out of a group it could not be evaluated from then on, so what it was to show only
  sometimes was always shown, and what it was to require never required. (A condition that only asks with `has()` whether the answer is there is evaluated, to no.) From the top of the form it is a name the form does not have, and the server refuses to publish it. The builder
  said nothing in either case. Records before this one, 0093 first, say that such a field is never shown. Measured, it is the other way round.
- A question that was moved out of a group, or whose group was taken apart, was drawn by the group and by nothing else, and was gone from the form. One that was
  placed could not be moved into a group at all, and with the first point below every new one is placed.

## Decision

- **What is added to the model is added to every arrangement the form has**, in the same edit. It stands after the nearest question before it that is on the form, or
  else before the nearest after it, on a line of its own where that one shares a row or a table, and on its own page. A question in a group goes with the group where the
  group is placed whole. One in a list's row is the list's to arrange.
- **What was moved stays the one that is meant**, by the marks, by the keyboard and by Delete, wherever it stands now. An item of an arrangement is told by what it is and not by where.
- **A move takes along what names the question**: its rules, as a rename does, and its place on the form. Where its new group is on the form whole it is drawn with that; out of one it
  stands beside its neighbour; and a group that is taken apart leaves its questions where it stood. Into a list or out of one no rule can follow, since a list has an answer
  for each row, so there the move is refused and names the rule. That is a rule about the question, or one that reads it by its path: one that reads a
  list's column through the list, `items.exists(i, i.qty > 0.0)`, is not seen, here as in a rename, and stays as it was. An arrangement that left the question out goes on leaving it out, unless it draws the list or,
  whole, the group that it goes into. A list that is not on the form takes what is moved into it off the form.
- **A move in the list stays in the list**, and says so: "In the list only: the arrangement of the form stays as it was." To another page it goes with the form, and into another
  group with that, and nothing of the kind is said. A host that can show the arrangement hands `onArrange`,
  and the builder draws a button that leads there.
- **A tree says above itself that a row can be dragged**, and by which key it is moved, as the description of the tree too. The arrange surface says it over
  the form, with what the side of another question is for. The result of the last command stands there as well, and stays while the tree is scrolled.
- **The upper and the lower edge of a row mean above and below all of it**, ten pixels of it. The row is what is marked then.
- **The playground asks over the form**, beside "Read-only": "Arrange by dragging". It is the same state as the tab.
- **The workbench draws a grip on each row, a mark beside its target and over everything in it, and makes the whole of a question the handle** while the form is
  arranged. The boxes in it then answer the keyboard and not the pointer.
- **Where a finger is what the device has, none of it is said.** A finger scrolls. The commands under the tree are for it.

## Consequences

A second arrangement gets the question too, a print layout for one. Whoever wants it out takes it out, as before. The other way round was silent, and this one is seen.

Ten pixels at a row's edges no longer put a question beside the one under the pointer.

Two items of an arrangement that are the same in everything, two codes of one answer for one, cannot be told apart, and after one is moved past the other the mark is on the other. Delete takes that one out.

On a phone nobody is told how a question is moved. The commands for it stand under the list, a long way down.

A form without a stylesheet of ours has the words and not the grip.

While the form is arranged, a click into a box does not put the cursor there. A form that is to be filled in is under the other tab.

## Alternatives considered

**Move the question on the form as well.** Two questions side by side were put so on purpose, and moving one in the list would take the row apart, or put a third into it. Which
was meant cannot be told from the list.

**Draw what the arrangement leaves out at the end of the form.** A layout may leave a question out, and a print layout does. The renderers cannot tell that from an oversight.

**A tour.** It stands in front of what it explains, and is closed before it is read.
