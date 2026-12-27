# 0321 — The footer has a quickstart for each framework, and leaves the name to one page

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Changes:** [0295](0295-the-name-is-a-trademark-and-one-page-says-what-may-be-done-with-it.md): the footer of the site no longer says whose the name is.
  [0320](0320-the-bar-has-what-everybody-looks-for-and-the-builder-is-shown-by-a-drag.md): the page behind "Angular" is linked among what there is to see, and not as Angular's way in.
- **Verified by:** `apps/site/src/chrome.test.tsx`: the menu and the footer have the same three quickstarts, the Angular page is linked from both, and the footer says nothing of a
  trademark. `apps/docs/src/trademark.test.ts`: the README still says of the name what `TRADEMARK.md` says.

## Context

Under "Frameworks" stood "React quickstart", "Angular form builder" and "Vue quickstart". The owner asked why they are not all quickstarts. Angular has one, which only
the Angular page itself linked. What stood in its place is that page, made for whoever searches for a form builder for Angular.

The last line of every page said that the name is a trademark, whose, and where. The owner had it taken out.

## Decision

- **"Frameworks" has a quickstart for each**, named alike, in the menu and in the footer.
- **"Angular form builder" stays linked from every page**, with the playground and the templates: it shows the builder at work.
- **The footer does not say whose the name is.** `TRADEMARK.md` does, with what may be done with the name, and the README says it in a sentence and links it.

## Consequences

**Whoever sees only the site is not told that the name is a trademark.** It is one all the same: where it is registered and what it covers does not hang on the footer. The one who
reads the licence comes to the README, which says that it covers the code and not the name.

## Alternatives considered

**A fourth link under "Frameworks".** Two for Angular beside one for each of the others, which is what 0320 took out of the bar.

**The sentence on the legal notice.** That page is about who answers for the site, and its wording is agreed. It can still go there.
