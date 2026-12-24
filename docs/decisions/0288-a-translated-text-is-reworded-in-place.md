# 0288 — A translated text is reworded in place, and its other languages keep their words

- **Status:** accepted
- **Date:** 2026-12-24
- **Extends:** [0084](0084-a-translation-is-authored-not-imported.md), which made the references
  the property panels could not read
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/builder-core/src/words-in-place.test.ts` — a panel is shown what a
  reference says, however deep it lies; words typed over one land in the catalogue and leave the
  reference and the other languages, for each kind of text; an item of a list keeps its own words
  when others are added, removed or moved, or share its value; an edit the validator refuses changes
  no words; a text said in two places changes in the one being edited; an emptied text goes only
  once its box is left. Both builders' `property-panel.test` and `layout-property-panel.test` type
  into the panel itself, and what they ask about showing and keeping words failed before the panels
  changed.

## Context

A text in a document is a literal or a reference into the catalogue (`{ "$t": "email" }`). The
property panels of both builders knew the literal alone. On a translated form every box of words
was empty — a label, a description, a choice, a picture's description, a column's heading, a
section's — under a heading that named the field by its label. Whatever was typed into the box was
written over the reference. Measured on the leave request template, which is written in English,
German and French: one letter in the *Label* box left the form with that letter as its label in all
three languages.

Nothing said so. The box looked like one nobody had filled in, the edit was accepted, and the
German and French words stayed in the catalogue as orphans nobody is shown outside the
Translations tab. Every template the project ships is written in references, so this was the first
thing an author met who started from one.

## Decision

**A panel is handed the words, and what it hands back is put where they came from.**
`words-in-place.ts` in `builder-core` does both, for both builders:

- `inWords` replaces each reference in a property's value by what it says in the form's default
  locale. The editors for choices and columns go on editing plain words, as they do for a host that
  uses one alone.
- `offerFieldWords` and `offerLayoutWords` put back what comes out of the panel. Where words
  changed under a reference, the message changes and the reference stays. Anything else is written
  as before. Words and structure are one edit, so they are one step to undo, and one the validator
  refuses changes neither.

**Each item of a list remembers what it was made of**, under a symbol that a spread carries along
and JSON does not. So a choice brings its references back wherever it stands by then. Working that
out afterwards from the two lists was the first version of this, and it was wrong by place and by
value: an editor is ahead of its document when an edit was refused, two choices may store one value,
and each time a choice was given its neighbour's translations.

**A text said in more than one place changes in the one being edited.** A duplicated field refers to
the original's messages, as a block put into its own form does, and one "Yes" may serve several
questions. The panel shows one of them, so that one gets a message of its own, with every
language's words copied to it, and the others stay as they were.

**The language edited is the form's default locale**, and the panel says so where the form has
another: *"The words here are the form's own language, en. Its other languages keep what they
say."* The other languages are the Translations tab's.

**An emptied text is taken away when its box is left, not while somebody types.** Clearing a box to
type afresh passes through an empty one. Taken at its word there, the reference would go with the
last letter and what followed would be a literal again. Left empty, the text goes in every
language, as clearing a literal always did, and its messages stay in the catalogue as orphans
(0084). A box whose window loses the focus has not been left: that is somebody fetching the words
they are about to paste. Nor has one that is taken away while it has the focus, as when the host
shows another field. A text the form cannot do without, such as a choice's label, is not taken away.

## Consequences

**It costs a translation that no longer matches.** Reword the English and the German still says
what the English said before. The panel says the other languages keep their words, and a catalogue
file exported earlier names the message as translated from words that have since changed; the
Translations tab itself does not mark it. That is a smaller wrong than the one it replaces, where
the German was gone.

**A message shared on purpose stops being shared once it is reworded in a panel.** A "Yes" used by
ten questions and reworded in one is then two messages, and translated twice from there on. The
Translations tab still changes such a message for all of them at once.

**An author reads the form's language in the panel, not their own.** Somebody who builds in German
on a form written in English edits English labels there, as the structure tree beside it shows them.

**Clearing a picture's address still takes its description away**, translated or not: with no
picture there is nothing to describe (0126).

**The two list editors have an event more**, `onLeft` in React and `left` in Angular. A host that
uses one alone and ignores it loses nothing.

**A panel of a host's own has to copy a list's items by spreading them.** Copied through JSON or
`structuredClone`, an item has lost what it was made of, and its words are written as they stand, in
every language, as they were before this record.

## Alternatives considered

**`setFieldProperty` keeping a reference when it is given a string.** One place and no change to the
panels' writing, and it turns a command that sets a property into one that sometimes sets something
else. A host replacing a label on purpose, or a model's edit, could no longer say so. The boxes
would still have been empty.

**A box per language in the panel.** It shows everything at once, and makes a second Translations
tab of every property of every field.

**Disabling the boxes on a translated form** and pointing at the Translations tab. Honest, and it
sends an author to another tab to correct a typing error in the language they are writing in.

**Giving a duplicated field messages of its own as it is made.** It would keep the copy and the
original apart from the start, and doubles what is left to translate for every copy nobody rewords.
A message shared by hand would still have changed everywhere from one panel.

**Writing an empty message when a box is emptied.** Nothing is lost on the way to new words, and a
description its author has deleted would go on being shown in every other language.
