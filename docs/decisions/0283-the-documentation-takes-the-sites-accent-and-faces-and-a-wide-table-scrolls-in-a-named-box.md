# 0283 — The documentation takes the site's accent and faces, and a wide table scrolls in a named box

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Extends:** [0102](0102-what-jsdom-cannot-see-is-checked-in-a-browser.md), whose browser gate
  gains a module that reads the documentation laid out; and
  [0154](0154-the-website-makes-no-request-to-any-other-site.md), whose gate asked the
  documentation for no face of its own, since it had none, and now holds that its text is drawn in
  faces it serves.
- **Verified by:** each watched failing on 2026-12-22, against the build before this change unless
  another fault is named, and passing on this change:
  - **`scripts/docs-browser-test.mjs`**, in `pnpm test:browser`. The first three on the home page,
    the self-hosting page, the schema page and the spec reference, the rest each on the pages named:
    - no page scrolls sideways at 320, 375, 768, 801, 1153 and 1280 pixels with the text at 100%
      and 200%: failed on three pages at 801 with large text, by 5 to 84 pixels;
    - every control in the header is whole, inside the window and clear of the next: failed at 801
      and at 1153 with large text, the theme's select ending 416 and 96 pixels past the window, and
      at 801 by 297 with this change's container rule taken out;
    - with large text the text beside a sidebar, at 801, 1153 and 1280, keeps 400 pixels: failed at
      137, 0 and 0;
    - the header's way back to the site has its name at every width: failed at 320 and 375;
    - the home page's first paragraph outside the aside ends on the first screen: failed at 2,155
      pixels down on a phone and 1,283 on a desktop;
    - passing over the links out of the home, logic and templates pages is refused nothing: failed on
      the way home, the playground and the templates; and over one inside it fetches the page, a
      premise;
    - on the self-hosting and schema pages on a phone, each table is a table in Chromium's
      accessibility tree, in a named group the keyboard reaches, which moves by the arrow keys where
      the table is wider, with a shadow at the edge its columns run past and at that edge alone:
      failed with no group anywhere, on this change's first shadow over a table 11 pixels too wide,
      and with the covers over the shadows taken out;
    - on the self-hosting page, the contrast of links, on paper too, the current page, a selection,
      over every colour of its code too, and the ring in both themes, and of a link in a note on the
      spec reference: failed on the browser's own ring, with the site's `#8b7bff` as the light
      theme's accent, at 3.29:1, and on this change's first version, whose links printed from the
      dark theme at 3.29:1 and whose selection left code at 2.79:1;
    - no block of code scrolls sideways at 1280 but those marked: failed with 10, 18 and 15 blocks
      scrolling on the schema, self-hosting and logic pages;
    - a group's caret turned at once under reduced motion, and the playground in a phone's menu:
      each failed.
  - **`apps/docs/src/markdown-plugins.test.ts`**, by the processor the pages are rendered with:
    the box and its name, a name counted where a heading has two tables, the page's title where no
    heading comes first or the heading has no text, no role or tabindex on the `<table>`, and no
    link to the rest of the site prefetched. Failed with the plugins empty.
  - **`apps/docs/src/chrome.test.ts`**: every link a component draws has
    `data-astro-prefetch="false"`, the playground is drawn before Starlight's icons, and the accent
    is the violet of the site's own stylesheet. Failed before the first two, and with the site's
    violet changed.
  - **`apps/playground/src/app.test.tsx`**: the playground links the documentation. Failed.
  - **`scripts/playground-chrome-browser-test.mjs`**, in `pnpm test:browser`: the playground's header
    is two rows at 1025 and 1180 pixels. Failed at both with the new link after the selects, and at
    1025 before this change, with the one link there.
  - **`scripts/request-browser-test.mjs`**: the documentation's text is drawn in a face the page
    loaded. Failed on `-apple-system`, the first of the reader's own fonts, which no page loads.

## Context

The documentation is a Starlight site in Starlight's own look, and nothing in the gate asked how it
is laid out. On 2026-12-22 it was measured.

- **It looked like another product.** Blue accent, the machine's sans-serif and no violet, one click
  from a site and a playground that share one shell.
- **A table wider than a phone gave no sign of it.** Starlight scrolls the `<table>` itself by
  `display: block`: the self-hosting page's environment table was 573 pixels in 343, cut at the
  screen's edge with nothing to say that a column was missing and nothing for the keyboard to hold,
  and some browsers stop exposing a table that is not displayed as one.
- **At twice the text size there was no room to read.** Starlight's sidebar is 18.75rem and stands
  on both sides of the text, and its breakpoints do not move with the root font size, so the text
  was 137 pixels wide at 801 and nothing at all at 1153 and 1280.
- **Passing over the way home logged an error.** Starlight prefetches every link the pointer rests
  on, Astro does so for any page of the same origin, and the documentation's policy
  ([0234](0234-the-website-is-served-under-a-policy-for-each-section.md)) admits nothing outside
  `/docs/`. The same held for six links in the text.
- **The home page opened on a wall.** Its status aside held the release each spec version needs and
  what the server has, so what formancy is began below the first screen on every device.
- **The documentation and the playground led only home**, never to each other.

## Decision

**The documentation keeps Starlight's structure and takes the site's look.** One stylesheet,
`apps/docs/src/styles/docs.css`, outside Starlight's cascade layers.

- **The accent is the site's violet**, through Starlight's own three properties per theme: `#8b7bff`
  itself in the dark theme, with `#c3b9ff` for links, and `#5843d6` in the light one, because
  `#8b7bff` on white is 3.3:1. Paper takes the light one, whichever theme it is printed from. Light
  and dark still follow the reader's machine. The ring is one ring in that accent, and a selection
  is the site's 45% of it, with one colour for every word in it, code's too.
- **The faces are IBM Plex Sans and Plex Mono**, from the packages the site takes them from, in the
  weights the pages use. Arial and Consolas stand in for them until they arrive, drawn to their
  width.
- **Two of Starlight's components are overridden and no more.** `SiteTitle`, which already pointed
  out of the documentation, and `SocialIcons`, which puts the playground before the icons Starlight
  still draws itself: it is the one component Starlight renders both in the header and in a phone's
  menu.
- **A table is wrapped, by the build, and never given a role.** `markdown-plugins.ts` puts every
  Markdown table, the generated reference's included when it has one, in a `div` with `role="group"`,
  `tabindex="0"` and the name of the heading over it, and the stylesheet gives the table
  `display: table` back.
- **The playground's links stand on its header's first row**, before the selects. After them the
  second would have taken a third row from every window under 1,204 pixels, and the panes are drawn
  in what the header leaves.
- **A link out of the documentation is not prefetched**, the header's by an attribute and the text's
  by the same build step, from Astro's own `site` and `base`. It reads whole addresses, since a link
  that begins with `/` and leaves `/docs/` already fails `pnpm build:web`.
- **The sidebar is a share of the window where the text is large**:
  `min(18.75rem, max(25vw, 300px))`, which is Starlight's 300 pixels at the browser's text size at
  every width a sidebar is shown at. The header, as a container, gives up the search's word and
  shortcut where it is too narrow for its text.
- **Code wraps**, its wrapped lines two columns in from their first, and a block whose columns only
  line up unwrapped says `wrap=false` in its fence.

## Consequences

**What it buys.** With large text the text is 437, 457 and 544 pixels wide at 801, 1153 and 1280,
and at the browser's text size no column changed. The contrast of what the accent sets, light and
dark: a link on the page 6.59 and 9.89, the current page in the sidebar 6.59 and 8.05,
anything selected on the page 8.46 and 8.64, and the ring 5.56 and 5.63 at the least, on a caution.

**What it costs.** A page of the documentation loads three to five faces, 60 to 99 KiB, where it
loaded none. Until they arrive the text is in the stand-ins: with the faces held back 600ms the
layout shift was 0.04 at most over four pages at two widths in seven runs of eight, and 0.11 in the
eighth, where without the stand-ins it was 0.19 in every one of four. An Android phone has neither
Arial nor Consolas and shifts as it would without. That is measured and not gated, for the reason
[0281](0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md) gives.

Every table is a stop for the keyboard, one that fits as well as one that scrolls, because which of
the two it is depends on the window and the build cannot know it. Plex Mono is wider than Consolas,
so a table holding code is wider than it was: the environment table is 611 pixels.

The plugins are written for Sätteri, the processor Astro renders Markdown with, which is a direct
dependency of the documentation for it. A change of processor means writing them again. The
stylesheet names Starlight's own classes in its header, its search button, its content and its
sidebar's caret; a release that renames one leaves that rule matching nothing, and the browser gate
is what says so.

The playground's header is a row taller on a phone from 375 pixels, 233 from 194, since the two
links do not fit beside its name; at 320 the one link was on a row of its own already. From 1,025
to 1,074 pixels it is a row shorter, 95 from 134.

**Not changed: "On this page" still comes before the article in the tab order.** On a wide screen it
stands to the right of the text and is reached before it. The component that draws it also draws the
contents bar fixed at the top of a phone, where that order is the right one, so moving it would break
one to mend the other.

## Alternatives considered

**`role="region"` for a table's box.** Rejected. A region with a name is a landmark, and the
self-hosting page has six already in its asides, before the page's own. Its four tables would each
add one repeating the heading right above it, which a screen reader moves by anyway.

**`role` and `tabindex` on the `<table>`.** Rejected: a role replaces the one it has, and its cells
are then read as one run of text.

**A rehype plugin**, through `markdown.rehypePlugins`. Rejected: Astro has deprecated the setting,
it runs only on the unified processor, which Astro no longer installs, and every page would be
rendered by that one for the sake of two small steps.

**Turn prefetching off.** Rejected. In Chromium it works inside the documentation and makes a page
arrive at once; what fails there is a handful of links out. Firefox and WebKit prefetch another way,
which the same policy refuses on every link, as it did before this change
([§11](../architecture/11-risks-and-debt.md)).

**Admit the rest of the site in the documentation's policy.** Rejected. It is the policy's point that
a page admits only what it needs, and a prefetch is not a need.

**Drop the wordmark from phones by a breakpoint**, as before. Rejected. A phone 320 pixels wide has
the room for it, a breakpoint cannot tell when large text takes it away, and `display: none` left the
link with no name at all. The name wraps out of the box instead.

**Hide the playground's link where the header is short of room.** Rejected: beside a sidebar there is
no menu that would hold it, so large text would take a link away.

**The site's shell in place of Starlight's.** Rejected. The documentation is read for its sidebar, its
search and its contents list, which the shell has none of.
