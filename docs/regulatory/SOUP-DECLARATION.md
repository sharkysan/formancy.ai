# SOUP characterisation

Written for a manufacturer who is incorporating formancy into a product
developed under IEC 62304, and who therefore has to record what this software
is, what it needs, what it is known to get wrong, and what evidence exists that
it works. Read [`MDR-CONTEXT.md`](MDR-CONTEXT.md) first.

**This document describes version `0.21.0`.** Everything below is true of that
version and of no other. Pin an exact version; a range is not characterised
software, and neither is `latest`.

## Identity

| | |
|---|---|
| Name | formancy |
| Supplier | the formancy project (open source) |
| Licence | Apache-2.0 for every package ([0002](../decisions/0002-apache-2-0.md)) |
| Source | this repository, in full, including tests |
| Package version | `0.21.0`, published to npm under the `@formancy` scope |
| Spec version | `"7"`, **frozen as of 2026-12-18 and first released with 0.15.0** ([0269](../decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)) — the version this release writes and the one this document characterises. Versions `"1"` ([0042](../decisions/0042-freeze-the-spec.md)), `"2"` ([0051](../decisions/0051-spec-2-adds-types.md)), `"3"` ([0088](../decisions/0088-spec-3-freezes-with-four-constructs.md)), `"4"` ([0140](../decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)), `"5"` ([0201](../decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)) and `"6"` ([0239](../decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)) are frozen too and stay readable, so a deployment pinned to any of them is characterising a settled format. No version is open: a construct needing one opens version `"8"`. What each version added, and what freezing one costs, is in [`MIGRATIONS.md`](../../MIGRATIONS.md) |
| Development stage | beta. 0.1.0 was the first release and predates spec versioning: it pins documents to version 1 and refuses anything later rather than ignoring the property. 0.2.0 reads version 2; 0.3.0 reads version 3; 0.4.0 reads version 4 and **writes** it by default, so a form authored here is refused by a reader pinned to 0.3.0 — loudly, which is the point. 0.5.0, 0.6.0 and 0.7.0 read and write version 4 as 0.4.0 does, so the four read each other's documents, save one that keys a field or a matrix row `__proto__`, which 0.7.0 refuses ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). 0.8.0 reads version 5 and **writes** it, so a form authored with its builder is refused by a reader pinned to 0.7.0, as 0.4.0's was by 0.3.0. 0.9.0 to 0.13.0 read and write version 5 as 0.8.0 does, so the six read each other's documents. 0.14.0 reads version 6 and **writes** it for every new form, whether or not a field declares a `precision`, so such a form is refused by a reader pinned to 0.13.0, as 0.8.0's was by 0.7.0. 0.15.0 reads version 7 and **writes** it for every new form, whether or not the form uses anything version 7 adds, so such a form is refused by a reader pinned to 0.14.0, as 0.14.0's was by 0.13.0. 0.16.0 to 0.21.0 read and write version 7 as 0.15.0 does, so the nine read each other's documents, save one of the kinds refused from 0.18.0 on (*new in 0.18.0*, below) and one with a rule that goes through a list written empty, `[].exists(e, e == 2)`, which a reader before 0.20.0 refuses |
| Integrity | each tarball carries a SLSA v1 provenance attestation issued by GitHub's OIDC identity for the workflow run that built it, plus a registry signature. Verify with `npm audit signatures`. The server image is published to GHCR and **signed by digest**, with the SBOM attached as a CycloneDX attestation — verify with `cosign verify` and `cosign verify-attestation` against the digest rather than the tag, since a tag is mutable. From 0.9.0 the release also attests the image with GitHub's build provenance, verified with `gh attestation verify`; every earlier image carries BuildKit's provenance inside its index and none of GitHub's ([0209](../decisions/0209-the-image-carries-githubs-build-provenance.md)). There is deliberately no `latest`, for the reason this table gives two rows down. The pipeline is described in [`RELEASING.md`](../../RELEASING.md) |

The two version lines are independent and both matter. The package version
governs the code; the spec version governs the *documents and stored
submissions*, which is the artefact with real switching costs.

> **A manufacturer must pin the spec version as well as the package version.**
> Each version is a superset of the one before it: it adds field types, layout kinds
> and properties, and removes nothing, so a document characterised under version 1 is
> unchanged and still valid under every later one — save one that keys a field or a matrix
> row `__proto__`, which every release since `0.7.0` refuses in every version, since none could
> store an answer under it ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).
> But a reader that speaks only one version cannot read a document written against a later
> one — the failure is a validation error rather than a silent one
> ([0051](../decisions/0051-spec-2-adds-types.md)). This document characterises the released
> package, which writes version 7.
>
> **The data format is stable; the code is not.** Every released spec version — 1 to 7 — is
> frozen, so a form document written against any of them, and the submissions stored against
> it, keeps its shape ([0269](../decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)). A
> deployment pinned to any of them is characterising a settled format whatever the source
> does next. The *packages* are pre-1.0 and their APIs will still change. A manufacturer
> should read the two version lines separately: the one that governs stored
> data is settled, the one that governs the software is not.

## Intended function

formancy renders data-collection forms from a JSON document, evaluates
conditional logic and validation rules against the answers, and — in the
server packages — stores submissions bound immutably to the exact form version
that produced them.

It is **general-purpose**. It has no clinical intended purpose, no notion of a
patient, and no domain knowledge of anything a form might collect.

What it does **not** do, and must not be assumed to do:

- It does not decide whether collected data is clinically meaningful, only
  whether it satisfies the rules the form author wrote.
- It does not identify or authenticate the person filling in a form. That is
  the surrounding application's responsibility.
- It does not provide an audit trail of who saw a submission unless the server
  packages are deployed and audit logging is configured.
- It does not encrypt data at rest. That is the database deployment's job.

## Required environment

| Layer | Requirement |
|---|---|
| Runtime (engine, spec, expressions, builder-core) | Any ECMAScript 2023 environment. **No DOM and no Node APIs are used** ([0008](../decisions/0008-layered-packages.md)). `builder-core` additionally uses the ECMA-402 `Intl.PluralRules` and `Intl.ListFormat` for the builder's own words ([0114](../decisions/0114-the-builder-speaks-the-authors-language.md)), and so does `core`'s second entry, `@formancy/core/words`, for the renderers' own words in the form's language ([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)); the engine itself does not. `spec`'s `numberSeparators` asks `Intl.NumberFormat` for the separators a locale writes Latin digits with, once per form where the host gives none, and nothing else formats a number through `Intl` but a file's size in the words ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)). Every current browser and the official Node builds carry the locale data; a runtime without data for the builder's or the form's language — Node built with `small-icu` — words counts and joins lists in English, writes numbers with English separators, and says nothing. The separators are the runtime's locale data, not this package's: `de-CH` groups with a straight apostrophe on Node 24.21 (ICU 78.3, CLDR 48.0), and an entry takes the typographic one, U+2019, as the same separator. A rule's `dec` of a number, in spec 7, reads the runtime's shortest text for the double: ECMA-262 requires the fewest digits that read back to it and only recommends the nearest where more than one last digit would do, so that a browser and the server read one double alike rests on that recommendation, which V8 on Node 24.21 follows — the smallest double, which every text from `3e-324` to `7e-324` reads back to, prints as `5e-324` — and which was measured on no other engine ([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)) |
| Runtime (server) | Node.js `>=22.19.0`; tested on 22.19.0, 24 and 26, the engine and the server's integration tests included ([0134](../decisions/0134-the-versions-it-says-are-the-versions-it-runs.md)). **On Node 26, 26.15.1 or newer**: every 26 before it has CVE-2026-143945, under *Known anomalies*. The run on 26 asks for 26.15.1 or a later 26 since 2026-12-23. Before that it asked for 26 and was given what the runner had: `0.15.0`, `0.16.0` and `0.16.1` were each tested on 26.15.0, read from their runs, though `0.16.1`'s image runs 26.15.1. 22.19.0 is the highest Node any package the engine and the server install declares, undici's, and a test fails when one declares more ([0256](../decisions/0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)). `0.14.0` declared `>=22.12.0` and was tested on 22.12.0, which its image runs; installed afresh from npm it does not start below 22.15, under *Known anomalies*. The published image runs Node 26.15.1 on Alpine 3.25 at the digest of its tag's index, in both stages, held by a test to an exact release inside that range, of a major the `node` job runs the server's suites on ([0259](../decisions/0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md)); `0.14.0`'s runs 22.12.0 |
| Renderer (React) | React `^19.0.0` (peer dependency) |
| Renderer (Angular) | `@angular/core` and `@angular/common` `^22.0.0` (peer dependencies of the renderer and of `@formancy/builder-angular`; `@angular/common` declared from `0.16.0`, under *Known anomalies*), zoneless change detection. **Under a strict `style-src` Content Security Policy this package needs Angular's `ngCspNonce`**: it ships one component stylesheet, `:host { display: contents }`, which takes the recursing layout component's host element out of the box tree so a consumer's grid sees the same children it sees in React ([0073](../decisions/0073-a-host-element-is-not-a-layout.md)). Without it a table layout collapses to one column. `@formancy/angular/material` additionally needs `@angular/material` and `@angular/cdk` `^22.0.0` — optional peers, tested against 22.3.3 — and a Material theme of the application's choosing ([0132](../decisions/0132-material-draws-what-it-has-an-equivalent-for.md)) |
| Renderer (Vue), from `0.18.0` | Vue `^3.5.2` (peer dependency), and not Vue's compiler: the templates are compiled before the package is published, so a policy that makes no code from text does not concern it. A host whose bundler does not set Vue's own build flags is told so by Vue on the console. Drawing on a server and taking that over in the browser are tested in jsdom, and no framework round it is ([0305](../decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md)) |
| Database (server only) | PostgreSQL 17 or 18, its sessions at any default isolation level: every connection the server writes on asks for `READ COMMITTED` as it starts, which PostgreSQL ranks above a `default_transaction_isolation` set on the server, the database or the role, before or after the server started — measured on 17.11, not on 18 ([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)). The parameter must reach PostgreSQL and nothing may set the level after it: the server asks one connection, once, at start, whether it started at `read committed`, and refuses to start if not, which is what a connection pooler that drops startup parameters it does not know, or a login event trigger that sets the level, leaves. A pooler that refuses such a parameter refuses the server's connections. No pooler was run; the database's or the role's own default kept at `READ COMMITTED` holds whatever a pooler does. A `DATABASE_URL` whose query string gives `default_transaction_isolation` or `statement_timeout` a value other than the one the server's connections ask for is refused before the server connects, by the parameter's name: postgres.js lays an address's parameters over the ones the server's connections set (D19). `0.14.0` asks for the level on none of its connections and starts on either, under *Known anomalies*. Every start replaces the schema's two triggers with `CREATE OR REPLACE TRIGGER`, which PostgreSQL has from 14: a start on a database already made was run on 17.11 and, once and not in CI, on 18.6. A start also refuses a database first made by `0.1.0` whose `forms.access_submit` holds a value other than `authenticated` or `public`, written around the server, naming the forms by path and changing nothing, since it cannot give that column the check a newer database has until the value is corrected — run on 17.11 and, once and not in CI, on 18.6 ([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md); SAFETY-ANALYSIS D23). From `0.16.0` every start makes the schema behind one advisory lock, on a connection it reserves, and a start begun meanwhile waits for it, so a start needs a session of its own: behind a pooler that hands out a server connection per transaction the lock can be taken on one server connection and released on another, and every later start then waits until the pooler closes the first — not run ([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md); SAFETY-ANALYSIS D22) |
| Deployment (server only) | Two compose files are supplied: `compose.yaml` builds from a checkout, `compose.published.yaml` runs the signed published image and requires `FORMANCY_VERSION` to be pinned, because no `latest` tag is published. Every variable `.env.example` documents is passed through by both, and following its object-store block leaves the server one store — the object store — rather than two, both checked by `packages/server/src/compose.test.ts`. From the unreleased change after `0.21.0`, both files refuse to start without `FORMANCY_CHALLENGE_SECRET`, as they refuse without the signing key ([0329](../decisions/0329-the-challenge-is-on-for-a-public-form.md)). Switching to the object store through compose sets `FORMANCY_FILES_DIR=""`, which only a server from `0.5.0` on reads as unset |
| Who is filling the form in (optional, from `0.15.0`) | A document whose rules call `hasRole`, in spec 7, needs the roles of whoever is viewing it wherever its engine is built, and is refused when the engine is built without them: a host's `capabilities.roles`, and on `@formancy/server` a `senderRoles` function given to `createApp`, asked once a request and only about a form that asks. An answer that is not a list of strings, a function that throws, or one that has not answered within five seconds fails the request with a `500`, never read as no role. Without the option the server refuses to publish such a document, and the image sets none ([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md), [0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md); hazard A18) |
| How long a draft is kept (server only, from `0.16.0`) | A saved draft is deleted, with its answers, a lifetime after its last save: thirty days unless `FORMANCY_DRAFT_LIFETIME_DAYS` in the image, or `draftLifetimeDays` for `createApp`, says otherwise — a whole number of days from 1 to 36500, or the server does not start. Both compose files pass it, at 30 unless `.env` says otherwise. It deletes what respondents typed and did not send, so a deployment that must keep that longer sets it before it upgrades; a database upgraded from `0.15.0` or earlier gives every draft already there thirty days from the upgrade, whatever the setting ([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md); SAFETY-ANALYSIS B16) |
| Pictures on options | A host with a strict Content Security Policy needs `img-src` to allow `data:` for pictures a document carries, and the hosts it names for the others; without it the option still works and its picture does not load ([0126](../decisions/0126-an-option-may-carry-a-picture.md)) |
| File uploads | A thumbnail needs `createImageBitmap` and a 2D canvas, which every browser in the stylesheet row has; without them no thumbnail is drawn and the file's name is shown alone. It needs no `img-src` permission, because it is drawn from the file's bytes and no URL is involved. A figure on the progress bar needs the host's uploader to report one, which `fetch` cannot do for an upload; a cancel stops the transfer only if the uploader passes the signal on ([0130](../decisions/0130-each-file-is-its-own-upload.md)) |
| Virus scanning (server only, optional) | A ClamAV daemon reachable over TCP when `FORMANCY_CLAMD_HOST` is set, spoken to with its INSTREAM command and no client library. Run once against ClamAV 1.5.4 (`clamav/clamav:stable`, 2026-10-09); the adapter's tests use a protocol stand-in. **Set `AlertExceedsMax yes`**: ClamAV's shipped `clamd.conf` says content past `MaxFileSize` or `MaxScanSize` is not flagged otherwise, and is answered clean. Unreachable, every upload is refused ([0131](../decisions/0131-an-upload-is-scanned-before-it-is-kept.md)) |
| A model for the builders (server only, optional, from `0.5.0`) | An account with Anthropic, OpenAI or xAI, named by `FORMANCY_MODEL_PROVIDER` with its key and model, and outbound HTTPS from the server to that provider's API — `api.anthropic.com`, `api.openai.com` or `api.x.ai`. All three or none; half is refused at startup, and none is the default. With Anthropic, a model with adaptive thinking (Opus 4.6, Sonnet 4.6 or later). Each request sends the form, or its words, to that provider ([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md); hazards C8, C9 and D17) |
| Stylesheets (`@formancy/themes`) | Chrome 120, Edge 120, Firefox 113, Safari 16.4 — the first releases with both `:dir()` and `color-mix()`. **A host that bundles them must target these or later**: a bundler targeting older browsers rewrites `:dir(rtl)` as a list of right-to-left languages, after which a page's `dir` no longer mirrors the layout; Vite's default target did ([0123](../decisions/0123-the-builder-reads-right-to-left.md)). Loaded with a plain `<link>`, they are not rewritten |
| Module format | ESM only; no CommonJS build is published ([0038](../decisions/0038-esm-only.md)) |

## Composition and third-party dependencies

Eighteen published packages, layered so that the isomorphic ones cannot
acquire a platform dependency ([0008](../decisions/0008-layered-packages.md)).
Workspace dependencies between them are not listed: the whole repository is
delivered as one version under one licence, so assessing `@formancy/server` is
not separately assessing `@formancy/spec`.

| Package | Runtime dependencies outside the project |
|---|---|
| `@formancy/spec` | `@noble/hashes ^2.4.0`, `ajv ^8.20.0` |
| `@formancy/expressions` | `@marcbachmann/cel-js ^8.0.0` |
| `@formancy/core` | none |
| `@formancy/challenge` | `@noble/hashes ^2.4.0` |
| `@formancy/builder-core` | none |
| `@formancy/builder-react` | none (React is a peer) |
| `@formancy/builder-angular` | `tslib ^2.8.0` (Angular is a peer) |
| `@formancy/conformance` | none |
| `@formancy/react` | `uqr ^0.1.3` (React is a peer) |
| `@formancy/angular` | `tslib ^2.8.0`, `uqr ^0.1.3` (Angular Material and its CDK are optional peers, for `/material` only; Angular is a peer) |
| `@formancy/vue` | `uqr ^0.1.3` (from `0.18.0`; Vue is a peer) |
| `@formancy/server-core` | `@noble/hashes ^2.4.0`, `recheck ^4.5.0` |
| `@formancy/server` | `@anthropic-ai/sdk ^1.23.0`, `@fastify/rate-limit ^11.2.0`, `@node-rs/argon2 ^2.2.1`, `drizzle-orm ^0.45.2`, `fastify ^5.12.5`, `jose ^6.2.12`, `openai ^7.31.0`, `postgres ^3.4.11`, `undici ^8.14.1` |
| `@formancy/mcp` | `@modelcontextprotocol/sdk ^1.30.1`, `zod ^4.6.5` |
| `@formancy/cli` | none |
| `@formancy/themes` | none (CSS only) |
| `@formancy/tiptap` | `@tiptap/core ^3.31.3`, `@tiptap/extension-bold ^3.31.3`, `@tiptap/extension-bullet-list ^3.31.3`, `@tiptap/extension-document ^3.31.3`, `@tiptap/extension-italic ^3.31.3`, `@tiptap/extension-link ^3.31.3`, `@tiptap/extension-list-item ^3.31.3`, `@tiptap/extension-ordered-list ^3.31.3`, `@tiptap/extension-paragraph ^3.31.3`, `@tiptap/extension-text ^3.31.3`, `@tiptap/pm ^3.31.3` |
| `@formancy/code-style` | `@eslint-community/eslint-plugin-eslint-comments ^4.8.1`, `@eslint/js ^10.0.1`, `eslint-plugin-react-hooks ^7.1.1`, `globals ^17.13.0`, `typescript-eslint ^8.76.0` (lint tooling; each of ESLint, Prettier and TypeScript is a peer) |

`@formancy/code-style` is development tooling: the ESLint rules and the Prettier
format a repository's lint and format configuration imports. Nothing a form, a
builder or the server runs imports it, so a manufacturer whose own build does
not lint with it has none of its row to assess. The release's SBOM names its
dependencies all the same, as it names every published package's, as required
([`RELEASING.md`](../../RELEASING.md)).

`@formancy/tiptap`'s nine extensions are listed one by one, in the table and in
the package's own source, rather than taken from `@tiptap/starter-kit` — which
is one line and would bring six more constructs the stored grammar cannot hold
([0061](../decisions/0061-tiptap-over-the-closed-grammar.md)). Summarising them
here as "and the nine extensions" is what the first version of this row did, and
`apps/docs/src/soup.test.ts` rejected it: a range a manufacturer cannot read is
not a declared range.

**This table is derived from the manifests by `apps/docs/src/soup.test.ts`,
not maintained by hand.** It had drifted three packages and four dependencies
before that test existed — a composition list is the one part of this
document a manufacturer builds their own dependency assessment on, and a
wrong one is worse than an absent one. The test fails on any package, name or
version range that does not match `package.json`.

The dependency count is deliberately small, and the engine — the part that
decides whether a submission is valid — has **no third-party runtime
dependency at all**. So does `@formancy/core`'s whole layer: a manufacturer whose
product renders forms and validates them, without the server or the rich-text
editor, is assessing `ajv`, `@noble/hashes`, `uqr` and `@marcbachmann/cel-js` and
nothing else.

**The server's image also carries the admin**, from `0.17.0` on, and with it what the
admin's page is built of: `@fontsource-variable/archivo ^5.3.0`, `@fontsource/ibm-plex-mono ^5.3.0`,
`@fontsource/ibm-plex-sans ^5.3.0`, `@monaco-editor/react ^4.7.0`, `monaco-editor ^0.58.0`, `react ^19.3.0`
and `react-dom ^19.3.0`, beside this repository's own packages and theirs. It runs in the browser of
whoever builds a form or reads its answers, and in no respondent's; the server hands its files out and
runs none of them. `FORMANCY_ADMIN=off` serves none, and leaves them in the image. No npm package
carries it, so the release's SBOM, made from those, does not name these. `apps/docs/src/soup.test.ts`
holds this list to the admin's manifest too
([0291](../decisions/0291-the-server-serves-the-admin.md)).

`monaco-editor 0.58.0` carries DOMPurify 3.4.17, which has two open advisories, GHSA-hrxw-jjj6-2g2j, rated
high, and GHSA-qm7q-q8h9-jg8q. Both are ways round an option Monaco's code nowhere sets. No release of
Monaco carries a later one, checked 2026-12-22.

### The dependencies to look at closely

`uqr` draws a QR code. MIT, **zero dependencies**, 6.6 kB brotli measured
2026-09-27, and it is reached only when a form contains a `qrcode` layout node — it is
left external by the build rather than bundled, so a consumer with no code nodes pays
for it in install size and not in their application bundle.

**What is used of it is `encode` alone**, which returns a boolean matrix; its own
`renderSVG` is deliberately not called, because it emits `fill="white"` and
`fill="black"` and a renderer choosing colours is what
[0004](../decisions/0004-headless-core.md) exists to prevent. That narrows the exposure
to one pure function over a string, which is also the part a manufacturer can most
easily satisfy themselves about.

**The anomaly to be aware of is a wrong code rather than a crash.** A mis-encoded QR
code is a picture that looks correct and does not scan, or scans to the wrong string.
Nothing in this repository can detect that — the tests assert the matrix is drawn,
its colours and its accessibility, not that a scanner reads it — so a deployment whose
codes are load-bearing should scan one before relying on them. Stated because no test
here covers it.

`@marcbachmann/cel-js` evaluates every conditional and validation expression.
It is MIT-licensed, zero-dependency and fast, and it has roughly 190 GitHub
stars and a single maintainer. That bus factor is recorded and handled
architecturally rather than hoped away: nothing above the expression layer
imports it, so replacing it is a change to one package
([0017](../decisions/0017-expression-facade.md)).

Its conformance against the official CEL specification was **measured rather
than assumed**, because the library's own claim is the unquantified phrase
"most of the CEL spec". The result is pinned in a test and written up in
`packages/expressions/CEL-CONFORMANCE.md`
([0036](../decisions/0036-pin-the-cel-corpus.md)).

**Its anomaly that reached formancy is a member named `constructor`.** Version 8.0.0 tells a
map from anything else by `value.constructor`, so an object holding a member of its own by that
name is `Unsupported type` to it, and every expression reading the object fails, whatever member
it asks for. A key is a name an author chooses, so through `0.6.0` a group, a repeater's row or a
matrix answer holding an answered `constructor` could be read by no rule. `@formancy/expressions`
now hands such an object to the library as a `Map`, which it reads by `get`, and charges each
member read out of it as it charges any read; held by `own-members.test.ts` there
([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). The library also
leaves `__proto__`, `constructor` and `prototype` out of a map literal, as a defence of its own,
so `{"constructor": 1}` evaluates to `{}` — measured on 2026-10-19, and not worked around.

**formancy relies on the name it gives the type of a variable declared by `schema`.** Version
8.0.0 names it `$` and the variable's name, and a nested member's `$` and its path, `$row.address`,
and `@formancy/expressions` refuses a variable declared by member read whole by finding a node of
that type anywhere but where a member is selected from it
([0231](../decisions/0231-a-variable-may-be-declared-by-member.md)). A release naming it otherwise
would let a whole read through unrefused; `declared-members.test.ts` fails if one does, measured
by spelling the prefix otherwise, which failed ten of its cases.

**Two of its functions are handed less than they take.** Version 8.0.0 reads a duration from its beginning again for each
digit, so that the time grows with the cube of the text, and runs the pattern `matches()` is handed as a JavaScript regular
expression, which cannot be stopped. `@formancy/expressions` hands `duration()` 32 characters at most and charges for it, and compiles a
`matches()` only with its pattern written out, which a publish analyses
([0312](../decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md),
[0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)); held by `metering.test.ts` and
`literal-patterns.test.ts`.

**Its `timestamp()` compares to the millisecond.** Version 8.0.0 reads a timestamp given nine digits
after its seconds, keeps three of them, and cuts the rest rather than rounding them: measured on
2026-11-16, on Node 24.21.0, through the built `@formancy/expressions` of the source that follows
`0.13.0` (its manifest still says `0.13.0`), by a throwaway probe. `string(timestamp(a))` is
`…:56.789Z` for `…:56.789012345Z`, and for `…:56.7899Z` too. So `timestamp(a) < timestamp(b)` is
`false` for `…:56.789012Z` and `…:56.789013Z`, a microsecond apart, and `timestamp(a) == timestamp(b)`
is `true` for `…:56.7890121Z` and `…:56.789Z`; a millisecond apart, `…:56.788Z` before `…:56.789Z`,
it is right. No answer `0.13.0` stores carries a fraction of a second, so none reaches the cut there.
From `0.14.0`, which reads spec version 6, a `time` or `datetime` field may declare a `precision` of up
to nine digits, and comparing through `timestamp()` is what a publish offers, besides one precision,
for two dates and times of different widths: a rule doing so cannot tell apart two answers closer
than a millisecond. Not worked around; pinned by *compares timestamps to the millisecond, cutting
the rest, as the documents say* in `packages/expressions/src/evaluate.test.ts`, which a release of the library that
compared finer, or rounded, would fail; named in hazard A12 of [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md) and in
[0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md).

`recheck` decides whether a form's `pattern` may be published. It statically
analyses each expression for catastrophic backtracking, which is the only
moment that cost can be refused — a JavaScript regular expression cannot be
timed out once it has started, so a bad pattern published once turns every
later submission into unbounded CPU for anyone who can reach the form. It
found a polynomial case in formancy's own built-in email format before it was
ever pointed at a user's. Which engine it uses is chosen by the host:
`@formancy/server` pins `RECHECK_BACKEND=pure`, and absent that recheck falls
back to the pure engine itself.

`@noble/hashes` computes the canonical schema hash and the proof-of-work
challenge, and its HMAC signs the two keys the public plane hands out: a draft's,
and the token a response is sent with
([0169](../decisions/0169-a-response-is-stored-once.md)). It is audited, has no dependencies of its own, and replaced Web
Crypto in the challenge after measurement: a hundred thousand hashes cost
269ms synchronously against about 4,800ms through `crypto.subtle`, and the
overhead fell on the legitimate visitor rather than on an attacker, who
writes the fast loop ([0059](../decisions/0059-proof-of-work-not-a-captcha.md)).

**ProseMirror, through TipTap**, is the largest dependency in the tree by an
order of magnitude and the newest. Two things bound what it can do. It is
**optional**: it lives in its own package, the renderers take an editor from the
host rather than importing one, and a deployment that does not provide one gets a
textarea and never loads it — so a manufacturer who does not want this
dependency simply does not have it. And its schema is **closed by
construction**: the editor is built from exactly the nodes and marks the stored
grammar has, so it cannot produce a document the grammar has no way to store,
which is asserted against a real ProseMirror rather than assumed
([0061](../decisions/0061-tiptap-over-the-closed-grammar.md)).

What it does **not** get is trust. Its output is converted through
`@formancy/spec` and every link is re-checked against the same scheme list the
parser uses, because the editor runs in the browser and a document really does
arrive carrying a `javascript:` href if one is put there. The server re-parses
the stored string regardless. Nothing anywhere calls TipTap's `getHTML`, and no
stored answer is ever markup — which is what keeps the rich-text field out of
the stored-XSS class entirely
([0052](../decisions/0052-richtext-is-not-html.md)).

`@tiptap/core`, `@tiptap/pm` and the nine extensions are MIT. TipTap also sells
commercial extensions; none is used, and depending on one would contradict the
project's open-core line.

**`@anthropic-ai/sdk` and `openai`**, new in `0.5.0`, are the providers' own clients for the
model a deployment may configure for its builders
([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)). They are in
the server's image whether or not a model is configured, and loaded when it starts; neither
sends anything unless `FORMANCY_MODEL_PROVIDER` names its provider. `openai` (Apache-2.0) has
no dependencies of its own, only optional peers; of those, `undici`, which the server depends
on already, and `zod` resolve. `@anthropic-ai/sdk` (Apache-2.0 from its 1.0, MIT before it, which
is what an image up to `0.19.0` holds) brings `json-schema-to-ts` and `standardwebhooks`, through
them `@babel/runtime`, `ts-algebra` and `@stablelib/base64` (MIT) and `fast-sha256` (Unlicense), and
from its 1.0 `@opentelemetry/api` (Apache-2.0), with which it can record each call in a tracer the
process has registered. formancy registers none, and turns the recording off for one a host loads.
`drizzle-orm` names that package as an optional peer, so it resolves for it as well; read on
2026-12-29, nothing in the installed version uses it. **`zod` (MIT) is in the image through these two SDKs
alone**: both name it as an optional peer, and because the workspace has it for
`@formancy/mcp`, the lockfile resolves it for them and the image installs it — read from the
installed manifests, `pnpm why zod --prod` on `@formancy/server` and a `pnpm deploy` of its
production closure on 2026-10-10. Each adapter names its provider's base URL, and sets the
credential, organisation, project and log level, rather than taking them from the
environment, which both SDKs would otherwise do, and Anthropic's that nothing is traced; headers the SDKs would read from
`ANTHROPIC_CUSTOM_HEADERS` or `OPENAI_CUSTOM_HEADERS` stop the server at startup instead. Their tests drive the real clients over a fake transport; **no
test reaches a provider**, so a provider that changes its API changes what they read, and
xAI's compatibility with OpenAI's client is xAI's documented claim, not something exercised
here.

## Known anomalies and limitations

IEC 62304 §7.1.2 asks for the supplier's published anomaly list.
[`CHANGELOG.md`](../../CHANGELOG.md) is it: every entry says what changed and why, and the
defects found by review are named there rather than summarised away. What follows is what a
manufacturer characterising `0.21.0` needs on one page, with the anomalies of earlier releases
that `0.5.0` to `0.21.0` fix, so that one still running them knows what it is upgrading away from.

**Through `0.20.0` a number typed with a decimal comma can be stored as another number.** In a number field without `grouping` or `decimals`, a rating or a slider that lacks a bound among them, in every renderer and from `0.1.0`: some browsers leave the comma of `500,50` out, and 50050 is stored, with nothing
said. Neither the form nor the page decides which. **A Chrome set to English does, and on Windows also a Chrome whose language is that of the region set there, where that region writes a point: a German Chrome on a Windows set to Switzerland.** Measured on 2026-12-29 in Chromium on Windows, set to the
United States and then to Switzerland; how it is on another system was not asked. WebKit does as Playwright builds it; Safari itself was not asked. Firefox stores no answer, where the page is in a language that writes a point. **Nothing in a stored response tells such a number from one that was meant**: where people who write a comma have filled in such a field, compare the amounts with what they can be.
On an earlier release from `0.15.0` on, give the field `grouping` or `decimals`: their box keeps the comma, and reads `500,50` where the comma is the form's decimal separator and refuses it where it is not. Before that there is only a `max`, which catches what is above it and nothing else: `5,00` stored as 500 passes one of 1000. Fixed in `0.21.0`
([0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). The builders' own boxes for a number had the same fault, and are mended with it ([0326](../decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md)). **A form that was built before is not**: compare its bounds, the widths of its columns and the values its rules compare with to what was meant, the whole numbers among them, since a half was stored as 5. Hazard A10a.

**Through `0.20.0` Enter in a box does not send a form that a host has put in a `<form>`**, unless the host has a submit button of its own in it, and where there is none and the form has a single box the browser sends it itself and leaves the page: the host is handed nothing, and the answer
stands in the new page's address, and so in the browser's history and in the log of whatever served it. From `0.1.0`. Fixed in `0.21.0`, but where the form has no button of ours, opened read-only or with
`hideSubmit`: stop the browser's sending on the `<form>`, as the guides do. Hazard B18.

**Through `0.20.0` Enter over a list from a source can take a row that was found for another text.** Where somebody types on and presses Enter before the source has answered, a tag picker takes the first row of the search before, from `0.10.0`, and a typeahead the one that Down went to, from `0.2.0`. The box or the chip names what was taken. Fixed in `0.21.0` ([0327](../decisions/0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md)). Hazard A7a.

**Through `0.19.0` a `validate` or a `required` rule whose target is a group decides nothing.** The
validator accepted such a rule, a publish said nothing of it, and both builders offered it, from the release that has them. The engine put what
a rule finds wrong on a question or on a list, and a group is neither, so the response was valid and was stored, whatever
the rule said, in the browser and on the server. The same is true of `"required": true` on the group itself, which the property panel offered. **A manufacturer whose form has
one has relied on nothing.** Fixed in `0.20.0` for a `validate` rule, which is asked on both sides, **also in a form that is published already: read each before the upgrade**, since it has never run and refuses every response where it is written wrong. `required` on a group
or a page, and a `required` rule about a group, still ask for nothing; no builder offers them, and a publish names each in a warning ([0323](../decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)). Look for the forms that have one: the target of a `validate` or a `required` rule names a field of the type `group`, or such a field is `required`. On an earlier release, and for a `required` one on this one, put the rule on
one of the questions in the group, where it is enforced and may compare any answer of the form, and on one that is always shown, since a rule on a hidden
question is not asked. `visible` and `disabled` on a group do what they say, and so does a `check`, from `0.18.0`. Run on 2026-12-27 on
the source of `0.19.0`, and read in the code of every release before it. Hazard A1.

**Through `0.19.0` a rule that reads a list's column through the list is left behind when the column is renamed or moved.** Such a rule says
`items.exists(i, i.qty > 0.0)`, or `items[0].qty`. When a host's code renamed the column `qty` with `session.renameField`, which no screen of the builders calls, or somebody moved it out of the list in a builder, or moved one inside the list out of a
group there, the rule stayed as it was, read what was no longer there and could not be evaluated. The builder said nothing. A publish warned of the second kind, from `0.3.0`,
and of the first not before `0.20.0`. What follows depends on the rule, as soon as the list has a row: what it was to show only sometimes is always shown, what it was to require is not,
what it was to work out is empty, and where it was to check an answer every response is refused. Run on
2026-12-27 on the source of `0.19.0`; `0.1.0` and `0.2.0` rewrite no rule at all. Fixed in `0.20.0`: such a rule follows, what cannot be followed is refused with its name, and a publish warns of
both kinds. A rule that asks about a group itself, `has(i.dims)`, was left asking for what is gone when the group was unwrapped; that is refused from `0.20.0`. **A form that was edited so before is not mended: where a column was renamed or moved, or a group
unwrapped, look through the rules that name the list or the group by hand** ([0322](../decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)). Hazard B1a.

**From `0.3.0` through `0.19.0` a rename can make a rule read something else.** Where a rule gives a row a name, `items.exists(goods, goods.qty > 0.0 && size(items) > 1)`, and a host's code renames `items` to `goods` with
`session.renameField`, which no screen of the builders calls, the rule became `… size(goods) > 1` and read the size of the row where it had read that of the list. The same went for a group that was unwrapped, where a question in it got such a name. The command said that it was done. Run on 2026-12-29 on the
published `0.19.0`: a `validate` rule that refused a response took the same one afterwards. `0.20.0` refuses the command and names the rule. **A form that was edited so before is not mended, and no publish warns of it**: where a list or a question was
renamed, or a group unwrapped, look for a rule that gives a row the name of a list or a question ([0322](../decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)). Hazard B1a.

**From `0.2.0` through `0.18.0` a question somebody adds in a builder is not on the form.** Where the form is drawn by an arrangement, which draws
what it places and nothing else, the question was in the model and in no arrangement: it was collected and never asked, and only the arrangement's pane said that it was left out. A
question that was moved out of a group the arrangement places whole left the form in the same way, and so did those of such a group that was taken apart. A form that is published so
lacks the question; where the answer is required, no response is accepted. Fixed in `0.19.0`, but for a question in a list that the arrangement leaves out, which is not on the form as the list is not
([0319](../decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)). **A form that was built before is not
changed by it**: open it in the builder, whose arrangement names what it leaves out. Hazard D24.

**Through `0.18.0` a question that is moved into a group, or out of one, leaves behind the rules that read it.** A rule that read it where it
had been could not be evaluated from then on: what it was to show only sometimes is always shown, what it was to require is not, what it was to
work out is empty, and where it was to check an answer every response is refused. Where the question
came from a group the form was published all the same, from `0.3.0` with a warning and before it without a word; where it came from the top of the form, the publish was refused. From `0.1.0`.
Fixed in `0.19.0` for a rule that reads the question by its own path: the rule goes along, and a move into a list or out of one, where none can follow, is refused.
Not for one that reads a column through its list, which is the anomaly above, fixed in `0.20.0`. A form that was
edited so before has the warning at its next publish. Hazard B1a.

**From `0.2.0` through `0.18.0` a key pressed after a move in a builder can be about another question.** The mark stayed at the place, and not on what was moved, in the
arrangement always and in the list where the question went to another group or page. Delete then took out the one beside it. The
builder says by name what it removed, and one undo brings it back. Fixed in `0.19.0`. Hazard D25.

**Through `0.18.0` a form with several pages can be refused without a word.** Where the host sends the form with a button of its own, by
`useSubmit` or `injectSubmit`, the page somebody is on has nothing wrong with it and the form has no error summary, a refusal for an answer on another page was shown nowhere.
Our own button went to that page. In React and in Angular it left the focus behind, on a button that was gone with its page, where the form has no error
summary: whoever uses a screen reader was told nothing either. Nothing wrong is stored. Fixed in `0.19.0`. Hazard D20.

**From `0.3.0` through `0.18.0` a text of several lines loses its lines when it is edited among the translations.** The box had one line, and
the first letter somebody wrote in it put them all on one, in the form's own language as well. The words stay. Fixed in `0.19.0`.

**In every release through `0.17.0` one response can keep the server busy for seconds, minutes or longer.** The server works a response
out in the thread that answers everybody else, so that nobody else is answered meanwhile, and whoever may send a form can send one, an anonymous
respondent of a public form among them. It takes a form with a rule of one of these kinds:

- a rule for a row, whatever it says. Each looked through the whole response, for each row, and a list was measured against its `maxItems` only
  afterwards. A thousand rows of six fields with four rules, 44 KB, took nine seconds, and a request may have 256 KB, in `0.1.0` one megabyte;
- a rule that calls `matches()`. Its pattern was not analysed when the form was published, as a field's `pattern` is from `0.2.0`, and could be taken
  from an answer. One that backtracks doubles its time with each character;
- a rule that hands an answer to `duration()`: a thousand digits took a second, two thousand six;
- a rule for a row that looks for one answer in another, compares an answer, or reads a long amount: up to a minute for the responses found.

And a pattern that `recheck` cannot read, `(?i:…)` for one, was let through at publish, a field's too: 28 letters took one 21 seconds.
Measured on 2026-12-25 on Node 26.15.1 and a machine busy with other work, on the source a few changes after `0.17.0`; what each comes from
is in the code of every release. Nothing stored is changed or lost, and the server goes on when it is through. Fixed in `0.18.0`, which bounds a list
at 1000 rows and a pass over the form's rules by its steps ([0312](../decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md) to
[0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)). **A form published by an earlier release is analysed for its patterns
when it is published again**. One whose rule works out a pattern or a time zone does not compile any more: it can be read, and every response to it is
answered `500` until a version without the rule is published. Hazards D2 and D3.

**Through `0.17.0` whoever fills a form in can keep a `required` rule from asking.** One text of more than 16,384 characters or one list of more than 1,024 entries, in any field of the form, stopped every rule of it, whether or not
the rule reads that field; a rule that spends its budget over a long list stopped by itself. A `required` rule that fails asks for nothing. The response was stored without the answer, and
nothing said so. A computed value that failed was not there, and what hung on it was decided without it; through `0.5.0` the value the sender had put there stood in its place. A field that is `required` in the document
itself was asked for. Read in the code of every release from `0.1.0`, and run on the source a few changes after `0.17.0`. Fixed in `0.18.0`, which
refuses such a response with `too_much`. Hazard A1.

**Through `0.17.0` a response is stored with whatever its sender put beside the answers.** From `0.1.0`. Keys that no field has, up to the size of a request, were stored; from `0.2.0` they were sent to webhooks and handed to an agent as well, and those that stood in a
list's row were exported in that list's cell. Nothing looked at them. From `0.2.0` a file was stored with the name, the size, the kind and the
storage key that the response said it had, and not with those it was uploaded with, and one offered for a field could be named in another that takes no
such file. Fixed in `0.18.0` ([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)). What was stored stays as it is: **a manufacturer
who reads responses by their keys, or a file by the storage key in one, checks them against the form and against the server's record of the file.**

**From `0.2.0` through `0.17.0` a draft is taken from whoever may not send the form.** `POST /f/:path/drafts` and `PUT /f/:path/drafts/:draftId` did not
ask the form's access, so anybody could keep 256 KB, for thirty days after the last save and through `0.15.0` for good, against a form that takes
responses only from people who are signed in, or from one site. No draft of somebody else's could be read or changed by it. `0.1.0` had no access to
ask, and no key on a draft (hazard C5). Fixed in `0.18.0` for beginning one: a key that was handed out before goes on saving.

**From `0.2.0` through `0.17.0` a solved challenge can be used for longer than the ten minutes it is good for, again, and for another form.** Only
where `FORMANCY_CHALLENGE_SECRET` is set. The challenge costs a sender some work for each response, and the limit on requests held beside it. Fixed in `0.18.0`
([0310](../decisions/0310-a-challenge-is-signed-whole-for-one-form.md)).

**Through `0.17.0` a login takes longer for an email nobody has than for one somebody has**, by one password hash, so that whoever tries emails can tell
which have an account. From `0.2.0` at most as often as the login's limit lets them; `0.1.0` has none. Fixed in `0.18.0`.

**From `0.2.0` through `0.17.0` a webhook can be pointed at a private address written in one of the ways the server did not know**: an IPv4 address
inside of an IPv6 one, `[::ffff:7f00:1]` for one, and the site-local range. Whoever sets a webhook up can do it, which is the deployment, in its storage: no route of the server takes one. So can whoever answers for the
DNS name of a receiver, since what a name resolves to was judged in the same way. Fixed in `0.18.0`.

**From `0.8.0` through `0.17.0` a form's title can put code into the file `formancy types` writes.** It takes a title with `*/` in it, in a form somebody else
wrote. Fixed in `0.18.0`.

**Through `0.17.0` what a `check` rule finds wrong does not keep an answer from being stored, and the server does not ask it.** From
`0.3.0`, which brought the rule. A `check` names a validator the deployment supplies, for what a document cannot know: whether a
number is assigned, whether a person is on a list. Its answer is shown beside the field, and `submit()` reports the form as valid all
the same, in the browser and in `createSubmission`; the server heeds none, and `createApp` has no way to be given any; and a check of a
repeater, of a field in its rows or of a group is called nowhere. An answer the check refuses, or that no check was there to judge, is stored like any
other, without a sign of it. **A manufacturer whose device relies on such a rule has relied on nothing**, and assesses what was stored
by asking the validator about it again. A document without a rule of this kind is not affected, nor is any other kind of rule. Run on
2026-12-25 against the source a few changes after `0.17.0`, and read in the code of every release from `0.3.0`. Fixed in
`0.18.0`, which refuses every response with an answer to a check the server does not have, but for the answer of a hidden field that keeps it
(`clearOnHide: false`), which is stored whatever a check says of it ([`MIGRATIONS.md`](../../MIGRATIONS.md)). Hazard A1.

**The published images of `0.15.0` and `0.16.0` run Node 26.15.0, in which JSON somebody sends the
server can corrupt its memory.** CVE-2026-143945, CVSS 9.8, in every Node 26 before 26.15.1:
`JSON.parse`, rejecting certain malformed and deeply nested input, goes on with memory it has
given back, and the Node.js project says that a remote attacker without a login can crash the
process and run code in it. The exploit it was shown ran code only with no HTTP reverse proxy in
front of Node and an endpoint that sends the JSON back, which it calls no guarantee; a crash needs
neither. The server parses the body of a request with it, on the public routes before anybody is
known, so it is reached; a request's size limit does not prevent it, and neither does catching the
error. What such an attacker could read, change or destroy is whatever the server's process can:
every stored answer and file, and the credentials in its environment. No formancy code is at fault
and none works around it. Fixed in `0.16.1`, whose image runs Node 26.15.1: **replace a container
of either release by it**, and an image built from a checkout of either by one of a newer
checkout. A host that runs `@formancy/server` from npm on Node 26 moves to 26.15.1 or newer. From
`0.15.0` it is `0.16.0`'s upgrade as well, from which saved drafts expire
([`MIGRATIONS.md`](../../MIGRATIONS.md)). Node 22 and 24 are not affected, by the same notice, so
an image up to `0.14.0` is not, and has what the next paragraph says. The server's log does not
show whether one was attacked: a body it cannot parse is a 400 like any other.

**`0.14.0`'s published image runs Node 22.12.0, without the ten security releases of Node 22
since.** Its Dockerfile named `node:22.12-alpine`, and no release moved it; Node published
22.13.1 on 2025-01-21 and nine more by 22.24.0 on 2026-12-07, by nodejs.org's release index. The
fixes are Node's, not this package's, so which of them a deployment's use reaches was not
assessed. `0.15.0`'s image has them, on Node 26.15.0, and has the flaw above in their place; a
host on an earlier image takes `0.21.0`, or builds the image from its checkout with the newer base
([0257](../decisions/0257-the-image-runs-an-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md), [0259](../decisions/0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md)).

**`@formancy/server` `0.14.0`, installed afresh from npm, does not start on Node 22.12 to 22.14,
which it says it runs on.** It asks for `undici ^8.10.2`, every release of which declares Node
`>=22.19.0`, and npm resolves the newest, 8.14.1, which binds `zlib.createZstdDecompress` as it
loads; Node adds it in 22.15. Its `dist/main.mjs` stops with `TypeError: Cannot read properties of
undefined (reading 'bind')` before it reads its configuration on 22.12.0 and 22.14.0, and starts
on 22.15.0, measured on Windows on 2026-12-13. The published image is built from the lockfile, at
undici 8.10.2, and is not affected; nor is a host that imports the package without its `main`,
since its entry loads no undici. Found after `0.14.0` was released, when undici's advisories were
taken; the run at the floor passed, because the lockfile's undici loads there. Run it on Node
22.19 or later. `0.15.0` declares Node `>=22.19.0`, the highest any package the engine and the
server install declares, and asks for undici `^8.14.1`, whose fixes for five advisories 8.10.2
lacks
([0256](../decisions/0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)).

**`@formancy/mcp`, in every release from `0.2.0` through `0.14.0`, cannot publish, list forms or
list submissions with an API key.** It sends `FORMANCY_API_KEY` as `authorization: Bearer`, which
`@formancy/server` reads as a session token it signed and never as a key, so `publish_form`,
`list_forms` and `list_submissions` are refused with `401` whatever key is set, and tell the agent
to check the key. `get_form` and `propose_form_edit` read a form by its public route and work, and
the local tools need no server. Read from `0.2.0`'s and `0.14.0`'s code, and reproduced against a
real server on 2026-12-16. There is no workaround with a key: a session token from `/auth/login`
in `FORMANCY_API_KEY` is let in, for the fifteen minutes it lives, and brings the next anomaly with
it. Fixed in `0.15.0`, which sends the key in `x-formancy-api-key`, and refuses a session token
([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

**With a session token, `@formancy/mcp`'s `publish_form` from `0.4.0` through `0.14.0` can replace
another author's version without saying so, even given `basedOn`.** It compares the hash with a
version it reads first and then publishes without declaring it, so another author's publish
landing between that read and its write is replaced, with `ok: true` (SAFETY-ANALYSIS E4); a
`basedOn` already stale when it reads is refused. Reachable only by an editor's or an
administrator's session token in `FORMANCY_API_KEY`, within its fifteen minutes, since a key is
refused (above). Reproduced against a real server on 2026-12-16 with the other publish placed in
that window. Fixed in `0.15.0`, which sends the hash with the publish and leaves the comparison to
the server, which narrows the window to the server's own (below), and which closes the server's
too ([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md),
[0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).

**`@formancy/server`, from `0.3.0` through `0.14.0`, can let a publish that declares its base
replace a version published concurrently.** The comparison 0092 added is made before the write, not
in it: the publish reads the form's current version, compares, then lists the form's versions,
takes the next number and runs the form's examples, and only then writes, and the write moves the form's current version
whatever happened in between. A publish completing inside that span is replaced, and the declaring
one answers `201`. Reproduced on 2026-12-16 on the memory storage, with the other publish placed
inside it: the declaring publish, based on version 1, became version 3 over the other author's
version 2. On PostgreSQL the write updates `current_version_id` unconditionally, so the same
interleaving replaces it there too, and one landing after the version number is taken fails the
`UNIQUE (form_id, version)` index with a `500` instead — read from `postgres-storage.ts` on
2026-12-16, and reproduced against PostgreSQL on 2026-12-17. The same span gives a `500` to two
publishes that declare nothing, to two of one document and to two first publishes of one path, on
the unique number, hash or path, and that part is older: every release from `0.1.0` takes the number
before it writes, read from each release's code. The span is the server's work between its read and
its write, not a client's round trip, so it is narrow, and it reaches a builder as it reaches MCP.
The replaced version stays stored and readable, as every published version does
([0025](../decisions/0025-immutability-in-the-database.md)); what is lost is that anybody was told.
Not fixed by the change to MCP above. Fixed in `0.15.0`, which writes the version only while the
form is still the version the publish read, and starts an overtaken publish again from a fresh read: one
declaring its base is refused `409 FORM_VERSION_CHANGED`, one declaring nothing lands as the next
version, and none is a `500`, whatever isolation level the database's sessions default to. A deployment implementing `Storage` itself gets that only once its
`publishVersion` makes the same condition (`MIGRATIONS.md`;
[0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md),
[0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md), SAFETY-ANALYSIS E4).

**`@formancy/server` through `0.14.0`, where the database's sessions default to `REPEATABLE READ`
or `SERIALIZABLE`, answers `500` to two requests that write one row at once.** At those levels
PostgreSQL refuses a write that waited for another transaction's row with `40001`, where at
`READ COMMITTED`, its own default, the write is tested again against the row the other committed —
which is what the server's writes are argued from. `postgresql.conf`, the database, a role or a
connection string can set the default, and nothing in the server's configuration says which. A
response sent again while its first send is being stored is a `500` rather than
`409 submission_token_spent`, from `0.5.0`; a challenge's solution sent twice at once, a `500` rather
than `400 challenge_spent`, from `0.2.0`; a file's bytes sent by two requests, or a lease's settle
after another request took the file over, a `500` rather than `409 busy`, from `0.5.0`; a draft saved
twice at once, from `0.1.0`, a form's examples kept twice, from `0.5.0`, and a form's access changed
while a publish moves it, from `0.2.0`, a `500` for the one that waited. The rate limits' counter
decides a count it was refused as one it could not have: of one client's two requests on one route
at once, one is admitted uncounted, or, at a sign-in or a request to the model, refused `503`
(SAFETY-ANALYSIS D19), and its
sweep fails, from `0.5.0`. Two replicas' outbox workers, file collectors or challenge sweepers meeting
on one row fail their pass, from `0.2.0`. A refused write is rolled back whole and its request told
it failed, but what it sent is not kept where at `READ COMMITTED` it would have been. One pass leaves
something half done: the collector removes a file's bytes before it deletes the rows, so a pass
refused at the delete leaves rows whose bytes are gone — unclaimed files nobody can download — until
a later pass deletes them, read from the code. Reproduced on 2026-12-17 against PostgreSQL 17 at both
levels, on `main` at `01bb5b71`, whose code for these writes is `0.14.0`'s; each earlier release is
read from its code. At `READ COMMITTED` none of it happens, and a deployment on `0.14.0` avoids it by
leaving its sessions there. Fixed in `0.15.0`, where every connection the server writes on asks for
`READ COMMITTED` as it starts, so a level set on the server, the database or the role changes no
answer; and the server asks one connection, once, at start, whether it got the level, and refuses to
start if not
([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)).

**`@formancy/server` from `0.5.0` through `0.14.0` lets `DATABASE_URL` undo the rate limits'
connections.** postgres.js lays the parameters of an address's own query string over the ones the
counter names for its connections, so a `statement_timeout` there replaces the bound by which the
database ends a count the counter gave up on — at `0`, an abandoned count holds one of the four
connections for as long as it waits — and a `default_transaction_isolation` there brings back the
refused counts above whatever the database's default. Nothing says so. Read from `0.5.0`'s code and
postgres.js 3.4.9's, which every image through `0.16.1` carries; not run against a release. A deployment on
those releases avoids it by naming neither in its address. Fixed in `0.15.0`, which refuses to start,
before it connects, on an address giving either a value other than the one its connections ask for, in any
case (*Required environment*; 0267).

**`@formancy/server` from `0.2.0` through `0.15.0` can delete a file a submission has just
claimed.** The collector reads the files nobody has claimed that are older than a day, removes their
bytes one at a time, then deletes their rows by id. The claim asks only that a file be `stored`, at
any age, so a submission naming one — a draft resumed the next day — that commits between the read
and the delete is answered `201` and loses the file: its bytes first, then its row. The window is
the whole pass, from `abandonedFiles()` to the commit of `deleteFiles`, open on each replica every
fifteen minutes. Reproduced on PostgreSQL on 2026-12-18 through the submission route, on `0.15.0`'s
code, after the row's deletion was reproduced at the storage the day before; each earlier release
is read from its code. The level changes nothing here. Fixed in `0.16.0`, where a pass takes the
files it will collect before it removes any bytes, so that none can be claimed meanwhile, and a
response naming one it has taken is refused `422` rather than accepted
([0270](../decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md); SAFETY-ANALYSIS
B10).

**In the same releases, `0.2.0` through `0.15.0`, that window never closes after a pass over 65,534
files or more.** The delete names every file of the pass as a parameter, and the driver sends fewer than
65,534 in a query, so it fails once the bytes are gone. Every row stays as it was, `stored` where the
file's bytes had arrived, every later pass fails the same way, and a submission naming one that is
`stored`, at any time after, is answered `201` and has lost it. Reproduced on PostgreSQL on 2026-12-23 with `0.15.0`'s two statements, the read and the
delete, under a later collector and submission route, not on the release itself; the delete and the claim
are the same in each earlier release, read from its code. In `0.16.0` and `0.16.1` the same delete fails
from 65,533 files on, and there no submission can claim a file the pass took: what stays is each row, with
the name the file was offered under. Fixed in `0.16.2`, which deletes in batches
(SAFETY-ANALYSIS B10). **What a failed pass of `0.15.0` or earlier left can still be claimed after the
upgrade** until the first pass takes it, and where a saved draft names it, for as long as the draft is
kept: the response is accepted without its bytes.

**One file the store refuses to remove does the same to a pass of any size, in every release from `0.2.0`
through `0.16.1`.** The pass stops there and deletes no row. Through `0.15.0` the files it had already
removed stay `stored`, and a submission naming one is answered `201` and has lost it, until a pass is refused
nothing. In `0.16.0` and `0.16.1` no submission can claim them. What stays, for as long as the store refuses
the file, is the row of every file of the pass, and the bytes of those the pass had not reached; which those
are is the order PostgreSQL hands them over in, and can change between passes. Reproduced on PostgreSQL on
2026-12-23 with `0.15.0`'s read, loop and delete under a later submission route, not on the release itself; the
read, the delete and the claim are the same in each release from `0.2.0` through `0.15.0`, and the loop in each
through `0.16.1`, read from their code. Fixed in `0.16.2`, whose pass goes past the file; the refused file
itself stays, and refusals that have taken a minute still end a pass
([0287](../decisions/0287-a-pass-of-the-collector-goes-past-a-file-the-store-refuses-and-stops-once-refusals-have-taken-a-minute.md);
SAFETY-ANALYSIS B10).

**`@formancy/server` from `0.2.0` through `0.15.0` collects the files a saved draft names a day after
they were uploaded.** The collector takes every file nobody has claimed a day after its offer,
whatever a saved draft names, so a draft resumed after that shows its files and its response is
refused `422 unknown_file` until each is uploaded again. Reproduced on PostgreSQL on 2026-12-18
through the routes, on `main`'s code after `0.15.0`, with a file offered two days before and named
by a saved draft: one pass of the collector removed its row and its bytes. Each earlier release is
read from its code, which took files by their age alone from `0.2.0`, when files and the collector
arrived. And **no release deletes a draft**: a draft and its answers are kept for ever, and its key,
which has no expiry of its own, opens it for ever — where 0062 said a draft sweeper bounds it. A
deployment on those releases keeps drafts as long as it keeps its database, unless it deletes them
itself. Fixed in `0.16.0`: a saved draft holds the files it names, a file a re-save or the
draft's expiry lets go of is collected a day after that release — one the draft's response left out,
a day after the save that took hold of it — and a draft expires thirty days after its last save
unless the deployment says otherwise, deleted by a sweeper — which is new behaviour that deletes
data (SAFETY-ANALYSIS B16). A database upgraded to it counts its drafts' lifetime from the upgrade,
and holds the files they already name from its first start; a `0.15.0` replica still running during
a rolling upgrade keeps the old behaviour until it stops
([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md); SAFETY-ANALYSIS
B10, B16, C5).

**`@formancy/server` from `0.1.0` through `0.15.0` can fail one of two starts made at once on one
database.** Every start makes the schema with statements meant to be run again on a database that has
what they make, not beside themselves: two starts at once both make a missing table, or both drop the
trigger that keeps a published version from changing and make it again, and PostgreSQL can refuse
one, at whichever statement the two met on — for example `duplicate key value violates unique
constraint "pg_type_typname_nsp_index"` on a new database, `trigger "form_versions_immutable" for
relation "form_versions" already exists` or `tuple concurrently updated` on one already made. That
replica does not start; a start that failed leaves nothing the next one does not make, so it
starts when it is started again. Reproduced on PostgreSQL on 2026-12-18, two starts at once on pools
of their own, on a new database, one already made and one in `0.15.0`'s shape, with `main`'s code
after `0.15.0` and 0271's statements; the failure on a database already made is at statements every
release has unchanged. Each earlier release is read from its code: every tag from `0.1.0` makes its
tables with `CREATE TABLE IF NOT EXISTS` and drops and makes that trigger again on each start. Fixed
in `0.16.0`, where starts take turns behind one advisory lock
([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md); SAFETY-ANALYSIS D22).

**`@formancy/server` from `0.1.0` through `0.15.0` leaves a published version unguarded for a moment
on every start, and from `0.2.0` the audit log too.** Every start drops the trigger that refuses an
`UPDATE` of a `form_versions` row and makes it again — `DROP TRIGGER IF EXISTS`, then
`CREATE TRIGGER`, two statements that each commit alone — and from `0.2.0` does the same with the
trigger that refuses an `UPDATE` or `DELETE` of an `audit_log` row. Between the two, such a write is
not refused, from any connection, and a start comes with every restart, while other replicas serve
requests. The server's own routes make neither write: the trigger stands against every other path
into the database ([0025](../decisions/0025-immutability-in-the-database.md)). A deployment that
gave the application's role only `INSERT` and `SELECT` on `audit_log`, as the deployment notes ask,
kept that role from rewriting it throughout; not any other role. How long the moment lasts was not
measured. Read from each tag's code, not run against a release: `0.1.0` makes the version's trigger
so and has no audit log, and every tag from `0.2.0` has both pairs of statements unchanged.
Reproduced on 2026-12-20, on PostgreSQL 17.11, on `main`'s code after `0.15.0`, whose statements are
the same, by a probe at every statement of a start. Fixed in `0.16.0`, where a start replaces
each trigger in place with `CREATE OR REPLACE TRIGGER`; a replica of `0.15.0` or earlier that starts
during a rolling upgrade still drops them (SAFETY-ANALYSIS B3).

**`@formancy/server` from `0.2.0` through `0.15.0`, on a database first made by `0.1.0`, keeps
whatever value a form's access is written as.** A new database has `forms.access_submit` from its
`CREATE`, with a check refusing anything but `authenticated` and `public`. A database first made by
`0.1.0` gained the column from an `ADD COLUMN IF NOT EXISTS` that carries no check, and no later
release added one, so a value written there other than through the server — by hand, by a
migration, by a fixture — is kept. The server reads anything but `public` as `authenticated`, so no
such value opened a form; what is missing is the database's half of *private until opened*, which a
manufacturer's own writes to that table may rely on. A database made by `0.2.0` or later is not
affected. Read from each tag's code, not run against a release; reproduced on 2026-12-20 on
PostgreSQL 17.11, on `main`'s code after `0.15.0`, with `forms` taken to the shapes those releases
left by their own statements. Fixed in `0.16.0`, where every start gives such a database the
check, validated, in one statement; a start on one holding a value the check refuses is refused,
naming the forms by path, and leaves the database as it found it until somebody corrects the value
([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md);
SAFETY-ANALYSIS C2, D23).

**Every release of `@formancy/server` from `0.2.0` through `0.15.0` records a change of a form's
access that clears its origin allowlist as leaving the allowlist `unchanged`, and an empty allowlist
as an empty string; and writes the entry after the change, so a change whose entry cannot be written
stands.** `PUT /f/:path/access` sent without `allowedOrigins` sets the form's allowlist to none, so a
public form then takes an anonymous response from any site; the `form.access.changed` entry it
writes to the audit log has `allowedOrigins: 'unchanged'` in its detail. Somebody reading the audit
log for when a form was opened to every site finds it recorded nowhere: the entry names the change
of access, not the list it cleared. An empty list, which refuses every anonymous response, is
written `''`, which reads as nothing set, and a list as its items joined with spaces; no entry says
what the access was before. The route appends the entry once the change has committed, so where it
cannot be written the change stands and, from `0.5.0`, the server's log says `audit.unwritten`. Read
from each tag's code — the route in `app.ts` through `0.4.0`, in `routes/access.ts` from `0.5.0` —
not run against a release; on `main`'s code after `0.15.0`, whose route and `setFormAccess` were
`0.15.0`'s, the three cases of `access-route.test.ts` named below failed, each on the detail those
releases write. Fixed in `0.16.0`
([0279](../decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)):
the entry has `submit` and `allowedOrigins` as the change left them and `submitBefore` and
`allowedOriginsBefore` as it found them, the allowlist in words —
`no allowlist: any origin, or none sent`, `empty allowlist: every anonymous response refused`, or
`allowlist: ` and the list as JSON — and the access found is the one the storage's write replaced,
read by that write under the row's lock, so a change landing in between is the one recorded as
replaced; and the entry commits in the change's transaction, so a change whose entry cannot be
written is not made, and the request answers `500`. That holds for the two storages formancy
ships, the PostgreSQL one and `createMemoryStorage`. A `Storage` implemented elsewhere that answers
the access replaced without calling the builder makes the change with no entry and no error, and
the server cannot tell; one written in JavaScript that answers nothing answers `500` with its
change already made. `access-route.test.ts` reads the entry back
through `GET /audit` for a list left out, a list and an empty one, holds the empty one to the form
refusing the origin it had listed, and holds a change whose entry the storage cannot keep to leaving
the access as it was; `access.test.ts` in `server-core` holds the words to what `maySubmit` does; on
PostgreSQL, in CI, `server.integration.test.ts` reads two entries from `audit_log` and holds a row
the database refuses to taking the change with it, and `racing-writes.integration.test.ts` holds
the entry a change writes while another is in flight to naming, as the access it replaced, the one
that change committed. Those PostgreSQL cases were seen to fail on 2026-12-21, by hand, on
PostgreSQL 17 under Docker Desktop on Windows: the refused row with the entry inserted after the
change committed; the race with the subquery's lock taken out, with the new row returned for the
old, and with the entry built from the use-case's own lookup of the form. What the route does is unchanged: a list left out
is still no allowlist. Entries already stored are not rewritten; a replica of `0.15.0` or earlier
writes the old detail, after its change, during a rolling upgrade; and the upgrade past `0.15.0` of
a database first made by `0.1.0` that holds a stray access sends an operator down the route of the
release before
([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).
`MIGRATIONS.md` says how to read what those entries say.

**`@formancy/angular` from `0.2.0`, and `@formancy/builder-angular` from its first release, `0.3.0`,
through `0.15.0`, import `@angular/common` without declaring it.** Their shipped code imports
`NgTemplateOutlet` and `NgComponentOutlet` from it, which ng-packagr leaves for the application's
install to satisfy, and each manifest lists it only as a devDependency: the manifests published to
npm name no devDependency, and their peers are `@angular/core`, and for the renderer Material and
its CDK, so a consumer's package manager is never told the package needs it. Read from each tag's
manifest and source and from npm's record of each release's, not run against a release. An
application has `@angular/common` itself, so an install that places the package inside the project
finds it there. Measured on 2026-12-20 with pnpm 12.4.2 and Node 24.21.0, by Node's own resolver: a
probe package declaring what these two declared, installed from its tarball beside `@angular/common`
22.3.3, asks for `@angular/common` with `import.meta.resolve`. With `hoist: false` it resolves,
through the project's own `node_modules`, which holds pnpm's virtual store, and under pnpm's global
virtual store (`enableGlobalVirtualStore`), which keeps the package outside the project, it fails
with `ERR_MODULE_NOT_FOUND`. An Angular application's build, whose bundler would meet the same
import, was not tried, nor was Yarn Plug'n'Play. Fixed in `0.16.0`, where both take
`@angular/common` as a peer at `^22.0.0`, the range of their `@angular/core` — the same probe
declaring it resolves under the global virtual store — and `apps/docs/src/shipped-imports.test.ts` fails a published package
whose shipped source imports any package its manifest does not depend on at runtime or take as a
peer, where it read formancy's own names alone (arc42 §10;
[0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

**Every release from `0.2.0` through `0.15.0` draws a field with `widget: "toggle"` as a checkbox
in every shipped theme, and in Pop as on while it is off.** Both renderers draw the toggle, a
checkbox marked `data-formancy-part="toggle"`, inside its field, where each theme's rules for a
field's checkbox outweigh the toggle's own: they name the field and an attribute, and the toggle's
named its part alone. Measured in Chromium on `0.2.0`'s stylesheets and on `0.15.0`'s: a square,
28px in Pop, 20 in Blueprint and Paper and 22 in Dusk, with the checkbox's tick. In Blueprint, Dusk
and Paper the checkbox's `background` also cleared the switch's knob, so the toggle was an ordinary
checkbox and nothing was misread. In Pop the knob stayed, a dot filling the box while the toggle was
off, and moved almost wholly out of it when it was turned on, so off looked chosen; where the toggle
is a consent, a person could leave believing they had agreed, or not, to the opposite of what is
sent. The element's `checked` and the accessibility tree are right throughout. Fixed in
`0.16.0`, where each theme names the toggle as the checkbox rules name it; an on switch shows
disabled and invalid as an off one does, and the keyboard on it, in every theme; its knob stands
out from its fill by 3:1; and the knob is mirrored right to left and drawn as a box of its own
under forced colours. The same change has Blueprint's and Dusk's disabled rule say
`background-color`, so a disabled select there draws its arrow, measured on `0.15.0` and after: by
each release's stylesheets, Dusk's has lacked it since `0.2.0`, the first release to draw one, and
Blueprint's since its select first drew one, in `0.14.0`; a disabled typeahead in Dusk, likewise
without one since `0.2.0`, draws its own (D7a). `scripts/toggle-browser-test.mjs` and
`scripts/toggle-seen-browser-test.mjs`, in `pnpm test:browser`, fail a theme that draws the switch
otherwise (SAFETY-ANALYSIS D7b).

**Every release from `0.2.0` through `0.15.0` draws a chosen checkbox or radio that is disabled or
invalid as an enabled, valid one in Blueprint and Dusk, and without the state's fill in Pop; in
Dusk, one with the keyboard on it as one without; and a typeahead with no arrow in Blueprint, and
with its arrow over the end of a long choice in Pop and Dusk.** Pop, Blueprint and Dusk say chosen
with a `:checked` rule on the box that outweighs a field's disabled, invalid and focus rules, and
the rule every control in a field shares outweighs the typeahead's own; Paper draws its mark in
`::before`, which no field rule reaches, and showed each state. Measured in Chromium on each
release's stylesheets, on the markup the renderers draw today; `0.2.0` is the first to draw a
checkbox, a radio or a typeahead of its own. A disabled control still cannot be changed, an invalid
field still shows its message in words, and the typeahead still opens and is named a combobox; but
in Dusk a keyboard user saw nothing move onto a chosen checkbox or radio, which WCAG 2.4.7 does not
allow. Fixed in `0.16.0`, where each theme paints the state on a chosen control in its own terms,
Blueprint and Dusk draw the switch's outline on every checkbox and radio with the keyboard on it,
and the typeahead's arrow rule names the field and the input and the arrow's side right to left.
Blueprint's invalid on a chosen control is its red in place of the signal, a change of hue, 1.24:1
against it, and on one not chosen its red edge, 1.95:1 from the edge at rest, both faint;
`0.16.0` rings a box or circle in the red as well, outside its edge. Paper's disabled is drawn on a
hairline, faintly whether a control is chosen or not, and so was its invalid through `0.15.0`, the
hairline's foot alone in vermilion from `0.2.0`, which in `0.16.0` takes the whole hairline.
`scripts/checked-browser-test.mjs` and `scripts/select-arrow-browser-test.mjs`, in
`pnpm test:browser`, fail a theme that draws them otherwise, and name the faint cells
(SAFETY-ANALYSIS D7a and D7c). In Pop, and in Blueprint where it is not chosen, a checkbox or radio
both disabled and invalid is drawn as one only invalid, in every release from `0.2.0` through
`0.15.0`. Fixed in `0.16.0`, where each theme draws both, and the same check fails one that does
not (SAFETY-ANALYSIS D7c). A switch both disabled and invalid is drawn as one only invalid in Pop
and Blueprint, on or off, and in Dusk when on, in every release from `0.2.0` through `0.15.0`; in
`0.16.0`, in Blueprint, on or off, and in Pop when off. A check holds it to invalid's paint in
computed values, and nothing asks whether it shows disabled (SAFETY-ANALYSIS D7b; arc42 §11).

**Every release from `0.4.0` through `0.15.0` draws a disabled or invalid rating step as an
enabled, valid one, chosen or not, in every shipped theme; and every release from `0.2.0` through
`0.15.0` fills a chosen option's box in Pop with its chip's own yellow.** A step's radio lies unseen
over its label, and a field's disabled and invalid rules reach only the radio; Pop's rule for a
chosen box in a chip weighed less than the rule filling every chosen box yellow. Measured in
Chromium on each release's stylesheets, on the markup the renderers draw today; `0.4.0` is the
first to draw a rating, `0.2.0` the first with Pop. A disabled rating still cannot be changed and an
invalid one says what is wrong in words; a chosen box in a chip keeps its tick or dot and its ink
edge, which outlines it on the yellow. Fixed in `0.16.0`, where each theme draws both states on
the step in its own terms, and both at once, invalid on the edge and disabled on the fill or the
number, the chosen step still told from the rest; and Pop fills a chosen box in a chip with paper,
as one not chosen. Disabled on a step not chosen is faint by design in Blueprint and Dusk, a change
of fill, and in Paper, a dotted foot of a hair and a faded number; and under forced colours a step
still draws neither state. `scripts/rating-browser-test.mjs` and `scripts/checked-browser-test.mjs`,
in `pnpm test:browser`, fail a theme that draws them otherwise, and name the faint cells
(SAFETY-ANALYSIS D7c and D7d; arc42 §11).

**Every release from `0.2.0` through `0.15.0` draws a chosen radio as one not chosen under forced
colours, in every shipped theme, and a typeahead's active row with its text white on white; from
`0.4.0`, a chosen matrix radio too, and a chosen rating step in Pop, Dusk and Paper, and in
Blueprint by its bolder number alone; and a disabled checkbox or radio as an enabled one, in Paper
but for a few dots.** The system replaces the fill and takes away the shadow each theme drew the
dot, a chosen step and a disabled control with: a chosen radio changes no pixel by 2:1 against one
not chosen. The active row is the system's Highlight and HighlightText, and the browser draws a
plate of Canvas behind its text, so no pixel of the text stands out. Measured in Chromium's
emulation on each release's stylesheets on 2026-12-21, on today's markup, the same control each
time; until `0.9.0` a disabled radio group disabled none of its radios (B6a). The element is
checked and the accessibility tree says so; a checkbox's tick is an edge, and the switch's on the
system's Highlight, which forced colours keep. Fixed in `0.16.0`, where each theme draws the dot
as an edge in the text colour, a chosen step in Highlight and HighlightText, the number and the
active row's text with no plate behind them, and a disabled checkbox, radio or switch in GrayText,
Paper's box and circle dotted all round. `scripts/forced-chosen-browser-test.mjs` and
`scripts/typeahead-browser-test.mjs`, in `pnpm test:browser`, fail a theme in which a chosen
radio, matrix option or rating step is not seen as chosen; a chosen step or the active row is not
the system's Highlight with its text in HighlightText, as Chromium resolves them, or its text has
too little ink to be read; or a disabled checkbox, radio or switch paints any part in another
colour than GrayText. They do not ask how the dot is drawn, only that chosen is seen. Under forced colours invalid is said in words, and in Blueprint by the bar on the
field's leading edge as well; and the GrayText of the palette Chromium emulates is about 1.5:1 from
its text, so there disabled is told by hue in Pop, Blueprint and Dusk (SAFETY-ANALYSIS D7d; arc42
§11).

**Every release from `0.2.0` through `0.16.0` draws some of the builder's buttons as the browser's
own when a host mounts the builder outside the admin's pane.** `workbench.css` dressed a builder
button through `.wb-pane button`, the class of the pane the admin draws the builder in, and a host
drawing it in a pane of its own got the browser's button wherever no other rule reached. In
`0.16.0`, measured in Chromium in the playground in both builders, "Add a rule" is 77×21px in
13.33px Arial, unchanged under the pointer and ringed in the page's colour rather than the
workbench's; and a choice's Remove, "Add a choice", "Add “Other, please specify”", every button of
a rule being written and the tree's and the arrangement's dialogs keep the browser's face, size or
padding. `0.2.0` is the first release to ship `workbench.css`,
and by its stylesheet dressed a builder button only under `.wb-pane`, its logic panel drawing "Add
a rule" where no other rule reached; which other buttons each release left bare was not measured
release by release. Each button keeps its name and does what it says, and nothing a respondent
sees is affected: the builder is the authoring tool. Fixed in `0.16.1`, where the property
panel, the logic panel, the arrangement pane and the dialogs join the rule that dresses the
builder's later panes, with its hover, disabled state and ring, and that rule weighs nothing, so
a host's rule about the same button that weighs anything wins over it; one that weighs nothing
too wins only after `workbench.css`, a tie going to the later rule, and the theme's heavier rules
for particular buttons, such as a comparison's Remove, still beat a host's plain `button`. `scripts/builder-buttons-browser-test.mjs`,
in `pnpm test:browser`, fails a builder button in either builder that keeps the browser's font,
size or padding, in the views it opens, and fails if a host's rule of an element's weight, put
before the stylesheet, does not set "Add a rule"'s padding, its edge under the pointer and its ring; it does not open "Add an
arrangement", which the same rule dresses and the playground never draws. In the admin, by the
stylesheets and not measured, the same change gives the fields of the panes added later the
admin's own ring in place of the workbench's.

**`0.14.0`'s published image carries five dependencies at a release with a published advisory**:
Fastify 5.12.5, find-my-way 9.9.0, ip-address 10.7.2, fast-uri 3.1.8 and 4.2.1, and zod 4.6.5, read
from its lockfile, which the image is built from. Each fix is within the ranges already declared,
so a host installing `@formancy/server` afresh from npm resolves it already. Fixed in `0.15.0`,
whose lockfile carries Fastify 5.12.9, find-my-way 9.10.2, ip-address 10.7.7, fast-uri 3.1.9 and
4.2.4, and zod 4.6.7.

**Fastify 5.12.5, in every published image through `0.14.0`, has five more advisories that only Fastify
published**, in its own repository and in neither GitHub's advisory database nor npm's, asked on 2026-12-23.
Read from the advisories and the server's code, not run:

- **One is reached, without a login**: GHSA-5jx6-q7gq-p2vm, CVE-2026-135218, high. A request's body sent in
  very small pieces takes many times its size in memory, and one never finished is kept, since the server
  sets no limit on how long a request may take; enough of them end the process. By the advisory, a reverse
  proxy that collects the body before it forwards it prevents this.
- **Two need Fastify's `handlerTimeout`**, which the server does not set: GHSA-fqjj-x8w6-f5vq and
  GHSA-3qgw-9275-xf8w, medium. **One needs a schema for headers registered by name**, and the server registers
  none: GHSA-5qj4-j8jg-phhx, medium.
- **One lets a route run that a check has refused**, where the client leaves while a later hook waits for
  something: GHSA-xf8g-mcp2-r5vm, CVE-2026-133326, high. The server's one such hook waits for nothing, so it
  is not reached as far as reading shows.

Fixed in `0.15.0`, whose image has the flaw of Node 26.15.0 above: a host on an older image takes `0.21.0`.
What else those images install was not asked for in this way.

**Every published image through `0.16.0` carries semver 7.8.5, a release with a published
advisory**, GHSA-rfgr-cjwv-66j6 of 2026-12-15, read from the lockfiles they are built from. The time it takes to parse a version range grows with the square of its
length: 635 ms for 16,000 characters, measured on 2026-12-22 on Node 24 on Windows. It is there for
Fastify, which gives it the range a plugin says it needs of Fastify
(`lib/plugin-utils.js`, read in 5.12.9), so the ranges come from the packages an image is built from
and none from a request. Fastify asks for `^7.6.0`, so a host installing `@formancy/server` afresh
from npm resolves the fixed 7.8.6 already. Fixed in `0.16.1`, whose lockfile carries it.

**Every published image through `0.16.1` carries three packages at a release with an advisory that only
their own projects published.** npm's advisory database has none of the three, asked on 2026-12-23. GitHub's
has the first only as an entry nobody reviewed, GHSA-wx5q-ff5q-79f3, that names no package, and not the other
two. So `pnpm audit` and Dependabot report nothing; a scanner that goes by CVE numbers may report the first. No
request to the server reaches the first two; the third is reached by one kind of setting.

- **Fastify 5.12.9, 5.12.5 through `0.14.0`**: GHSA-7qrp-hgc9-5878, CVE-2026-154395, high. A client that
  resets HTTP/2 streams leaves what was being sent open, memory and file descriptors with it. The server
  starts Fastify without HTTP/2 and has no setting for it. Fixed in 5.12.10.
- **`@fastify/rate-limit` 11.2.0**: GHSA-24mh-2vvh-5r45, CVE-2026-133312, medium. A limit on failed logins,
  written as its documentation showed, can be passed by attempts sent at once. The server's limit on logins
  counts every attempt as it arrives, failed or not, and is not written that way. Fixed in 11.3.0.
- **`@fastify/proxy-addr` 5.1.1**: GHSA-fmr2-3fr5-78g8, CVE-2026-121192, medium. A trusted proxy given as an
  IPv6 link-local address with its zone, `fe80::1%eth0`, is trusted on every link, so a host on another link
  of the same machine with that address names the client a rate limit counts. Reached only where
  `FORMANCY_TRUST_PROXY`, or `createApp`'s `trustProxy`, holds such an address, which the server accepts, on a
  machine with more than one link. Fixed in 5.1.3.

Each fix is within the ranges already declared, so a host installing `@formancy/server` afresh from npm
resolves it. Fixed in `0.16.2`, whose lockfile carries them. The other packages the server installs were asked
for in their own repositories the same day, for the versions `0.16.2` carries, and none has another.

**Every published image through `0.16.1` carries postgres.js 3.4.9, two of whose defects are fixed
since.** Neither has an advisory as of 2026-12-23, so a scanner reports neither.

- **An object with an array under `raw`, handed to the driver as `sql(value)`, is taken for the text of
  a query**, so a program that hands it a request's JSON runs SQL whoever sent it wrote. Fixed in 3.4.11.
  The server makes no such call in any release, read from the source of each on 2026-12-23, so no
  request reaches it. A host that makes its own pool for `createPostgresStorage` answers for its own calls.
- **A query the driver cannot build, on a connection with another running, leaves that connection one
  answer behind**: the running one is rejected in its place, and a later one is given the rows of the
  one after it, without an error, or waits for ever. Fixed in 3.4.10. One statement of the server in
  those images is known to do it, the file collector's delete where a pass took 65,533 files or more,
  65,534 through `0.15.0`, which `0.16.2` no longer sends ([SAFETY-ANALYSIS](SAFETY-ANALYSIS.md) B10), and
  only while each of the pool's ten connections is in use and one runs a statement without parameters, as
  listing the forms or the webhooks does. Measured on 2026-12-23 with the server's storage and collector
  over 3.4.9 and 3.4.11, against a stand-in that speaks PostgreSQL's protocol; not on PostgreSQL.

`@formancy/server` asked for `^3.4.9`, so a host installing it afresh from npm resolves 3.4.11 already;
`0.16.2` asks for `^3.4.11`, and its image carries it.

**In every release through `0.17.0` the Angular renderer stores a small negative number without its sign.** In a number
field with neither `grouping` nor `decimals`, a number between minus one and nought typed a key at a time loses its minus
before the next key: `-0.5` is stored as `0.5`, the box shows `0.5`, and nothing is said. One typed with an exponent is
stored wrong as well, `1e5` as 5. The controls for Angular Material lose the sign too. React's renderer is not affected,
nor is a number pasted in whole, nor `-5`. **A host whose form asks for such numbers can give the field `decimals`**, from
`0.15.0` on, which draws another box. Shown in Chromium on 2026-12-25 on the renderer's source a few changes after
`0.17.0`; the binding is the same in every release, read from the code of each. Fixed in
`0.18.0`. Hazard A10a.

**From `0.2.0` through `0.17.0` the Angular renderer shows formatted text with spaces nobody wrote.** Each run of text stands between
two, so where something is bold, in italics or a link inside a word or a number it is torn apart: `1**0** mg` reads "1 0 mg". It is so in
the preview under a `richtext` field, which is drawn where the host supplies no editor, and wherever a host shows an answer with
`FormancyRichText` or `FormancyRichInline`. The answer itself is stored and sent as it was written, and React's renderer is not affected.
**A host that shows such answers for somebody to act on** can show the text as it is stored. Read from the template of each release, and
run on 2026-12-25 in the package's own tests on the source a few changes after `0.17.0`. Fixed in `0.18.0`. Hazard A13.

**Through `0.17.0` the Angular renderer's controls do not say all that the engine says of them.** While a `check` rule waits for its
answer, from `0.3.0` on, no control carries `aria-busy`, in the default ones and in Material's. From `0.2.0` on the picker of a `file`
field carries neither `aria-required` nor `aria-invalid`; the error beside it describes it all the same. Nothing is stored
otherwise for it: somebody who hears the page is not told what a stylesheet can show others. In React's
renderer the tag picker alone does not say a check. Read from the code of each release, and run in the packages' own tests on
2026-12-25. Fixed in `0.18.0`, but for Material's checkbox. A group of
radios or ticks says nothing of its check, on purpose. Hazard D4.

**Through `0.17.0` an editor a host supplies for a `richtext` field is told about the field once, when it is made.** From `0.2.0`
on, in both renderers and with `@formancy/tiptap`. Where a rule locks the field afterwards, the editor goes on taking what is typed
and it is stored; where the field was locked when the form was drawn and a rule opens it, nobody can write in it, and a form that
asks for it cannot be sent. A refusal is drawn beside the editor and not said by it. In Angular, leaving the editor does not count
as having been in the field: `touched` stays `false`, and what a `check`, which came with `0.3.0`, found wrong is shown once the
form is sent or its page left with Next. In React, an editor that takes the place of another while the form is drawn opens with what
the form came with, and the next key in it writes that over the answer. A deployment that supplies no editor is not affected. Run in
the renderers' own tests and against ProseMirror on 2026-12-25, and read in the code of `0.2.0` and `0.17.0`. Fixed in
`0.18.0`, for `@formancy/tiptap` and for an editor that takes `update`. Hazards B6a and D4.

**From `0.3.0` to `0.17.0` a field can go on saying that it is being checked after the check is over.** It happens where the answer
about the value it holds comes before the answer about an older one, or while another field's check is still out. `checking` on the
field's snapshot stays `true` until its answer changes again, and React's controls carry `aria-busy` with it. A host that keeps
its own button back while a field is `checking` keeps it back for good; one that waits for `settle()` is not affected, nor are the
errors. Run in the engine's own tests on 2026-12-25, and read in the code of every release from `0.3.0`. Fixed in
`0.18.0`. Hazard D4.

**In the admin of `0.17.0`'s image a form that does not load opens as a new one, and publishing that replaces the form.**
It happens after a fault of the server's, a lost connection or a "not found" from a proxy in front of it. The page says
"Not published yet" over a form of one question, and the server takes the publish without an objection, since it names no
version it was made from. The version before stays, under Versions, and no response is changed; whoever opens the form
from then on is asked the one question. A host can tell by the list on the left, which has the form. Read from the
code of `0.17.0`, and run on 2026-12-25 against the server's own app with the admin of a few changes later, which
loads and publishes a form in the same way. Fixed in `0.18.0`. Hazard E4.

**In the same admin a form begun at a path replaces one that somebody else has published there meanwhile.** The path was
typed into "New form path", and until the first publish the page does not learn that another form has come to it. Neither
person is told. The version before stays, and no response is changed. Run as the one above. Fixed in
`0.18.0`, whose admin declares that there was no form, and is refused. A publish over HTTP that declares nothing still goes
over what is there, by design ([0092](../decisions/0092-publishing-declares-what-it-opened.md)). Hazard E4.

**In the same admin a form's responses that do not load are reported as none.** After a fault of the server's or a lost
connection the page says "No submissions yet.", and it says so for a moment while they are on their way; of versions it says
"Nothing published yet." Nothing stored is changed. Whoever doubts it can load the page again, or ask the server for
`GET /f/:path/submissions`. Read from the code of `0.17.0`, and run on 2026-12-25 on the source a few changes later, which had
the same lines. Fixed in `0.18.0`. Hazard B17.

**Every release through `0.16.2` can take a server minutes to check a small form.** From `0.2.0` the time grows
about threefold with each level an arrangement is nested: a valid form of 792 bytes, 17 levels deep, took 68 seconds,
and one of 426 bytes with a mistake 8 levels deep 66. In every release it also grows with the square of the
mistakes in a form. The server checks a form somebody publishes in the thread that answers everybody else, so
whoever may publish can stop it; nobody else can. A host that calls `validateSchema` on a document from elsewhere
is open to it in the same way. Measured on 2026-12-24: the two forms on the source of `0.16.2`, and one form nested
12 deep on the published packages of `0.2.0`, `0.3.0`, `0.5.0`, `0.10.0`, `0.14.0`, `0.15.0` and `0.16.2`, 258 to 276 ms in
each and under 1 ms in `0.1.0`. Fixed in `0.17.0` for these causes and not in general (below). Hazard D3, and
[0290](../decisions/0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md).

**From `0.2.0` through `0.16.2` a respondent who comes back to a changed form is told that questions are gone which
are not.** `ResumeNotice` in React and `formancy-resume-notice` in Angular name every change between the two versions,
a new question among them and from `0.4.0` a reworded one, by its path in the schema, as a question no longer on the form
whose answer is kept. Read from each release's code. A host that draws a notice of its own is not affected. Fixed
in `0.17.0`. Hazard B2, and
[0293](../decisions/0293-the-server-says-which-answered-questions-a-form-no-longer-asks.md).

**A saved draft whose form is published again can lose an answer, or bring it back under another question, in every
release through `0.16.2`.** Each of these was run on 2026-12-24 on the published packages of `0.1.0` to `0.10.0`, `0.14.0`,
`0.15.0` and `0.16.2`, with the storage in memory and from the publish to the stored response.

- **One question is deleted and another renamed to its key**, with the rename declared: the draft comes back with the
  deleted one's answer under the other. The response is stored that way, and nothing in it says so. The renamed
  one's own answer is under `__orphaned`.
- **A question becomes a group or a list, or a list becomes a group**: the answer stands under the key until somebody
  types in the group or adds a row, and is replaced then. Under a list that starts with rows (`minItems`) it is replaced
  as the form opens, with nothing touched. The response is stored without it, and nothing says so.
- **A question is renamed in one version and again in a later one**, as a builder declares it: a draft from between comes
  back with the box empty and the answer under `__orphaned`.
- **A group is renamed, and the form is published once more for any reason**: a draft from between loses the answers in
  the group to `__orphaned` in the same way.
- **A page is still open on the old version when a rename is published, and saves**: the answer is stored under the old
  key, which no field reads.
- **A column of a repeater is renamed**: its answers stay under the old key in every row, and are stored there. A removed
  column's stay there too, where every other removed field's move to `__orphaned`.
- **An answer is kept aside under a path that holds one already**, a field removed, brought back, answered and removed
  again: the second replaces the first.

**From `0.8.0` through `0.16.2` an answer that does not fit what its question became stops the form as well.** Where the
question became text on the form, the answer is dropped when the form is sent. Where it became a group, a list or a type
the answer does not fit, the form is refused with `type`, `shape` or `option` until the person answers there, mostly
over a box both renderers draw empty; but for a list that starts with rows, where the answer is gone by then. `0.1.0` to
`0.7.0` store a text under a number or a group as it stood, and `0.1.0` to `0.5.0` under a list too, which `0.6.0` and
`0.7.0` refuse. Run on the same releases.

A response stored in any of these ways stays as it is, and nothing finds it for the operator. Fixed in `0.17.0`, but for
what is listed below as found while making it. Hazards B1 and B2, and
[0294](../decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md).

**From `0.2.0` through `0.16.2` the builders' property panels take a form's translations away.** A text held as a reference
to its translations was drawn as an empty box, and what was typed there replaced it in every language, so a
reader of each other one is asked in the author's. The document is valid and nothing names what it cost. `0.2.0`
has the React builder alone; read from its code and run on the source of `0.16.2`. The lost words stay in the
document under `i18n.messages`. Fixed in `0.17.0`, which does not mend a form edited before. Hazard D9, and
[0288](../decisions/0288-a-translated-text-is-reworded-in-place.md).

**From `0.2.0` through `0.16.2` what is typed in React's property panels can act on the form instead.** Somebody who
leaves the structure tree or the arrangement by Tab, having used a key in it, and types finds the focus back in the
tree after the first letter, and the next keys are its commands. **Backspace, for a typing mistake, removes the
question**; a `d` duplicates it, from `0.8.0`; and in the arrangement a `u` takes the section round an item away. The tree says
what it did, and undo takes it back. Angular's builder does not do it. The keys are read from each release's code, and the
rest was run on the source of `0.16.2`. Fixed in `0.17.0`. Hazard D11, and
[0289](../decisions/0289-every-command-of-a-tree-has-a-button.md).

**From `0.2.0` through `0.16.2` "Move" in a builder's arrangement can move another item than the one it names**, where
the named one is taken out while the question is open. Read from `0.2.0`'s code, and run on the source of `0.16.2`.
Fixed in `0.17.0`, where the question closes. Hazard D11, and
[0289](../decisions/0289-every-command-of-a-tree-has-a-button.md).

**Every release through `0.14.0` lets the browser and the server's replay judge one set of answers
differently, by roads found between 2026-11-22 and 2026-12-12.** Where the two disagree, the
browser refuses what the server accepts or sends what it refuses, and an error can come back on a
field the browser does not show, which leaves the person nothing to answer. Each was measured
against the source that followed `0.14.0`; its range is read from the releases' code, and what else
was run is named. Fixed in `0.15.0`:

- **A rule reading an answer a hiding cleared in the same pass decides as though it were still
  there**, read from `0.1.0`'s engine; a pass that clears an answer now runs again
  ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)).
- **A computed rule that cannot be worked out keeps, in the browser only, what it last wrote**,
  read from `0.1.0`'s and `0.14.0`'s engines, while the replay holds nothing: a total kept at 0
  walked the browser past a payment page the replay showed, and the replay refused the response for
  want of a card number. It now holds nothing in both
  ([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)).
- **A list a rule hides is given its first rows before any rule has run**, read from `0.1.0`'s
  engine, so a rule reading it while it is hidden decides by rows nobody was given: where that hid
  a reason the person gave, the replay cleared it and refused the response. It is now given them
  when it is shown
  ([0248](../decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)).
- **A list stored as `null` cannot be counted, and a rule reading a group a computed rule writes
  into cannot be evaluated**, each run on 2026-11-22 against `0.14.0`'s engine: a `visible` or a
  `required` rule reading either fails open on the replay too, so the answer to a field it hides is
  stored and a field it makes required is not asked for. Hazard A5.
- **A computed field reading a row of a repeater inside a group runs before the row rule that
  writes it**, and shows a value the server does not store; only the source was run
  ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md), hazard A5).

What the fixes change for a version published before is in *Characterised by this document* below
and in [`MIGRATIONS.md`](../../MIGRATIONS.md); responses stored before keep what they were stored
with, and never migrate.

**Every release from `0.3.0` through `0.14.0` stores what a page a `skip` rule walks past holds**:
an answer a client sent for it, a passport number typed before the person said they need no visa
after all, and a default on a page skipped from the start. Measured on 2026-11-26 against the
source that followed `0.14.0`, and read from `0.3.0`'s code; no release between was run. Fixed in
`0.15.0`: the server stores, and hands to a webhook, the engine's `submission()`, which leaves such
a page out, while every rule still reads it (below). A response stored before may hold such
answers, and nothing finds them for the operator. Hazards A4 and A10, and
[0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md).

**Every release from `0.2.0` through `0.14.0` checks no sourced answer on a page against its
list.** The walk that finds a deployment's sourced answers took a page for a group and asked the
source about none of the fields on it, so on any paged form a value the list does not offer was
stored. Measured on 2026-11-27 against the source that followed `0.14.0`, and read from `0.2.0`'s
code; no release between was run. Fixed in `0.15.0`, where a paged form version published before
refuses, with `option`, a sourced answer it accepted. Hazard A7 in
[`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md).

**Every release through `0.14.0` that says a number to a person in words cuts it to three
places**, in the answers checked before sending, a submission read back and the error under a
field: 0.0001 is said "0", 12.3456 "12.346", and a `min` of 0.0005 "Enter 0.001 or more", on Node
24.21 (ICU 78.3). A person
checking a dose before sending reads a number the form does not hold. Fixed in `0.15.0`, which says
every digit, by the one function a box shows a number with. Hazard A13, and
[0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md).

**From `0.10.0` through `0.14.0`, React and Angular draw a hidden field a computed rule writes,
with its value**, in a box named by its label, as though it were one of the person's answers. Fixed
in `0.15.0`: such a field draws nothing. Hazard D21 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md).

**From `0.10.0` through `0.14.0`, a computed field whose options come from a source is said by its
stored value**, not its row's label, since nothing asks the source for it: a choice a rule writes
reads as the key stored. Found while making `0.10.0`, which first drew a computed field as its
answer in words (0216). Fixed in `0.15.0`: React and Angular ask the source once for the name of
what is stored, never searching, and say it, and a key the source does not name is said as stored
([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md), which
supersedes that part of [0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)).

**Every release since a field could name a source, through `0.14.0`, loses a source that
throws.** A source whose `resolve` throws, rather than returning a promise that rejects, is never
reported in either renderer: thrown from a search, the field says it is searching for as long as
the form is open, and the error reaches the page uncaught; thrown from the request that names what
a draft holds, it reaches the framework's error handling, which in React unmounts a root with no
error boundary, and the whole form goes.
Fixed in `0.15.0`: a throw is a source that failed, as a rejection is.

**Every release through `0.13.0` has the builders' condition editor write a date and time as the
author's own wall clock.** On a `datetime` field it wrote what its local date-and-time box held,
`departs > "2026-10-08T10:30"`, and a rule compares that as text with answers stored in UTC with
seconds: such a rule holds at the wrong moment, off by the author's offset from UTC on the day they
wrote it, and one using *is* never holds. Every gate passed it, since the expression type-checks
and decides something for every answer. Fixed in `0.14.0`: the editor writes the instant the
author chose, `departs > "2026-10-08T08:30:00Z"`, and a publish names, as a warning, a rule
comparing a date or a time with text not in its answers' shape. A rule an earlier builder wrote
keeps its expression, because the author's zone was never recorded, and is named only when its form
is published again. Hazard A11 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0235](../decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md) and
[0236](../decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md).

**Every release through `0.13.0` draws a select in a shipped theme without the room kept for its
arrow, and in Blueprint without the arrow.** The rule every control shares outweighed the select's
own, because `:is()` weighs as much as its heaviest branch. In Blueprint it took the drawn arrow
away, so a select gave no sign that it opens, and typing into it changes the choice; in every
theme it gave back the arrow's room, so a long choice ran under it; right to left, the arrow stayed
at the right. Measured in Chromium on `0.13.0`, and read, not run, in `0.2.0`'s Blueprint stylesheet,
whose shared rule outweighs its select's in the same way. Assistive technology is unaffected: the control
still opens and is named a combobox. Fixed in `0.14.0`: the select's rule outweighs the shared one,
and each theme draws the arrow at the left right to left. Hazard D7a in
[`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md).

**The schema `@formancy/spec` publishes in `0.8.0` to `0.13.0` calls version 5 open, and names a
field's `description` as all it adds.** Its `specVersion` description, which an editor shows an
author writing a document, says "version 5, which is open, a field's `description`" in the
`formancy.schema.json` of each of those six releases, read from their tags on 2026-11-16; `0.7.0`'s
and earlier name no version open. Version 5 froze on 2026-10-27, before `0.8.0`, holding a field's
`autocomplete`, `placeholder`, `default` and `shuffle`, an option's `exclusive` and `keepPlace` and
a rule's `message` too ([0201](../decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)).
The sentence is prose, and validation does not read it; `MIGRATIONS.md` and this document said
frozen throughout. A manufacturer characterising one of those releases should take the version's
status and contents from them, not from the schema's description. Fixed in `0.14.0`, whose
description says what each version added, version 6's `precision` among them, and no version's
status, as `0.15.0`'s does with version 7's constructs added; `apps/docs/src/claims.test.ts` fails while it calls any version open. Before the fix it
called version 6 open too, in no release.

**Under a content security policy whose `style-src` has no `'unsafe-inline'`, `0.4.0` to `0.12.0`
draw the Angular signature surface without its `touch-action: none`, and `0.2.0` to `0.12.0` let
the TipTap editor collapse runs of spaces.** The Angular surface wrote the property in its
template, which Angular sets as an attribute that such a policy refuses; the surface is then
`touch-action: auto`, and only the fallback that cancels each touch from a listener stops the
page panning ([0101](../decisions/0101-a-control-is-operable-without-a-theme.md)). `@formancy/tiptap` let
TipTap write ProseMirror's base rules into a `<style>` through `innerHTML`, which such a policy
refuses, and Trusted Types refuse first. Both were found on 2026-11-05, the first time a browser
here was served such a policy and watched; the releases before were not run under one. A page
whose policy admits inline styles, or that sets none, is not affected. Fixed in `0.13.0`: both are
set through the CSSOM, which no policy governs. Hazard C4 in
[`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md).

**Every release from `0.2.0` through `0.11.0` publishes a `pattern` that backtracks only with
Unicode semantics.** The engine runs a pattern with the `u` flag, and the analysis that refuses one
that can be made to backtrack read it without, where `\p{L}` is a p and a brace: `(\p{L}+)+` was
rated linear and published. With the expression `0.11.0`'s engine compiles, 26 letters and a NUL
took 392 ms on Node 22, four times as long for every two letters more, measured on 2026-10-30, so
anyone who can reach such a form can hold the server's CPU with one answer. Found after `0.11.0`
was released. Fixed in `0.12.0`: the analysis reads the pattern with the flags the engine runs it
with, from one definition in `@formancy/spec`. A version stored before is not analysed again until
it is republished, so a deployment upgrading from an earlier release should republish every form
with a pattern, which refuses one that backtracks ([`MIGRATIONS.md`](../../MIGRATIONS.md)). Hazard
D3 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0226](../decisions/0226-a-pattern-is-analysed-as-it-runs.md).

**`0.10.0` cannot draw a repeater a computed rule writes once the rule has written a row**, and
earlier releases were not run. The rows a rule writes carry no row id, and both renderers key a row
by its id, so each throws `Row 0 of "…" has no _id`. Before the rule writes a row, the repeater is
drawn as an ordinary one: a row can be added and typed into, and while the expression cannot be
evaluated such a row stands on the screen, and the server, which drops what arrives for a computed
field, stores none of it. A repeater's `minItems` is met with an empty row, which the server's
replay stores for a submission that sent nothing. Measured on 2026-10-29 on `0.10.0`'s code, whose
changelog says only that such a repeater is drawn as an ordinary one. Fixed in `0.11.0`: a field
inside a computed one is read-only, a computed repeater's rows are not topped up, added, removed or
moved, and the rows a rule writes are given ids. Hazard A3, and
[0218](../decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md).

**`0.8.0` to `0.10.0` cannot summarise a number question with more than about 110,000 answers.**
`summariseAnswers`, in `@formancy/core/summary`, spread every answer into `Math.min`, which throws
`RangeError` past the engine's argument limit: on Node 22, 100,000 passed and 120,000 threw. The
three releases' `summary.ts` is the same file, measured on 2026-10-30; a browser's limit differs
and was not measured. Fixed in `0.11.0`: a number keeps its count, sum and bounds, and the server
counts a page of responses at a time
([0224](../decisions/0224-a-summary-is-counted-a-response-at-a-time.md)).

**`0.10.0` lets focus fall to the page after a person removes a row**, adds the last row a
repeater allows, or moves a row to an end, in both renderers: the button pressed is drawn out with
the change and nothing moves focus, so the next Tab starts from the top of the form (WCAG 2.4.3).
Measured in jsdom on 2026-10-29 on `0.10.0`'s code; earlier releases were not run. Fixed in
`0.11.0`: focus goes into the new row, the row in a removed one's place, or a moved row's button
([0219](../decisions/0219-focus-follows-a-row-a-person-adds-removes-or-moves.md)).

**Every release through `0.11.0` leaves a typeahead's list where it is as a person arrows
through it**, in both renderers, so the row a screen reader names can lie outside what the list
shows: after End, the last of the playground starter's twelve languages sat 168 px below
Blueprint's list, measured in Chromium on 2026-10-30. A gap recorded since
[0072](../decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md). Fixed in `0.12.0`:
the row arrowed to is scrolled into view, and the page with it when the list runs past the window
([0227](../decisions/0227-the-row-arrowed-to-is-scrolled-into-view.md)).

**`0.11.0` writes a value of an unexpected shape as the text `[object Object]` in four places**,
read from its code by the lint rules `0.12.0` adds; when each began was not traced:

- **an expression** that returns a record with numeric `seconds` and `nanos` keys returns that
  string instead of the record, so a computed field can hold it;
- **a code node** bound to an answer that is an object or a list draws a scannable code of the
  string, or of its items joined;
- **a submission read back in words**, and a rule's explanation in the builder of why a field is
  hidden, say a quantity, a tick, a choice or an uploaded item holding a record as that string;
- **the React builder** names a translated choice's Remove button "Remove [object Object]", so
  each such choice is announced alike.

A submission is untrusted and the engine keeps what it is given, so an answer can have any shape.
Fixed in `0.12.0`: the expression returns the record, the code node draws nothing, a submission and
an explanation say such an answer as JSON, by one function, `answerAsStored` in
`@formancy/core/words`, and the button is named by the choice's value, as the Angular builder
already did.

**`0.7.0` to `0.10.0` give a field drawn with no control no element carrying its id** — a file
field in a deployment that takes no uploads, a choice whose source the deployment lacks — measured
on 2026-10-20, so the error summary's link to it does nothing, and from `0.9.0` `useGoToField` with
its path focuses nothing. Fixed in `0.11.0`: the sentence in the control's place takes the id, or,
in a list of ticks, the focus moved by its fieldset's. Hazard D4, and
[0221](../decisions/0221-a-field-with-no-control-is-reached-at-its-sentence.md).

**Every release from `0.6.0` through `0.9.0` draws a computed field whose control has no read-only
state as an ordinary control**: a tick box, a choice, a list, a ranking, a matrix, a rating, a
slider, a picker, rich text, a file or a signature that a `computed` rule writes. A person could
tick or choose in it, and the engine refused the change. React drew the control back; the Angular
binding went on showing it, so the screen showed one answer while the form held another — measured
in jsdom on 2026-10-18, a ticked box over `false` and a select showing `b` over `a`. Fixed in
`0.10.0`: each is drawn as its answer in words, in a read-only text box labelled by the field, and
a rule in each renderer and under Material holds every type and widget but a repeater to having
nothing a person can change under a `computed` rule. Hazard A3 in
[`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0216](../decisions/0216-a-computed-answer-is-read-not-operated.md).

**Every release from `0.3.0` through `0.9.0` draws none of the rows of a list of ticks that names an
options source**, as tick boxes or as a tag picker, in both renderers, though the document is valid
and the server checks every value of its answer: tick boxes over a source are an empty group, and
a tag picker a combobox with nothing in its list. Read from their code, and measured in jsdom on
the code after `0.9.0` by the tests of the fix. Fixed in `0.10.0`: both draw what the source returns, and a tick stores its row
([0215](../decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)).

**`0.8.0` and `0.9.0` leave a question nobody answered out of the review before sending**, so one
skipped by mistake is missing at the moment the form asks the person to check, from a list that
reads as complete. Fixed in `0.10.0`: the review lists every question the form asks, the
unanswered ones as *Not answered*, each with its Change
([0214](../decisions/0214-the-review-names-a-question-left-unanswered.md)).

**Every release through `0.8.0` lets a radio group, React's rating and a signature that a rule
disables take an answer.** Neither renderer set `disabled` on a radio group's radios; React's
rating set it on its `role="radiogroup"` element, which disables nothing; and a signature's typed
box, its Clear button and its drawing surface took input under the rule, in both renderers and
under Material — so a click, a keystroke or a stroke changed the answer of a field the form had made
read-only, and Clear erased it. Measured on 2026-10-20 in jsdom. Fixed in `0.9.0`: each radio, the
signature's box and Clear carry `disabled`, its surface says `aria-disabled` and takes no stroke,
and a rule in each renderer and under Material holds every type and widget to having nothing to
operate under a `disabled` rule. Hazard B6a in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0210](../decisions/0210-a-disabled-field-has-nothing-to-operate.md).

**Every release from `0.3.0` through `0.8.0` draws a required tag picker that says nowhere that it
is required**, in both renderers: its box has no `aria-required` and is described by a hint no
element carries, so neither a screen reader nor a theme says it. Measured on 2026-10-20 in jsdom.
**And under Material, `0.8.0` draws no description for eight controls** — the text, the paragraph,
the number, the date, the time, the select, the checkbox and the toggle — though each names its id
in `aria-describedby`, so spec 5's help text is not on the page; `0.8.0`'s changelog says Material
draws it. Found on 2026-10-28, after `0.8.0` was published. Fixed in `0.9.0`: the engine counts a
tag picker as one control, Material draws the description under each, and a rule in each renderer
and under Material holds every type and widget to naming no id it does not draw. Hazard D4, and
[0211](../decisions/0211-every-id-a-field-names-is-drawn.md).

**Every release from `0.3.0` through `0.8.0` gives a signature's typed box none of its field's
state**: no `aria-required`, no `aria-invalid` and no `aria-describedby`, so a screen reader taken
there from the error summary hears the box and not the problem; and names it *Type your name* under
the visible label *Signature*, a WCAG 2.5.3 (Label in Name) failure no axe rule reports. Read from
their code, and measured in React while making `0.7.0`. Fixed in `0.9.0`: the box carries the field's control props and is named *Signature: type your name*.
Hazard D4, and [0212](../decisions/0212-a-signatures-box-says-what-its-field-says.md).

**Every release through `0.7.0` stores an answer of another shape than its type where no
constraint reads it.** The engine read a value's type only where a constraint needed it, so a
`text` field with no length, pattern, format or mask stored an object posted for it, a `number`
with no bounds stored a string, and every `hidden`, `richtext` and optional `checkbox` stored
whatever arrived; a group's value was never checked to be an object; and a decimal computed into a
field — the documented way to add up money — stored an object that made the form impossible to
submit. Read from their engines' code, and held by the tests of the fix, twenty-eight of whose
cases failed against the engine before it. Fixed in `0.8.0`: every answer is checked against the
shape its type stores, `ANSWER_KINDS` in `@formancy/spec`, before any constraint reads it, in the
browser and on the server's replay, so a published form version is held to it without being
republished. Hazard A1a in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md).

**Every release through `0.7.0` shows a field's errors as codes.** Both renderers and Material
drew the engine's codes under a question — `required, minLength`, in English under a German form —
and a `validate` rule's code as its author wrote it, a word no catalogue knows. Fixed in `0.8.0`:
each of the engine's codes is a sentence in the form's language with the field's own limit in it,
and a spec 5 rule says its own `message`; a rule in an older document still has its code said as
written. Hazard D20, and [0191](../decisions/0191-an-error-is-said-not-coded.md),
[0198](../decisions/0198-a-rule-says-its-own-message.md).

**Every release through `0.7.0` gives a paged form's error summary a link that does nothing.** A
failed send lists every page's problems while showing the first page with one, and a link to a
question on a page not drawn found no element: focus stayed on the link. Measured on `0.7.0`, in
both renderers. Fixed in `0.8.0`: the link moves to the question's page and focuses the question.
Hazard D4, and [0205](../decisions/0205-a-summary-link-goes-to-its-questions-page.md).

**Every release through `0.6.0` answers a field keyed after a name every object has with what the
object inherits.** A path was read with `value[key]`, so a required field keyed `constructor` and
left empty counted as answered by `function Object` and was stored, a rule reading it could not be
evaluated and a `visible` rule showed what it hid, the export printed a function's source, a draft's
rename to such a key was never applied, and a list the deployment supplies was found under
`constructor` where it configured none, its answers stored unchecked. A group, a row or a matrix
answer holding an answered `constructor` could be read by no rule, because the expression library
tells a map by that member; a list sent where a group was asked for answered a field keyed
`length` with its own; and a message id `toString` missing from a locale gave the renderer a
function for a label. A field keyed `__proto__` lost every answer, and a matrix row so valued
could not be answered past the server's parser. Measured on 2026-10-18 and 2026-10-19 against
`0.6.0`'s code. Fixed in `0.7.0`: an answer is read as the value's own, a list answers no key,
the library is handed such an object as a `Map`, and `__proto__` is refused as a key. Hazard B11
in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md).

**In every release, a group keyed `constructor` holding a field keyed `prototype` cannot be
answered.** Fastify 5.12.5 parses a JSON body with `secure-json-parse` 4.1.0, which refuses an
object under `constructor` that has a `prototype` member, as prototype poisoning, with a `400`; a
submission or a draft answering that field is such a body. Measured on 2026-10-19, and the same for
a matrix keyed `constructor` with a row valued `prototype`. The format does not refuse the pair,
since the limit is the server's parser and not the document.

**Every release through `0.6.0` draws a radio group, a set of tick boxes and a signature with no
element carrying the field's control id**, in both renderers and, for the two groups, in Angular
Material — the signature since it arrived in `0.3.0`, and Material since it arrived in `0.4.0`.
The error summary's link and a failed submit move focus by that id, so a link to one of
them left focus on the link and did not scroll, and a failed submit whose first invalid field was
one of them left focus on Submit: a person told that the form had a problem and not taken to it.
Measured in React against the published `0.6.0`, and in all three by the tests that hold the fix,
each of which failed before it. Fixed in `0.7.0`: the groups' fieldsets and the signature's typed
box carry the id, and focus moves to the first option or to the box. Hazard D4 in
[`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0186](../decisions/0186-a-fields-control-id-names-its-group-or-its-control.md).

**Every release through `0.5.0` validates nothing a document says about a repeater.** The engine
validated fields, and a repeater is not one: its `maxItems`, `required` on it, and a `required` or
`validate` rule whose target is the repeater were accepted at publish and evaluated nowhere, in
the browser or in the server's replay. A submission with more rows than allowed, or none where
rows were required, was stored, and a rule aimed at a repeater failed open where validation
fails closed. Found on 2026-10-18 and recorded before it was fixed. Fixed in `0.6.0`: a repeater
is validated as a field is, the engine refuses a row added or removed past a bound, and neither
renderer offers the button. **A short submission is still topped up** with empty rows where the
list is shown, as the browser opens the form, so `minItems` refuses it only where a field in those rows is required.
Hazard A1 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md).

**Every release through `0.5.0` hides only what a rule names.** A field inside a group a
`visible` rule hid was still drawn and validated, so a required one made the form impossible to
send, the server refusing it too; a repeater's rows on a page the answers walk past were
validated; and `clearOnHide` on a group or a repeater was read from nothing. Fixed in `0.6.0`: a
rule hides or disables a group with its fields and a repeater with its rows.

**Every release through `0.5.0` lets a computed field be typed over, and its server store what
was typed.** The renderers drew a field a `computed` rule writes as an ordinary control, and the
engine took a value set on it. Where the expression could be evaluated the rule overwrote that
value at once; where it could not, because an input it reads was still empty, the typed value
stood. The server replays the same engine, so a total sent with an input it reads left out was
stored as though computed. Read from each release's engine code, and every case that holds the
fix failed before it. Fixed in `0.6.0`: only the rule writes a computed field, a value handed in
— a draft, a prefill, a request body — is dropped before the first pass, the field's snapshot
says `readOnly`, and both renderers and Material draw its text, paragraph, number, date, time and
date-and-time controls read-only. **A control with no read-only state of its own** — a tick box,
a choice, a slider, a picker — is drawn as before; a change in it does not take, though the
Angular binding can go on showing it, and a `disabled` rule on such a field is the documented
remedy. Hazard A3 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md), and
[0181](../decisions/0181-a-computed-value-is-the-engines.md).

**From `0.4.0` through `0.5.0`, an example that names a list is told the form has no such
field**, and so is one naming a group, a row or a page, in the scenario panes, `check_scenarios`
and the publish's warnings alike. Worse for an example used as evidence: one expecting a field to
be visible in a row the list does not have passes, so it vouches for a field nobody can see.
Fixed in `0.6.0`: the check says what the path names and how to name a row, and that example
fails ([0182](../decisions/0182-a-list-is-filled-row-by-row.md)).

**Every release from `0.3.0` through `0.5.0` lets a tag picker a rule disabled be changed.** A
`disabled` rule greys a field out and the field keeps its answer; a renderer holds that by
disabling the control's elements, because the engine accepts a value set on a disabled field.
The tag picker draws a list, and a remove button on each chip, outside its text box. Measured in
jsdom on 2026-10-18, before the fix: in React the remove buttons stayed enabled and a click took
an answer away, and a list open when the rule landed stayed drawn with rows a click added; in
Angular the text box was not disabled either, so the field was typed into and chosen from as
though enabled. Fixed in `0.6.0`: the box and every remove button are disabled with the field,
and the list is drawn only while the field is enabled. Hazard B6a in
[`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md).

**Through `0.5.0`, a typeahead a rule disabled can be changed through its list.** A rule landing
while the list was open left it drawn, and a click on a row changed the answer of a field the
form had made read-only. Measured in jsdom with the fix taken out, in both renderers; that
`0.5.0` draws it this way was read from its code. Fixed in `0.6.0`: each typeahead draws its
list only while its field is enabled ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)). Hazard B6a.

**Through `0.5.0`, a list from a source can look complete when it is not.** A source could answer
rows and nothing else, and the control counted what it was handed, so a source that pages either
looked complete or claimed a total of `limit + 1`, and a row it matched and could not hand over
was left out unsaid. A person who does not see the answer that exists picks the nearest one that
is offered, and the membership check passes it. `0.6.0` lets a source answer a page,
`{ options, more, withheld? }`, refuses an ambiguous page whole as a source that failed, and never
calls a list complete that the control cut, that the source said goes on, or from which it
withheld rows — held by `packages/spec/src/options-source.test.ts`, with a property over answers
and limits, by `packages/core/src/options-status.test.ts` and by
`packages/renderer-suite/src/behaviours/options-status.ts`, run against each renderer. **A source written for `0.5.0` gains nothing until it answers pages**, and
a page that says `more: false` when more rows match is the same defect, which nothing here
detects. Hazard A7a ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)).

**Through `0.5.0`, a sourced control can tell its person to do what they cannot.** As the
changelog records, measured on `0.5.0`: a plain select said *keep typing to narrow*, *type at
least 2 characters* and *Type to try again*, though nobody can type into a `<select>`, and a React
select whose source failed once stayed failed for as long as the form was open; a field a rule
disabled searched its source and said what it found; and an Angular sourced field searched again
after a choice and a blur. Fixed in `0.6.0`: what a sourced control says is decided once, by
`optionsStatus` in `@formancy/core/words`; a plain select has sentences of its own and asks again
when the person comes back to it after a failure; and a disabled field asks only for the name of
what it holds and says nothing. Held by
`packages/renderer-suite/src/behaviours/options-status.ts` and `options-disabled.ts` beside it, run against each renderer.

**`0.2.0`, `0.3.0` and `0.4.0` can take an accepted submission's attachment away, and replace
its bytes.** The `PUT` that receives a file's bytes writes the row back as it read it before
the write — and, in `0.4.0` with a scanner, before the scan — as `stored` with no submission,
unconditionally. If a second `PUT` for the same file is stored and claimed by a submission
while the first is still being written or scanned, the first puts the claimed row back to
unclaimed, for the collector to delete a day later, and its bytes replace the ones the
submission was accepted with. Nothing in the submission records either. The clients this
repository supplies never send that second `PUT` — the admin's uploader offers the file anew,
under a new id, for every attempt — so it takes a proxy or HTTP library retrying the request,
an integrator's uploader that sends the bytes again without offering again, or whoever holds
the file's id, on purpose. Reproduced on real PostgreSQL against `0.4.0`'s route, with a
scanner held open and, without one, with the write held open; `0.2.0` and `0.3.0` have the same
sequence without the scan, read in their source but not run. Fixed in `0.5.0`, with a
residual: a request whose scan and write together outlast two minutes can still replace the
bytes, though not the row, and the supplied clamd adapter does not keep a scan inside that.
Hazard B10 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md) has both, and
[0153](../decisions/0153-a-file-is-received-by-one-request-at-a-time.md) the fix.

**Every release through `0.4.0` answers a request that fails on the server with what was
thrown.** Fastify's default reply to an error carries its message: for a database error the
failing query and its parameters, for a full disk the path it could not write. From `0.2.0`, a
file's id that is not a uuid — in the address that reads a file or receives its bytes, or in a
response naming its attachments, the last two public — is such a failure, so anybody could have
the query and the id they sent read back to them. And the route that receives a file's bytes has
no rate limit. Fixed in `0.5.0`: a 5xx says its status and nothing of what was thrown, such an
id is an unknown file, and the bytes are limited as their offer is
([0172](../decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)); see the changelog.

**Every release through `0.4.0` answers a NUL character with a `500`.** PostgreSQL holds no U+0000
in `text` or `jsonb`, and nothing before it looked: a NUL in a form's path — on the public read,
which no limit counts — in a sign-in's email, in a submission's answers or in most else a request
sends to be looked up or kept fails in the database, and the reply is the error's, quoting the
failing query and the value, as the entry above says. The `500`s were measured on real PostgreSQL
against the code after `0.4.0`; that each release looks up and stores these values the same way
was read in its source, not run. Fixed in `0.5.0`: a NUL in an address names nothing, and a
body with one is refused as malformed, `400`
([0173](../decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)); see
the changelog.

**Every release through `0.4.0` cannot export a form whose path holds a character outside
Latin-1 or a control character, and from `0.2.0` cannot serve a file named so.** The name goes
into `content-disposition`, Node.js refuses to write a header holding such a character, and the
answer is a `500` carrying Node's `ERR_INVALID_CHAR` and its sentence naming the header. The
supplied uploaders send a file's own name, so a file named in Japanese on a respondent's disk is
enough; the bytes are kept, and can be read from the store directly. A Latin-1 name such as `café.pdf` is served, as one raw byte that the server sent
as Latin-1 before a file and as UTF-8 before an export — Node.js 22 with Fastify 5.12.5, measured
on 2026-10-11. Read in those releases' source and measured on the code just before the fix, not
run on them. After `0.4.0` the `500` lost its words to 0172's change everywhere but here,
because the error's reply failed on the same header and Fastify 5.12.5's last-resort reply runs
no hook. Fixed in `0.5.0`: a name is encoded as RFC 6266 and RFC 8187 have it, and an error's
reply drops a header Node would refuse
([0175](../decisions/0175-a-name-goes-into-a-header-encoded.md)).

**Measured functional gaps.** Against the official CEL corpus: 2,344 cases
total, 704 in scope and run, **589 passed and 115 failed**, 2 refused
deliberately by formancy's own policy, 1,638 excluded as out of scope. The 115
failures are real gaps in the expression evaluator, enumerated in
`packages/expressions/CEL-CONFORMANCE.md`. A manufacturer whose forms use
expressions should read that file rather than this summary. Three more failed through `0.19.0`, 118: a rule that goes through a list
written empty in the rule itself, `[].exists(e, e == 2)`, was refused when the form was published, and nothing was stored.

**Declared scope limits**, refused by the validator rather than mishandled:

- Nested repeaters are rejected ([0012](../decisions/0012-pages-scope-nothing.md)).
- Pages below the top level are rejected.
- A `datagrid` column may not name a group: a grid's rows are flat, because one heading
  over several answers names none of them ([0078](../decisions/0078-a-grid-row-is-flat.md)).
- Multi-tenancy is absent entirely.

**No release since `0.7.0` opens a version stored with a field keyed `__proto__`, on purpose.**
Every earlier release opened it and lost what was typed into that field without a word; the
engine since `0.7.0` refuses it, so its public read answers `200` and every submission to it is answered
`500` until it is republished without the key. Nothing finds such versions for an operator: search the
stored documents for the key
([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

**Found while making `0.21.0`, and not changed by it:**

- **A thousand and more, typed with the group mark of another language, is stored as one and a bit**: `1,234` in a form whose decimal separator is the comma, and `25.000` in an English one, as Firefox and a Chrome that takes a comma read them before. The box shows what was read once it is
  left. Hazard A10a.
- **A code scanner that ends what it types with Enter sends a form that stands in a `<form>`**, or goes to its next page, after the first code, now that Enter does what the button does. A host leaves out the `<form>`. Hazard B18.
- **A form without a button of ours in a `<form>`**, opened read-only or with `hideSubmit`, is still the browser's to send where it has a single box. Hazard B18.
- **Over a list from a source that never answers, Enter does nothing** until the text is taken back, and in the moment before a request is on its way nothing says why. Hazard A7a.

**Found while making `0.20.0`, and not changed by it or by `0.21.0`:**

- **`required` on a group or a page asks for nothing**, and neither does a `required` rule about a group, as in every release (*Known anomalies*, the first). Hazard A1.
- **A rule about a group is not asked where nothing of the group is shown**, and whoever sends a response can answer so that all of it is hidden. A rule that has to hold in any case is about a question that is always
  shown. Hazard A1.
- **The warning at a publish does not see a name that is worked out**, `i["q" + "ty"]`, where such a rule was left behind by an earlier release. Hazard B1a.
- **Nor does it see a part that an answer does not have**, `files[0].szie`, or a row that a matrix does not have. Through `0.19.0` it named these, and named those there are as well, so that it told nobody which was which. Hazard B1a.
- **A rule that compares a whole group or row with one it writes out**, `address == {"city": "Bern"}`, is neither followed nor refused when a question in the group is renamed or moved, as in every release, and no publish names it: it is
  never true again. Hazard B1a.

**Found while making `0.19.0`, and not changed by it or by a release since:**

- **Of two items of an arrangement that are the same in everything**, two codes of one answer for one, the mark can be on the other after one is moved past it, and
  Delete takes that one out. Hazard D25.
- **An arrangement that places nothing draws nothing**, though its pane says that the form then falls back to the order of the model. A form that is drawn by one
  asks no question. Hazard D24.
- **A row whose last question is dragged out stays, empty**, and nothing can be dropped into it. It draws nothing. The command to move puts something into it.
- **Dragging was tried with a mouse and with no finger.** On a touch screen the hint about it is not shown. The commands under the list and the keys
  do the same.

**Found while making `0.18.0`, and not changed by it or by a release since:**

- **What a response costs grows with the rules of its form.** A pass over the rules has a budget, and how many passes a form takes to settle is
  up to its rules. The worst responses found in three rounds of looking for them took one to two seconds a pass on a busy machine, and three to four
  where a rule fails for each element of a list that `exists` or `all` goes through. Hazard D2, and
  [0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md).
- **A rule that looks through its list for each of its rows is good for some three hundred rows**, three such rules for 175. Past that the
  response is refused with `too_much`, though nothing is wrong with it. Hazard D2.
- **An answer a program sends under a wrong key is not kept**, and all that says so is `leftOut` in the reply, a `201`, which names the first twenty and does
  not say that there were more. Hazard A4, and
  [0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md).
- **What stands under `__orphaned` in a response is stored as it was sent**, with a draft or without one, and nothing judges it. Hazard A4.
- **A pattern the analysis runs out of time over is let through**, as in every release. Hazard D3.
- **An agent that reads responses through `@formancy/mcp` reads what strangers wrote**, and may take it for an instruction. A `viewer`'s key keeps it
  from publishing. Hazard C8.

**Found while making `0.17.0`, and not changed by it or by a release since:**

- **The admin's session is in reach of any script on the server's address.** It is kept in `sessionStorage`, and the
  server serves the admin on its own origin, so a deployment that serves pages of its own there gives them the
  session. Hazard C4, arc42 §11, and [0291](../decisions/0291-the-server-serves-the-admin.md).
- **The time to check a form is bounded for the causes above and not in general, and so is the size of its errors.**
  At 256 KB, what a request may have, 2,476 choices that read one another's answers in circles took fourteen to
  eighteen seconds, and 124,000 nodes that are no nodes ended a process with 1 GB of heap. Through `0.17.0` some 180 groups inside
  one another exceeded the stack, and the check threw where it would have refused; `0.18.0` refuses such a form. All of it takes the role that may
  publish. Hazard D3, and
  [0290](../decisions/0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md).
- **A text that is reworded leaves its translations saying what it said before.** The panel says so where it is
  edited; the Translations tab does not mark them, and nothing at publish does. Hazard D9.
- **The resume notice names a question in the default language of the version it was on**, whatever the person reads the
  form in, unless the host gives its words, and does not name one that a rule may hide while keeping its answer.
  Hazard B2.
- **What a draft's migration keeps aside is sent with the form**, also what stood on a page a `skip` rule walks past,
  which a response otherwise leaves out. And a question that moved into a group or out of one comes back empty, with
  its answer kept aside. Hazard B2, and
  [0294](../decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md).
- **A saved draft does not say which version its page had open.** What an open page saves after a publish is found under
  its field's present key and the first it had, and under no other. **Where that publish gave the key to another question,
  the answer stands under that one**, and is stored there. One that does not fit a simple type its question has now has
  the form refused. And nothing is reported. Hazards B1 and B2, and arc42 §11.
- **A field renamed back to its first key says nothing of the one in between.** A draft under that one has its answer kept
  aside, and its respondent is told only that questions may be different. A rename declared by hand from the last key
  says nothing of the first, and an older draft's question is told as gone. No screen of the builders renames a key.
  Hazard B1.
- **A key taken from a deleted question and given to one that was added later brings an older draft's answer with it**,
  under the other question, since the draft's version does not have that one. Hazard B1.

**Found while making `0.16.0`, and not changed by it or by a release since:**

- **A switch both disabled and invalid is drawn as one only invalid** in Blueprint, on or off, and
  in Pop when off, as every release through `0.15.0` drew it in Pop and Blueprint, on or off, and in
  Dusk when on. A check holds it to every part invalid paints, in computed values; nothing asks
  whether it shows disabled. Hazard D7b, and arc42 §11.
- **Under forced colours a rating step draws neither disabled nor invalid**; invalid is said in
  words, and in Blueprint by the bar on the field's leading edge as well; and disabled, the system's
  GrayText, is told in Pop, Blueprint and Dusk by hue alone in the palette Chromium emulates, about
  1.5:1 from its text. `scripts/forced-chosen-browser-test.mjs` names those cells. Hazard D7d, and
  arc42 §11.
- **Disabled is faint by design** on a checkbox, radio or rating step not chosen in Blueprint and
  Dusk, a change of fill alone — 1.12:1 and 1.14:1 on a rating step — and in Paper on a checkbox or
  radio's hairline, chosen or not, and on a rating step not chosen, a dotted foot and a faded
  number; the checks name those cells. Hazard D7c, and arc42 §11.
- **In Pop an option's box inside its chip is drawn 24 pixels across with a shadow of its own**, not
  the 20 without one its rule asks for, since that shadow is all that says a box in a chip is
  disabled; nothing measures it (arc42 §11).
- **A draft expires, and nothing warns the respondent before it does**: the resume does not say
  when, nothing keeps a copy of one deleted, and a leaked key saves a new draft under it after the
  expiry, which the person's page resumes as theirs. Hazards B16 and C5, and
  [0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md).
- **An abandoned draft keeps its files for its lifetime**, thirty days and a day where they stayed a
  day. A save and a claim of the same two files lock them each in its own order and can deadlock,
  one answered `500` — not raced; and what decides a take begun before a save committed is
  PostgreSQL's re-test of the file's row, observed once by hand in review and run by no case.
  Hazard B10, and [0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md).
- **A rolling upgrade keeps `0.15.0`'s defects until its last replica stops**: its collector still
  races a claim and takes a file a draft holds a day after its offer, its starts take no lock and
  can fail beside a new one, and each drops the two triggers for a moment. Upgrading every replica
  together avoids them; [`MIGRATIONS.md`](../../MIGRATIONS.md) has the alternatives. Hazards B3,
  B10 and D22.
- **A start waits for another's**: the first start of `0.16.0` reads every draft, measured at
  7.0–8.4 s for 100,000 drafts on 2026-12-18, and a replica started meanwhile serves nobody; a
  `statement_timeout` on the server's role ends the wait; and a start cut off from the database
  holds the lock until TCP keepalive finds it gone, about two hours by the operating system's
  default, read from PostgreSQL's documentation and not run. Hazard D22, and
  [0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md).
- **Nothing compares the rest of an upgraded database with a new one.** The missing check on a
  form's access was a `CREATE`'s that never reached a database made before it, and another such
  difference would be found only by reading. Hazard D23, and
  [0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md).
- **A `Storage` implemented outside formancy that never calls the `audit` builder keeps no entry for
  a change of access, and nothing in the server notices**; one written in JavaScript that answers
  nothing makes the change and answers `500`
  ([0279](../decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).

**Found while making `0.15.0`, and not changed by it or by a release since:**

- **Every rule still reads what a skipped page holds**, which is no longer stored, so a stored
  response can hold a field shown because of, or a value computed from, an answer it does not hold,
  and what a client sends for such a page can still decide which fields are asked. Hazard A3, and
  [0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md).
- **A form whose rules reach what they change themselves stops at a bound**, in whichever state its
  last pass left, and the replay can stop in another, with an error on a field the browser does not
  show; nothing refuses such a form at publish. And **a value no browser sent is judged after a pass
  for each rule, not settled**, so where its form has a chain down a list's rows, a row a full
  settling would hide can keep the answer the client put there. Hazard A2, and
  [0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md).
- **A rule computing a whole group or list is held to its shape, not its members'**: a member of
  another type is written, and the browser and the replay alike refuse the response with a `type`
  error on a field nobody can type into. Found by review on 2026-12-12 (arc42 §11).
- **Inside a group, a row rule's whole read of what other row rules compute depends on the order
  the document lists them in**, so a running total down such rows can be a pass behind and the
  replay can store none; and **a path computed at run time, `lines[int(n)].qty`, is read whole**.
  Hazard A5, and [0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md).
- **A pair of suggestions handed in with both values keeps both, agreeing or not**; that they agree
  is a `validate` rule the author writes, and nothing warns an author whose pair has none (hazard
  B13, [0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)). **A suggestion
  cannot be aimed at a field in a repeater's rows**
  ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
- **A choice is cleared only by a person's write**, so a list reading a computed or suggested
  answer, or one a hiding clears, keeps a choice made under the old answer; a choice the new list
  would still offer is cleared too; a host prefilling by `setValue`, the choice before the answer
  its list reads, loses the choice without an error; and a required list a rule disables is left
  empty, and the form unsendable, until the rule enables it. Hazard B14, and
  [0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md).
- **An adapter that ignores the answers `members` is handed checks a value against its whole
  list**, as before, and nothing tells a deployment that its adapter does. Hazard A7, and
  [0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md).
- **A number field with `grouping` or `decimals` is a text box**, as every number field without a rating or a slider is from `0.21.0`, with no spinner and no stepping by
  the arrow keys; a computed value is shown rounded and kept whole; text that is no number is stored
  as typed until it is corrected, and a rule reading it meanwhile errs and fails open; a number said
  in words is written in Latin digits, grouped in threes, in every language; through `0.20.0` Angular Material draws
  such a field with the default control; and `diffSchemas` reports a change to either property as a
  field changed. Hazard A13, and
  [0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md).
- **A rounding mode's spelling is checked when the rule runs**, so `round(d, 2, "half-up")`
  publishes and errs at every evaluation; and **a version 6 document's `dec` of a value the checker
  cannot type is published, and fails when it runs**, as on `0.14.0`. Hazards A14 and E5, and
  [0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md).
- **A rule asking who is filling the form in, and an option a rule withdraws, are not access
  control.** An answer posted for a field a role disables, or a withdrawn option set directly,
  handed in or posted, is kept and passes validation, on the server too, and a field a role hides
  still has its stored answer in what the browser was handed. Hazards A16 and A17, and
  [0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md) and
  [0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md).
- **The server believes the roles a deployment's `senderRoles` answers**: one reading a header, a
  cookie or a field the browser can write gives anybody any form, and its answer reaches the browser
  whole. With it set, reading a form that asks verifies the credential the read carries, an argon2
  verification on a public route no limit counts; a directory that is down fails every read, resume
  and response of such a form with a `500`, and one that stalls holds each for five seconds, a bound
  chosen rather than measured; a failure at the replay costs an anonymous sender the challenge they
  solved; and removing the option strands a current version that asks. Hazard A18, and
  [0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md).
- **A form opened read-only is a view, not access control**, and it keeps a hidden answer and
  decides what is drawn with the viewer's clock. Hazard B15, and
  [0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md).
- **A prepared form does not notice its document edited in place**, and an engine built from it runs
  the rules it was prepared with. Hazard A15, and
  [0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md).
- **`setCurrentVersion` and `insertVersion` on the storage port still move a form without the
  condition a publish now makes**; nothing in the server calls them
  ([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).

**Found while making `0.14.0`, and not changed by it or by a release since:**

- **A comparison through a list rule's own variable is not seen at publish.**
  `steps.all(s, s.at >= startedAt)` publishes whatever the two fields' precisions are, and
  compares as text, wrongly if they differ; the builders' condition editor writes no list rule, so
  only a hand-written one reaches it. Give the fields compared there one precision, or compare two
  dates and times with `timestamp()`. Hazard A12, and
  [0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md).
- **A computed instant above precision 3 is padded, not measured.** A rule computes through `Date`,
  which keeps milliseconds, so the digits after the third are zeros added. Never rounded or cut: a
  computed answer with a non-zero digit beyond the field's width is not stored. Hazard B12.
- **What the typed control does not keep, at its edges**: a supplied value wider than its field
  shows the digits that fit and looks complete, and an edit drops the hidden ones; a wall clock
  that happens twice, on the night the clocks go back, is read as the earlier instant, so a
  one-digit edit there can move the answer by an hour; an instant whose local year leaves
  0000–9999 shows an empty control. Hazard B12.
- **The typed control has no clock picker**, and its shape is fixed and ISO-like,
  `YYYY-MM-DD HH:MM:SS` and the digits, not the person's locale; and **the error under it cannot
  tell a missing digit from a missing day**, both being `shape`, so on a date and time with a
  precision it asks for both (0238).
- **A field without a precision keeps version 5's losses**: a date and time still resets supplied
  seconds to `00` when edited. Declaring a precision is the remedy (arc42 §11).
- **Two temporal fields a rule compares with each other cannot be changed one at a time** in a
  builder when the change would give them two shapes: it is refused, naming the other field, and
  the author removes the rule, changes both and writes it again (0238).
- **Angular's typed control, `FormancyTypedTemporalInput`, is not a `ControlValueAccessor`**: it
  takes `value` and emits `valueChange`, so a host using it in a Reactive Forms form binds the two
  itself.

**Found while making `0.13.0`, and not changed by it or by a release since:**

- **A program does not record that it was compiled reproducibly**, so a caller handed one cannot
  ask whether it was ([0228](../decisions/0228-an-expression-can-be-asked-to-be-reproducible.md)).
- **`calls` and `inexact` are read from the checked expression**, so a value typed `dyn` is named
  in neither, whatever it holds when the expression runs
  ([0229](../decisions/0229-a-program-says-what-it-calls-and-where-it-is-not-exact.md)).
- **A document's groups and repeater rows are declared as before**, their members `dyn`, so a rule
  reading one is checked as it was; declaring them by member would refuse documents valid today
  ([0231](../decisions/0231-a-variable-may-be-declared-by-member.md)).
- **That a field's addition takes a row of its own, and none when empty, is held by nothing** but
  the rules themselves: jsdom sees no CSS and the browser gate checks no addition
  ([0233](../decisions/0233-a-host-may-add-content-under-a-field.md)).

**Found while making `0.12.0`, and not changed by it or by a release since:**

- **A version stored before `0.12.0` is not analysed again until it is republished**, and nothing
  searches the stored documents for a pattern that backtracks; republishing an unchanged document
  analyses it ([0226](../decisions/0226-a-pattern-is-analysed-as-it-runs.md)).
- **A tag picker's list has no row arrowed to**: Enter adds its first match, so a later match is
  chosen by typing until it is first
  ([0227](../decisions/0227-the-row-arrowed-to-is-scrolled-into-view.md)).

**Found while making `0.11.0`, and not changed by it or by a release since:**

- **A listing asked for no page is every submission**, read into the server's memory to send it,
  so a client written before paging keeps working; only a signed-in caller with `submission.read`
  can ask ([0222](../decisions/0222-submissions-are-listed-a-page-at-a-time.md), arc42 §11.2).
- **A summary read while responses arrive counts a list that moved**: a response stored while its
  pages are read is counted or not by where its place falls, so a count can be one short of a
  listing made a moment later ([0224](../decisions/0224-a-summary-is-counted-a-response-at-a-time.md)).
- **Nothing is announced when a row is removed.** Focus lands in the row in its place, and a screen
  reader hears that control, not that a row went
  ([0219](../decisions/0219-focus-follows-a-row-a-person-adds-removes-or-moves.md)).

**Found while making `0.9.0`, and not changed by it or by a release since:**

- **Under Material, a field's description and its count are drawn outside the form field**, so
  they are not inside the element that carries the field's path, and a tool reading a field by
  that element misses them ([0211](../decisions/0211-every-id-a-field-names-is-drawn.md)).

**Found while making `0.8.0`, and not changed by it or by a release since:**

- **A default left alone is stored as the person's answer**, indistinguishable from the same
  answer chosen, and a required field with a default is answered before anybody reads it, so
  `required` does not make a person look at that question. Where the difference matters — a
  clinical question, a consent — the field should have no default. Hazard A10, and
  [0197](../decisions/0197-a-default-is-where-something-fresh-starts.md).
- **Nothing records that the person looked at the review before sending**
  ([0204](../decisions/0204-answers-can-be-checked-before-they-are-sent.md)).
- **A rule's message is the author's, and nothing checks it against the rule.** It is said for its
  code wherever the field carries it, so a rule whose code is one the engine reports itself — `min`
  — words the engine's error too. Hazard D20, and
  [0198](../decisions/0198-a-rule-says-its-own-message.md).

**Found while making `0.7.0`, and not changed by it or by a release since:**

- **A submission is not required to be an object, and what a form does not define is stored as
  sent.** One sent as a list is stored with `201` unless a required field asks it something —
  `[1, 2]` was, measured on 2026-10-19 — and members the form does not define are stored as they
  arrive. Hazard B11.
- **A `computed` field writing out a map an expression builds loses its `constructor`,
  `prototype` and `__proto__` without an error**, because the library leaves those keys out of a
  literal (above). Hazard B11.

**Found while making `0.6.0`, and not changed by it:**

- **A deployment that configures no options sources checks no sourced answer.** It publishes a
  document naming any source and asks nothing about a value submitted for one. The server's own
  `main.ts` composes `createApp` with no sources, so the image as shipped is such a deployment;
  hazard A7 had said a document naming an unconfigured source is refused at publish, which holds
  only where the deployment configures some.
- **No expression totals a list.** `sum`, `fold` and their like are refused when the engine is
  built; the logic page says what a form can do instead.

**The object store cannot be used through either compose file in `0.4.0`**, nor in `0.2.0`
or `0.3.0`. Both files pass `FORMANCY_FILES_DIR` to the server as a literal path, so a
deployment that follows the object-store block of `.env.example` hands the server two
stores, and it refuses to start on every restart — measured with the published `v0.4.0`
image. A blanked `FORMANCY_FILES_DIR` does not help with those images either: they read the
empty string as a directory. Fixed in `0.5.0`, in the compose files and in the server
together; see the changelog.

**With the S3 object store, a download fails if it is still streaming thirty seconds after
the server asked the store for it**, in `0.4.0` as in `0.2.0` and `0.3.0`. The store's
timeout covers the whole request, body included, so a file still arriving when it runs out
is cut off part-way however steadily it is arriving — and how long a download streams is
mostly the downloader's connection, which backpressure carries back to the store. Thirty
seconds is the store's default and the server sets no other, so no setting changes it. The
local store has no such bound. An upload to the object store is bounded the same way, as a
whole, and stays so after the fix. Fixed in `0.5.0` for downloads, at the cost of
leaving nothing in the server to end a download whose reader has stopped reading
([0155](../decisions/0155-the-object-store-is-timed-on-its-silence.md)); see the changelog.

**Behind a reverse proxy nobody named, every respondent shares one rate-limit budget.** `0.4.0`
counts every public limit by the address on the socket, and behind the reverse proxy the
deployment view draws, that address is the proxy's for every request: thirty submissions a
minute between everybody, and the next refused with `429` for traffic that was not theirs. The
operator is not told, because that server writes no request log, and nothing in `0.4.0` can be
set to change it. Hazard D14 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md) has it. `0.5.0` adds
the setting, `FORMANCY_TRUST_PROXY`, and a request log that names each request's route and
status; with the setting unset it counts as `0.4.0` does. Set wider than the proxy, it turns
this into the opposite defect, a client choosing the address it is counted by
([0156](../decisions/0156-a-proxy-is-trusted-by-its-address.md)).

### Reserved, and not implemented

Each name is reserved in the sense that nothing else may take it, and **reserving is not
the same as being free to adopt.** Acquiring any of them is a new spec version and a
re-characterisation: the document schema is closed, so a reader on the older version
refuses a document carrying one rather than ignoring it
([0051](../decisions/0051-spec-2-adds-types.md)). A pinned deployment therefore keeps
working untouched.

- `async` — an asynchronous validator. `runsOn` already says *where* a check runs, so the
  ordering question is answered; the property that would make a check asynchronous is not
  in `logicRule`, which is `additionalProperties: false`.

An earlier version of this section listed remote option sources and the date-time types
here. Both shipped — `time`, `datetime` and `optionsSource` are in spec 2 — and the
sentence stayed, which would have told a manufacturer to leave out three features the
software has. `signature` and `tagpicker` have since left this list the same way — a spec 3
field type and a spec 3 widget — and the list is checked rather than read. `apps/docs/src/soup.test.ts` now checks every name in this list against the
format's own vocabulary, so it cannot happen again in that direction.

### Characterised by this document, and new since 0.20.0

`0.21.0` is about what somebody types. No package, route, table or spec version is added or changed, nothing stored converts, no document that `0.20.0` took is refused, and no published range of a dependency moves. The expressions, the validator, the server
and what the engine works out are those of `0.20.0`: a sentence was added to the engine's words, in three languages, and one description in the format's schema was shortened.

- **A number field is a text box**, in every renderer and under Angular Material, unless it is a rating or a slider that has both its bounds. It takes a point or a comma where only one number can be meant, and refuses the rest with a sentence that shows how to write a number (*Known anomalies*;
  hazard A10a; [0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). A person meets a box without arrows, and assistive technology says a text box. Checked in Chromium for every change, and tried in Firefox 162 and in WebKit 27.2 as Playwright builds
  it on 2026-12-29; not in Safari.
- **Enter in a box of a form that a host has put in a `<form>` does what our button does**, unless a submit button of the host's stands before it: the next page, the check, or sending (*Known anomalies*; hazard B18; 0325). **A manufacturer whose forms stand in one tells whoever fills them in with a scanner**, or takes it away.
- **Enter over a list from a source takes only what was found for the text typed** (*Known anomalies*; hazard A7a;
  [0327](../decisions/0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md)). In a tag picker the option whose name was typed in full goes before the first row, over the document's own options as well.
- **The builders' boxes for a number are text boxes too**, and text that is no number, or a number the document refuses, leaves the document with what it had (hazard A10a;
  [0326](../decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md)). A builder is an authoring tool, and no respondent is sent to it.

### Characterised by an earlier version of this document, and new in 0.20.0

`0.20.0` is about the rules of a form. No package, route, table or spec version is added or changed, nothing stored converts, and no document that `0.19.0` took is refused. One published range of a runtime
dependency moves, `@anthropic-ai/sdk` in the server, from `^0.132.1` to `^1.23.0` (*Composition*). **Some responses that `0.19.0` took are refused**: those a `validate` rule about a group says no to.

- **A `validate` rule about a whole group is asked**, in the browser and on the server, and what it finds is said at each question of the group that is shown, **in a form that is published already as well** (*Known anomalies*; hazard A1;
  [0323](../decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md), [`MIGRATIONS.md`](../../MIGRATIONS.md)). A manufacturer whose forms have one verifies each before the upgrade.
- **What a `check` finds wrong with a group is not said at a text or a hidden answer in it**, while a question of it is shown (0323). The response was refused before as it is now.
- **A rule follows a list's column that it reads through the list** when the column is renamed or moved in a builder's session, and what is seen and cannot be followed is refused with the rule's name. A publish warns of more of the
  rules that read what is not there, and no longer of a row's id, a whole row or a part of an answer, whether there is such a part or not (*Known anomalies*; hazard B1a;
  [0322](../decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)).
- **A rule may go through a list that is written empty** and compare what is in it, with anything but a decimal: 589 of the 704 CEL cases that are run pass, 586 before. A reader before `0.20.0` does not open a form with such a rule.
- **The server asks Anthropic through version 1 of its SDK**, where a deployment configures a model, and the SDK is told to record nothing in a tracer the process has registered (hazard C3;
  [0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)).

### Characterised by an earlier version of this document, and new in 0.19.0

`0.19.0` is about the builders, and about a form a host sends with a button of its own. No package, route, table or spec version is added or changed,
nothing stored converts, no document that `0.18.0` took is refused, and no published range of a dependency moves. The engine, the expressions, the server's use-cases
and the validator do what they did in `0.18.0`: what changed of them is comments and one description.

- **A question that is added in a builder is on the form, and a move takes the rules along that read it by its path** (*Known anomalies*; hazards B1a, D24 and D25;
  [0319](../decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)). A host whose own code adds a question and
  then places it has the second refused ([`MIGRATIONS.md`](../../MIGRATIONS.md)).
- **A question can be dragged on the form and lands where the mark is**: at the side of another, just past it, and above or below a whole row. A builder is an
  authoring tool, and no respondent is sent to it.
- **A host may leave our submit button out**, `hideSubmit` in the three renderers, and `useSubmit` and `injectSubmit` go to the page of the first problem and
  put the focus there, or on the error summary where the form has one (*Known anomalies*; hazard D20).
- **A new form in the admin says which language it is in**, an empty one too, so that the words round its questions, an error among them, are in that language (hazard D9;
  [0317](../decisions/0317-a-new-form-asks-for-its-language-first-and-what-is-to-do-stands-apart-from-what-is-good-to-know.md)).
- **What signs, pushes and publishes a release is a job each**, with the rights it needs and no other, and npm is asked to take the release's own identity in the token's place
  ([0318](../decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md); LIFECYCLE). Which of the two a package went
  out with, `npm view` says of each ([`RELEASING.md`](../../RELEASING.md)).

### Characterised by an earlier version of this document, and new in 0.18.0

`0.18.0` adds a renderer, bounds what a response may cost, keeps of a response what its form asks for, and has the server ask the deployment's checks. One
package is new, `@formancy/vue`, and one route, `POST /forms/preview`. No table or spec version is added or changed, nothing stored converts, and no published
range of a dependency moves. **Some documents that earlier releases took are refused**: one nested more than 100 levels deep, a rule that works out the
pattern of a `matches()` or a time zone, a pattern the analysis cannot read, and a picture whose address begins with `/\`
([0042](../decisions/0042-freeze-the-spec.md) lists them). **Some responses are, too**: one with a list of more than 1000 rows or with more than 1000 files,
and one a rule had too much to look at for.

- **`@formancy/vue` renders a form in Vue 3.5.2 or later** (*Composition*; [0305](../decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md)),
  held to the same cases as React's and Angular's renderers, none skipped. There is no builder for it.
- **What a response may cost has bounds**: 1000 rows a list, a million steps a pass, and the answers a rule reads instead of all there are. What a rule had too
  much to look at for is refused, with the new code `too_much` (*Known anomalies*; hazards A1, D2 and D3;
  [0312](../decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md) to [0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)).
- **A response is kept as the answers to its form**, files as they were uploaded, and the first twenty of what was left out are named in the reply (*Known anomalies*; hazards A4 and
  B10; [0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)). A draft is begun by whoever may send the form.
- **What a `check` finds wrong refuses the response, on the server too** (*Known anomalies*; hazard A1;
  [0086](../decisions/0086-a-check-is-named-and-answered-elsewhere.md)). A deployment hands its checks to `createApp`; the image has no way to be given any, and
  refuses each response with an answer to one, but for the answer of a hidden field that keeps it (`clearOnHide: false`), which is stored whatever a check says.
- **The admin has three places for a form, keeps what is not published, and says what a publish would change** (hazards B17 and E4;
  [0296](../decisions/0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md), [0306](../decisions/0306-publishing-says-first-what-it-comes-to.md)). It is an authoring tool, and no
  respondent is sent to it.
- **The packages are published by a job that installs no dependency**, and runs the actions it names, each pinned to a commit. The server image is built
  in it, inside a container that is not handed the job's rights
  ([0309](../decisions/0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md); LIFECYCLE).

### Characterised by an earlier version of this document, and new in 0.17.0

`0.17.0` serves the admin from the server, and corrects what the builders, a resumed draft and the check of a form
did wrong. No package, table or spec version is added or changed, nothing stored converts, and no published range of
a dependency moves. One route tree and one setting are new.

- **The server's image serves the admin at `/admin/`**, under a policy of its own, unless `FORMANCY_ADMIN=off`
  (*Composition*; SAFETY-ANALYSIS C4;
  [0291](../decisions/0291-the-server-serves-the-admin.md)). It is an authoring tool: no respondent is sent
  to it. A manufacturer who characterises the server as the plane respondents use sets it off, or characterises
  the page too. `createApp` serves it only to a host that names its folder, in `adminDirectory`.
- **The server's answers say `x-content-type-options: nosniff`**, where only a file did. The refusals Fastify makes before
  the server sees a request do not: of an address it cannot decode or finds too long, and of a request it cannot parse.
- **A form is checked by a validator compiled from a rewritten copy of the schema** (*Known anomalies*; hazard D3). 60,000
  damaged forms were put to the old one and the new on 2026-12-24, and the two agree but for the errors of an arrangement, whose
  `code` and `path` are others: a mistake is said where it is, and no longer again for each node around it.
- **What a resumed draft reports has `migration.setAside`**, the questions the person had answered that the form no
  longer asks, each with its `path` and its words. Both renderers' notices name those, and their `labels` go by that path
  (*Known anomalies*; hazard B2).
- **A draft's answers follow their fields by the same match the diff uses**, and one with no place left moves to
  `__orphaned`, the draft's own or, in a repeater, its row's, where a removed column's answer used to stay under its
  old key. The diff reports a rename onto a deleted field's key as a rename, and no longer reports what stands in a
  group renamed earlier as removed and added (*Known anomalies*; hazards B1 and B2).
- **The builders reword a text in the form's own language and leave its translations**, have a button for each command
  that was only a key, leave the focus where Tab took it, and close a question about an item when the form changes
  under it (*Known anomalies*; hazards D9 and D11). They draw no form a respondent fills in.
- **`room.css` of `@formancy/themes` is light, and it and `workbench.css` have other colours under the same names**
  ([0292](../decisions/0292-the-room-is-light-and-has-one-accent.md); [`MIGRATIONS.md`](../../MIGRATIONS.md)). Both dress
  the authoring tools; the themes a form is drawn in have not changed.

### Characterised by an earlier version of this document, and new in 0.16.2

`0.16.2` corrects what the server's file collector leaves behind, and moves what it is built from. No
package, route, setting, table or spec version is added or changed, and nothing stored converts. One
published range of what the server depends on moves, `postgres` to `^3.4.11`. `@formancy/code-style`, which
is no part of a form, raises its peers ESLint and Prettier and its own typescript-eslint.

- **The collector deletes the rows of what it removed in batches, and goes past a file the store
  refuses** (*Known anomalies*; SAFETY-ANALYSIS B10). A pass larger than one query, or one that met a
  file it could not remove, deleted no row, at every pass. Through `0.15.0` either could also cost an
  accepted submission its file; what remains of that after an upgrade is under *Known anomalies*.
- **A `Storage` implemented outside formancy has to delete however many files `deleteFiles` names.** The
  port says so now; the type is the same.
- **A removal the object store refuses hands its connection back**, where a long answer kept it until
  the timeout.
- **What the image is built from moved.** Three packages leave an advisory behind that neither
  `pnpm audit` nor Dependabot shows, Fastify 5.12.10, `@fastify/rate-limit` 11.3.0 and `@fastify/proxy-addr` 5.1.3, and postgres.js 3.4.11
  two defects without one (*Known anomalies*). `recheck`, which decides whether a pattern may be published
  (hazard D3), goes from 4.5.0 to 4.6.2, in which its checker changed: the two were given the same 49
  patterns on 2026-12-23, 26 of them this repository's and the rest chosen for it, and judged each alike:
  as the server hands them over, 31 safe, 15 vulnerable and 3 undecided within four seconds. Whether they
  differ on another was not looked for. `@noble/hashes`
  goes to 2.5.0, `@node-rs/argon2` to 2.2.2, jose to 6.3.1, drizzle-orm to 0.45.4 and openai to 7.74.1. All
  but postgres.js are within the ranges published before.
- **The release is built and tested on Node 26**, no older than 26.15.1, where `0.16.1`'s was built on
  22.24.0. The range a host may run stays `>=22.19.0`.
- **`@formancy/angular` and `@formancy/builder-angular` are bundled by ng-packagr 22.3**, which leaves the
  comments out of their JavaScript. Their type declarations keep them.

### Characterised by an earlier version of this document, and new in 0.16.1

`0.16.1` is `0.16.0` on another Node, for a manufacturer: no package, route, setting, table or spec
version is added or changed, no published range moves, and nothing stored converts.

- **The server's image runs Node 26.15.1 on Alpine 3.25.1**, where `0.16.0`'s runs 26.15.0, which has
  CVE-2026-143945 (*Known anomalies*). This is the reason for the release.
- **The image's lockfile carries semver 7.8.6** where it carried 7.8.5 (*Known anomalies*).
- **`@formancy/themes`' `workbench.css`** dresses every button the builder draws, wherever a host
  mounts it (*Known anomalies*; SAFETY-ANALYSIS D4a). It is the authoring tool's stylesheet and no
  respondent sees it.

### Characterised by an earlier version of this document, and new in 0.16.0

`0.16.0` reads and writes `specVersion: "7"`, as `0.15.0` does, so a document moves between the
two either way and nothing stored converts; no spec version is open. It adds no package and no
route, and declares one dependency it did not: `@formancy/angular` and `@formancy/builder-angular`
take `@angular/common` as a peer, at `^22.0.0`, which both imported all along and an Angular
application has (*Required environment*). It adds one setting,
`FORMANCY_DRAFT_LIFETIME_DAYS`, and to the database one table, `draft_files`, two columns,
`drafts.expires_at` and `files.last_held_at`, two indexes, `drafts_expiry` and
`draft_files_by_file`, a file state, `collecting`, and, on a database first
made by `0.1.0`, the check on `forms.access_submit` a newer one has. **What the server refuses
changes**: a start on such a database whose `forms.access_submit` holds a value other than
`authenticated` or `public` is refused, naming the forms, until the value is corrected (0274); a
response naming a file another response claimed, or the collector took, after the server checked it
is refused `422 unknown_file`, where it was a `500`, or a `201` that then lost the file (0270); and
a change of a form's access whose audit entry cannot be written is not made, and answered `500`
(0279). **What is stored changes**: a saved draft holds the files it names, and a draft not saved
for its lifetime is deleted with its answers, which is new behaviour that deletes data (0271;
SAFETY-ANALYSIS B16); and a `form.access.changed` entry says what the access became and what it
was, the allowlist in words (0279). **What a person sees changes**: every shipped theme draws the
toggle as a switch, a chosen checkbox or radio that is disabled, invalid or has the keyboard on it,
a checkbox or radio both disabled and invalid, a rating step that is disabled or invalid, a chosen
control under forced colours, and a typeahead's arrow in its room (above; SAFETY-ANALYSIS D7a to
D7d). What a *host* sees is below;
[`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move, for a host's own `Storage`, a host
calling `setFormAccess`, a reader of the audit log and an operator upgrading a database first made
by `0.1.0`.

- **`Storage.updateFormAccess(formId, access, audit?)` answers the access it replaced**, or `null`
  where no form has the id, and writes the entry `audit` builds from it in the change's commit; a
  storage whose method answers nothing fails to compile. `setFormAccess` takes `actor` and
  `requestId`, writes the `form.access.changed` entry itself, and rejects with an error named
  `StorageLostFormError` where the storage finds no form it had just found; `@formancy/server-core`
  exports `FormAccess`
  ([0279](../decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).
- **`Storage.takeAbandonedFiles(beforeIso)` replaces `abandonedFiles`**, one atomic conditional
  write that waits for no row; `deleteFiles` deletes only files that are `collecting`;
  `insertSubmission` answers an `InsertOutcome`, which server-core exports; and `FileRecord.state`
  may be `collecting`. A storage keeping the old methods fails to compile
  ([0270](../decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).
- **`Storage.keepDraft(record, files)` replaces `upsertDraft`**, saving the draft with the files it
  holds; `deleteExpiredDrafts(nowIso)` is new; `DraftRecord.expiresAt` is required. `createApp`
  takes `draftLifetimeDays`, `startBackgroundWork` starts a draft sweeper beside the others, and
  server-core exports `DRAFT_LIFETIME_DAYS` and `namedFileIds`. `PUT /f/:path/drafts/:draftId`
  answers `unknownFiles` beside `version` when the answers name a file it could not hold
  ([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
- **Every start makes the schema behind one advisory lock**, so starts at once take turns
  ([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)), and **replaces the
  version and audit triggers in place**, with `CREATE OR REPLACE TRIGGER` (SAFETY-ANALYSIS B3).
- **`bootstrapSchema` throws `UnknownFormAccessError`**, which `@formancy/server` exports, on a
  database first made by `0.1.0` whose forms hold an access the check refuses; its `paths` names
  them, and the start leaves the database as it found it
  ([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).
- **`@formancy/angular` and `@formancy/builder-angular` take `@angular/common` as a peer**, at
  `^22.0.0`, and `apps/docs/src/shipped-imports.test.ts` holds every package a published package's
  shipped source imports to its manifest (above).
- **`@formancy/themes` draws the states above**: the toggle as a switch (D7b); a chosen checkbox or
  radio disabled, invalid and with the keyboard on it, a checkbox or radio both disabled and invalid
  as both, and the typeahead's arrow (D7a, D7c); a rating step disabled and invalid, and a chosen box
  in Pop's chip filled with paper (D7c); and a chosen
  radio, matrix option and rating step, a disabled checkbox, radio or switch and a typeahead's active
  row under forced colours (D7d). Each is held by a check in `pnpm test:browser`.

### Characterised by an earlier version of this document, and new in 0.15.0

`0.15.0` reads versions `"1"` to `"7"` and **writes `specVersion: "7"`**, so every form it writes
is refused by a reader on `0.14.0` or earlier — loudly, as the format means it to be, whether or not
the form uses anything version 7 adds. Version 7 adds the `suggest` and `offered` rule kinds and an
offered rule's `option`, a sourced list's `optionsReads`, a `number` field's `grouping` and
`decimals`, and, in a rule, `dec` of a number, `round` with a rounding mode, `roundSignificant` and
`hasRole`; it adds no field type, widget or layout kind
([0269](../decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)).
It adds no package, table, setting or route, and no third-party dependency: `@formancy/server` asks
for undici `^8.14.1`, and formancy runs on Node 22.19 or later, where it said 22.12
([0256](../decisions/0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)).
**What the server refuses changes**: a publish refuses, as `version.call`, a document declaring
version 6 or below that calls what version 7 added, among them a `dec` of a number field `0.14.0`
published (0255); a document calling `hasRole` unless the deployment supplies `senderRoles` (0261,
0263); and, as `invalid_logic`, a loop between computed fields that only field paths show, which
every release through `0.14.0` published — a version stored with one no longer opens, and every
submission to it is a `500` until a version without the loop is published
([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)). A paged form version
published before refuses, with `option`, a sourced answer on a page that it accepted (above). A
publish another overtakes is refused `409 FORM_VERSION_CHANGED` if it declared its base, and, if it
did not, only once it is overtaken on every one of the server's attempts (0266); a session token
in MCP's `FORMANCY_API_KEY` is refused (0264); and the server refuses to start where the connection
it asks at start did not start at `READ COMMITTED`, or where `DATABASE_URL` gives
`default_transaction_isolation` or `statement_timeout` a value other than its connections ask for
(0267). **What is stored changes**: what a page the answers
walk past holds is left out (0246), and by the fixes above a version published before can refuse a
body it accepted, fill a computed field it left empty and strip a hidden value it kept. **What a
person sees changes**: a computed field empties while an input it reads is empty (0251), a choice
goes when the person changes an answer its list reads (0253), and every digit of a number is said.
What a *host* sees is below; [`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move, for a
host's own `Storage`, its tests and its published forms.

- **A `suggest` rule fills its field in a new form until somebody answers it**, and two suggestions
  reading each other are a pair, whichever is typed filling the other; a suggested value reaches the
  server as an answer, and nothing records that it was suggested
  ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md),
  [0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)).
- **An `offered` rule withdraws one of a choice's own options from what can be newly chosen** while
  its expression is false, in every choice control of both renderers and Material, and a value
  already chosen stays. `FieldSnapshot` carries `withdrawn`, and `@formancy/core` exports
  `withoutWithdrawn`; `@formancy/spec` exports `offerableOptions`, and `@formancy/builder-core`
  `offerableOptionsAt`, `ruleOptionLabel` and `ruleRemoveLabel`; a rule naming no option of its
  field is refused as `rule.unknownOption`, one in a repeater's rows as `rule.offeredInRow`
  ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).
- **`hasRole` asks whether whoever is filling the form in holds a role**, answered by the host's
  `capabilities.roles`, asked once a pass; a document calling it is refused when the engine is built
  without one ([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)).
  `@formancy/server`'s `createApp` takes `senderRoles`, and exports `Sender` and `SenderRoles`; `GET
  /f/:path` and a draft's resume return the list as `roles` for a form that asks; server-core's
  `formToFill`, `resumeDraft` and `createSubmission` take a `ResolveSenderRoles`
  ([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
- **A sourced `select` or `selectboxes` may read other answers through `optionsReads`**: every
  `OptionsRequest` carries a required `answers`, `members` takes them as a second argument, and each
  entry `sourcedAnswers` returns carries them; what a source is told is a frozen copy, and a write
  into it throws. `@formancy/spec` exports `optionsAnswers`, `optionsReadPath`, `sameOptionsAnswers`
  and `OptionsAnswers`, and server-core `SourcedAnswer`
  ([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)). A choice
  is cleared when a person's write changes what its list reads, and lists that read one another are
  refused ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
- **A `number` field may say `grouping` and `decimals`**, and is then a text box reading an entry
  strictly in the form's separators; only a value a computed rule writes is rounded where it is
  shown. `FormText` carries a required `separators`, a number question in a summary a required `said`,
  React's `FormancyProvider` takes `numberSeparators` and `@formancy/angular` exports
  `provideFormancyNumberSeparators` and `FORMANCY_NUMBER_SEPARATORS`; `@formancy/spec` exports
  `numberSeparators`, `checkNumberSeparators`, `formatNumberForDisplay`, `numberDisplayInWords`,
  `parseNumberEntry`, `showsNumberDisplay`, `decimalKeypad`, `plainSelection`, `NumberDisplay` and
  `NumberSeparators`; either property beside a rating or a slider is refused as
  `number.displayOnWidget`
  ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
- **`dec` of a double, `round` with a mode and `roundSignificant`**, in a rule of a version 7
  document; `@formancy/expressions` exports `ADDED_CALLS`, `decimalFromDouble`,
  `decimalFromDoubleDigits`, `parseRoundingMode`, `roundSignificant` and `RoundingMode`, `compile`
  takes `specVersion`, and a call in a program's `calls` carries `arguments`;
  `@formancy/core/authoring` exports `callVersionErrors`
  ([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).
- **A form can be opened read-only**, with `createFormEngine({ …, readOnly: true })` and
  `engine.readOnly`, and viewing it writes nothing; `FieldSnapshot` carries a required `computed`,
  and both renderers draw no submit and no control that adds, removes or moves a row, and say a
  choice from a source by the source's name for what is stored, in a computed field too
  ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
- **A document's rules can be compiled once**, with `prepareForm(schema)` and
  `createFormEngine({ schema, prepared, … })`; `@formancy/core` exports `prepareForm` and
  `PreparedForm` ([0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).
- **The engine's `submission()` is what the server stores and hands to a webhook**: `value()` without
  what a page the answers walk past holds
  ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)).
- **`Storage.publishVersion` takes a `Publication` and answers whether it wrote**, writing only while
  the form is still the version the publish read; server-core exports `Publication`, and a storage
  keeping the old signature fails to compile
  ([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).
- **Every connection the server writes on asks for `READ COMMITTED` as it starts**, and a pool handed
  to `createPostgresStorage` must ask for it too, or the storage throws as it is made;
  `@formancy/server` exports `SESSIONS_AT_READ_COMMITTED`, `confirmReadCommitted` and
  `openDatabase`, which opens the database as the server's own start does
  ([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)).
- **`startBackgroundWork` starts what the server runs beside its routes**, the outbox worker, the
  file collector and the challenge sweeper, and stops them with one call; the server's own start
  calls it, and the image sweeps spent challenges whether or not `FORMANCY_CHALLENGE_SECRET` is set
  ([0268](../decisions/0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md)).
- **`@formancy/mcp` sends its key in `x-formancy-api-key`** and a publish's hash as
  `x-formancy-schema-hash`, and refuses a `basedOn` that is not a schema hash before any request
  ([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).
- **The conformance suite** gains `SUBMIT_COMMAND`, the steps `expectOffered`, `expectReadOnly`,
  `expectShown` and `expectOptions`, a fixture's `readOnly`, and the drivers' optional `offers`,
  `readOnlyOf`, `shownOf` and `optionsOf`; a driver without one fails the cases that need it, saying
  so (0254, 0258, 0262).
- **The server's image runs Node 26.15.0 on Alpine 3.25.1**, at the digest of its tag's index, and
  installs pnpm with npm, since Node 25 and later ship no corepack
  ([0257](../decisions/0257-the-image-runs-an-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md),
  [0259](../decisions/0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md)).
- **`@formancy/angular` and `@formancy/builder-angular` are built and tested with Angular 22.3.3**;
  their peer ranges stay `^22.0.0`, and CI's install test still runs at 22.0.0.

### Characterised by an earlier version of this document, and new in 0.14.0

`0.14.0` reads versions `"1"` to `"6"` and **writes `specVersion: "6"`**, so every form it writes
is refused by a reader on `0.13.0` or earlier — loudly, as the format means it to be, whether or not
a field uses `precision`. A version 5 document reads as it did. Version 6 adds one optional
property, `precision` on a `time` or `datetime` field, how many digits follow the seconds, 0 to 9
([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md),
[0239](../decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)). It adds no package,
table, setting or route, and no third-party dependency. **What the server refuses changes**: a
publish refuses, as `invalid_logic`, a rule comparing a field with a precision across widths, and
names in the `201`'s `warnings` a rule comparing any other date or time with text not in its
answers' shape, which it published without a word
([0236](../decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)).
**What a person sees changes**: a field with a precision is typed into, every digit shown, and a
select in a shipped theme draws its arrow (above, hazard D7a). What a *host* sees is below;
[`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **A `time` or `datetime` field may declare `precision`**, and every answer to it has that width.
  The engine refuses another width, and on such a field a day the calendar does not have, as
  `shape`; a bound at another width is `bounds.width`, and one on such a day `bounds.noSuchDay`
  (0238).
- **`@formancy/spec` exports** `temporalShape`, `temporalAnyShape`, `temporalShapeRegExp`,
  `temporalAnyShapeRegExp`, `temporalExample`, `temporalDateExists`, `temporalEntryMask`,
  `typedFromStored`, `storedFromTyped`, `pasteOutcome` and `TypedTemporalType` (0238).
- **`@formancy/expressions` exports** `comparedLiterals` and its types `ComparedLiteral` and
  `ComparisonOperator` (0236), and `comparedFields`, `ComparedFields` and
  `rewriteComparedLiterals`, which refuses with `policy` errors coded `rewrite_literal_not_plain`,
  `rewrite_broke_source` and `rewrite_changed_comparisons` (0238).
- **`@formancy/core/authoring` exports** `misshapenTemporalLiterals` and its type
  `MisshapenTemporalLiteral` (0236), and `crossWidthComparisons`, `CrossWidthComparison`,
  `inModel` and `rowScopeOf` (0238).
- **The builders' condition editor writes a date and time as an instant in UTC** (0235), and on a
  field with a precision at its width. **Changing a field's precision carries** its bounds, its
  default and the literals in rules that compare it along, or refuses, in the words
  `refuse.precisionRule`, `refuse.precisionForm`, `refuse.precisionPair` and
  `refuse.precisionDefault`. `@formancy/builder-core` exports `isTypedTemporal`, and
  `ConditionField` carries `precision` (0238).
- **`@formancy/react` exports `TypedTemporalInput`** and its props type, and **`@formancy/angular`
  the directive `FormancyTypedTemporalInput`**, each taking and reporting the stored answer; the
  renderers' words gain `error.shape.day` (0238).
- **`FormancyForm` and `formancy-form` take `fieldBeside`**, drawn after a select's or a
  typeahead's box, the two in `data-formancy-part="field-control-row"` and the content in
  `data-formancy-part="field-beside"`; `@formancy/angular` exports `FormancyFieldBeside`,
  `FormancyFieldBesideContext`, `FORMANCY_FIELD_BESIDE` and `injectFieldBeside` (0237).
- **`@formancy/themes`' select rule weighs `select:not([multiple])`**, one attribute more than the
  rule every control shares, and each theme draws the arrow at the left right to left (D7a).

### Characterised by an earlier version of this document, and new in 0.13.0

`0.13.0` reads and writes `specVersion: "5"`, as `0.12.0` does, and adds no package, table,
setting or route, and no third-party dependency. What a *host* sees is below; nothing a host has
written must move, so [`MIGRATIONS.md`](../../MIGRATIONS.md) has no section for it.

- **`FormancyForm` in `@formancy/react` and `formancy-form` in `@formancy/angular` take
  `fieldAddition`**, the host's own content, drawn last in a field's wrapper as
  `data-formancy-part="field-addition"`; `@formancy/angular` exports `FormancyFieldAddition`,
  `FormancyFieldAdditionContext`, `FORMANCY_FIELD_ADDITION` and `injectFieldAddition` (0233).
- **`@formancy/expressions` takes a variable declared by member**, an object of member
  declarations, and refuses one so declared read whole, as `variable_read_whole`;
  `MemberDeclarations` is exported (0231).
- **A `Program` carries `calls` and `inexact`**, each function it calls and each place it computes
  through a double or divides integers; `FunctionCall` and `InexactStep` are exported (0229).
- **`compile` and `check` take `reproducible: true`**, which refuses `now()`, `today()` and
  `random()` as `function_not_allowed` (0228).
- **`@formancy/tiptap` writes no `<style>`**, and sets its surface's white space through the CSSOM
  when it mounts; the Angular signature surface binds its `touch-action` (0234).

### Characterised by an earlier version of this document, and new in 0.12.0

`0.12.0` reads and writes `specVersion: "5"`, as `0.11.0` does, and adds no table, setting or
route, and no third-party dependency of anything a form, a builder or the server runs. **One
package is new**: `@formancy/code-style`, the lint rules and the format, development tooling whose
dependencies the composition table names. **What the server refuses changes**: a pattern that
backtracks only with Unicode semantics, which published before, is refused at publish (above,
hazard D3). What a *host* sees is below; [`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **`@formancy/spec` exports `anchoredPattern` and `PATTERN_FLAGS`**, how a pattern runs, which the
  validator, the engine and the server's analysis all read (0226).
- **A typeahead's active row is scrolled into view** as a person arrows to it, and the page with it
  when the list runs past the window (0227).
- **A code node bound to an answer that is not text, a number or a boolean draws nothing**, and
  **`@formancy/core/words` exports `answerAsStored`**, which says such an answer as JSON.
- **A host's interfaces declare `this: void` on their functions** — `FieldBinding` and
  `UploadOptions` in both renderers, core's `UploadQueue`, server-core's `ServerDeps` and
  `AuthDeps`, and the builder's `PromptRun`, `DraftRun`, `TranslationRun` and `Relay` — so an
  object literal written in their place whose function reads `this` no longer compiles
  ([0225](../decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)).

### Characterised by an earlier version of this document, and new in 0.11.0

`0.11.0` reads and writes `specVersion: "5"`, as `0.10.0` does, and adds no third-party
dependency, table or setting. **The server answers one route more**, `GET /f/:path/summary`,
behind `submission.read`, and **creates an index** on `submissions` on its first start, during
which a response sent waits. **What a person can do changes**: a computed repeater's rows take no
change (above, hazard A3). What a *host* sees is below; [`MIGRATIONS.md`](../../MIGRATIONS.md) has
what must move.

- **`GET /f/:path/submissions` takes `limit` and `after`** and answers a page, newest first, with
  `next`, or `400 bad_cursor` for a cursor naming no place; without either it answers as before
  ([0222](../decisions/0222-submissions-are-listed-a-page-at-a-time.md)).
- **`GET /f/:path/summary`** answers one summary per version with responses, counted on the
  server a page at a time; `createSummary` in `@formancy/core/summary` counts one submission at a
  time ([0223](../decisions/0223-responses-are-summarised-on-the-server.md),
  [0224](../decisions/0224-a-summary-is-counted-a-response-at-a-time.md)).
- **A computed repeater's rows are stored with an `_id`**, and `canAddRow` and `canRemoveRow` say
  `false` for it (0218).
- **A repeater with a `maxItems` draws the part `repeater-status`**, with the word `repeater.full`
  in English, German and French ([0220](../decisions/0220-a-full-repeater-says-so.md)).
- **A field drawn with no control carries its control id on the sentence in its place**, which
  takes `tabindex="-1"` (0221).
- **Focus moves after a row's button is pressed**, into the new row, the row in a removed one's
  place, or a moved row's button (0219).

### Characterised by an earlier version of this document, and new in 0.10.0

`0.10.0` reads and writes `specVersion: "5"`, as `0.9.0` does, and adds no third-party dependency,
table, setting or route; the server's code changes only in the path it imports an author's tools
from. **What a person sees changes**: a computed field whose control has no read-only state is a
read-only text box holding its answer in words (above, hazard A3), a list of ticks over a source
draws its rows, and the review lists a question left unanswered. What a *host* sees is below;
[`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **`@formancy/core/authoring`**, a fourth entry of `@formancy/core`, exports `runScenarios`,
  `expressionProblems`, `unknownReferences` and `MIXED_NUMERIC_LITERAL_EXAMPLE` with their types,
  and the engine's barrel no longer does
  ([0217](../decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md)).
- **A field a computed rule writes, drawn by a control with no read-only state, is the renderer's
  own read-only box**, chosen where each renderer picks a field's component: a control a host
  registers for that field's path still draws it, one registered for its type does not.
  `hasReadOnlyControl` in `@formancy/core` says which controls have a read-only state, and
  `answerInWords` in `@formancy/core/words` says the answer (0216).
- **`answersToReview` returns a line for every question asked**, each with `answered`, and an
  unanswered one is drawn as the part `review-unanswered`, in the words `answer.none`
  ([0214](../decisions/0214-the-review-names-a-question-left-unanswered.md)).
- **A list of ticks over a source asks the deployment's options source**, as the select and the
  typeahead do, and draws the parts `checkbox-status`, `tagpicker-status` and `checkbox-retry`
  and the words `options.failedTicks` and `options.retry`
  ([0215](../decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)).

### Characterised by an earlier version of this document, and new in 0.9.0

`0.9.0` reads and writes `specVersion: "5"`, as `0.8.0` does, and adds no dependency, table,
setting or route; the server's code is unchanged. **What a person can do with a form changes**: a
radio group, React's rating and a signature that a rule disables take no input, where they took
it (above, hazard B6a). What a *host* sees is below;
[`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **A required tag picker carries `aria-required` on its box and names no hint**, decided in the
  engine's `buildFieldProps`, which no longer counts a list of ticks drawn as a tag picker as a
  group (0211).
- **A signature's typed box carries the field's control props**, and is named by the word
  `signature.typed`, which now takes the field's label: *Signature: type your name* (0212).
- **Under Material, eight controls draw the field's description** under the form field, at the
  engine's id (0211).
- **`useGoToField` in `@formancy/react` and `injectGoToField` in `@formancy/angular`** take a
  field's path and move a paged form to its page and focus into its control, as the error
  summary's links and the review's Change do, which call the same function
  ([0213](../decisions/0213-a-host-can-take-a-person-to-a-question.md)).
- **The server image is attested with GitHub's build provenance** as well as BuildKit's, by the
  digest the release pushed (0209).

### Characterised by an earlier version of this document, and new in 0.8.0

`0.8.0` reads versions `"1"` to `"5"` and **writes `specVersion: "5"`**, so a form its builder
authors is refused by a reader on `0.7.0` or earlier — loudly, as the format means it to be. A
version 4 document reads as it did. Version 5 adds properties only, and every one is optional: a
field's `description`, `autocomplete`, `placeholder`, `default` and `shuffle`, an option's
`exclusive` and `keepPlace`, and a `validate` rule's `message`
([0201](../decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)). It adds no third-party
dependency, table or setting; the new package `@formancy/cli` depends on `@formancy/spec` alone.
**A deployment's answers change**, and a published form version is held to them without being
republished: an answer of another shape than its field's type stores is refused `422` with
`type`, where it was stored (above, hazard A1a), and the server replays a response sent with no
data as `{}`, so a spec 5 document's defaults are never stored as answers nobody sent (hazard
A10). **The server answers one route more**: `GET /f/:path/versions/:version`, behind
`form.read`, the document a version was published with, `404 unknown_version` for a number this
form has no version under ([0207](../decisions/0207-a-versions-document-can-be-read.md)). What a
*host* sees is below; [`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **A field's errors are sentences**, from `errorSentence` in `@formancy/core/words`, one `span`
  per sentence carrying the code as `data-formancy-code`; the codes are unchanged in `submit()`,
  the API and the conformance fixtures (0191).
- **A field with a `maxLength` draws a character count**, said through a `role="status"` region of
  its own, so a page can have more than one status region
  ([0203](../decisions/0203-a-limit-is-counted-while-typing.md)).
- **A form can show every answer before it is sent**, with `review` in React and `[review]` in
  Angular (0204).
- **The engine's types grow**: `BuiltInErrorCode` gains `exclusive`, `FieldIds` gains `count`, and
  `FieldSnapshot` gains `messages` and `optionOrder`, so a host building one by hand must add them.
- **A form's submissions have a type**: `answersTypeScript` in `@formancy/spec`, and the
  `formancy types` command of `@formancy/cli`, print what a form's submission data holds, true of
  stored data because the engine checks every answer's shape (hazard A9,
  [0190](../decisions/0190-a-form-has-a-type.md)).
- **`summariseAnswers`**, in a new entry `@formancy/core/summary`, counts a form's responses
  question by question ([0206](../decisions/0206-a-forms-responses-are-summarised-by-question.md)).
- **The published JavaScript carries no JSDoc**; the declarations keep it, and nothing that runs
  changes ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)).

### Characterised by an earlier version of this document, and new in 0.7.0

`0.7.0` reads and writes `specVersion: "4"`, as `0.4.0` to `0.6.0` do, and adds no dependency,
table or setting. **The schema refuses one thing more**: `validateSchema` refuses `__proto__`
as a field's key and as a matrix row's value, with `key.unstorable`, in every spec version, where
every earlier release accepted it; no release could store an answer under it (above, hazard
B11). **A deployment's answers change**, and a published form version is held to them without
being republished. The server refuses with `required` a submission leaving empty a required
field keyed after a name every object has, `constructor` or `toString`, or keyed `length` with a
list sent in its group's place, where it stored it; a rule reading a group, a row or a matrix
answer holding an answered `constructor` decides, where it failed; where the deployment
configures sources, a document naming a source `constructor` is refused at publish as one it
does not configure, and an answer to a version stored before with such a source is refused
`503 source_unavailable`, where it was stored unchecked; and a stored version with a field
keyed `__proto__` answers every submission `500` until it is republished, where it lost that one
answer ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). What a *host*
sees is below; [`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **An answer is what the value holds as its own.** `getAt` reads a key only out of an object
  and an index only out of a list, `parsePath` and `formatPath` throw on `__proto__`, `evaluate`
  reports `missing_variable` for a declared name the bag does not hold as its own, and a
  translation a locale lacks falls back to the default's words whatever its id (0185).
- **Every field drawn with a control has an element carrying its control id.** A radio group's
  and a set of tick boxes' fieldsets carry it, in both renderers and in Material, and so does a
  signature's typed box, which the field's label now labels; every option keeps
  `<control id>:<value>`. The error summary's link and a failed submit land in all three, where
  they left focus on the link or on Submit (hazard D4,
  [0186](../decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)).

### Characterised by an earlier version of this document, and new in 0.6.0

`0.6.0` reads and writes `specVersion: "4"`, as `0.4.0` and `0.5.0` do, so no document changes,
and the schema validates what it did: only its `specVersion` default, now `"4"`, and descriptions
moved. **A deployment's answers change**, though no table or setting does, and a published
form version is held to them without being republished, because the version is immutable and
the engine reading it is not. The server refuses a submission a repeater's bounds, `required` on
it or a rule aimed at it refuses, where it stored it (above, hazard A1); it accepts one it refused
for a required field inside a hidden group; it stores no value for a computed field that its
replay did not compute (hazard A3); and `GET /model` on a deployment with no model answers `200`
naming none, where it answered `404` ([0183](../decisions/0183-no-model-is-an-answer.md)). What a *host* sees is below;
[`MIGRATIONS.md`](../../MIGRATIONS.md) has what must move.

- **A repeater answers as a field does**: its own path has a snapshot and errors, `addRow` and
  `removeRow` throw past a bound, and `canAddRow` and `canRemoveRow` say so first
  ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)).
- **A computed field is the engine's.** `setValue` on one does nothing, a value handed in for one
  is dropped, and its snapshot says `readOnly`
  ([0181](../decisions/0181-a-computed-value-is-the-engines.md)).
- **An example's failure says what its path names**, a list, a group, a row or a page, where it
  said the field does not exist ([0182](../decisions/0182-a-list-is-filled-row-by-row.md)).

- **A source may answer a page**, `{ options, more, withheld? }`, read strictly by
  `acceptRemoteAnswer` and `capRemoteAnswer` in `@formancy/spec`; a page they refuse is shown as a
  source that failed ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)). A host that calls `resolve` itself gets a list or a page, and
  code that treated the answer as an array no longer compiles.
- **What a sourced control says, and when it asks**, decided by `optionsStatus` in
  `@formancy/core/words`. A plain select has words of its own — `options.cappedListed`,
  `options.moreListed`, `options.searchOnly` and `options.failedListed` — and a host that reworded
  the typeahead's sees the shipped words under a plain select until it words the new ones. A field
  a rule disables asks its source for `labels` alone.
- **A control a rule disables draws nothing clickable outside its disabled element.** A
  typeahead's or a tag picker's list is not drawn, and a tag picker's remove buttons are disabled
  (hazard B6a).
- **A palette, `@formancy/themes/room.css`**: custom properties on `:root` and
  `color-scheme: dark`, no rule for an element and no face loaded. It must load after
  `workbench.css`, since both say `:root`. Its names and values are API from `0.6.0`, and
  `apps/docs/src/room.test.ts` pins every value
  ([0178](../decisions/0178-the-rooms-palette-is-published.md)).

### Characterised by an earlier version of this document, and new in 0.5.0

`0.5.0` reads and writes `specVersion: "4"`, as `0.4.0` does, so no document and no stored
submission changes. What changes what a *deployment* stores, configures or answers is below;
each has its section in [`MIGRATIONS.md`](../../MIGRATIONS.md) where something must move.

- **Two tables and a column, added on start.** `form_examples` keeps a form's examples beside
  it and never in a version
  ([0166](../decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
  `rate_limit_counters`, unlogged, is the count every replica spends
  ([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
  `files.receiving_until` is the lease under which one request receives a file's bytes
  ([0153](../decisions/0153-a-file-is-received-by-one-request-at-a-time.md)). There is nothing
  to run.
- **Settings, each optional.** `FORMANCY_TRUST_PROXY` names the proxies whose
  `X-Forwarded-For` is believed ([0156](../decisions/0156-a-proxy-is-trusted-by-its-address.md)).
  `FORMANCY_LOG_LEVEL` sets how much the request log writes. `FORMANCY_MODEL_PROVIDER`,
  `FORMANCY_MODEL_API_KEY` and `FORMANCY_MODEL` give the builders a model, asked through the
  server with the provider's own client above
  ([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)). An empty
  `FORMANCY_FILES_DIR` or `FORMANCY_S3_ENDPOINT` is read as unset.
- **What a client is answered.** An anonymous submission without the token its form was
  handed out with is refused, and one sent twice is stored once
  ([0169](../decisions/0169-a-response-is-stored-once.md)). A `5xx`, or a fault answered under
  a `4xx`, says its status and nothing of what was thrown
  ([0172](../decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md),
  [0175](../decisions/0175-a-name-goes-into-a-header-encoded.md)). A body with a NUL character
  in any string is refused `400`
  ([0173](../decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)).
  A file is downloaded, and a form exported, under any name, encoded (0175).
- **The admin loads nothing from another host.** Its faces and its editor are served from the
  deployment's own origin, where `0.4.0`'s asked Google Fonts and jsDelivr;
  `apps/admin/src/no-other-host.test.tsx` reads its page for any other address.

### Characterised by an earlier version of this document, and new in 0.4.0

`0.4.0` reads and writes `specVersion: "4"`. Everything version 4 added is listed in
[`MIGRATIONS.md`](../../MIGRATIONS.md); the parts that change what a *deployment* stores or
has to configure are:

- **Two answer shapes.** A `ranking` stores the chosen option values in the order chosen
  ([0138](../decisions/0138-a-ranking-stores-the-order-chosen.md)); a `matrix` stores an
  object from row value to column value, holding the rows answered
  ([0139](../decisions/0139-a-matrix-answers-one-question-per-row.md)). Both are refused by
  the engine on the server when they have a shape no control produces. A CSV export writes
  each as JSON in one column.
- **Each file is its own upload, and can be scanned.** An upload belongs to its row rather
  than its control ([0130](../decisions/0130-each-file-is-its-own-upload.md)), and a
  deployment that sets `FORMANCY_CLAMD_HOST` has every upload scanned by ClamAV before it is
  kept, refusing it when the scanner cannot answer
  ([0131](../decisions/0131-an-upload-is-scanned-before-it-is-kept.md)). Without the setting,
  nothing is scanned.
- **Angular Material is an optional peer.** `@formancy/angular/material` draws with Material
  what it has an equivalent for and needs `@angular/material` and `@angular/cdk` only in an
  application that imports it ([0132](../decisions/0132-material-draws-what-it-has-an-equivalent-for.md)).
- **The tested versions are runs.** The lowest and newest React, Angular and Node.js the
  ranges admit are each a CI run ([0134](../decisions/0134-the-versions-it-says-are-the-versions-it-runs.md)).

### Characterised by an earlier version of this document, and new in 0.3.0

`0.3.0` reads and writes `specVersion: "3"`. Everything version 3 added is listed in
[`MIGRATIONS.md`](../../MIGRATIONS.md); the parts that change what a *deployment* has to
think about are:

- **`kind: "check"`**: a validator the deployment answers by name, asked by the engine in
  the browser, on the server, or both. A deployment supplies it through `ServerDeps.checks`
  and a check a document names and the deployment has not supplied was to **fail the field
  closed**. This said that such a form cannot be submitted, which was not so through
  `0.17.0`: see the anomaly above, *what a `check` rule finds wrong*. It re-runs on
  its own field's changes only, and nothing debounces it.
- **`kind: "skip"`**: a page the answers walk past, whose fields are hidden and therefore
  neither validated nor submitted
  ([0087](../decisions/0087-a-page-can-be-walked-past.md)).
- **`signature`**: a mark stored as points or a typed name, and never as stroke timing —
  velocity is what would make it biometric data, which nothing here is equipped to hold.
  This software cannot **verify** a signature: no identity proof, no certificate, no
  timestamp authority.
- **`optionsSource` on a list-valued field**, with the server's membership check widened to
  walk a list. Before this it asked only about string answers, so every value in a sourced
  `selectboxes` would have been stored unexamined — hazard A7 in a different shape.
- **The server replays as the server**, which it never did: every replay before this ran
  the client's `runsOn` rules. A deployment relying on a `runsOn: "server"` validation rule
  was relying on a rule that did not run.

Still from 0.2.0 and unchanged:

- **File uploads** with a claim-and-collect lifecycle, and an S3-compatible store verified
  against a real Garage instance in a container. Local disk remains the default and is the
  only one that needs no external service.
- **Webhook delivery** through a transactional outbox with a per-destination circuit
  breaker, and SSRF defence that validates the resolved address and connects to it.
- **Rate limiting** at four scopes, and a **proof-of-work challenge** on an anonymous
  submission, the start of a draft and a file offer, when the challenge is on. Through
  `0.21.0` it was asked only of a submission, and it was off unless
  `FORMANCY_CHALLENGE_SECRET` was set. The rate limiter's default store is per process, so it is wrong behind
  more than one replica — stated here because it is silent. Fixed in `0.5.0`: every limit
  counts in the PostgreSQL the replicas share
  ([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md));
  see the changelog. From `0.5.0` through `0.21.0` a public limit admitted uncounted while
  that count could not be had, and a login or a model request was refused. After `0.21.0` a
  public limit that cannot have the shared count is counted in the process instead, and
  login and the model still refuse
  ([0330](../decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md)).
- **Drafts carry their own key** ([0062](../decisions/0062-a-draft-carries-its-own-key.md)).
  A draft written under 0.1.0 cannot be resumed, because no token was ever minted for it.
- **`optionsSource`**: a select whose answers come from the deployment rather than the
  document. The server asks the deployment whether a submitted value is offered and fails
  **closed** if it cannot answer — and a source that declares no `members` function checks
  nothing, which weakens the "an answer is one of the options" guarantee for that field.
  Hazard A7 in [`SAFETY-ANALYSIS.md`](SAFETY-ANALYSIS.md) is the one to read.

### Still absent, and designed only

Resumable and multipart uploads, and presigned uploads that would keep bytes out of the
server's own data path. (Virus scanning was in this list until 0.4.0, which scans every upload
when a deployment runs ClamAV — above. So was a submission token, until 0.5.0: every form is
handed out with one, so that a response sent twice is stored once, and it
adds no dependency — an HMAC from `@noble/hashes`, already declared above
([0169](../decisions/0169-a-response-is-stored-once.md)).)

**`0.4.0` and earlier write no request log; from `0.5.0` on the server writes one.** In the earlier releases
Fastify is constructed with the logger off, so nothing can tell an operator why a request
failed, and the background workers print a failed pass's error to standard error, unredacted.
From `0.5.0` the server writes a line per request and per error to standard output, built from a list of
fields, with the workers' failures and the database's notices through the same rule
([0168](../decisions/0168-the-log-is-built-from-a-list-of-fields.md)); hazard C3 says what it
holds and what it leaves out. There is no redaction configuration: what a line may carry is the
list, and a deployment that adds a logger of its own owns that question alone.

**Accessibility**, stated precisely because vague claims here are worse than
none: the conformance suite structurally requires that every control be
reachable by role and accessible name ([0034](../decisions/0034-accessible-name-only.md)),
and axe-core runs after every mount and every DOM-mutating change. Automated
checking is a floor and not a claim — axe detects roughly 57% of
machine-detectable issues by Deque's own published figure, and only about 30%
of WCAG 2.2 criteria are machine-testable at all. **No manual screen-reader
audit has been performed, and no VPAT has been published.** A manufacturer
requiring an accessibility conformance statement must perform that work.

**Appearance is largely reviewed, not verified.** jsdom implements no layout and resolves
no media queries, so almost no test here can ask where a box is. Defects of both kinds —
where a box sits, and what a control's state looks like — have shipped and been found by
somebody opening a page rather than by a gate; hazards D4a, D4b, D4c, D7, D7a, D7b, D7c and D7d have
them by name.

**The exception is `pnpm test:browser`**, which loads the composed site in Chromium at viewports
from 320 pixels, the narrowest phone, to a laptop, and asserts that nothing scrolls sideways, with
any pane the playground's switch shows, how many columns the pane row computes,
and the computed `touch-action` of both renderers' signature surfaces with and without a
theme — and, since 2026-10-09, that a picked image is decoded and drawn as its thumbnail in
both renderers, at its own shape and within the theme's size. It covers the two mechanisms
that produced D4a's third instance and D4c, a file field's thumbnail, and since then the
checks `scripts/browser-test.mjs` imports by name: the templates gallery and the Angular page
drawn in the landing page's shell, both builders laid out alike (D4a), a drop between two nodes
on the preview, the Material starter's date button, where the relay's suggestions sit, a
select's and a typeahead's arrow inside the room it keeps under every theme and in both reading
orders (D7a), a chosen checkbox and radio showing that they are disabled, invalid and have the
keyboard on them under every theme in both renderers, a rating step showing that it is disabled
and invalid, both at once, and which step is chosen, and a chosen box in Pop filled otherwise than
its chip (D7c), a chosen
radio, matrix option and
rating step seen as chosen under forced colours, a chosen step's number and a typeahead's active
row legible there, and a disabled checkbox, radio or switch painted in the system's GrayText, under
every theme in both renderers (D7d), a
toggle drawn as a switch under every theme in both renderers, at rest, disabled, invalid and with
the keyboard on it, in both reading orders and under forced colours (D7b), a host's button beside a
select's or a typeahead's box joined to it under every theme, in both reading orders, at rest,
invalid and with the keyboard in the row (0237), a time with a precision typed key by key in both
renderers (0238), a grouped number keeping the selection a person made as
it takes focus in both renderers (0254), the playground's *Viewing as* switch worked from the
keyboard at 320 pixels, the form drawing what a role shows in both renderers (0261, 0265), the buttons either
builder draws on the starter dressed by the workbench outside the admin's pane, the playground's own chrome drawn
one way where it repeats and its page not scrolling sideways with the text at twice its size, and
that no page asks another host for anything (C6). Nothing else of appearance: no pixel baselines by
choice, one engine rather than Safari, and one demo schema rather than the conformance suite. A manufacturer relying on visual correctness must still
verify it in the browsers it ships to.

## Verification evidence

| Evidence | Where |
|---|---|
| Every automated test in the repository passing at this commit, in every package and application that has tests | `pnpm test`, which prints the count |
| The server's integration suites run against a real PostgreSQL instance, and the object store's against a real Garage, via Testcontainers, rather than a stub | `packages/server/src/*.integration.test.ts` |
| One behavioural conformance suite executed against the engine, both renderers and the server | `packages/conformance` ([0033](../decisions/0033-one-suite-n-drivers.md)) |
| Property-based invariants over hide/unhide, repeater identity and evaluation order | `packages/core` |
| The official CEL corpus, with results pinned | `packages/expressions/CEL-CONFORMANCE.md` |
| Performance budgets, measured: keystroke ≈0.54 ms against a <1 ms budget, re-measured 2026-10-19; graph compile 2.1–3.1 ms against a <30 ms budget, re-measured 2026-11-22 ([§9.3](../architecture/09-quality-requirements.md)) | `packages/core/bench/perf.mjs` |
| Layout and gesture facts jsdom cannot represent — horizontal overflow, computed grid columns and computed `touch-action` for both renderers — at viewports from 320 pixels to a laptop in Chromium against the composed site, and a picked image drawn as its thumbnail | `pnpm test:browser` |
| Package-publication gates: `publint`, `@arethetypeswrong/cli` | `pnpm check:pkg` |
| Every TypeScript and JavaScript file linted by `@eslint/js`'s recommended rules and typescript-eslint's type-aware ones, every rule at error, and as Prettier formats it — static checks of the source, which say nothing of what a form does ([0225](../decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)) | `pnpm lint`, `pnpm format:check` |
| Bundle sizes, measured by hand and dated rather than gated — `size-limit` is **not** wired up, and this table named it as a gate until 2026-09-27 | [§9.3](../architecture/09-quality-requirements.md) |
| Line coverage, reported per package and uploaded per commit — **reported and gated nowhere**, deliberately ([0099](../decisions/0099-coverage-is-reported-per-package-and-never-gated.md)) | `pnpm turbo run test:coverage`, and Codecov |
| Build provenance for every published tarball | `npm audit signatures` against the installed version |

A per-package breakdown used to be transcribed here, package by package. It is
not any more, and the reason is worth stating because it applies to every number
in this set: those ten figures changed on almost every commit, nothing failed
when they stopped matching, and a reader cannot tell a figure that is one release
old from one that was never right. **The suite prints its own counts**, per
package, in a form nobody has to keep in step — so the command is the evidence
and this paragraph is only the pointer to it.

What is worth writing by hand is the shape, which does not drift: the largest
suites are the engine and the expression language, every distributed package has
one, and the two applications are counted separately because they are not
distributed. Where a figure in this document is load-bearing it is measured and
dated rather than incremented — the performance budgets above are the example
— and where it is mere inventory it now names the command instead.

Coverage is reported rather than targeted, and what it counts is stated in
`vitest.coverage.ts`: barrels and composition roots are excluded, with the
reasoning written beside the exclusion, because a coverage figure is only
evidence if the reader can see what it measured. The two lowest figures are the
applications; every distributed package is above 85% of statements.

## Maintenance and support

No commercial support, no service-level agreement, and no security-response
commitment beyond `SECURITY.md`. Governance is documented honestly in
`GOVERNANCE.md` as a single maintainer.

Obtaining a fixed version does not depend on this repository staying up: the
packages are on the public npm registry, each Apache-2.0, each with a
provenance attestation tying it to the commit it was built from — so a
manufacturer can establish what they installed without trusting the supplier's
own claim about it.

A manufacturer relying on this in a regulated product should plan for the
possibility of maintaining it themselves. Apache-2.0 permits that, the
repository contains the complete test suite, and
[the architecture documents](../architecture/01-introduction-and-goals.md) exist partly so that a successor
maintainer can understand the design without the original author.
