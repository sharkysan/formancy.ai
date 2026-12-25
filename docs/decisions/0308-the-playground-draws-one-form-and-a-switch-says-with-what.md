# 0308 — The playground draws one form, and a switch says with what

- **Status:** accepted
- **Date:** 2026-12-25
- **Supersedes in part:** [0095](0095-one-schema-two-renderers.md)'s *the playground shows both renderers over one schema*, and
  [0265](0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md)'s *another viewer is another pair
  of engines*, which is one engine now. That an engine can be told its id namespace (0095) and what a reopening carries (0265) stand.
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/playground/src/two-renderers.test.tsx`, which goes from each renderer to the next over one form: the answers, what
  is wrong with them and the order of a shuffled question stay, and one form is on the page; `apps/playground/src/drawn-form.test.tsx`, on
  the sheet while a renderer is being fetched, when it does not arrive, when it arrives too late and when it is left;
  `scripts/vue-beside-browser-test.mjs`, in `pnpm test:browser`, which changes the renderer in the middle of the form, with errors shown and
  without, on a desk and on a phone, and the language, and measures that somebody is at the same place, with the keyboard on the button.
  Each of the last failed on the page as it was first built.

## Context

The playground showed the demo form twice, React's and beside it Angular's, and since 0305 Angular's or Vue's. 0095 had a reason for two: a
person was to see both at once, over one document. It cost an engine for each, since two forms on one page need ids of their own, so
an answer typed into one was not in the other.

The two stood side by side only on a wide screen. On a laptop the second came under the first, four thousand pixels down. The
documentation's link to Vue brought people to it there, React's was above and out of sight, and the first question about it was where React had
gone. Two forms of 38 fields were also twice the page for whoever came to look at the builder.

## Decision

**One form, drawn by React, Angular or Vue**, chosen in the heading of the form's pane, where the editor's modes are in theirs. The
heading does not scroll, and sticks on a phone, so the renderer can be changed in the middle of the form. `?with=vue` opens the page on
one. Without it, it is React's.

**One engine, whichever draws.** Going from one renderer to another takes the form down and has the next draw it from the same engine.
What was typed stands there, with what is wrong with it. That is the claim of 0095 in one press: not that two renderers do the same
with two engines, but that the form is the engine's and the renderer is what one sees of it.

**Nobody loses their place.** The sheet keeps the height of the form that was on it until the next is drawn, also where the page opens the
form again by itself: in another language, read-only, for another viewer, with a change in the builder. The keyboard stays on the button. A
renderer that does not arrive says so where somebody is, and can be asked for again.

**The browser checks open the page once for each renderer.** They measured two sheets on one page.

## Consequences

**Nobody sees two renderers at once any more.** To compare them one goes back and forth, and the same question is at the same place.
What would show a difference to the pixel is a check and not a person: `vue-beside-browser-test.mjs` holds Vue's form to React's in
every theme.

**What a renderer keeps to itself is gone with it**: the review of the answers before Submit, an open list, a file being sent. The engine
has the answers, what is wrong with them and the page of a wizard.

**A form that was refused is drawn without its list taking the keyboard**, which it takes everywhere else as it comes. The page has the
sheet inert for that moment. A list that took it only for a refusal since it was drawn would need no such thing, and would stay without it for a
host that puts a list there because of a mistake.

**Side by side the playground no longer shows two renderers of one document.** `formId` is still needed there, for the preview of a
translation beside the form, and `packages/core/src/two-on-one-page.test.ts` holds it.

**On a phone the heading takes 44 pixels more of the screen**, since it stays under the switch of the panes while the form is scrolled.

## Alternatives considered

**Two forms, and a switch to turn the second one on.** It would keep the picture of 0095 for whoever has the screen for it, and both
ways of being for the page and its checks.

**One engine under two forms at once**, so that typing in one shows in the other. One engine has one form id, so every id would be on the
page twice, which is what 0095 found.
