# How this software is actually developed

Written in the shape of IEC 62304's process areas so that a manufacturer
assessing formancy as SOUP can see which of them are covered and which are not.
It describes what is actually done. Where a process area is absent, it says so.

Read [`MDR-CONTEXT.md`](MDR-CONTEXT.md) first: **the project does not operate a
quality management system, and this is not a claim of IEC 62304 conformity.**

## Summary against the standard's process areas

| IEC 62304 | Covered? | Where |
|---|---|---|
| §5.1 Software development planning | Partially | A written plan exists as the design document; it predates the code but is not a controlled QMS document |
| §5.2 Software requirements analysis | Partially | Requirements exist as the spec, the conformance fixtures and the quality budgets; not as a numbered requirements list |
| §5.3 Software architectural design | **Yes** | [the architecture documents](../architecture/01-introduction-and-goals.md) and [`../decisions/`](../decisions/) |
| §5.4 Software detailed design | Partially | In code and in comments, which are unusually dense about *why*; no separate detailed design documents |
| §5.5 Unit implementation and verification | **Yes** | Test-first development, with per-package coverage reported; the suite size is stated as a dated floor under [Verification gates](#verification-gates) rather than transcribed twice — this row said 1,155 while that one said 1,661, both written on one day |
| §5.6 Software integration and integration testing | **Yes** | Conformance suite across five implementations; integration tests against real PostgreSQL, among them every write whose answer depends on the isolation level, raced with the other request's transaction held open on the row and the deployment's sessions defaulting to `READ COMMITTED`, `REPEATABLE READ` and `SERIALIZABLE` in turn, PostgreSQL's ranking of the level the server's connections ask for above every default a deployment can set, measured rather than read, and the server's own start refusing connections a login trigger sets to another level ([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)); `@formancy/mcp`'s server tools run against a real `@formancy/server` with a key it minted, after stubs that asserted MCP's own idea of the server let its publishing and listing be refused by every server from 0.2.0 through 0.14.0, and with another author's publish placed after MCP's last request and before the server starts on the agent's, the client's window only, the server's own being placed after each of its reads by the server's suites, on the memory storage and on real PostgreSQL ([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)); a published package's shipped source may import only the packages it depends on at runtime or takes as a peer, formancy's own and third parties' alike, an import of a `node:` built-in aside, checked from its build entries ([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)) |
| §5.7 Software system testing | Partially | End-to-end verification performed manually and recorded; not automated end-to-end |
| §5.8 Software release | Partially | Released to npm from CI with provenance and a signed SBOM of what a consumer installs, checked before publishing, and the server image to GHCR signed by digest; the gates are mechanical and no human sign-off is recorded against a checklist. CI installs the packed tarballs into a project outside the workspace and runs them on every push to `main` (`test:e2e:install`); the release workflow repeats `build`, `typecheck`, `lint`, `format:check`, `test` and `check:pkg` and not that gate, nothing requires CI to have passed on the commit a tag names, and nothing re-checks a version once it is on the registry |
| §6 Software maintenance | **No** | Releases exist, and no maintenance process is defined for them — no support commitment, no backport policy, and no defined response time beyond `SECURITY.md` |
| §7 Risk management | Partially | [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md) identifies failure modes; no ISO 14971 file, by design |
| §8 Configuration management | **Yes** | Git, pinned dependencies, lockfile, immutable published schema versions |
| §9 Problem resolution | Partially | Defects are fixed with a regression test; no formal problem-report record |

## How work is done

### Test-first, with the test expected to fail first

Every behaviour is written as a failing test before the code that satisfies it,
and the failure is observed rather than assumed. This is not a stylistic
preference: a test that has never failed has not been shown to test anything.
The practice is visible in the commit history.

### Behaviour is specified once, as data

The most significant verification decision is that correctness is specified in
JSON fixtures and executed against **every renderer**: React, Angular, Angular
with Material’s controls, and Vue, each drawing the form in jsdom with the engine
under it ([0033](../decisions/0033-one-suite-n-drivers.md)). A behaviour is written once
and verified in each of them, and a renderer that deviates fails a test nobody
wrote against it specifically. The server's replay is not run by these fixtures. It
runs the same engine build and is verified by tests of its own, in
`packages/server-core` and `packages/server`.

What a fixture has no words for — a key at a time in a number, a file on its
way, where the focus goes — is one set of cases as well, in
`packages/renderer-suite`, which the React, the Angular and the Vue renderer each run
([0303](../decisions/0303-what-a-form-does-with-somebody-at-it-is-held-by-one-set-of-cases.md)).
A test stays with a renderer only where it is about that renderer.

The driver interface deliberately restricts element lookup to role and
accessible name ([0034](../decisions/0034-accessible-name-only.md)), which makes
accessibility a structural property of passing the suite rather than a separate
workstream.

### Adversarial review of the load-bearing packages

Packages whose failure would be expensive were reviewed adversarially — a
review whose brief is to find the defect, not to approve the change. This found
three critical defects that ordinary testing had not:

| Package | Defect found |
|---|---|
| `spec` | `diffSchemas` was blind to changes inside nested containers, so a breaking change could be classified as compatible |
| `conformance` | An assertion failing was confused with the driver crashing, so some failures presented as passes |
| `expressions` | An unmetered `split()` allowed a small expression to allocate without bound |

Each is recorded in the decision record for the area it affected. They are
listed here because a review process that has never found anything is not
evidence of quality.

### An automated reviewer comments, and decides nothing

Since 2026-12-20, CodeRabbit, a hosted service, has been installed to review pull requests
here and comment on them. A maintainer reads the comments and decides. They are not a verification gate and not
evidence:

- nothing fails when CodeRabbit finds something;
- a review it skips at its rate limit ends its check *neutral*, as on #399 and #400;
- neither the gates below nor the evidence table in the SOUP declaration counts it.

`.coderabbit.yaml` turns off what its defaults would have it do beyond commenting: write a
summary into a pull request's description, commit tests or fixes to the branch unasked, or
approve.
`apps/docs/src/coderabbit.test.ts` fails when one of those comes back
([0276](../decisions/0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md)). Its check
is not required, because no check is.

### Decisions are recorded with what enforces them

Every record in [`../decisions/`](../decisions/) carries a **Verified by** line
naming the test, lint rule, CI gate or database constraint that fails when the
decision is violated. Where nothing enforces a decision, the record says "Not
mechanically enforced" rather than implying otherwise. That field is what makes
the set auditable instead of aspirational.

## Verification gates

CI runs on every push to `main` and every pull request, on Node 26, the major the server's image
runs, and on no release older than `.github/node-version` names ([0285](../decisions/0285-ci-the-release-and-the-image-run-node-26-and-the-lowest-a-host-may-run-stays.md)), with a
frozen lockfile:

```
pnpm install --frozen-lockfile
pnpm build
pnpm build:web
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test:coverage
pnpm check:pkg
node scripts/verify-licenses.mjs
pnpm test:e2e:install
pnpm test:e2e:angular
pnpm test:e2e:vue
pnpm test:browser
```

Each gate exists for a reason that was paid for at least once:

- **`build`** — the Angular package is built with `ng-packagr` because the
  Angular Package Format requires partial-Ivy compilation; the TypeScript
  packages are built with `tsdown`. Two toolchains, budgeted deliberately
  ([0037](../decisions/0037-turborepo-over-nx.md)).
- **Container-backed integration tests** — the server's suite runs against a real
  PostgreSQL and, since the object store landed, a real Garage. Both exist for the
  same reason: the defects only appear against a real implementation. The S3 case
  is sharper than the database one, because the signing code is ours and Garage is
  the only thing in the repository that can say the signature is *right* rather
  than merely self-consistent — so that suite carries a case asserting a wrong
  secret is refused, without which the rest of it would prove nothing.
- **`build:web`** — composes the landing page, the playground, the docs and the
  Angular starter under one origin, which `build` does not do, and carries the check
  for root-absolute documentation links and for an app's asset URLs pointing outside
  where it is served, and for a page of the site's own build sent with an empty root or
  with a style attribute the site's policy would refuse
  ([0243](../decisions/0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md)).
  Added as a gate after it had existed for a while as a
  script nothing ran: two links resolving against the landing page instead of
  `/docs/` reached production, built cleanly all the way through, and were found
  in a deploy log. A guard that is not a gate is a comment.
- **`typecheck`** — carries part of the architecture. The isomorphic packages
  have no `@types/node`, so a Node import is a compile error rather than a
  review finding ([0008](../decisions/0008-layered-packages.md)).
- **`lint`** and **`format:check`** — every TypeScript and JavaScript file git holds but
  the generated schema validator, linted by `@eslint/js`'s recommended rules and typescript-eslint's type-aware ones, every
  rule at error, and checked against Prettier's format, read and never written: the rules
  the four formancy repositories share, which this repository publishes as
  `@formancy/code-style` ([0225](../decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)). The type-aware rules see
  what review missed: the day they first ran here they found five defects, among them a
  builder's button named "Remove [object Object]" and an admin pane that posted the outcome
  of pressing Submit instead of the answers, each fixed with a test that failed first. Run
  after the build, whose declarations those rules read, and by the release too.
  `apps/docs/src/lint.test.ts` holds which rules reach which files and that both workflows
  run both steps; each step was watched failing on a fault planted in a package's source on
  2026-10-30. What they do not show is that a finding is a defect, or that a disable
  comment's reason, which the rules require, is true.
- **`test`** — **over 1,600 tests**, the server's integration suites among them
  against a real PostgreSQL instance through Testcontainers. Versioning defects only manifest
  against real SQL semantics, so a mocked database would not find them. The
  figure is a floor rather than a count: it was 1,661 when measured on
  2026-09-26, and an exact number here goes stale on the next commit that adds
  a test — which happened to this line twice while it was being corrected.
  Stating the floor is what makes it true tomorrow as well
  ([0060](../decisions/0060-documentation-is-checked.md)). A manufacturer who
  needs the exact figure for a pinned version should read it from that
  version's CI run. Among them is a property that walks forms by random roads and asks the
  server's replay to judge as the browser did (`packages/core/src/replay.test.ts`, hazard A2).
  Its seed is random on every run, so two runs of one commit walk different roads; a failure
  prints the seed and a shrunk walk, which is what makes a red run reproducible.
- **`check:pkg`** — `publint` and `@arethetypeswrong/cli` with
  `--profile esm-only`, because broken exports maps are the commonest way a
  multi-framework library fails in somebody else's application
  ([0038](../decisions/0038-esm-only.md)). It runs for **every** published
  package: three of them were on a weaker check than their twelve siblings until
  somebody counted, two with no `attw` at all and one with no check whatsoever.
  `attw` runs wherever there are types to resolve; `@formancy/themes`, which ships
  stylesheets, and `@formancy/code-style`, which ships one JavaScript module, have
  none, and run `publint` alone (`apps/docs/src/published-packages.test.ts`).
- **`test:e2e:install`** — the tarballs `pnpm pack` produces, installed into a
  plain npm project which is then type-checked with `skipLibCheck` **off**, run
  under Node, and built with Vite. Every other gate runs *inside* the workspace,
  where a sibling resolves a package through a symlink to its source directory —
  so an `exports` map that is wrong for a real consumer can be right for every
  test here. That is not hypothetical: `@formancy/builder-angular` shipped with
  no `exports` at all for four releases, and its own ninety-five tests could not
  see it because they import by relative path
  ([0096](../decisions/0096-two-builders-one-session.md)). Verified by breaking
  it three ways — an entry point removed, an `exports` path pointing at a file
  the tarball does not contain, and a runtime assertion inverted — and watching
  each one fail. It runs once per React version in `compatibility.json` — the lowest the
  peer range admits and the newest — and renders a form with that React under Node, since the
  bundle it builds is never executed ([0134](../decisions/0134-the-versions-it-says-are-the-versions-it-runs.md)).
  It also runs the installed `formancy` bin, which prints the type of a fixture form's
  submissions, and type-checks that type and a consumer of it against the installed
  `@formancy/spec` — the one place a command is run from its tarball. Watched failing with
  `SignatureAnswer` taken out of the spec's exports
  ([0190](../decisions/0190-a-form-has-a-type.md)).
  And it lints a file of that project with the packed `@formancy/code-style`, its
  dependencies installed by npm and its peers, ESLint and Prettier, at the newest each
  range admits, and formats with its options: the file's floating promise is reported by a
  type-aware rule alone, so only once every plugin has loaded and typescript-eslint has
  built the project's program.
- **`test:e2e:angular`** — the Angular packages' equivalent, once per Angular version in
  `compatibility.json`: the tarballs installed into an Angular project at that version, with
  Material at the same one, built by that project's own Angular and run in Chromium. The
  install test above cannot: an Angular package is consumed by an Angular build, whose linker
  is the consumer's. Its project holds `vitest`, an optional peer of `@angular/build` that it
  never installs, at 4.1.11: on 2026-10-16 npm 10.9 could not resolve Angular 22.0.0's range
  otherwise, so the lowest Angular is tested with an override a consumer's project will not have
  until vitest publishes a whole set, and the override goes when the test passes without it. The engine and the server also run once per Node version, in CI's `node` job
  ([0134](../decisions/0134-the-versions-it-says-are-the-versions-it-runs.md)), and a test
  holds the lowest to the Node every package they install declares, read from the lockfile
  ([0256](../decisions/0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)).
- **`test:e2e:vue`** — the Vue package's, once per Vue version in `compatibility.json`: the tarballs
  installed into a Vue project at that version, read by that project's own `vue-tsc` with
  `skipLibCheck` off, drawn to HTML where there is no document, built, and run in Chromium under a
  content security policy that makes no code from text. It checks the components the documentation's
  page on Vue shows as well, taken from the page. Its first run found that the package declared a
  Vue its declarations do not fit
  ([0305](../decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md)).
- **The contributor agreement**, in a workflow of its own rather than in the list
  above, because it is not a `pnpm` script and needs no install:
  `node scripts/check-cla.mjs` reads the commit authors of a pull request and
  fails naming any the record in `.github/cla/signatories.json` has no signature
  for ([0098](../decisions/0098-the-cla-is-checked-in-the-repository.md)). Added
  a week after [0069](../decisions/0069-contributions-under-a-cla.md) decided the
  agreement, which had written down that until a check existed the terms were
  "stated and unverified". Verified by ten mutations, each observed failing the
  case meant to catch it — among them a fail-open on a commit range the check
  cannot read, which is the one that looks like success.

- **`test:browser`** — the composed site loaded in Chromium at viewports from 320
  pixels to a laptop, asserting what jsdom cannot represent: that nothing scrolls
  sideways, how many columns the pane row computes, and the computed `touch-action` of both
  renderers' signature surfaces with and without a theme
  ([0102](../decisions/0102-what-jsdom-cannot-see-is-checked-in-a-browser.md)).
  It also opens the admin from the server that serves it, over a store in memory, and uses it: a login,
  a form published, a response, its CSV, with what came of the publish and of the response inside the window, no refusal by the page's policy and no other host asked,
  and CI's `container` job asks the built image for the page and its script
  ([0291](../decisions/0291-the-server-serves-the-admin.md)).
  It also reads the stylesheets the composed site serves, before opening a page, and
  fails on `:dir()` rewritten as a list of languages — a file check rather than a
  browser one, placed here because this is the gate that runs on what
  `pnpm build:web` produced
  ([0123](../decisions/0123-the-builder-reads-right-to-left.md)). And it opens the Angular
  page and waits for the starter inside its frame to render, the one thing on the site jsdom
  cannot load at all
  ([0136](../decisions/0136-the-angular-page-runs-the-starter.md)), then opens the starter
  itself and asks whether Material's labels are drawn in a Roboto face the document loaded,
  and whether the builder and the controls Material does not draw resolve to Material's own
  colours ([0142](../decisions/0142-the-angular-starter-is-dressed-in-materials-tokens.md)),
  and whether its date field shows a calendar button, read from the pixels at the end of the
  input because the button is a pseudo-element the cascade will not describe
  ([0149](../decisions/0149-a-material-date-keeps-the-platforms-calendar-button.md)).
  And it drags on the playground's preview: it measures the space between two stacked fields
  and between two top-level sections, asks what a browser reports under it, drops a node there
  in both renderers' markup and reads back where it landed
  ([0146](../decisions/0146-a-drop-between-two-nodes-is-read-from-where-they-were-drawn.md)),
  and that afterwards as much of the preview can be picked up as before, as can a field a
  rule has just shown, a static text and a repeater
  ([0150](../decisions/0150-every-field-an-arrangement-places-names-itself.md); [0148](../decisions/0148-the-arrange-surfaces-marks-follow-the-dom.md)).
  And since 2026-10-09 it **records every request**, which is not a question about layout at
  all and needed a browser for the same reason — jsdom, as every suite here runs it, fetches
  nothing: the landing page, the
  templates, the Angular page with its frame, the playground and one page of the documentation
  are opened with every request routed through the gate, and any addressed to another origin
  is aborted and named, as is a `preconnect` or `dns-prefetch` hint to another host. Aborted
  rather than let through, so the answer does not depend on the runner's network. It also asks
  whether each page's text is drawn in a face the document loaded and whether the playground's
  editor arrived, so a page that dropped what it used to fetch elsewhere cannot pass, and
  whether the playground's content security policy refuses a picture and a connection on
  another host. Committed before the fix and watched failing on `main` against Google Fonts
  and jsDelivr ([0154](../decisions/0154-the-website-makes-no-request-to-any-other-site.md)).
  Since 2026-11-04 it also reads, after each page, every cookie, storage key and IndexedDB
  database the browser holds, and fails on one the privacy notice does not name, and on a key
  it allows that `/privacy/` does not name
  ([0232](../decisions/0232-the-website-keeps-nothing-in-a-browser-the-privacy-notice-does-not-name.md)).
  With nothing allowed it failed on the documentation's theme key, and it named a cookie, a
  session key and a database the built landing page was made to write.
  Since 2026-10-10 it also opens the playground a second time and carries a model's turn
  through its relay in each builder, React and then Angular — describe a change, copy the
  request with the clipboard granted to the page's own origin, paste an answer, review and
  apply — with every request the page makes on the way counted the same, and each step that
  did not happen named
  ([0160](../decisions/0160-a-person-carries-the-models-turn.md)). And it compares where the
  playground's two builders put the prompt box and the language chooser, on the starter and on
  a demo with no suggestions, because the Angular builder's element for them is in the
  document on every demo and the room around a list once sat on it. Since 2026-10-11 it
  compares the two builders whole: five views of the starter, opened in each builder, with
  every part found by `data-formancy-part` and its box relative to the builder pane required to
  be the same in both. Written before the fix and watched failing against formancy.ai as
  deployed, where the Angular builder's translation table sat in the narrow column
  ([0174](../decisions/0174-the-builders-hosts-take-no-part-in-layout.md)). Since 2026-11-05
  it serves the composed site under the headers formancy.ai is served with, for its own
  origin, and fails on anything their policies refuse, heard from every page any of its
  modules opens. It also opens every page the site holds and searches the documentation. A
  second, report-only policy on the playground, with no inline style, must hear only Monaco.
  It checks that the `_headers` the build wrote is what the same rules state for formancy.ai.
  Run first under one strict policy in report-only mode, to measure what each section needed,
  it found two of the product's styles written where such a policy refuses them, and each
  planted fault failed it ([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)).
  Since 2026-11-26 it opens the landing page and the paid modules' product pages at the widths
  the playground is measured at and down to 320 pixels, and fails on a page that scrolls
  sideways, a control off its edge, a box in a module's example that clips what it holds, a word
  in one under 10 pixels, the modules' cards two in a row with the third alone, and a product
  page sent without its words in the HTML or whose markup the browser had to correct; each
  failed once on a fault planted for it
  ([0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).
  Since 2026-11-26 it also fails on a part of a product page left alone in half a row; that
  check failed once with the status left so
  ([0245](../decisions/0245-a-product-page-says-what-its-module-makes-and-does-and-leaves-what-it-does-not-do-yet-to-the-modules-own-pages.md)).
  It also opens every page the site's build renders to static HTML, the landing page, the
  templates gallery and the Angular page among them, and fails on one the browser drew again
  instead of taking over the markup it was sent, or that threw or logged an error doing it; it
  failed once on a landing page built with a reading rendered from `typeof window`
  ([0243](../decisions/0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md)).
  Since 2026-12-16 it also opens the playground at 320 pixels and works its *Viewing as* switch
  from the keyboard: the switch lies inside the form pane and shows all of the viewer it names,
  ArrowDown chooses a reviewer and the form, drawn with React and with Angular, shows the note only a reviewer is shown, and
  ArrowUp takes it away, with the keyboard left in the switch while the form is built again
  and the line describing it inside the pane. The width check failed on a select squeezed to 40 of
  the 120 pixels its words need, the keyboard checks with the switch's handler emptied, and the
  focus check with the switch remounted on every choice
  ([0265](../decisions/0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md)).
  **A different kind of test from the rest of this list**, and the reason is
  structural rather than a coverage gap: jsdom applies no CSS, resolves no media
  queries and performs no layout, so every box measures zero and every cascade
  question has no answer. Two defects shipped through every other gate in one
  week for exactly that reason. Verified by reverting both of them and watching
  this one redden, which is the only evidence that mattered. Deliberately no
  pixel baseline: the renderers ship no styling, so a baseline would be testing
  demo CSS, and a baseline is a file somebody updates when it goes red. A check
  that reads pixels, as the Material starter's date button's, the switch's (D7b), the
  chosen checkbox's and radio's and a rating step's (D7c), and every chosen control's and a
  typeahead's active row's under forced colours (D7d) do,
  compares them with a number or with a picture
  taken in the same run, never with a kept one
  ([0277](../decisions/0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md)).
  All but the first read a control's pixels by one module, `scripts/seen-in-pixels.mjs`, which
  holds their thresholds, the keyboard held to a line along every side, and for the checkbox's,
  the rating step's and the forced-colours checks what a state is held to, a line along a side,
  half as much chosen, and a faint cell still under the line, and what tells a control chosen from
  it not chosen, and for those three and the switch's that the pixel a count turns on changes
  clearly, so they cannot come to mean different things by *seen*, or by *ink*; the checkbox's and
  the rating step's ask a control both disabled and invalid the same questions, against the same
  states, by `scripts/disabled-and-invalid.mjs`;
  and the chosen controls', the rating step's and the typeahead's take or read their pictures by one more,
  `scripts/control-pictures.mjs`, so they cannot come to differ in how a picture is taken.
  Since 2026-12-22 it also reads the site's own pages laid out, by
  `scripts/site-layout-browser-test.mjs`: what stands under the landing page's plan stays where it is at five widths, whoever is sent
  through it; a question of the builder on that page is dragged beside another at four, and nothing under it moves; tabbing backwards up three pages to the bar with no focused control
  under it; and every page the build makes, and every frame on one, still under reduced motion.
  The last two failed on `0.16.0`'s build before the fix. And its sideways
  checks scroll instantly, where a smooth scroll read back at once had read 0 on a landing page
  that slid 188 to 209 pixels at 1280
  ([0281](../decisions/0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md),
  [0316](../decisions/0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md)).
  From the same day it reads the documentation laid out too, by `scripts/docs-browser-test.mjs`. On
  its home page, the self-hosting page, the schema page and the spec reference, at six widths and at
  the browser's text size and twice it: nothing to scroll sideways and the header whole; and at
  twice the size, at the three widths of those with a sidebar beside the text, a column wide enough
  to read. On the self-hosting and schema pages, at a phone's width: each table exposed as a table,
  in a named group the keyboard moves, with a shadow where its columns run on. On the self-hosting
  page: the contrast of links, on paper too, the current page, a selection, in code too, and the
  focus ring in both themes; and on the spec reference that of a link in a note. On the
  self-hosting, schema and logic pages: code that does not scroll sideways at 1280 unless its source
  says so. And on the home, logic and templates pages: no link out refused by the page's own policy when
  the pointer passes over it, with the site answered from the build at formancy.ai's address. Each
  failed on the build before the change or with the fault put back
  ([0283](../decisions/0283-the-documentation-takes-the-sites-accent-and-faces-and-a-wide-table-scrolls-in-a-named-box.md)).

**None of these gates is mechanically required.** A ruleset protects `main`
against deletion and force-pushes, read from GitHub's API on 2026-10-18 and again
on 2026-12-21, and it requires no check to pass, so every gate reports and a
maintainer decides. That is
recorded in [§11.6](../architecture/11-risks-and-debt.md) rather than left to be
inferred from the fact that the gates exist.

Additionally, performance budgets are measured rather than asserted: a
keystroke on a large form at ≈0.54 ms against a 1 ms budget, re-measured
2026-10-19, and cold graph compilation at ≈1.7 ms against a 30 ms budget.

## Configuration management

- **Source control.** Git, with the complete history. Every decision record
  points at code that exists at the commit it describes.
- **Dependencies.** Pinned through a pnpm lockfile and a workspace catalog, so
  a version such as the TypeScript pin exists in exactly one place with the
  reason written beside it ([0039](../decisions/0039-pin-typescript.md)).
- **Updates of dependencies.** GitHub lists an advisory its database has reviewed on anything the
  lockfile holds, not one only a project's own repository has
  ([arc42 §11](../architecture/11-risks-and-debt.md)), and Dependabot opens a pull request for it where it can; once a
  week it offers ordinary updates that have been out a week, and the next Node of
  the server's image, which no advisory reaches, the day after it is out
  ([0284](../decisions/0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md)).
  It merges nothing: its pull request passes the gates every other does, but for
  the upload of the coverage, which needs a secret the bot is not given. Where no
  release of a package asks for a fixed version, the workspace overrides it, and
  `apps/docs/src/overrides.test.ts` fails once the override is no longer needed.
- **CI actions.** A third-party GitHub Action runs pinned to a commit hash, with
  its tag in a comment, because a tag can be moved to other code that would then
  run with the workflow's secrets. `apps/docs/src/workflow-actions.test.ts` reads
  every workflow and fails on a third-party action named by tag; GitHub's own
  `actions/*` and `github/*` are exempt. GitHub's own run at or above the first
  major of each that runs on Node 24: Node 20 was removed from GitHub's runners
  on 2026-09-23, and an action declaring it is run on Node 24
  ([GitHub's notice](https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/)).
  The same test fails on one of GitHub's below that major, on one it states no
  such major for, and on one named by a branch, which names no major; it failed
  on every use of `actions/checkout@v4`, `actions/setup-node@v4` and
  `actions/cache@v4` on `main` before they moved to v7, v7 and v6. It refuses a
  workflow the YAML parser cannot read whole, or one using an alias, rather than
  reading either as no steps. It does not read a third party's runtime; none of
  those in `release.yml` declares Node 20 at the commit it is pinned to, read on
  2026-12-22. And it fails where the Cosign that signs a release is not named by its
  version, since the installer's own default moved to a new major
  ([0286](../decisions/0286-the-release-signs-with-a-cosign-it-names-and-stays-on-2-until-3-has-signed-without-a-key.md)).
- **The checkout's token.** A checkout in a job whose token can write leaves no
  credentials on disk, `persist-credentials: false`, unless the line says why it
  keeps them. The release's last job can write the repository, and nothing
  there needs git to authenticate. The same test fails on a checkout that keeps them
  without a reason, and failed on the release job before the change.
- **What a job with rights runs.** A job whose token can write runs nothing that came with a
  dependency: no install, build or test, and nothing fetched to be run but the pnpm this
  repository names. The server's image is built in a job of its own, and its Dockerfile
  installs and builds inside BuildKit's container, which is handed neither the job's identity
  nor its tokens. The release is built, tested and listed by jobs that can read the
  repository and no more, and those that sign, push and publish compare what they are handed with
  digests that are an output of the job that made it. The same test fails on any of it,
  and on an action in `release.yml` that is not pinned to a commit
  ([0309](../decisions/0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md)).
  A pull request that changes the workflow, or a script it runs, runs it up to the jobs that sign, push and publish.
- **What each of those jobs may do.** GitHub gives an identity to a job and npm takes it from any step
  of one, so signing, the image, npm and the GitHub release are a job each, with the rights it
  needs and no other, and the job npm is set to trust runs no action but GitHub's own
  ([0318](../decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
  The same test holds each job's rights, what those two run and the order, which leaves npm, where nothing is
  taken back, after the signature and the image. It failed on the one job they were.
- **A scheduled check, not a gate.** `product-pages.yml` runs once a day and on
  demand, never on a pull request, and fails when a paid module's product page,
  read from its file on `main`, names another release than the module's latest
  on GitHub, when the latest cannot be read, and when formancy.ai serves the page
  with another release than its file; a served page it cannot read is a warning
  naming the answer's status
  ([0278](../decisions/0278-a-product-pages-release-is-read-from-its-file-and-the-served-page-only-where-it-can-be-read.md)). A module is released from another
  repository, so nothing in a pull request here can see the page fall behind;
  the run says so the morning after
  ([0273](../decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)).
- **The publishing token.** `NPM_TOKEN` is a secret of the `npm` environment, not
  of the repository, so GitHub hands it only to a job that names the environment
  ([0176](../decisions/0176-the-npm-token-is-a-secret-of-the-npm-environment.md)).
  `apps/docs/src/npm-token-environment.test.ts` reads every workflow and fails on a
  job that reads the token without naming it; it failed on the release job before
  the change. Which refs the environment admits is a repository setting nothing in
  the tree can read: on 2026-10-18 it admits `v*` tags only, read back from GitHub's
  API after a rule admitting `main` as well, which no document recorded, was
  removed.
- **The publisher npm trusts.** Every published package trusts a run of
  `release.yml` in the `npm` environment to publish it, by npm's trusted
  publishing, which pnpm tries before the token
  ([0230](../decisions/0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)).
  The same test fails when the job that publishes is not in `release.yml`, does
  not name the environment, or cannot ask for an OIDC token; it failed on each.
  What npm trusts is held by the registry, which drops a trust no release has used within
  two days, so it is set on the day of a tag. The release asks npm for every package before it signs
  anything, and a no is a warning while there is a token to go on with (0318). No release has published
  through it yet, so the token is what a release has been shown to publish with.
- **Generated artefacts.** The ahead-of-time schema validator is committed and
  stamped with the hash of the schema it was generated from, so a stale artefact
  is detectable rather than silent ([0040](../decisions/0040-no-eval.md)).
- **Data format versions.** Published form versions are immutable, enforced by a
  database trigger ([0025](../decisions/0025-immutability-in-the-database.md)),
  and submissions never migrate. This is configuration management applied to
  user data rather than to source, and it is the part that cannot be retrofitted.

## Change control on the data format

The spec carries its own version, independent of the packages
([0009](../decisions/0009-independent-spec-version.md)). Version `"1"` is
**frozen** as of 2026-09-20 ([0042](../decisions/0042-freeze-the-spec.md)) and
version `"2"` as of 0.2.0 ([0051](../decisions/0051-spec-2-adds-types.md)): a
document that validates today keeps validating, in either version, save one that keys a field
`__proto__`, which no release could store an answer under
([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). Version `"3"` is
**frozen** as of 2026-09-29 with 0.3.0, and carries `signature`, the `tagpicker`
widget and the `check` and `skip` rule kinds
([0088](../decisions/0088-spec-3-freezes-with-four-constructs.md)). Version `"4"` is
**frozen** as of 2026-10-09, first released with 0.4.0, and carries the `ranking` and
`matrix` field types, the `rating` and `slider` widgets and the `step`, `mask` and
option `image` properties ([0140](../decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)). Version `"5"` is
**frozen** as of 2026-10-27, first released with 0.8.0, and carries properties only — a field's
`description`, `autocomplete`, `placeholder`, `default` and `shuffle`, an option's `exclusive` and
`keepPlace`, and a rule's `message` ([0201](../decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)). Version `"6"` is
**frozen** as of 2026-11-16, first released with 0.14.0, and carries one property, a `time`'s or a
`datetime`'s `precision` ([0239](../decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)). Version `"7"` is
**frozen** as of 2026-12-18, first released with 0.15.0, and carries the `suggest` and `offered`
rule kinds and an offered rule's `option`, a sourced list's `optionsReads`, a `number` field's
`grouping` and `decimals`, and, in a rule, `dec` of a number, `round` with a rounding mode,
`roundSignificant` and `hasRole` ([0269](../decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)). No version is open:
a construct needing one opens version 8, `apps/docs/src/claims.test.ts` fails while MIGRATIONS calls
any version open, `spec-version.test.ts` fails on a type that belongs to no version's list,
`version-ledger.ts` does not compile with a property that has no version, and
`packages/core/src/call-versions.test.ts` fails on a call added after version 6 that a version 6
document could make and still publish. Version 2 is
a superset — it adds field types and layout kinds and removes nothing — so a
version 1 document is also a valid version 2 document, while a version 1 reader
refuses a version 2 document rather than ignoring the parts it does not know.
A spec change from here is a
major event, documents are rewritten forward by an explicit migration, and
**submissions never migrate** — they stay bound to the version that produced
them.

The three semantics the freeze waited on are themselves an example of the
lifecycle working: each was a question that could only be answered by building
the renderer and server that would reveal it, and each was answered before the
version was committed to rather than guessed at beforehand.

Breaking changes before 1.0 may land in minor releases and are documented in
`MIGRATIONS.md`.

## What is absent

Stated plainly, because a gap named is more useful than a gap implied:

- No quality management system, certified or otherwise.
- No software development plan as a controlled document predating the code.
- No numbered software requirements specification with traceability to tests.
  Traceability exists in substance — a fixture names the behaviour it verifies —
  but not as a matrix.
- No formal problem-report and resolution record. Defects are fixed with a
  regression test and described in the commit.
- No formal release *review*. Releases are cut from CI and the gates are
  mechanical — tests, typecheck, the lint rules and the format, package linting,
  licence presence, tag-to-manifest version agreement, and an SBOM that names every
  package published and what each declares, checked before publishing
  ([0187](../decisions/0187-the-sbom-describes-what-a-consumer-installs.md)) — but
  no human sign-off is recorded against a checklist. See
  [`RELEASING.md`](../../RELEASING.md).
- No manual accessibility audit and no published VPAT.
- Nothing verifies a release **after it is published**. `test:e2e:install` packs
  the tarballs and installs them into a project outside the workspace, which is
  most of this gap closed — but it talks to no registry, so a release that packed
  differently from `pnpm pack` would still slip through, and nothing re-checks a
  version once it is on npm. The two Angular packages are also outside that gate:
  consuming one needs the Angular build toolchain rather than an import, so
  `apps/playground` building them from the workspace is what covers them.
- The container image's SBOM describes the npm packages the server runs, and not what the
  admin in the image is built of, which `SOUP-DECLARATION.md` names, nor the base image or
  its system packages, so a manufacturer characterising the container has a part of
  what they need — and that half at the versions a consumer of the npm packages
  resolved on the release day, which the image, built from the lockfile, need not
  hold. The release's SBOM names no peer, `@tiptap/extension-list`, which a
  consumer's npm installs for `@formancy/tiptap`, among them
  ([0187](../decisions/0187-the-sbom-describes-what-a-consumer-installs.md)). The
  signing side is done: the image goes to GHCR signed by
  digest with the SBOM attached as an attestation, and each npm tarball carries a
  SLSA v1 provenance attestation, all keylessly — there is no private key to
  protect or leak.

A manufacturer needing any of these for their classification must either supply
it themselves as part of their own SOUP evaluation, or treat its absence as a
reason not to use this software.

### Template examples as verification inputs

Starter templates carry fictional samples and scenario expectations alongside their
JSON documents. The docs test task runs those scenarios in client and server modes;
the site and playground tasks exercise their presentation. The existing browser gate
also verifies built gallery navigation, downloads, modal focus and phone/desktop
layout. These are software checks of the supplied examples, not domain approval of
the template content.
