---
title: What is formancy?
description: A visual form builder whose forms run in React, Angular and Vue. Conditional fields, validation and your own styling, with one engine running in the browser and on the server. Open source, with an optional self-hosted backend.
---

:::caution[Status: beta, version 0.21.0]
formancy is beta software: **every spec version is frozen; the package APIs are not.**
:::

formancy is a modern, self-hostable form platform for React, Angular and Vue. It is
three things that are usually sold separately:

- **A headless form engine** (`@formancy/core`) that compiles a form document —
  fields, conditional logic, computed values, validation — into one reactive
  evaluation graph.
- **Native renderers** for React (`@formancy/react`), Angular (`@formancy/angular`)
  and Vue (`@formancy/vue`), which are thin bindings over the same engine: hooks and
  `useSyncExternalStore` in the first, signals in the second, composables in the third,
  and the same behaviour in all of them. The visual builder is a component for React and
  for Angular, and the form it makes is the same document in each.
- **A self-hostable backend** (`@formancy/server`), a Fastify + Postgres service
  that publishes form versions, replays every submission through the same
  engine, and exports the results.

## What beta means here

The release each spec version needs:

- `specVersion: "7"` — the newest, with the `suggest` and `offered` rule kinds, a sourced list's
  `optionsReads`, a `number` field's `grouping` and `decimals`, and in a rule `dec` of a number,
  rounding modes, `roundSignificant` and `hasRole` — needs `0.15.0` or newer.
- `specVersion: "6"` — with a `time` or `datetime` field's `precision` — needs `0.14.0` or newer.
- `specVersion: "5"` — with a field's `description`, `autocomplete`, `placeholder`
  and `default`, a choice's `shuffle`, an option's `exclusive` and `keepPlace` and a rule's
  `message` — needs `0.8.0` or newer.
- `specVersion: "4"` — with the `ranking` and `matrix` field types, the `rating`
  and `slider` widgets and the `step` and `mask` properties — needs `0.4.0` or newer.
- `specVersion: "3"` — the first with `signature`, the tag picker and the `check` and
  `skip` rules — needs `0.3.0` or newer.
- `specVersion: "2"` needs `0.2.0` or newer. `0.1.0` predates spec versioning entirely: its schema pins `"specVersion"` to
  `{ "const": "1" }`, so it does not merely ignore a newer document, it refuses it.

A document may name any version up to the one your installed packages speak, and has to name one that has everything in it. The
[React](/docs/start/react/), [Angular](/docs/start/angular/) and [Vue](/docs/start/vue/) quickstarts name `1`, which every release reads.

**Every version only adds**, so an older document still validates, save for a few that a later release refuses whatever version they name, such as one nested more than 100 levels
deep, and upgrading one is a single line with nothing rebinding — see
[`MIGRATIONS.md`](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md), which
lists what each version added and what freezing one costs. The direction that costs
something is the other one: a reader pinned to an older version refuses a newer document
rather than dropping the answer it cannot render. The packages are published to npm from
CI with provenance under the [`@formancy`](https://www.npmjs.com/org/formancy) scope, and
their APIs will still change before 1.0.

The server has authentication, role-based authorization, per-IP rate limiting, a per-form
origin allowlist, audit logging, drafts that carry their own key, and a proof-of-work
challenge for anonymous submissions, drafts and file offers, and it scans every upload
before keeping it when the deployment runs ClamAV. Every form is handed out with a token, so that a response sent
twice is stored once. Its request log says which route answered what and what was thrown, and
has no field for an answer or a credential. **Do not deploy it anywhere public yet.**

## The three commitments

Form platforms today make you choose between a good renderer and a good
builder, and most of them own your markup. formancy is built on three
commitments:

**One engine, browser and server.** The same compiled validation,
conditional-logic and calculation engine runs in both places, so client and
server rules cannot drift. The server does not trust the browser: it replays
every submission through the engine, recomputes calculated values, strips
hidden branches and stores the canonical result.

**Your design system owns the markup.** Headless by default. The component kits
ship zero CSS, and there are two levels of escape: swap individual field
components through a registry (per-path entries beat per-type entries beat the
unstyled built-ins), or drop to the engine's prop getters and render every
element yourself. The prop getters are computed in the engine, so React,
Angular and Vue ship byte-identical ARIA wiring.

**Apache-2.0, with no paywalled essentials.** The spec, engine, renderers,
conformance suite and self-hostable backend are free forever. The conformance
suite is itself published, so a third party building a Svelte or Solid
renderer can certify against the same behavioural contract. Formancy Data,
Formancy Report and Formancy Health, modules built on formancy, are not part of
this: each lives in a repository of its own under a source-available licence —
free to read, evaluate and develop with, and paid in production
([0179](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0179-the-paid-modules-are-named-as-not-free.md)).

## What keeps the renderers honest

Every renderer passes the same [conformance suite](/docs/concepts/conformance/): its
fixtures are written once as data and executed against each implementation. A driver
may locate a control only by **accessible name and role** — never a test id or
a CSS selector — so a renderer whose markup a screen reader cannot use cannot
pass the suite either.

## Where to go next

- [Quickstart: React](/docs/start/react/) — a working form in one component.
- [Quickstart: Angular](/docs/start/angular/) — the same form over signals.
- [Quickstart: Vue](/docs/start/vue/) — the same form as a single-file component.
- [Quickstart: self-hosting](/docs/start/self-hosting/) — Postgres, the server, and
  the full HTTP surface.
- [The schema](/docs/concepts/schema/) — why the model, the logic and the
  presentation are separate sections.
- [Roadmap and status](/docs/project/roadmap/) — what exists today and what is
  planned.
