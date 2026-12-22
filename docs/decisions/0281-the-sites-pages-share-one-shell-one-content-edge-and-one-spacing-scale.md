# 0281 — The site's pages share one shell, one content edge and one spacing scale

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Extends:** [0102](0102-what-jsdom-cannot-see-is-checked-in-a-browser.md), whose browser gate
  gains a module for what only layout shows; and
  [0243](0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md),
  whose prerender step now writes the legal notice and the privacy notice too, which no script
  takes over. The running submission, which a first version of this record gave a lane on every
  band, is [0282](0282-the-running-submission-steps-aside-where-it-would-cover-something-and-no-band-keeps-a-lane-for-it.md)'s.
- **Verified by:** each watched failing on 2026-12-22, against `0.16.0`'s build or with the fault
  put back, and passing on this change:
  - **`scripts/site-layout-browser-test.mjs`**, in `pnpm test:browser`. Tabbing backwards up the
    landing page, the templates page and Formancy Data's page, a focused control drawn under the
    sticky bar where the scroll comes to rest: it failed with 3 on the landing page and 25 on the
    templates page; a page that runs out of stops before the bar fails too, watched with the
    stops cut to ten. And every page the build makes, the notices among them, scrolled with
    reduced motion asked for, and every frame on one: it failed on six of eight pages, and on the
    Angular page's starter with an animation put into it.
  - **The sideways checks** in `scripts/browser-test.mjs`, `scripts/product-pages-browser-test.mjs`
    and `scripts/angular-page-browser-test.mjs`, which scrolled with `scrollLeft` under the page's
    `scroll-behavior: smooth` and read the position back before it had moved. Made instant, the
    product pages' module failed on the landing page at all five of its widths, 181 to 255 pixels.
  - **`apps/docs/src/hero-layout.test.ts`**: every page's `main` takes `--content` and the bar pads
    to `--content-edge`, read from the stylesheets; failed with a product page's 76rem and with
    the bar's old padding put back, and with `--shell` beside `--content`.
  - **`apps/site/src/chrome.test.tsx`**, "links every page the bar hides on a phone, so a phone can
    reach it": failed with the footer linking neither the templates page nor the Angular page.
  - **`scripts/build-web.mjs`** reads the notices back with their `#notice` root and refuses one
    with a script: failed with a module script put into the legal notice's entry.
  - **`apps/site/vite.config.ts`** throws when a face it preloads is not in the bundle, so a font
    package that renames one fails the build rather than preloading nothing. That the preloads
    and the serif's fallback keep the layout from shifting is measured, not gated: see
    Consequences.

## Context

The site's pages were laid out one at a time, each against the page beside it, and on 2026-12-22
an assessment measured what that had come to.

- **Every page had an edge of its own.** The landing page's content stood a gutter inside a
  132rem shell, the bar's wordmark a gutter to the left of it, a product page's content inside 76rem
  and the Angular page's inside 64rem. At 1920 the wordmark began at 80 pixels and the headlines
  under it at 160 on the landing page, 528 on the Angular page and 432 on Formancy Data's. Going
  from page to page moved the content sideways under a bar that did not move, and the templates
  page's last band was padded twice.
- **Spacing had no scale.** The site's stylesheets wrote 50 distinct lengths into their paddings,
  margins and gaps, counted on 2026-12-22, and every band was padded by the
  viewport's height, `clamp(4.5rem, 11vh, 8rem)`, so a phone held upright got more room between
  bands than a laptop, and a chapter of the argument was spaced as every other band.
- **What every page shares was in one page's stylesheet.** The reduced-motion cut was the landing
  page's, so the backdrop drifted on the templates page and the Angular page under a request for
  less motion, and the landing page's two-column band, missing from the cut, stayed transparent.
  The legal notice and the privacy notice were HTML files with a `<style>` of their own: another
  near-black, the machine's sans-serif, and three links for a bar. And `shell.css`, which held the
  tokens, had grown the bar, the footer and the backdrop to past 700 lines.
- **The bar covered what was scrolled under it.** The bar is sticky, so a control the keyboard
  scrolled to the top of the viewport landed under it, and a section reached by its anchor opened
  with its heading hidden.
- **The page could be scrolled sideways.** The hero's orbit is drawn past the screen's edge, which
  the body's `overflow-x: hidden` hides from a mouse and not from a finger, a focus or a script:
  253 to 267 pixels on a phone, 188 to 209 at 1280 and 109 to 118 at 1920, as the orbit turned,
  across three runs. The gate checked, and read 0, because it read the position back before a
  smooth scroll had moved it.
- **The first screen shifted as its faces arrived.** Layout shift at 1280×800 was 0.11 to 0.13
  on the Angular page and 0.07 to 0.14 on Formancy Data's, across runs.

## Decision

**What every page shares is decided once and checked in a browser.** `shell.css` holds the
tokens, the type and the actions; `chrome.css`, which `chrome.tsx` imports, holds the skip link,
the bar, the rail, the footer and the backdrop it draws.

- **One content edge.** Every page's content is laid out in `--content`, and the bar and the footer
  pad to `--content-edge`, where that content starts. A page that wants a narrower measure, as the
  Angular page's code and every page's prose do, keeps it inside. `--shell`, the landing page's
  name for the same width, is gone.
- **One spacing scale, and two band paddings.** `--space-1` to `--space-16` on a 4px step, and
  `--band-minor` and `--band-major`, paced by the viewport's width. A band within a chapter pads the
  minor interval; a band that opens one, `.chapter`, the major one above it. The two-column band
  is two columns only from 90rem.
- **One reduced-motion cut for what every page has**, in the shell and the chrome's sheet; a page
  cuts its own animations in its own stylesheet.
- **`scroll-padding-block-start` on the document**, so what is scrolled to clears the bar.
- **The page clips sideways at the screen's edge** (`overflow-x: clip` on the landing page's
  `<main>`), so the orbit is cut where it always appeared to be cut.
- **The notices are rendered by the build onto the site's shell**, its bar, footer and faces, by
  the same step as every other page, and stay static: their entries link `notice.css`, carry the
  site's share card, and load no script, and their root is `#notice` so nothing expects one to
  take them over.
- **The faces a page's first screen is set in are preloaded**, so its text is drawn once, and the
  serif half of a headline falls back first to Georgia's italic drawn to Fraunces' width and
  height (`size-adjust`, `ascent-override`, `descent-override`), so where a preload loses the race
  neither the line breaks nor the line's height change when the face arrives.

## Consequences

**What it buys.** No control under the bar, nothing moving under reduced motion, and no sideways
scroll, each held by a check that failed first. The wordmark and every page's headline start at
the same 160 pixels at 1920. The landing page is 1,155 pixels shorter at 1280 and 2,035 at 375
(11,704 to 10,549 and 20,573 to 18,538, under reduced motion), with
[0280](0280-a-part-opens-on-its-heading-the-landing-page-shows-the-paid-modules-once-and-a-product-page-opens-on-its-example.md)'s
cuts and 0282's lane taken off included. Layout shift at 1280×800 on a local server after: 0 in
every run on the landing page, the templates page, the Angular page, Formancy Report's and the
notices, 0 to 0.0001 on Formancy Data's in ten runs, and 0 to 0.0006 on Formancy Health's in 25
runs of 26, with 0.011 once.

**What it costs.** Every page's content is as wide as the landing page's now, up to 132rem, so a
product page at 1920 lays its cards four across where it had three; its prose keeps its measure,
its cards do not.

The notices' words are in `notices.tsx` rather than in HTML files, so changing the legal notice is a
change to a component and a build, and in development the notices' root is empty, since only the
build writes it.

The preloads name three faces by their file names in the font packages. A face the first screen
stops using is still preloaded, which the browser warns about and nothing fails on. The serif's
fallback is Georgia, found by `local()`; a system without it falls back unscaled. Layout shift is
measured, not gated: it depends on the network, and a gate on it would fail on a slow runner for
nothing this repository did.

## Alternatives considered

**Clip the hero instead of the page.** Rejected. At 1920 the hero is narrower than the screen, so
clipping it cuts the orbit 80 pixels inside the screen's edge, a straight line through a ring.

**Keep the notices as static files and restyle their `<style>`.** Rejected. The site's faces are
bundled under hashed names, which a hand-written file cannot name, and a copied bar and footer are
two more copies that can disagree with the components, with nothing to say so.

**Font metrics overrides for the fallbacks instead of preloads.** Not instead of them: the
preloads alone brought every page but one to zero. Formancy Health's headline still shifted by
0.034 in four runs of six at 1280, because its preloaded Fraunces was sometimes not ready for the
first layout, and Georgia's italic, 21 per cent wider, took its serif half to a third line in the
two-column hero. With the width matched the breaks held and the headline was still 4 pixels
taller in Georgia, up to 0.0103; with the height matched too, it is the same in either. The sans
faces' fallbacks have no overrides, since no measurement has shown them moving a line.

**Keep the bar and the footer in `shell.css`.** Rejected. It was past 700 lines, and the bar's
rules were in a different file from everything else that changes with the bar's component.
