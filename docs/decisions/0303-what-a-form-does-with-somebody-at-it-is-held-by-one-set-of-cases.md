# 0303 — What a form does with somebody at it is held by one set of cases for every renderer

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0300](0300-the-renderers-are-driven-by-one-driver.md), which shares the driver and left the renderers' own cases as they
  were
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/react/src/behaviours.test.ts` and `packages/angular/src/behaviours.test.ts`, which run the cases of
  `packages/renderer-suite/src/behaviours/` against each renderer.

## Context

A fixture of `@formancy/conformance` fills fields and presses buttons by their names. It has no words for a file on its way, a
signature drawn, a caret in formatted text or where the focus goes with a row. So each renderer had cases of its own for those, the
Angular ones written after React's, by the same names, "deliberate near-copies".

They came apart as copies do. React's case for a formatted answer compared the whole of what is shown. Angular's cut the spaces off the
ends first, which is where one of the spaces stood that its template put round every run of text: `1**0** mg` read "1 0 mg" in every
release for three months, under a case that was green.

## Decision

**What a form does with somebody at it is one set of cases, in `packages/renderer-suite`, run against each renderer.** Files, the
signature, formatted text, the scanner, rows as a grid and the focus after a row: `describeBehaviours`.

**A renderer gives it what it gives the driver**, and hands on what a host supplies: an uploader, a scanner, an editor. That each renderer
takes the same three is checked by the types where it does.

**What is done is waited for.** Each case says what it does and `settle` waits until it is drawn, as each framework has its own time.

**A case stays with a renderer where it is about that renderer**: a hook, a directive, change detection. And one that compares what is
drawn as markup is no case of either: the elements are the renderer's, the names and roles are everybody's.

## Consequences

**Eleven files are gone**, and with them the chance to look at one renderer's cases alone. A case that fails for one says which by the
package it ran in.

**A renderer is held to more than it was written for.** Angular was held to a file's row that moves while it is sent, and React to a style
that is not written as an attribute. Both passed.

**The package has vitest in it**, which `@formancy/conformance` avoids so that anybody can run it. It is not published.

**Not all is shared yet.** The lists, the numbers, the dates, the review and a host's own content still have cases in each renderer.

## Alternatives considered

**More words in the fixtures.** "Draw", "drop a file" and "press Ctrl+B" would be words every driver anywhere has to learn, for
renderers that may have no pointer.

**Leaving the copies, and comparing their names.** A guard could say that a case is missing. It could not say that one of two has
become weaker, which is what happened.
