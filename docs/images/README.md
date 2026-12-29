# The pictures, and how to take them again

Every image here is a screenshot of something this repository builds. None of them is
drawn by hand, and none should be: a picture that cannot be regenerated is a claim nobody
can check, and each of these outlived at least one change to the thing it shows before
anybody noticed.

Take them at **1440×900** unless a section says otherwise, from the **built** site rather
than the dev server — the dev server injects styles the build does not, and it renders a
`@monaco-editor/react` cancellation error the build has no trace of. And in an **`en-US`**
browser locale: a date field is the platform's input and draws the browser's own format, so a
German browser puts `04.05.2027` into an English page. The admin's was
taken on 2026-12-24, light for the first time, the playground's on 2026-12-26, in the light room as well, and all of the site's own on 2026-12-26, when it turned light.

```bash
pnpm build:web
cd apps/site/dist && python -m http.server 4399
```

## `readme/hero.png`, `readme/themes.png` and the share cards — the site

A script takes them, from the site served as above:

```bash
node scripts/site-share-pictures.mjs http://localhost:4399
```

- **`readme/hero.png`** is the plan in the start page's second section, as it stands there: on a total that somebody changed, which says most.
- **`readme/themes.png`** is the start page's form in each theme it offers, side by side, with one set of answers: *Mara Lindqvist*, *mara@example.com*, the
  pass *With workshops*, which has a rule ask for the workshop, and the total worked out from it. Each stands on its theme's own ground, as tall as the
  tallest, so that none looks like the real one and the others like copies.
- **The share cards**, `apps/site/public/og.png` and `apps/site/public/products/<module>/og.png`, are what a chat app or a search result shows for a link. Each is a **route**
  and no export, the page with `?og` behind it (`apps/site/src/og-card.tsx`, `product-og-card.tsx`), at exactly 1200×630, because the first one was a
  picture nobody could take again, and said for two rewrites of the headline what the page no longer said. `apps/site/src/og-card.test.tsx` fails when
  the headline of the site's card and of its page disagree, and a module's card takes its words from its page's
  ([0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).

Run it again whenever the start page, a theme or a card looks different. The start page's own pictures of the admin are taken by `node scripts/site-pictures.mjs`, after `pnpm build`.

## `readme/builder.png` — the admin

A script takes it, after `pnpm build`:

```bash
node scripts/readme-admin-picture.mjs
```

It starts the server over a store in memory, publishes a conference registration with a group, a grid, two dates and
a computed total, saves three examples that hold, fills in the preview and selects a **leaf** field, so that the
property panel has more than a group's three settings in it. Run it again whenever the admin looks different.

## `readme/playground.png` — the playground

A script takes it, from the site served as above:

```bash
node scripts/readme-playground-picture.mjs http://localhost:4399/playground/
```

The page whole, at 1440×900 and a device scale of 2, with Vue chosen over the form, since with the renderer the page opens on the
switch looks like a heading. It types a few answers in and chooses Switzerland, so the canton a rule asks for is there. Run it again whenever
the playground looks different.
