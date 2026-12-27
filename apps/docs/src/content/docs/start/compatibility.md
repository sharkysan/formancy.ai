---
title: Compatibility
description: The React, Angular, Vue and Node.js versions formancy is tested with, what each run proves, and what is not tested.
---

Each version below is a run in CI, on every pull request. They come from one file,
[`compatibility.json`](https://github.com/sharkysan/formancy.ai/blob/main/compatibility.json),
which the workflow reads as its job matrices — and a test requires the lowest of each to be
the lower bound of the range the packages declare, so a range cannot widen without a run at
its new bound
([0134](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0134-the-versions-it-says-are-the-versions-it-runs.md)).
The one for Node.js is this repository's, and the packages do not declare it: npm installs them on an older one without a word.

| | Declared | Lowest tested | Newest tested |
| --- | --- | --- | --- |
| React | `^19.0.0` (peer) | 19.0.0 | the newest 19 |
| Angular | `^22.0.0` (peer) | 22.0.0 | the newest 22 |
| Vue | `^3.5.2` (peer) | 3.5.2 | the newest 3.5 or later 3 |
| Node.js | `>=22.19.0` | 22.19.0 | 24, and 26 from 26.15.1 |

**Angular Material** follows Angular: `@formancy/angular/material` needs `@angular/material`
and `@angular/cdk` at the same version as Angular, and each Angular run installs them at it.
**TypeScript** is tested at `~6.0`, which is what Angular 22 requires (`>=6.0 <6.1`). A React
or a Vue project on another TypeScript is not tested.

## What each run proves

**React.** The packed packages install into a plain npm project with that React, type-check
with `skipLibCheck` off, run their isomorphic part under Node, **render a form to HTML with
that React** — the hooks run, and the engine's ids and `aria-required` reach the markup — and
bundle with Vite, stylesheet included.

**Angular.** The packed Angular packages install into an Angular project with that Angular and
Material, are linked and built by that project's own Angular, and **run in Chromium**: a field
drawn with Material, a file drawn by the default control, and a submit that reaches the engine
and comes back.

**Vue.** The packed package installs into a Vue project with that Vue. The project's own checker reads its
declarations with `skipLibCheck` off, and the components the [quickstart](/docs/start/vue/) shows. A form is
**drawn to HTML with that Vue**, and the built page **runs in Chromium** under a content security policy that
makes no code from text: a control of the project's own, content in a slot, a file sent through the host, a
submit that is refused and one that comes back. 3.5.0 and 3.5.1 are not taken: the code runs there, and they lack
a type its declarations name.

**Node.js.** The engine, the expression language, the spec, the MCP server and the server —
its integration tests against real PostgreSQL and Garage included — on that Node. 22.19 is the
highest any package they install declares it needs: undici's, which the server sends webhooks
through. A test reads every such package from the lockfile and fails when one declares a Node
the lowest here does not reach
([0256](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)).
**On Node 26, run 26.15.1 or newer.** Every 26 before it has
[a critical flaw in `JSON.parse`](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability)
that a request to the server reaches. The images of `0.15.0` and `0.16.0` have it too.

The server's image runs 26.15.1, the newest 26 when it was pinned, at its digest, and the run on
26 is the server's suites on the one above or a later 26, whichever the runner has or fetches
([0259](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md)).
Until 2026-12-23 that run asked for `26` and was given what the runner had, last 26.15.0, which
has the flaw.

## What is not tested

- **The conformance suite under the lowest versions.** It runs against the workspace's own
  React, Angular and Vue; the runs above prove the packages install, build and work, not every
  behaviour the fixtures specify.
- **Server-side rendering in Angular**, and **React Server Components**. In Vue a form drawn to HTML is taken over in jsdom, and
  **Nuxt** is not tried.
- **Browsers other than Chromium.** The stylesheets are built for Chrome and Edge 120, Firefox
  113 and Safari 16.4 — the first with both `:dir()` and `color-mix()` — and a bundler targeting
  older browsers rewrites `:dir()` wrongly. Layout and gestures are checked in Chromium only.
- **Bundlers other than Vite**, and the Angular CLI's own builder: the Angular run uses Vite with
  Analog's Angular plugin, which links packages the same way.
