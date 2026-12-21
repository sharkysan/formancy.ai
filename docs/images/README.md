# The pictures, and how to take them again

Every image here is a screenshot of something this repository builds. None of them is
drawn by hand, and none should be: a picture that cannot be regenerated is a claim nobody
can check, and each of these outlived at least one change to the thing it shows before
anybody noticed.

Take them at **1440×900** unless a section says otherwise, from the **built** site rather
than the dev server — the dev server injects styles the build does not, and it renders a
`@monaco-editor/react` cancellation error the build has no trace of. And in an **`en-US`**
browser locale: a date field is the platform's input and draws the browser's own format, so a
German browser puts `04.05.2027` into an English page. The README's pictures were retaken for
that at 0.5.0 and the social card at 0.6.0. The hero and the playground were taken
again on 2026-12-20, after 0.15.0, and the themes on 2026-12-21, once each theme drew the toggle as a
switch, and again that day once Pop drew a chosen option's box in paper on its chip; the admin's is
still the one taken for 0.6.0, on 2026-10-18.

```bash
pnpm build:web
cd apps/site/dist && python -m http.server 4399
```

## `readme/hero.jpg` — the landing page's live form

The studio frame on `http://localhost:4399/`, the form preview the landing page opens with, on
the Dusk appearance it opens on, at 1440×900 and a device scale of 2, saved as JPEG. Only the
frame, and only down to the row holding the arrival date and the total: the README's own
heading says what the page's pitch beside it says, the whole page at README width shrinks the
form until its answers and its total cannot be read, and the whole frame is taller than a
laptop's screen at the width the README shows it.

The page opens with the form empty, and a picture of that shows an engine doing nothing, so
type answers in first: *Mara Lindqvist* and *mara@example.ch*, the pass *Conference and
workshops* — which shows the workshops, by a rule — with *Accessible forms* ticked, and an
arrival date of 4 May 2027. The total then reads 790, computed from the pass. Take it in a
browser that prefers reduced motion, so the frame stands straight rather than tilted; move
focus out of the form and the pointer off it, hide the sticky bar and the running submission's
panel (`.bar` and `.panel`), which can lie over the frame once it is scrolled to. Scroll the
frame's top to the window's top and clip from it, on whole pixels, to 24 pixels under the
*Total* field, which leaves out the toggle, the button, the link to the full editor and the
frame's footer.

## `readme/themes.png` — one form, four themes

Four screenshots of `.studio-canvas`, one per appearance, stitched side by side.

The stitching is not decoration. Captured as they sit on the page, the four cards are
different heights and the first one carries a shadow the others do not — which reads as
one of them being the real one and the rest being copies. So before each capture:

```js
const c = document.querySelector('.studio-canvas')
c.style.boxShadow = 'none'
c.style.margin = '0'
c.style.width = '460px'
c.style.borderRadius = '0'
```

Take them in a browser that prefers reduced motion, so the frame is not tilted and each
capture is square to the canvas, and hide the page's sticky bar (`.bar`, and the running
submission's `.panel`) once the canvas is scrolled to the top of the window, or the bar lies
over it. The canvas sits at a fractional position, so an element screenshot carries a row or a
column of the frame behind it: clip each capture to the whole pixels inside the canvas instead.

Type the hero's answers in once: the four appearances are one engine, so the answers stay as
the appearance changes, and every panel says 790. Then pad each panel to the tallest with **its
own page colour** rather than the sheet's, so the four are one rectangle each, on the page's own
ground, each named under it.

## `readme/builder.png` — the admin

Needs the stack. Postgres from compose, the server from its build, the admin from Vite:

```bash
docker compose up -d postgres
DATABASE_URL="postgres://formancy:formancy@127.0.0.1:5439/formancy" \
  FORMANCY_AUTH_SECRET="a-development-secret-of-sufficient-length" \
  FORMANCY_ADMIN_EMAIL="root@example.ch" FORMANCY_ADMIN_PASSWORD="root-password-1" \
  node packages/server/dist/main.mjs
pnpm --filter @formancy/admin dev
```

`127.0.0.1` and not `localhost` in `DATABASE_URL`: the container binds IPv4 and Node
resolves `localhost` to `::1` first on Windows.

Publish a form with enough in it to be worth a picture — a group, a repeater arranged as a
grid, a date with a bound, a file, a computed total — then open it, add one row to the
grid so the grid shows, and select a **leaf** field so the property panel has more than a
group's three settings in it.

## `readme/playground.png` — the playground

`http://localhost:4399/playground/` at 2400×1350, wide enough that the form pane draws the
React and the Angular renderer side by side — at 1600 it draws one — with the same few answers
typed into each: *Mara*, *Lindqvist*, *mara@example.ch*, Switzerland as the country, which asks
for the canton by a rule, and *Zürich* as the canton. Leave the builder on *Fields*, as the page
opens.

Then clip to the form pane alone, the region named *Form*, from its top to 24 pixels above the
React form's *What you want* heading, so the picture ends between two sections rather than
through a field, and the canton the rule asked for is near its foot. The whole screen at README
width made both forms too small to read, and the builder and the engine beside them are
described in the README's words.

## `../../apps/site/public/og.png` — the social card

The card a chat app, a search result or a shared link shows. It is a **route**, not an
export: `http://localhost:4399/?og` renders `apps/site/src/og-card.tsx` at exactly
1200×630. Screenshot the `#og-card` element.

It is built that way because the last one was a PNG nobody could regenerate, and it
outlived two rewrites of the headline — every shared link said "One engine, in the browser
and on the server" long after the page stopped saying it.
`apps/docs/src/counts.test.ts` now fails when the card's headline and the page's disagree.

## `../../apps/site/public/products/<module>/og.png` — each paid module's card

The card a shared link to a paid module's product page shows
([0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)),
a route like the site's: `http://localhost:4399/products/data/?og`, `/products/report/?og`
and `/products/health/?og` render `apps/site/src/product-og-card.tsx` at exactly 1200×630,
the module's name, its page's promise and its terms beside the landing page's crop of its
example. Screenshot each one's `#og-card` element at a device scale factor of 1, once
`document.fonts.ready` has settled, and save it as `og.png` in
`apps/site/public/products/<module>/`, where each page's head names it.

Take them again when a module's promise, its terms or its example changes.
`apps/site/src/product-og-card.test.tsx` fails when a card's words and its page's heading
disagree, and `apps/docs/src/counts.test.ts` when a page names a card that is not there or
not the size its head says; nothing compares the picture with the source.
