# 0292 — The room is light and has one accent, under the names it had

- **Status:** accepted
- **Date:** 2026-12-24
- **Extends:** [0178](0178-the-rooms-palette-is-published.md), whose names it keeps and whose values it
  replaces
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/room.test.ts` — every value is pinned; in the room and in the workbench as it
  comes, every text colour is worked out to read on every ground at 4.5 to 1 and the line round a control at 3
  to 1, and a colour the test has not been told the use of fails; and the two are the same palette. `workbench.test.ts` — an
  application that sets the signal says what is written on it, the builders' buttons write in that, and nothing
  is set smaller than 13 pixels. `scripts/browser-test.mjs` — a chosen row has its line all round, read either
  way. `scripts/builder-fits-browser-test.mjs` — a builder's question stands
  whole in its pane. `scripts/admin-browser-test.mjs` — a long form makes the admin no longer than its window, a
  long tree ends above its button, and a field's choices stay inside the properties. What no test
  holds is that it is pleasant to work in.

## Context

The admin was drawn as the landing page was: a near-black ground with light behind it, glass panels, a gradient
from violet to teal on what is pressed, labels in small spaced capitals set in a monospaced face. That
shows a product off. The admin is where somebody writes questions and reads answers for hours, on a form that is
itself white paper, and the page around it was the loudest thing on the screen. Much of it was set at 10 to 12
pixels.

Three drafts of a tool people use every day were made on 2026-12-24, on the real engine, and Daniel picked
one as the base. This is its palette and its type.

## Decision

**`room.css` is light.** White sheets on a tinted ground (`#e9e8f1`), ink that is nearly black, and one accent, a
violet (`#5a43d6`), for what a person acts on. `--server` stays, as a teal dark enough to be text, for what the
system says of itself. No gradient, no glass, no glow.

**The names stay, `--glass` among them.** They are what other applications write `var()` around, and Formancy
Report, Data and Health do. `--glass` is a white panel now, which its name does not say.

**Three colours are new**: `--on-client`, the text on the accent; `--chosen`, the ground of a chosen row; and in the
workbench, beside `--wb-on-signal` and `--wb-chosen` for those two, `--wb-field-edge`, the line round something to type
in, which is `--edge-strong` in the room. The first two had been written out where they were used, so an application
that changed the accent had white text on it whatever it was. The third was the line between things, too faint to
say where a box is. `--wb-chosen` is made of the signal and the surface where nobody sets it, on the row itself, so
that a host which sets its colours on an element of its own gets a row of those colours.

**The workbench's own defaults are the same palette**, for a host that imports no room.

**Nothing in the tool is smaller than 13 pixels**, capitals are gone from its headings, and the monospaced face is
for what is code: a path, a hash, a key on the keyboard. A chosen row has a line all round, where it had a bar on
the side a line starts; the browser check that watched that bar change sides
([0123](0123-the-builder-reads-right-to-left.md)) watches the one that says where a drop lands.

## Consequences

**Every page that wears the room changes with its next release of `@formancy/themes`**, and so does every host of
the builders that kept the workbench's defaults. The changelog says so, and Report, Data and Health were told
beforehand. A page that put light text of its own on the dark room, or dark text on its accent, has text nobody can
read until it is changed: the names promise a role, and no longer that the ground is dark.
[`MIGRATIONS.md`](../../MIGRATIONS.md) says what to look for.

**The playground and the landing page stay dark for now.** They declare rooms of their own, which 0178 left as a
debt, and are to follow in the same look. Until then formancy.ai and the admin it leads to do not look alike.

**The builder's panes are taller.** Text of 13 pixels where 11 stood needs more lines, most of all in the legend and
in the hints of the property panel.

**There is no dark admin any more.** Somebody who works in the dark had one and has none.

## Alternatives considered

**Both, by `prefers-color-scheme`.** The right end, and twice the colours to hold readable in every state of
every control, for an interface whose screens are about to be rebuilt. It can be added under the same names.

**A new file beside `room.css`.** Nobody's page would change unasked. There would be two rooms, and the
one everybody imports would be the one nobody draws in.

**New names for what the colours are now.** `--glass` would be `--sheet`. Three repositories would have to change
in step with a release for a word.
