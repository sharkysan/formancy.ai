# 0327 — Enter takes only a row that was found for the text in the box

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/renderer-suite/src/behaviours/enter-while-searching.ts`, run against React, Angular and Vue: Enter in a tag picker and in a typeahead before the source has answered, with the box emptied, over an option whose name was
  typed in full, and over a source that wants more letters first. The cases on rows of the search before failed against all three; the last one failed against the first version of the mend, which would have waited for ever.

## Context

A typeahead and a tag picker over a source ask it a moment after the last key, and keep the rows of the search before until it has answered, or the list would go and come at every key. Those rows are for another text. Enter took one of them all the
same: the first in a tag picker, and in a typeahead the one that Down had gone to. Somebody who typed `land` and pressed Enter at once had Aarau in the form, the first of what had been found for `a`.

A tag picker did so from `0.10.0`, a typeahead from `0.3.0`, where Down and Enter follow the typing without a pause, as they do from somebody who knows the list. The box or the chip names what was taken, and nothing says that it is not what was typed.

## Decision

- **Enter takes a row only where the rows were found for the text in the box**, whatever stands on the screen. Until then it does nothing, the list stays open, and the form is not sent.
- **An option whose name was typed in full is taken at once**, from whichever search it is, since nobody can have meant another. In a tag picker it goes before the first row, so `Bern` is not taken for `Aarau, near Bern` above it.
- **A search that came to nothing has answered too**: one that failed, was refused, or was not made since more letters are wanted.
- **A click takes the row that is clicked**, as before. It was read before it was pressed.

## Consequences

Somebody who types and presses Enter at once has to press it again once the rows are there, and over a slow source that is a wait in which the list looks as though it could be chosen from. The status under it says that it is searching, once the request
is on its way.

The document's own options are not affected. They are narrowed as the text is typed.

## Alternatives considered

**Take the first row once the source has answered**, for the Enter that came too early. Nobody has seen that row when they press.

**Put the rows away with the first key.** Enter could take nothing then, and the list would flicker at every letter.

**Narrow the old rows by the new text.** A source may find a row by something its label does not say, a postcode for a town, and the rows it would add are missing.
