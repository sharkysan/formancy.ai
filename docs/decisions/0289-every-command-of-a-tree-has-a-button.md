# 0289 — Every command of a tree has a button, and the legend is where it stands

- **Status:** accepted
- **Date:** 2026-12-24
- **Extends:** [0046](0046-keyboard-before-drag.md), which built the keys first and the drag second
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/builder-core/src/tree-commands.test.ts` — each key a legend names runs the
  command of its row, and each command has a row. `tree-commands.test` in both builders, one set of
  cases for both trees: every row's button does what its key does, to the end of what either starts;
  where the focus is after a key, a button, a dialog and a change made elsewhere; and a tree with
  no rows. `pnpm test:browser` holds that the workbench dresses the buttons in the playground.

## Context

The structure tree and the arrangement tree were built from the keyboard outwards, so that no
command would exist for a mouse alone. The opposite had happened. Adding a field was the key `a`
and nothing else, in both builders and both trees; so were duplicating, unwrapping, wrapping,
adding a page and removing. Moving had a second way, by dragging, and HTML drag and drop does not
answer to a finger. On a tablet without a keyboard the builder could not add a question. With a
keyboard, somebody had to read the legend under the tree to learn that anything could be added.

One state was worse. The structure tree gave up on every key while no field was focused, and an
empty form has none to focus. There `a` did nothing, `p` did nothing, and undoing the removal that
had emptied it did nothing.

## Decision

**Each row of the legend that names a command is a button for it.** The legend stood under both
trees and said what every key does; the words are now what somebody presses. It acts on the row
chosen last, as the key does. Undo and redo had a row between them and now have one each. The arrows
stay text, since a finger reaches a row by itself.

**Adding has a button of its own**, between the tree and the legend, named "Add a field" or "Add to
the arrangement". It is the one command somebody needs before they have read a legend.

**One table says which key is which command, and what a legend says of it**: `tree-commands.ts` in
`builder-core`, read by the key handler and the legend of all four components. The keys were a
`switch` in each and the legend a list beside them, which nothing held together.

**The structure tree answers to its keys while it is empty.**

**The focus follows one rule in all four trees** (`useTreeFocus` in React, `followFocus` in Angular).
A question takes it when it opens, whatever opened it, so Tab goes to the first answer and Escape
closes it. After a command, and when a question closes, a focus that fell to the page comes back to the
row, or to the tree where no row is left; while a question is open it goes to the question. A focus still
on something stays there: whoever pressed "duplicate" may want another, and whoever types in another
pane is not interrupted. Each tree had kept a mark that every key set, Tab among them, and in React the
next change to the form fetched the focus by it: somebody who tabbed into the property panel and typed was
back in the tree after one letter.

**Undo and redo are heard in the whole pane**, not in the tree alone, so Ctrl+Z takes back what a
button did while the focus is on that button. The box that names a block keeps its own undo.

**One question is open at a time**, and pressing its button again starts it over. Where an item goes and
what goes beside it are asked about one form, and the question closes when the form changes. "Move one"
had kept the item by its place, so when that item was taken out meanwhile the answer moved the one that
had slid into its place. What to add is asked about the arrangement, and stays open while the form is moved
to a later version, which it offers itself.

## Consequences

**It costs tab stops.** The tree is one, and behind it there is now one for each command before the
next control. Somebody who works by keyboard passes them on the way out of the tree and never needs
one, since the keys work inside it.

**A command with nothing to act on can still be reached.** In a tree with no rows it is said to be
unavailable (`aria-disabled`) and does nothing. `disabled` would take the stop away, and with it the
focus of whoever just removed the last row by its button.

**A question opened from the legend closes to the tree**, not to its button. In a form of fifty fields the
legend is a screen below, and the page jumps up to the row.

**The words are written as help, in lower case after their key.** "duplicate the focused field" is
longer than a button would be labelled, and it is what the button does.

**Adding is there twice**, under the tree and in the legend. A legend that left out the key everybody
needs first would be wrong, and one command that cannot be pressed among commands that can looks broken.

**A finger gets 44 pixels a row**, in the tree, in the legend and on the button, where the pointer is
coarse, so the pane is taller there.

## Alternatives considered

**A toolbar over the tree.** Expected, and as many more controls on a pane that opens with a tree and
an inspector, beside a legend saying the same things.

**A menu on each row.** Close to what it acts on, and one more control per field in a list that
reaches fifty.

**Buttons left out of the tab order.** It would cost no tab stops, and hide from anybody moving by
Tab that there is a button at all.
