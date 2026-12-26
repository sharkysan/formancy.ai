# 0282 — The running submission steps aside where it would cover something, and no band keeps a lane for it

- **Status:** superseded by [0316](0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md), whose page has no running submission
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
  - **On every step of those readings it is `inert` exactly where it is faded out**, which
    jsdom cannot say: its role queries find an inert element all the same. With the `inert`
    taken off, it failed both ways at all four widths, on 36 to 68 steps each, faded out and
    not inert. `apps/site/src/site.test.tsx` asks the same of the attribute wherever it finds the
    panel, stepped aside as it stays in jsdom, and failed in four cases with it taken off.
  - **It is drawn on at least 10 of every 100 steps** of each reading, since a panel that is
    never there covers nothing either. With the floor raised to 60, over the 19 to 48 measured,
    it failed at all four widths both ways.
  - **Focus in it keeps it.** At 1280 its code window, scrolling, is focused where it is drawn,
    the page scrolled on to where it steps aside, and the focus and the panel are still there;
    the focus let go, it steps aside. Without the hold it failed: the panel faded out and inert
    at the next step, and the focus on the page's body.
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

**It is drawn from 62rem only.** Below that its box and its inset, 15.5rem, are 25 per cent of
the screen at 991 pixels and 32 at 768, and stepping aside would hide it nearly the whole way
down. The page reads there as it does on a phone, and the finale's receipt still pays the
conceit off.

**From 62rem it steps aside where what is under it reaches its column.** `useStepsAside`, in
`apps/site/src/use-steps-aside.ts`, asks two questions at the two rates they change at:

- **Does a part of the page reach the panel's column?** A part is a section's child, a band
  that is not a section, or the footer. It reaches when a line of its words, or something it
  draws rather than writes, can be seen to the right of the panel's left edge, less the panel's
  inset as a gap. Asked of a part when it changes size, of every part when the column moves and
  once the faces are in, never per frame.
- **Which parts are in the panel's rows?** An `IntersectionObserver` over the viewport cut down
  to those rows, plus 3rem above and below, so the browser reports a part arriving and nothing
  runs per scroll. Built again when the panel or the window changes size, which moves the rows,
  and only then.

The panel is aside while any part in its rows reaches its column. It fades out over 80ms and
back in over 240ms, both at once under reduced motion by the shell's cut, and is `inert` while
aside, so it takes no pointer and no focus. It does not step aside while focus is in it: its
code window scrolls, so the browser lets it take focus, and an element made inert drops its
focus to the page's body. Its box is named once, `--panel-width` and `--panel-inset`.

## Consequences

**What it buys.** No line of words under the panel where it comes to rest at the four widths the
gate reads, read either way; the filled frame 0053 argued for at every width; and at 768 the content is 691 pixels wide
again, the module cards set their words beside their sketches and the readings run three over
two. A part added later is asked the same question at the width it is read at, with nothing to
remember.

**What it costs.** The panel is on screen far less. Read by the guard three times on 2026-12-22,
it was drawn on 18 or 19 of 92 steps going down at 1000 and 16 of 84 going up; 29 or 30 of 86
and 27 of 78 at 1280; 17 of 80 and 16 of 73 at 1440; 36 or 37 of 77 and 34 of 71 at 1920. On `0.16.0`'s build it was drawn on
nearly every step, over whatever was there. It is gone over the hero, the grids, the transcripts
and the code, and comes back over headings and prose that end short of its column. The conceit
rests on its shorter appearances and on the finale. Below 62rem it is not drawn at all.

While it is aside, a screen reader finds no landmark for it, since `inert` takes it out of the
accessibility tree. What it says is said again when it is shown and in the finale's receipt.

The fade-out starts when a part is 3rem from the panel's box, and is short so that it is over
before the part arrives. Derived from the stylesheet, not measured: 3rem is 48 pixels at the
default text size, the fade-out takes 80ms, and a line scrolled at v pixels a second takes
48 / v seconds to cross the 3rem, so it reaches the box after the panel is at zero opacity for
48 / v ≥ 0.08, which is v up to 600 pixels a second. That leaves out the time between the part
entering the rows and the fade starting, the observer's report and React's render of the class,
which has not been measured; at two frames of a 60Hz screen it would be 48 / (0.08 + 0.033), about
425. Faster than that, a line passes under a panel still fading for a moment. A jump, to a link's
part or by the scrollbar, has no speed, and lands with the panel over what is under it for that
time. The gate reads where the panel comes to rest, and does not hold that moment. The fade back
in is 240ms, which covers nothing, since it starts only once nothing reaching is within 3rem.

While focus is in the panel it stays, over whatever passes under it, until the focus leaves; the
gate's readings put no focus in it, and its focus check asks only that it stays and then goes.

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
