# 0278 — A product page's release is read from its file here, and the page formancy.ai serves only where it can be read

- **Status:** accepted
- **Date:** 2026-12-21
- **Extends:** [0273](0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md),
  and narrows its *from the page formancy.ai serves*: the release is read from the page's
  `index.html` on the checkout the check runs on, and the served page is compared with that
  file where it can be read
- **Deciders:** Daniel Bacher
- **Verified by:** **`apps/docs/src/product-releases.test.ts`**, each case watched failing on
  2026-12-21 with its fault planted once and put back: a page that could not be read counted as
  one naming no release, the old behaviour (*fails nothing when it could not be read, and says
  why*); no comparison of the served page with its file (*is a problem when it names another
  release than its file*); a challenge answered with a success status taken for a page (*is
  read from the site's answer*); the check reading another path than the page's
  (*is read from every product page this repository builds, at the path the check reads*); and
  `scripts/product-releases.mjs` as it was before this record, which fails all but the last two
  cases of 0273. **`scripts/product-releases.mjs`, run against formancy.ai** from a machine the
  site lets read, on 2026-12-21: Data's and Report's files, served pages and latest releases
  agreed, and it failed on Health's, "apps/site/products/health/index.html names release 0.1.0,
  but the latest release of sharkysan/formancy.ai-health is v0.2.0", released that day.

  **Held by nothing:** that formancy.ai lets GitHub's runners read a page. When it does not,
  each run says so as a warning, with the answer's status, and compares the file alone.

## Context

0273 made a daily run compare the release each paid module's product page names, read from the
page formancy.ai serves, with the module's latest release on GitHub. It was run by hand, from a
machine the site answers, before it merged. Its first run on GitHub's runners, on demand on
2026-12-21 after Formancy Data's page moved to 0.7.0, failed on all three pages: each "names no
release in its structured data". The same request from elsewhere, minutes later, got each page
with the release its file names.

Why the runners got no page is not known: the script folded every answer it could not use -- an
error, a status other than success, a page without structured data -- into a page that names no
release, and printed no status. The site sits behind Cloudflare, whose bot protection may
challenge a request from a data centre's address, and that is the likeliest cause. Whatever it
is, the check said something false about three pages and would have failed every morning for a
reason that was not theirs.

What goes stale is the release typed by hand, and it is typed here, in each page's `index.html`
and its `src/products/<id>.tsx`. Workers Builds deploys the site from `main`, so the file on
`main` is the page a visitor is sent, unless a deploy failed or has not finished.

## Decision

**The release is read from the page's file.** `scripts/product-releases.mjs` reads the
SoftwareApplication's `softwareVersion` in `apps/site/products/<id>/index.html` on the
checkout, `main` on the daily run, and compares it with the module's latest release, failing as
0273 does when they differ, when the file names none, and when the latest release could not be
read.

**The served page is compared with that file where it can be read.** The check still asks
formancy.ai for each page. A page served with another release than its file fails the run: the
deploy from `main` has not reached it. A page it could not read -- an error, a status other than
success, an answer Cloudflare marks `cf-mitigated`, or one with no release in its structured
data -- fails nothing, and is printed as a warning in the run, saying which of those it was.

## Consequences

**What it buys.** The run fails for the page and not for the network between GitHub and the
site: a page left behind by its module's release fails the morning after, whether or not the
site lets the runner in. Where the site does, a deploy that did not reach it fails too. The
warning names the status, so the first run says whether the site turned the runner away.

**What it costs.**

- **Where the site never lets the runner read, a failed deploy is not seen here.** The run
  compares the file alone and warns each morning; a deploy that failed shows in Workers Builds,
  and the warning is easy to read past.
- **A run on demand from another branch reads that branch's files**, not `main`'s: it says
  whether the branch's pages agree with the releases, which is what a branch that updates a
  page wants to know, and not what the site serves.
- **The challenge is recognised by Cloudflare's header.** Another host's challenge answered with
  success and a page of its own would be read as a page with no release, which is unread too,
  so it still fails nothing; one that carried a SoftwareApplication would be compared.

**What it does not do.** It changes no page, no module and no package, and the workflow keeps
its schedule, its permissions and running on no pull request.

## Alternatives considered

**Let GitHub's runners through Cloudflare**, by a rule that skips the bot protection for the
check. The rule would live in Cloudflare's dashboard, held by nothing here, matched by a user
agent anyone can send or by GitHub's address ranges, which change; and the check would still
fail on any morning the site or the network did not answer.

**Keep failing on a page that could not be read, saying the status.** It would be true where it
was false, and red every morning the site turned the runner away, for a reason that was not the
page's, which is the notice that teaches people to ignore the run.

**Run the check from somewhere the site answers**, a scheduled Worker on the same account. A
second deploy with its own credentials, to read a file this repository already holds.

**Read the file alone.** Simpler, and blind to a deploy that did not reach the site even on the
days the site would have said so.
