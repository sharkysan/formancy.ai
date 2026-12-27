# 0295 — The name is a trademark, and one page says what may be done with it

- **Status:** accepted; changed by [0321](0321-the-footer-has-a-quickstart-for-each-framework-and-leaves-the-name-to-one-page.md): the site's footer no longer says it
- **Date:** 2026-12-24
- **Extends:** [0002](0002-apache-2-0.md), which asked for the mark
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/trademark.test.ts` — the README and the site's footer say of the mark what
  `TRADEMARK.md` says, and none of the three puts ® beside the name. Whether the registers say it too, nothing here
  can check: they were read by hand on 2026-12-24.

## Context

0002 chose Apache-2.0 also because it does not grant the name, and said that this is worth something only if the mark
exists. It does now. Nothing in the repository said so, nor what somebody may do with the name, so a person who
wants to publish a theme or a fork had to guess, and guessing right costs them more than it would cost to say it.

## Decision

**`TRADEMARK.md` says whose the name is, where it is registered, and what may be done with it without asking.** The
README and the footer of every page of the site say the first two in the same words.

**They say it country by country, in a sentence, and never by ®.** The sign says "registered" to a reader anywhere, and
in some countries saying so of a mark that is not registered there is an offence. In the European Union the mark is
applied for, under the number 019437298, and not registered.

**The code's own names stay free.** A fork needs another name for what it publishes and not for `data-formancy-part`.

## Consequences

**The sentence has to be changed by hand** when the European mark is registered, or refused. Its application was published on
2026-11-30, and others may oppose it for three months from then. arc42 §11 keeps that date.

**A mark has to be used and defended to stay one.** Nothing here watches for others using the name.

## Alternatives considered

**® beside the name.** Shorter, and false for most who read it.

**No rules, only the notice.** It would keep every right, and leave everybody who means well to ask first.
