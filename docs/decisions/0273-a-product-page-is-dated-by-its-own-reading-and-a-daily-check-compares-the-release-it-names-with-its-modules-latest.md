# 0273 — A product page is dated by its own reading, and a daily check compares the release it names with its module's latest

- **Status:** accepted; extends
  [0242](0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md):
  each product page carries the day it was read from its module's repository, where the three
  shared one, and the release it names is read again once a day, from the page formancy.ai
  serves, against the module's latest release on GitHub; its *from the page formancy.ai serves*
  narrowed by [0278](0278-a-product-pages-release-is-read-from-its-file-and-the-served-page-only-where-it-can-be-read.md),
  which reads the release from the page's file here and compares the served page with it only
  where it can be read
- **Date:** 2026-12-20
- **Deciders:** Daniel Bacher
- **Verified by:** each watched failing on 2026-12-20, its fault planted once and put back:
  - **`apps/docs/src/product-releases.test.ts`**, without the network: a page's release is its
    SoftwareApplication's `softwareVersion`, not another node's or the page's text; every
    product page this repository builds has one the check reads; a page whose release is not
    its repository's latest is a problem naming both, and so are a page with no release and a
    repository whose latest release was not read; and every module in
    `apps/site/src/paid-modules.json` has a repository. Failed before
    `scripts/product-releases.mjs` existed (`Cannot find module`), and on paid-modules.json
    before it named the repositories.
  - **`scripts/product-releases.mjs`, run against formancy.ai**: failed on 2026-12-20 on the
    page as it was served, "Formancy Data: https://formancy.ai/products/data/ names release
    0.5.0, but the latest release of sharkysan/formancy.ai-data is v0.6.0", with Report's and
    Health's pages naming their latest releases. The workflow
    `.github/workflows/product-pages.yml` runs it every day at 06:17 UTC and on demand. It is
    no gate: it runs on no pull request, so it fails after a page has gone stale, not before.
  - **`apps/site/src/product-page.test.tsx`**, for each of the three pages: *is listed in
    paid-modules.json with the repository its page links* failed with Data's listed as
    `formancy.ai-report`; *says its release in its status … and dates it* now reads the date
    from the module's own `readOn`, and failed on Data's page with the status drawn at the
    landing page's 2026-11-25 (`Expected: "Read from the module’s repository on 20 December
    2026."`).

  **Held by review alone:** that what a page says besides its release -- what the module does,
  its jobs, who it is for -- is still true of the module, which is read again by hand, and
  dated.

## Context

0242 gave each paid module a page on formancy.ai, its words read by hand from the module's
repository and dated on the page, and accepted that a module's release can make a page wrong
with no gate failing. One date, `READ_ON`, dated all three pages and the landing page's cards.

That happened. Formancy Data released 0.6.0 on 2026-12-12; on 2026-12-20 its page still said
"Release 0.5.0 of 22 November 2026" and "Its fifth release", in its status and in the
`softwareVersion` its head gives search engines, and nothing had failed. Its `main` had also
gained two things a buyer asks about, creating records from a CSV file and a lookup narrowed by
another field of the record, which the page did not name.

Reading Data's repository again could not be dated with the one date without claiming that
Report and Health had been read again too, which they had not been.

## Decision

**Each product page carries its own `readOn`**, the day what it says was read from its
module's repository, and its status dates the page by it. `READ_ON` dates the landing page's
cards alone. Formancy Data's page is read again on 2026-12-20: its release is 0.6.0 of
2026-12-12, in the status and the head; *Lists, lookups and child records* names a lookup that
offers only active customers or the towns of the region already picked; the CSV part is *CSV
files in and out*, a file of records created with each line checked first; its jobs add a
supplier's file and a town picked from its region; and the release's sentence says the page
describes `main`, which can hold the next release's work, rather than counting releases. Report
and Health keep 2026-11-25.

**A daily check compares each page's release with its module's.**
`scripts/product-releases.mjs`, Node's built-ins alone, reads every module in
`paid-modules.json` -- now with its repository beside its page -- fetches the page formancy.ai
serves, reads the release its SoftwareApplication names, and asks GitHub for the repository's
latest release. It fails when they differ, when the page names none, and when either could not
be read. `product-pages.yml` runs it every morning and on demand, read-only, installing nothing.

## Consequences

**What it buys.** A page left behind by its module's release fails a run the next morning, in
this repository's Actions, where its owner is told. A page is dated by its own reading, so
reading one module again does not date the others.

**What it costs.**

- **It is no gate.** It fails after the page has gone stale, a day at most, and nothing stops
  the release that made it so; a failed scheduled run is a notice somebody has to act on.
- **It compares the release alone.** The release's date, what the module does and its jobs are
  still read again by hand, and a page can name the latest release and still miss what it
  brought.
- **A page updated before its module's release is published fails** until the release exists,
  and a page served from a deploy that has not finished fails until it has.
- **It depends on two networks.** A run on a day formancy.ai or GitHub's API does not answer
  fails, by design, for nothing the page did; the next run passes.
- **Three dates on the site, not one.** The landing page's cards, and each product page, say
  when each was read, and they can differ.

**What it does not do.** It reads no module's repository in a pull request, changes no package,
and checks no page but the product pages.

## Alternatives considered

**Derive the release when the site is built**, from npm or GitHub. The build would depend on the
network, and it runs only when this repository changes, so a module's release would still not
reach the page until somebody pushed here.

**A check in each module's release workflow.** Three repositories, each needing a token for this
one or a way to reach its page, and a release that fails after it has published, when only this
repository can fix the page.

**A test in this repository's CI that reads the network.** It would gate, and fail every pull
request here on the morning after a module's release, and on any day the network did not
answer, for changes that had nothing to do with the page.

**No release on the page.** A buyer asks which release a page describes, and a search engine
reads it from the head's `softwareVersion`; a page without one answers neither.
