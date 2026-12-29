# 0280 — A part of the site opens on its heading, the landing page shows the paid modules once, and a product page opens on what its module makes

- **Status:** accepted; changed by [0324](0324-the-landing-page-opens-on-one-order-in-a-table-a-form-and-an-invoice.md): two of the modules are named at the top of the landing page as well
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0179](0179-the-paid-modules-are-named-as-not-free.md), whose licence
  section listed the modules, each item with its description, its terms and two links; that the
  section says they are not free, where a visitor decides what is free, stands, in a paragraph.
  And [0242](0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md),
  whose product page said what its module makes and its status in parts of their own; the page,
  its example, its cards on the landing page and every link beside its terms stand
- **Amends:** [0241](0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md),
  whose footer links stood beside the licence section's list: they stand, and with the cards' are
  now the only links to a module on the landing page. And
  [0245](0245-a-product-page-says-what-its-module-makes-and-does-and-leaves-what-it-does-not-do-yet-to-the-modules-own-pages.md),
  whose *Status* ran across the page as a part with no pair: it is in the hero's offer now
- **Verified by:** each watched failing on 2026-12-22, against `main`'s pages, before the change:
  - **`apps/site/src/render.test.tsx`**, "opens each part with its heading, with no label set above
    it", for every page the build renders. It failed with eleven labels on the landing page, two on
    the templates page, and one on the Angular page and on each product page. Asked of the
    structure rather than a class: a heading that is the first heading in its box is the first
    thing in it, so a label put back above one fails whatever it is called.
  - **`apps/site/src/site.test.tsx`**, "a link to a paid module says beside it that the module is
    not free", whose list of every module address the landing page links no longer has the licence
    section's six. It failed with fifteen links found where nine are written, so a list brought
    back fails here.
  - **`apps/site/src/product-page.test.tsx`**: the parts in order, without *What it makes* and
    *Status*, failed on each page with nine found where seven are written; the status, found as the
    element in the hero's offer that holds the release and none of the offer's links, and the
    figure, found in the hero, each failed on each page with none there.
  - **`scripts/product-pages-browser-test.mjs`**, in `pnpm test:browser`, unchanged: at five widths,
    no part of a product page alone in half a row, nothing in an example clipped, and every module
    of Report's Swiss QR Code a whole number of pixels of at least 1.5. The example's narrower
    column in the hero is what could have broken the last two, and did not.

## Context

The site was assessed for layout on 2026-12-22, page by page and at four widths, and it said things
twice.

- **Every part opened on a label above its heading**: a small uppercase line in monospace, a rule
  before it, then the heading. "From editor to your application" over "Your next form starts in an
  editor"; "Architecture" over "Native Angular and React components. Your design system." Ten on
  the landing page and one in its hero's studio, two and a "Live preview" in the templates gallery,
  one above each product page's and the Angular page's headline. Each part said its point twice,
  in two voices, and a page of them read as a template rather than as an argument. The gallery
  also numbered its six areas "01" to "06", an order the areas do not have.
- **The landing page showed the paid modules twice in a row.** The cards (0242) show each module
  with a sketch of what it makes, its terms and two links; directly below them the licence section
  (0179) listed the same three again, each with a description, its terms and two links, under
  "Apache-2.0. The whole thing." A visitor read three modules, then the free claim, then the three
  modules. 0242 had already cut the cards' lede to one line because two paragraphs saying the same
  in a row read as a repeat; the list was the same repeat at a larger size.
- **A product page opened on words about something it had not shown.** The headline, the lede and
  the offer filled the first screen, and the example, the one thing on the page a buyer can look
  at, began 951 to 984 pixels down at 1280×800, below the first screen and under a heading of its
  own (measured 2026-12-22 on `0.16.0`'s build; 159 since, beside the headline). *Status*, three short lines,
  was a band across the page near the end (0245), well below where most visitors stop.

## Decision

**Each thing is said once, where it is read.**

- **A part opens on its heading.** The labels above headings are gone, on every page, and so are
  the gallery's area numbers. A label that is not above a heading stays: the landing page's
  "01 / BUILD, 02 / CONNECT, 03 / COLLECT", a card's area, a figure's caption.
- **The landing page shows the paid modules once, as the cards.** The licence section keeps the
  paragraph that bridges the cards and the free claim: not free, each under a source-available
  licence of its own, free to read, evaluate and develop with, and where to ask. It links no
  module. A module's card draws its name before its sketch, as the document already had them.
- **A product page opens on what its module makes.** The hero holds the example beside the words
  from 64rem, as the landing page's hero holds its studio, and under them below that; the module's
  release, what it says of itself and the date it was read sit in the hero's offer, beside the
  terms.

## Consequences

**What it buys.** A heading is the first thing in its part, so the heading is the point and a
screen reader's list of headings and the page read the same. The landing page goes from cards to the
free claim to the finale without a second pass over the modules. A product page's first screen at
1280×800 holds what the module makes, what it costs and its release. Together with
[0281](0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md) and
[0282](0282-the-running-submission-steps-aside-where-it-would-cover-something-and-no-band-keeps-a-lane-for-it.md),
the landing page is 1,155 pixels shorter at 1280 and 2,035 at 375 (11,704 to 10,549, and 20,573
to 18,538, measured on 2026-12-22 under reduced motion); this record's share is the licence list
and the labels.

**What it costs.** The licence section no longer says what each module does. A visitor who
scrolled past the cards reads that the modules are not free and has to scroll back a screen to
learn what they are. 0179 put the answer where a visitor decides what is free, and what is there now
is the answer without the inventory.

0179 rejected one "not free" sentence above plain links, because a link is often reached alone.
That still holds, and is why the paragraph links no module: every link to one on the page, the
cards' and the footer's, still has its terms beside it, which `site.test.tsx` holds.

The landing page no longer links the modules' repositories. The licence list linked each module's
GitHub address; the cards link its product page and its demonstration, and the repository is a
click further, on the product page's "Source on GitHub".

The labels carried words that are not always in their headings. "Self-hosted" was the label over
"Keep forms and submissions on your infrastructure.", and the word is no longer on the page: someone
who searches it for "self-hosted" finds nothing, though the heading says the same thing.

A product page's headline is set in a narrower column from 64rem, so it wraps sooner, and
`text-wrap: balance` is what keeps a word from standing alone. Below 64rem the example still comes
after the offer, as it did, but no longer after a heading of its own. And a buyer looking for a
heading called "Status" finds none: the line that begins "Release" carries it.

## Alternatives considered

**Keep the labels, quieter.** Rejected. The cost was the repetition, not the size: a quieter label
above a heading still says the point twice.

**Keep the licence list and drop the cards.** Rejected. The cards show what each module makes,
which a list cannot, and 0242 put them there for that. The licence section is about what is free.

**Keep both, and move the licence section above the cards.** Rejected. 0242's order is the argument:
what is paid after the engine's story, and the line between free and paid right after it.

**Keep *What it makes* as a part, moved up to follow the hero.** Rejected. It would still open on a
screen of words, and a heading over the example says again what the headline said.

***Status* as a part of its own, paired with another.** Rejected, as 0245 rejected it: every pairing
left another part alone. The offer is where a buyer reads the terms, and the release is part of
what they are deciding about.
