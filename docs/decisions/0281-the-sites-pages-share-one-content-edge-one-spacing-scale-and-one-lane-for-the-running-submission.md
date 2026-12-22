# 0281 — The site's pages share one content edge, one spacing scale and one lane for the running submission

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Extends:** [0102](0102-what-jsdom-cannot-see-is-checked-in-a-browser.md), whose browser gate
  gains a module for what only layout shows; and
  [0243](0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md),
  whose prerender step now writes the legal notice and the privacy notice too, which no script
  takes over
- **Verified by:** each watched failing on 2026-12-22 against `main`'s build, and passing on this
  change's:
  - **`scripts/site-layout-browser-test.mjs`**, in `pnpm test:browser`. The landing page read top
    to bottom at 768, 1024, 1280, 1440 and 1920 pixels, every line of words in `<main>` and the
    footer compared with the running submission's box on every step, where it can be seen: it
    failed at all five widths, 78 lines under the panel at 768 and 3 at 1920. Tabbing backwards up
    the landing page, the templates page and Formancy Data's page, a focused control drawn under the
    sticky bar where the scroll comes to rest: it failed with 3 on the landing page and 25 on the
    templates page. And every page the build makes, the notices among them, scrolled with reduced
    motion asked for: it failed on six of eight, the landing page's two-column band still arriving
    and the backdrop drifting on the templates page and the Angular page.
  - **The sideways checks** in `scripts/browser-test.mjs`, `scripts/product-pages-browser-test.mjs`
    and `scripts/angular-page-browser-test.mjs`, which scrolled with `scrollLeft` under the page's
    `scroll-behavior: smooth` and read the position back before it had moved. Made instant, the
    product pages' module failed on the landing page at all five of its widths, 181 to 255 pixels.
  - **`apps/site/src/chrome.test.tsx`**, "links every page the bar hides on a phone, so a phone can
    reach it": failed with the footer linking neither the templates page nor the Angular page.
  - **`apps/site/vite.config.ts`** throws when a face it preloads is not in the bundle, so a font
    package that renames one fails the build rather than preloading nothing. That the preloads
    keep the layout from shifting is measured, not gated: see Consequences.

## Context

The site's pages were laid out one at a time, each against the page beside it, and on 2026-12-22
an assessment measured what that had come to.

- **The running submission covered the words it sat beside.** The panel is fixed to the landing
  page's corner from 46rem. Seven bands each kept a lane clear for it on their own, 15rem from 62rem,
  so from 46rem to 62rem nothing did, and four bands that came later kept none: scrolling the page at
  768, 78 lines of text passed under it, and at 1280 the features' cards and the agents' transcript.
  The two-column band kept its lane inside a half-width column, which left 424 pixels of column at
  1280 and "infrastructure." alone on a line.
- **Every page had an edge of its own.** The landing page's content stood a gutter inside a
  132rem shell, the bar's wordmark a gutter to the left of it, a product page's content inside 76rem
  and the Angular page's inside 64rem. Going from page to page moved the content sideways under a
  bar that did not move, and the templates page's last band was padded twice.
- **Spacing had no scale.** The site's stylesheets wrote 50 distinct lengths into their paddings,
  margins and gaps, counted on 2026-12-22, and every band was padded by the
  viewport's height, `clamp(4.5rem, 11vh, 8rem)`, so a phone held upright got more room between
  bands than a laptop, and a chapter of the argument was spaced as every other band.
- **What every page shares was in one page's stylesheet.** The reduced-motion cut was the landing
  page's, so the backdrop drifted on the templates page and the Angular page under a request for
  less motion, and the landing page's two-column band, missing from the cut, stayed transparent.
  The legal notice and the privacy notice were HTML files with a `<style>` of their own: another
  near-black, the machine's sans-serif, and three links for a bar.
- **The bar covered what was scrolled under it.** The bar is sticky, so a control the keyboard
  scrolled to the top of the viewport landed under it, and a section reached by its anchor opened
  with its heading hidden.
- **The page could be scrolled sideways.** The hero's orbit is drawn past the screen's edge, which
  the body's `overflow-x: hidden` hides from a mouse and not from a finger, a focus or a script: 253
  pixels on a phone. The gate checked, and read 0, because it read the position back before a smooth
  scroll had moved it.

## Decision

**What every page shares is decided once, in `shell.css`, and checked in a browser.**

- **One content edge.** Every page's content is laid out in `--content`, and the bar and the footer
  pad to `--content-edge`, where that content starts. A page that wants a narrower measure, as the
  Angular page's code and every page's prose do, keeps it inside.
- **One spacing scale, and two band paddings.** `--space-1` to `--space-16` on a 4px step, and
  `--band-minor` and `--band-major`, paced by the viewport's width. A band within a chapter pads the
  minor interval; a band that opens one, `.chapter`, the major one above it.
- **One lane for the running submission**, `--lane`, set where the panel is drawn and nowhere else,
  and kept clear at the inline end of every band under the hero and of the footer. The two-column
  band is two columns only from 90rem.
- **One reduced-motion cut for what every page has**, in the shell; a page cuts its own animations
  in its own stylesheet.
- **`scroll-padding-block-start` on the document**, so what is scrolled to clears the bar.
- **The page clips sideways at the screen's edge** (`overflow-x: clip` on the landing page's
  `<main>`), so the orbit is cut where it always appeared to be cut.
- **The notices are rendered by the build onto the site's shell**, its bar, footer and faces, by
  the same step as every other page, and stay static: their entries link `notice.css` and load no
  script, and their root is `#notice` so nothing expects one to take them over.
- **The faces a page's first screen is set in are preloaded**, so its text is drawn once, and the
  serif half of a headline falls back first to Georgia's italic drawn to Fraunces' width
  (`size-adjust: 82.5%`), so where a preload loses the race the line breaks do not change when the
  face arrives.

## Consequences

**What it buys.** No line of text under the panel at any width the gate reads, no control under the
bar, nothing moving under reduced motion, and no sideways scroll, each held by a check that failed
first. The landing page is 731 pixels shorter at 1280 and 2,035 at 375, with
[0280](0280-a-part-opens-on-its-heading-the-landing-page-shows-the-paid-modules-once-and-a-product-page-opens-on-its-example.md)'s
cuts included. Layout shift, measured on 2026-12-22 at 1280×800 on a local server: 0.11 to 0.13 on
the Angular page and 0.07 to 0.14 on Formancy Data's, across runs, before; 0.0006 or less on every
page after.

**What it costs.** The lane is a column of 16.5rem the bands give up from 46rem, on every width the
panel is drawn at. At 768 that is a third of the screen, and the landing page reads in a column of
about 460 pixels beside an empty strip whenever the panel is not over it. The page is laid out for
the panel's worst case, not for where it is.

Every page's content is as wide as the landing page's now, up to 132rem, so a product page at 1920
lays its cards four across where it had three; its prose keeps its measure, its cards do not.

The notices' words are in `notices.tsx` rather than in HTML files, so changing the legal notice is a
change to a component and a build, and in development the notices' root is empty, since only the
build writes it.

The preloads name three faces by their file names in the font packages. A face the first screen
stops using is still preloaded, which the browser warns about and nothing fails on, and layout shift
is measured, not gated: it depends on the network, and a gate on it would fail on a slow runner for
nothing this repository did.

## Alternatives considered

**A lane per band, as before, but on every band.** Rejected. That is what drifted: each new band had
to remember it, and four did not. One property set where the panel is drawn cannot disagree with the
panel.

**Hide the panel below 62rem.** Rejected. The panel is the page's conceit, and the narrow widths
are where the lane was missing, not where the panel was wrong.

**Clip the hero instead of the page.** Rejected. At 1920 the hero is narrower than the screen, so
clipping it cuts the orbit 80 pixels inside the screen's edge, a straight line through a ring.

**Keep the notices as static files and restyle their `<style>`.** Rejected. The site's faces are
bundled under hashed names, which a hand-written file cannot name, and a copied bar and footer are
two more copies that can disagree with the components, with nothing to say so.

**Font metrics overrides for the fallbacks instead of preloads.** Not instead of them: the
preloads alone brought every page but one to zero. Formancy Health's headline still shifted by
0.034 in four runs of six at 1280, because its preloaded Fraunces was sometimes not ready for the
first layout, and Georgia's italic, 21 per cent wider, took its serif half to a third line in the
two-column hero. One override was added for that, the serif's; ten runs since measured 0 to
0.0006. The sans faces' fallbacks have none, since no measurement has shown them moving a line.
On a system without Georgia, which `local()` cannot find, the serif falls back unscaled.
