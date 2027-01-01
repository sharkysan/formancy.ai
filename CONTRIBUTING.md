# Contributing

Thank you for looking. Two things to know before you spend any time.

## Contributions are taken under a CLA

Before a pull request from outside the project can be merged, you sign a Contributor
License Agreement. It asks for a copyright licence broad enough to sublicense, an express
patent licence matching Apache-2.0's, and your statement that you have the right to grant
them.

It does **not** ask you to assign copyright. You keep ownership of your work; what the
project gains is permission.

**Why, plainly.** formancy is open core. The spec, the engine, every renderer, the full
builder and the self-hostable backend are free forever under Apache-2.0. What is sold is
beside it: modules built on formancy — Formancy Data, Formancy Report and Formancy Health
today ([0179](docs/decisions/0179-the-paid-modules-are-named-as-not-free.md),
[0180](docs/decisions/0180-formancy-health-is-named-before-its-first-release.md)) — and, in
time, operating the platform, some of which may be a proprietary build of code that also lives
here ([0003](docs/decisions/0003-open-core-line.md)). Without a CLA, that option closes the day a
first outside contribution is merged, and it cannot be reopened afterwards.

That is a real trade and you may not like it. A CLA does signal that the project keeps the
option of a proprietary build — because it does. Better that you read it here than
discover it later. The reasoning, including the case for a DCO instead, is in
[0069](docs/decisions/0069-contributions-under-a-cla.md).

### How to sign

[`CLA.md`](CLA.md) is the agreement. Signing it is a commit in this repository, under
your own git identity, adding yourself to
[`.github/cla/signatories.json`](.github/cla/signatories.json) — the hash of the terms
you agreed to goes in beside your name, so the signature says what was signed. The
steps are in `CLA.md` under *How to sign*; there is no form and no third-party service
([0098](docs/decisions/0098-the-cla-is-checked-in-the-repository.md)).

`.github/workflows/cla.yml` runs on every pull request and names any commit author it
has no signature for. It reads commit **authors**, so list every address you commit
from — a second machine with a different git identity is the way this fails in
practice, and the failure names the address so you are not left guessing.

## The project is pre-1.0, and that changes what is useful

The packages are published from CI and their APIs will change before 1.0. **Every spec
version is frozen**, so a change that would alter what a form document may contain is a
new spec version and not a patch — see [`MIGRATIONS.md`](MIGRATIONS.md) before proposing
one. A document that never worked is the exception: since `0.7.0` a field keyed
`__proto__`, under which no release could store an answer, is refused without a new spec version
([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

Before writing code, **open an issue**. A pull request that arrives unannounced is likely
to collide with something in flight or to solve a problem in a way a decision record
already rejected — and `docs/decisions/` is long, so the fastest route is to ask rather
than to read all of it.

The most useful contributions right now are not code:

- **A form this cannot express.** Concrete and from real work, not hypothetical. That is
  the feedback the spec needs while there is still time to change it.
- **An accessibility failure.** The claim is "built to be accessible and tested to a
  floor", not conformance, and the automated floor only catches roughly 57% of
  machine-detectable issues. No manual screen-reader audit has been performed, so a real
  screen-reader finding is worth more than anything else here.
- **A wrong statement in the documentation.** Especially in `docs/regulatory/` — that set
  exists for somebody incorporating formancy under IEC 62304, and a wrong statement there
  is worse than an absent one.

## If you do write code

[`CLAUDE.md`](CLAUDE.md) is the working guide and it is not decoration — it is what
reviews are against. The short version:

- **Tests first, and watch them fail.** A test that has never failed has not been shown to
  test anything. Every case says which failure it prevents.
- **Documentation ships in the same pull request as the code**, including the changelog,
  the decision record where there is a decision, and the regulatory set where a change
  touches what the software does wrong or how it is verified.
- **Measure numbers, do not estimate them.** The one number in this repository that was
  estimated was wrong by a factor of thirty, and it was hiding a design error.
- Branch from `main`, target `main`. Name the branch after what it changes.
- **Run `pnpm format` before you commit, and `pnpm lint` after `pnpm build`.** CI fails a
  TypeScript or JavaScript file that breaks a lint rule or that Prettier would write otherwise
  ([0225](docs/decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)). Fix a finding rather than disable it; a disable comment says why after `--`.
- Run the gates for what you touched: `pnpm build`, `pnpm build:web`, `pnpm typecheck`,
  `pnpm lint`, `pnpm format:check`, `pnpm test:coverage`, `pnpm check:pkg`.
- **CodeRabbit comments on a pull request, and a maintainer decides.** Its review is
  advisory. It writes nothing into your description and approves nothing, and it commits to
  your branch only when somebody asks it to in a comment; `.coderabbit.yaml` turns off what it
  would do unasked
  ([0276](docs/decisions/0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md)).
- **A branch begun before every file was formatted** conflicts with `main` wherever the format
  rewrote a line the branch changed, or one beside it. Merge `main` into it, resolve each
  conflict for your own change, run `pnpm format`, then `pnpm build` and `pnpm lint`, and fix
  what it finds.

## Development

Requires the Node 26 that `.github/node-version` names or a later 26, which CI builds and tests on. A current
24 should do, by what the development tools declare, but no job builds the site, the
documentation or the builders on it, and the 22.19 the packages run on is not enough for
them. Then pnpm, by `npm install --global --allow-scripts=pnpm pnpm`, which runs the version
`package.json` pins; and Docker (for the server's integration tests and the dev database).

```bash
pnpm install
pnpm build
pnpm test        # server tests start a disposable Postgres via Testcontainers
pnpm typecheck
pnpm lint        # after pnpm build: the type-aware rules read the built declarations
pnpm format      # Prettier, over every TypeScript and JavaScript file, before committing
```

The rules and the format are `@formancy/code-style`, which this repository publishes for
every formancy repository and holds itself to
([0225](./docs/decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)).

### Run the source

[`README.md`](README.md#run-the-stack-locally) runs the whole stack from its image. To work on
the source instead, run only the database and start the server from the workspace:

```bash
docker compose up -d postgres           # Postgres on :5439

DATABASE_URL=postgres://formancy:formancy@127.0.0.1:5439/formancy \
  pnpm --filter @formancy/server dev    # API on :4380
# FORMANCY_CHALLENGE_SECRET unset: an ephemeral one is generated, the challenge
# is on, and the server warns. Set it if a restart should keep unsolved puzzles.

pnpm --filter @formancy/admin dev       # admin on :4382 (proxies /api)
pnpm --filter @formancy/playground dev  # playground on :4381
pnpm --filter @formancy/site dev        # formancy.ai on :4384
```

Those ports are fixed rather than "the next free one", so a stale dev
server is an error you see immediately instead of a page at an address
nobody was told about.

### Build formancy.ai

The website is one static deployment, composed by `scripts/build-web.mjs`: the
landing page at `/` with its *Templates* and *Angular* pages at `/templates/` and
`/angular-form-builder/` and a page for each paid module under `/products/`, the
playground at `/playground/`, the documentation at `/docs/`, and the Angular starter at
`/angular-form-builder/demo/`, which the Angular page embeds.

```bash
pnpm build:web                          # -> apps/site/dist
```

Each app is its own build, because each is its own product — and serving them
together is a copy. Each is **built knowing where it is served from**, which is
the part that is easy to get wrong and impossible to notice: Vite writes absolute
asset URLs, so a playground built at the default base asks for
`/assets/index-<hash>.js`, which is the *site's* asset directory. The page loads,
the script 404s, and the deployment is a blank screen while every build log says it
succeeded. `scripts/build-web.mjs` reads each built page back and refuses to finish
if that has happened. The starter, served inside another page, is built with a
relative base instead.

Every page of the site's own build — the landing page, the templates gallery, the
Angular page and the paid modules' product pages — is sent with its words in the
HTML: the site's `build` renders each into its root after Vite has built it, with
`vite build --ssr` and `apps/site/prerender.mjs`, and `scripts/build-web.mjs`
refuses a page whose root holds no page
([0242](./docs/decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).
In the browser each page's script takes that markup over rather than drawing it
again, and `pnpm test:browser` fails a page it had to draw again
([0243](./docs/decisions/0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md)).
The legal notice and the privacy notice are written by the same step, into a root of
their own, `#notice`, and load no script at all: their words are in
`apps/site/src/notices.tsx`, not in HTML files, so changing either is a change to that
component and a build, and in development their root is empty. `scripts/build-web.mjs`
reads them back like the other pages and refuses one with a script
([0281](./docs/decisions/0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md)).
The playground is a build of its own and is still drawn by its script; the
documentation is Astro's, which writes its pages as HTML.

The sitemaps are files in `apps/site/public`, which the build checks rather than
writes. `sitemap-pages.xml` lists the landing page, the playground and the site's
other pages, and the index lists that file and the documentation's sitemaps as
Astro wrote them. After the site's own entries, each lists what the paid modules
served under formancy.ai make indexable, read from `apps/site/src/paid-modules.json`,
the list every page's footer links the modules from. Those pages are deployed by the
modules' own repositories, so the build holds the files to the list and cannot see
the pages
([0241](./docs/decisions/0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md)).

Deploying is whatever serves a directory. With Cloudflare:

```bash
pnpm build:web                          # build command
cd apps/site && npx wrangler deploy --assets=dist   --name=formancy-ai --compatibility-date=2026-09-18
```

`pnpm build:web` also writes `apps/site/dist/_headers`, which Cloudflare's static assets
read: a content security policy for each section of the site, each admitting that
section's own files and what it was measured to need, and on every response `nosniff`,
no referrer, no camera, microphone or location, and `no-transform`
([0234](./docs/decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)).
Another host has to send the same headers its own way, and the redirects of
`apps/site/public/_redirects`, which send an address of a paid module without its slash on to
the page. `pnpm test:browser` serves the site
under them and fails on anything they refuse. Nothing reads what the live site sends, so
read a response after a deploy:

```bash
curl -sI https://formancy.ai/playground/ | grep -i -e content-security -e nosniff -e no-transform
```

## Reporting a vulnerability

Not here. [`SECURITY.md`](SECURITY.md) has the coordinated-disclosure process — please do
not open a public issue for a security problem.

## Governance

One maintainer, stated honestly in [`GOVERNANCE.md`](GOVERNANCE.md). That is also why
response times are not promised: there is no commercial support and no service-level
agreement.
