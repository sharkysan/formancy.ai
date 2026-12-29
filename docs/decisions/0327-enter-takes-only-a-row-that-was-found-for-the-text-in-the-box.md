# 0327 — Enter takes only a row that was found for the text in the box

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/renderer-suite/src/behaviours/enter-while-searching.ts`, run against React, Angular and Vue: Enter in a tag picker and in a typeahead before the source has answered, over a name typed in full, a row that Down went to, a
  box that was emptied, an answer just chosen, and a source that wants more letters first; and a name typed in full in a tag picker over a source and over the document's own options. The cases on rows of the search before failed against all three.
  *An option typed out in full* and *what Enter takes in a tag picker* in `packages/spec/src/typeahead.test.ts`: which option a name is, where two differ by an accent or not at all.

## Context

A typeahead and a tag picker over a source ask it a moment after the last key, and keep the rows of the search before until it has answered, or the list would go and come at every key. Those rows are for another text. Enter took one of them all the
same: the first in a tag picker, and in a typeahead the one that Down had gone to. Somebody who typed `land` and pressed Enter at once had Aarau in the form, the first of what had been found for `a`.

A tag picker did so from `0.10.0`, a typeahead from `0.2.0`, where Down and Enter follow the typing without a pause, as they do from somebody who knows the list. The box or the chip names what was taken, and nothing says that it is not what was typed.

## Decision

- **With a text typed, Enter takes a row only where the rows were found for that text.** Until then it does nothing, the list stays open, and the form is not sent. A row that Down went to is no exception: it is marked and read out, and it is for another
  text all the same.
- **With nothing typed, there is nothing the rows could be wrong for.** In a typeahead whose box was emptied, or holds an answer, Enter puts the list away as before, or takes the row that Down went to. A tag picker takes the first row without anybody
  having gone to it, so it waits there too.
- **A search that came to nothing has answered**: one that failed, was refused, or was not made since more letters are wanted.
- **In a tag picker, an option whose name was typed in full goes before the first row**, over the document's own options as well: `Bern`, and not the `Near Bern` above it. Where that one is chosen already, nothing is added and the text is let go of. A name is the option that is
  written just so, and otherwise the only one that differs by accents or capitals. Of two that
  are called the same the first is taken, and then the other: since the name does not say which.
- **A click takes the row that is clicked**, as before. It was read before it was pressed.

## Consequences

Somebody who types and presses Enter at once has to press it again once the rows are there, and in a typeahead to go to the row again first, unless its name was typed in full. Over a source that never answers, Enter does nothing until the text is
taken back: in a typeahead with Escape or by leaving the box, in a tag picker by deleting it. A list that the source cut may leave out a second option of the name that was typed, and Enter takes the one it shows. The status under the list says that it is searching once the request is on its way; in the moment before, a quarter of a second unless the source says otherwise, nothing says why Enter did nothing.

## Alternatives considered

**Take an option whose name was typed in full from the old rows, at once.** It was the first version of this, and took one row while another was marked. Nor do old rows say whether a second option has the same name.

**Take the first row once the source has answered**, for the Enter that came too early. Nobody has seen that row when they press.

**Put the rows away with the first key.** Enter could take nothing then, and the list would flicker at every letter.

**Narrow the old rows by the new text.** A source may find a row by something its label does not say, a postcode for a town, and the rows it would add are missing.
