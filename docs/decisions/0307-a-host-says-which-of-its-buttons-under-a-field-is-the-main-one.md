# 0307 — A host says which of its buttons under a field is the main one

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0233](0233-a-host-may-add-content-under-a-field.md), by which a host draws content under a field and styles nothing there
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/host-buttons-browser-test.mjs`, in `pnpm test:browser`, which measures in Chromium, in every shipped theme, that
  the marked button has the fill and the ink of the button that sends and the one beside it has not, and that two of them stand eight
  pixels apart.
  It failed in every theme before.

## Context

What a host draws under a field stands on the form's paper, and the theme dresses it (0233). The themes gave each button there one
dress, the quiet one. Formancy Data draws two under a status: *Mark as shipped*, which does something for good, and *Not yet*, which
does nothing. They looked the same, three pixels apart, and one directly under the other where they wrapped.

A host cannot mend that itself. It would have to know which theme the form wears, and write a rule for each.

## Decision

**`data-formancy-action="main"` on a button in a field's addition gives it the dress of the button that sends**, in the size of its
neighbours, in all four themes. The host says what the button is, and the theme what that looks like.

It is an attribute with a word, as `data-formancy-density` is, so another word can come if another kind of button has to be told apart.

It stands on the button and is the host's to give. The renderers neither read nor write it, and it says nothing to a screen reader: a
button's own words have to say what it does.

## Consequences

**A theme of somebody's own has one more thing to dress.** One that does not is no worse off than before: the button is quiet.

**Two main ones in one addition are both filled**, which says nothing. Nothing counts them.

**It holds under a field and nowhere else.** Beside a box (0237) a button is the end of the box, and has one dress.

## Alternatives considered

**The first button is the main one.** The order of two buttons is the host's, and in Formancy Data the main one stands second.

**`data-formancy-part="submit"` on the host's button.** It is the name of another thing: a test, a rule of a theme's or a reader of the page that looks
for the button that sends would find two.

**A class.** Every hook the themes have is an attribute, and a class would be the first.
