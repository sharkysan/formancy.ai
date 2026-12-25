# 0304 — A host's editor is told what changes, by one call it may leave out

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0061](0061-tiptap-over-the-closed-grammar.md), whose editor was told about its field once, when it was made
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/renderer-suite/src/behaviours/rich-text-editor.ts`, run against each renderer: *is locked by a rule that comes to
  disable the field, and opened by one that no longer does*, *hears that its answer was refused, and what describes it then, as any
  control does*, *hears that its answer is being checked*, *is told only what is new, and nothing for a key that changes none of it*,
  *that has no way to be told is drawn and fed all the same* and *left by somebody, leaves the field touched*. `packages/tiptap/src/rich-text-editor.test.ts`, *what the form says of the surface after it
  is mounted*, against a real ProseMirror.

## Context

A renderer makes a host's editor once and feeds it values afterwards, since an editor made anew loses the caret. What the engine says of
the field was handed over with the making and never again: whether it can be written in, that it was refused, which words describe it.

All of these change while somebody fills a form in. A field that a rule had locked when the form was drawn, and opened later, stayed
locked in the editor, and could not be answered. One locked later went on taking what was typed. An error stood beside an editor that
said nothing of it. The plain box had none of this, since a renderer draws it again.

And in Angular nobody had ever been in such a field. The element round the editor listened for `blur`, which does not rise to it from
the surface inside.

## Decision

**A handle may have `update`, given what the making was given: whether the surface can be written in, and all of its attributes.** The
renderer calls it when one of them is something else than before, and not for a key that changes none of them.

**All of them each time**, so that one which is not there any more is taken off. The renderer hands on whatever `aria-*` the engine
composed, and names none by itself, with `aria-disabled` where the field is locked, since a surface has no `disabled`.

**It is optional.** An editor written before goes on as it did.

**Leaving the editor is leaving the field**, in each renderer: what is heard is `focusout`, which rises.

## Consequences

**An editor without it is wrong in silence.** A rule that locks or opens its field does nothing there, and nobody is told. A required
method would have been a compile error, which is the better way to hear of it, and would have broken each editor there is for a form
that may have no such rule. The page on formatted text says what is lost.

**An editor may be told while somebody writes.** The first key after a refusal takes `aria-invalid` off the surface, and in a field with a
`check` every answer that is out and back is `aria-busy` twice, between two keys where the check is quick. ProseMirror takes an attribute on
without touching the text, the caret or a letter put together from several keys, which was tried in Chromium. Another editor has to.

**A host that puts something of its own into what it hands `createRichTextEditor` has to do so for `update` as well.** The editor cannot tell
the host's attributes from the engine's, and takes the renderer's word for all of them: a class it was given goes, and a surface the host had
locked itself is opened.

## Alternatives considered

**Setting the attributes on the element from outside.** It needs no change of the contract, and the element is the editor's:
ProseMirror writes its own set and is free to take away what it does not know. And whether a surface can be written in is no attribute
of any editor's but its own option.

**Making the editor anew when the field is locked or opened.** Rare enough to bear the lost caret, and it would leave the refusal and
the check unsaid, which come with every submit.

**A signal or a store the editor reads.** Each framework has its own, and the contract is the same for each on purpose.
