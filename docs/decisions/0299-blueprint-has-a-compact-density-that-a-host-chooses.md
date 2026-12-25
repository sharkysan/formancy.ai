# 0299 — Blueprint has a compact density, that a host chooses and a form does not

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/compact-browser-test.mjs`, in `pnpm test:browser`, which lays the playground's form out in
  both renderers: on a wide sheet without the density and with it, right to left, with labels of several lines, on a narrow
  sheet, in a dialog, and on a device for a finger.

## Context

Blueprint is drawn for somebody who fills a form in once: a label over each box, boxes 42 pixels high, air between
them. Whoever enters orders all day sees a small part of a form at a time and scrolls through the rest of it. The first
host to have such people wrote rules of its own against the theme's, and found that it had to write them again for every
kind of control.

## Decision

**`data-formancy-density="compact"` beside the theme's name makes Blueprint dense**: boxes 32 pixels high, labels before
them in a column of their own, one question to a line, a group's choices in a line and without a frame. What somebody
does not choose stays as it was.

**The host chooses, and not the form.** How much room there is depends on who fills it in and where, and the same form
is filled in at home on a phone and in an office all day.

**On a phone or a tablet nothing gets smaller**, whatever the host has chosen: the whole of it is for `pointer: fine`,
which is what the browser says of the pointer a device mainly has.

**The labels stand before their boxes where the sheet has 24rem inside its padding**, and the sheet is asked, not the
window. A form stands in a dialog or beside a list as often as it has a page to itself. On a narrower one the boxes are
lower, and everything else is where it was.

**The order stays the order it is written in.** The help comes before the box, as it is read aloud, though under it there
would be more room.

## Consequences

**The playground's form is three tenths shorter**: 2,547 pixels for 3,659, on a sheet of 600, measured on 2026-12-25 in
Chromium.

**An arrangement in columns becomes one column.** Two of label and box beside each other leave neither room, so what an
author put side by side stands one under the other.

**A laptop with a touchscreen is a device with a pointer**, so whoever uses a finger on one gets the lower boxes. The
lowest line there is to press, a choice with its label, is 28 pixels high, and WCAG asks for 24.

**The sheet is a container for its own width**, which takes it from what is round it and not from what is in it. Where
that is nothing, as in a dialog or an element that floats, it is 30rem wide or as wide as there is room for. Safari before
17 does not know of that, and there it is nothing wide until the host gives it a width. A `container` of the host's own
on the same element takes the labels back over their boxes.

**A browser without `:has()` gets the lower boxes alone.** That is Firefox before 121, of those the themes are for.

**In Chrome before 129, Firefox before 133 and Safari before 18.4 a list that opens over the end of a compact form can go
under another compact form below it**, since a container was a layer of its own to them.

**Dusk, Pop and Paper have none.** The attribute does nothing there.

## Alternatives considered

**A theme of its own.** Two and a half thousand lines again, that would have to follow every change of the first.

**A property of the form.** The form would then say for whom it is, which it does not know.

**Denser as it comes.** Most forms are filled in once, on a phone.
