# 0277 — Pixels are compared with a number or with a picture of the same run, never with a kept baseline

- **Status:** accepted
- **Date:** 2026-12-21
- **Extends:** [0102](0102-what-jsdom-cannot-see-is-checked-in-a-browser.md), and narrows its
  *not screenshots*, which this keeps where it meant a picture compared with one kept from before, and
  opens for pixels read against a number or against a picture of the same run
- **Deciders:** Daniel Bacher
- **Verified by:** the checks that read pixels, each by failing when what it reads is undone:
  `scripts/toggle-seen-browser-test.mjs`, in `pnpm test:browser`, against the shipped themes'
  switch (SAFETY-ANALYSIS D7b), and `scripts/material-date-browser-test.mjs` against the Angular
  starter's calendar button ([0149](0149-a-material-date-keeps-the-platforms-calendar-button.md)).
  That neither compares with a picture kept from an earlier run is held by review alone: nothing
  in the repository fails if a baseline is added.

## Context

[0102](0102-what-jsdom-cannot-see-is-checked-in-a-browser.md) put a real browser behind the
questions jsdom cannot answer, and ruled out screenshots for two reasons. The renderers ship no
styling, so a picture of them is a picture of demo CSS. And a baseline is a file somebody updates
when it goes red, which makes it the one assertion that gets quieter the more often it fails. It
asked Chromium for computed values and geometry instead.

Both reasons were about a picture compared with a picture kept from before. Neither was about
reading a pixel. [0149](0149-a-material-date-keeps-the-platforms-calendar-button.md) had already
read pixels against a number: a calendar button is a pseudo-element whose computed values are the
input's, so the check counts the dark pixels where it is drawn.

The switch fixed in #402 needed the same. Its first check compared computed values, and it passed
Paper's on toggle while that toggle showed neither disabled nor invalid. The values differed as
text: the dotted edge in the accent on a fill of the accent, and an invalid edge in vermilion on
the accent, 1.308:1. Dusk's invalid edge on its on fill was 1.576:1. Whether a difference can be
*seen* is a contrast between what is drawn, and a stylesheet's values do not settle it: an edge
drawn under a fill, a glow under an outline, a dotted style, and the colours forced colours put in
place of a theme's all change it. And `@formancy/themes` is not demo CSS. It is a published
package, and what it draws is the product.

## Decision

**A browser check may read pixels, and compares them only with a number, such as a contrast, a
count or a share, or with another picture taken in the same run. It never compares them with a
picture kept from an earlier run.** Each number says beside it where it came from: a
standard, a measurement, or the cases it was set between.

## Consequences

A question about what is seen is answered where it arises: whether a knob stands out from its
fill, whether focus changes the pill all the way round, whether an on toggle shows that it is
disabled. A failure names the number it missed and the cell it missed it in. Nobody updates a file
to make the check green again, because there is no file.

**The cost is that every number is a judgement, made once and then defended.** A picture compared
with a kept picture needs no threshold. Here there is one per question: 3:1 for a knob, from WCAG
1.4.11; for focus, half the area WCAG 2.4.13 asks for; 2:1 for a state, set between measured cases;
four in five of a knob's pixels. Some sit close to what ships: Paper's knob stands out from its on
fill by 3.15:1, against 3:1. Antialiasing differs by platform, so a figure measured on one machine
is not known to hold on another. The switch check therefore prints its smallest margin for each
question on every run, so that a drift shows before it fails. A number can also be passed by
something that does not look right. A change of look that keeps every contrast passes, and the
question 0102 left open, *did this look change*, is still unanswered. Where a theme draws a state
fainter than the number on purpose, the check has nothing to compare with, and it must name that
cell rather than pass it in silence. Drawing every theme, state and value also costs time in the
gate. For the switch, each colour mode's pass took about nine seconds on the machine it was written
on, measured on 2026-12-21.

**It forecloses visual baselines.** Anybody who wants to know whether a theme's look changed must
look at it, or must write the number that a change would break.

## Alternatives considered

**Pictures compared with pictures kept from an earlier run.** Rejected for 0102's reason, which
still holds: a baseline is updated when it goes red. And it answers *is this what it was*. That is
not *can this be seen*: a hidden state kept faithfully in a baseline passes for ever.

**Computed values only, as 0102 had it.** This is what passed Paper's on toggle while it hid two
states. The computed comparison stays beside the drawn one for what it can answer: where the knob
is, that a state's rule reaches the toggle at all, and what an on toggle keeps where a state is
drawn too faintly to count.

**Contrast computed from the stylesheet's colours, without drawing.** This is cheaper and exact
for two flat colours. It does not see what drawing does: an edge under a fill, a dotted edge, an
outline over a glow, or the system's colours in place of a theme's. Each of those decided a case
here.
