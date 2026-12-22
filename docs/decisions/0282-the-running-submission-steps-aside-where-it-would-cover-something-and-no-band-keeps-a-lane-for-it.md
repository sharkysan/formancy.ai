# 0282 — The running submission steps aside where it would cover something, and no band keeps a lane for it

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Extends:** [0053](0053-the-page-is-the-product.md), without reversing it. 0053 filled the frame
  by taking the lane off every band but the last, because two fifths of every screen stood empty
  the whole way down and the page read as a draft, and let the panel sit over a card's edge for a
  moment as the price. This keeps the filled frame, takes the last lane off too, and has the
  panel pay instead of the page: it steps aside where it would cover something.
- **Verified by:** `scripts/site-layout-browser-test.mjs`, in `pnpm test:browser`, each case
  watched failing on 2026-12-22:
  - The landing page read **top to bottom and bottom to top** at 1000, 1280, 1440 and 1920
    pixels, in steps of half the panel's height, every line of words in `<main>` and the footer
    compared with the panel's box on every step it is drawn on: shown, and not faded out, read
    once its fade has run. On `0.16.0`'s build it failed both ways at all four widths, 16 lines
    down and 24 up at 1000, 8 and 18 at 1280, 7 and 13 at 1440, 3 and 5 at 1920. On this
    change's first version, which kept a lane on every band, it passed down and failed up at all
    four, on the hero's form: the panel stays once it has appeared, and the hero kept no lane.
  - **At 768 the panel is not drawn.** Failed on both, drawn at full opacity.
  - `scripts/browser-test.mjs`'s check that the panel covers neither the examples' form nor
    its code reads a panel faded out as covering nothing.

## Context

The running submission is the landing page's conceit: reading the page fills a form in, in a
panel fixed to the screen's corner, and the finale sends it. It sits where the page's words are.

[0053](0053-the-page-is-the-product.md) met that once. Every section had reserved fifteen rems of
its right edge for the panel, "so two fifths of every screen was empty the whole way down and
the page read as a draft". It took the lane off every section but the last, and accepted that
"on a narrow desktop it can sit over the edge of a card for a moment".

The lanes came back one band at a time after that, each where somebody had seen the panel over
its words: by `0.16.0`, seven rules in three stylesheets kept 15rem clear from 62rem for the
two-column band, the examples, the modules, the licence, the finale and the footer, the other
bands kept none, and from 46rem to 62rem the panel was drawn and nothing kept anything. Read
with the check above on `0.16.0`'s build, it covered 78 lines going down the page at 768 and 90
going back up, and between 3 and 24 at the four wider widths.

[0281](0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md)'s first
version, in the same pull request, made the lane one property that every band kept, 16.5rem
from 46rem. Read down the page, nothing was covered. But it was 0053's lane again, on every
band: 16.5rem, 34 per cent of the width at 768 and 27 at 991, so at 768 the content was 466
pixels wide, the module cards stacked their words over their sketches and the readings went two
to a row, the layouts they have on a phone. And it did not hold going back up, because the hero
kept no lane and the panel, once drawn, stays: at every width it sat over the hero's form.
Review found 0053's argument against it, and the lane was taken off again.

## Decision

**No band keeps a lane for the panel.** The bands, the two-column band, the readings, the path
under the hero and the footer are laid out as if it were not there.

**It is drawn from 62rem only.** Below that its box and its inset, 15.5rem, are a quarter of the
screen at 991 pixels and a third at 768, and stepping aside would hide it nearly the whole way
down. The page reads there as it does on a
phone, and the finale's receipt still pays the conceit off.

**From 62rem it steps aside where what is under it reaches its column.** `useStepsAside`, in
`apps/site/src/use-steps-aside.ts`, asks two questions at the two rates they change at:

- **Does a part of the page reach the panel's column?** A part is a section's child, a band
  that is not a section, or the footer. It reaches when a line of its words, or something it
  draws rather than writes, can be seen to the right of the panel's left edge, less the panel's
  inset as a gap. Asked when a part, the panel or the window changes size, never per frame.
- **Which parts are in the panel's rows?** An `IntersectionObserver` over the viewport cut down
  to those rows, plus 3rem above and below, so the browser reports a part arriving and nothing
  runs per scroll.

The panel is aside while any part in its rows reaches its column. It fades out over 240ms, at
once under reduced motion by the shell's cut, and is `inert` while aside, so it takes no pointer
and no focus. Its box is named once, `--panel-width` and `--panel-inset`.

## Consequences

**What it buys.** No line of words under the panel at the four widths the gate reads, read either
way; the filled frame 0053 argued for at every width; and at 768 the content is 691 pixels wide
again, the module cards set their words beside their sketches and the readings run three over
two. A part added later is asked the same question at the width it is read at, with nothing to
remember.

**What it costs.** The panel is on screen far less. Read by the guard twice on 2026-12-22, it
was drawn on 18 or 19 of 92 steps going down at 1000 and 16 of 84 going up; 29 of 86 and 27 of 78 at 1280;
17 of 80 and 16 of 73 at 1440; 36 of 77 and 34 of 71 at 1920. On `0.16.0`'s build it was drawn on
nearly every step, over whatever was there. It is gone over the hero, the grids, the transcripts
and the code, and comes back over headings and prose that end short of its column. The conceit
rests on its shorter appearances and on the finale. Below 62rem it is not drawn at all.

While it is aside, a screen reader finds no landmark for it, since `inert` takes it out of the
accessibility tree. What it says is said again when it is shown and in the finale's receipt.

The fade starts when a part is 3rem from the panel's box. Scrolled faster than 3rem in 240ms, a
line passes under a panel still fading for a moment. The gate reads
where the panel comes to rest, and does not hold that moment.

"Reaches its column" counts words and what a part draws: images, canvases, video, frames, form
controls and SVG that is not marked decorative. A card's background or border with nothing
written in that corner does not count, so the panel can sit over a card's empty edge.

## Alternatives considered

**A lane on every band.** Rejected, with 0053's argument: 16.5rem is a seventh of the screen at
1920 and a third at 768, left empty the whole way down, for a panel that is over one band at a
time. 0281's first version made it one property rather than seven rules, which stopped it
drifting and did not stop it being empty, and it still let the panel cover the hero on the way
back up.

**Mark the wide bands by hand.** Rejected. A mark is right at the widths somebody looked at: at
1000 pixels a lede reaches the panel's column and at 1920 the same lede does not. A band added
later would need marking too. Geometry is asked of every part at the width it is read at, and
the gate reads four widths to say it was asked rightly.

**Ask about whole bands, not their parts.** Measured, and rejected. A band with one grid in it put
the panel away for every line of its heading and lede too, and the panel was drawn on 8 to 37 of
every 100 steps, against 19 to 48 asked of parts.

**Start the fade a panel's height ahead.** Measured, and rejected. The rows then covered most of
the screen, and the panel was drawn on 2 to 19 of every 100 steps.

**Hide the panel while the page scrolls and show it at rest.** Rejected. It needs a scroll
handler, which `useJourney` was written to avoid. A panel that vanishes whenever the page moves
would also fail as a running submission, since it is most worth watching while the page moves.
