# 0275 — The README names the paid modules right after its pitch, and sends a buyer only to their product pages

- **Status:** accepted; extends
  [0179](0179-the-paid-modules-are-named-as-not-free.md) and
  [0242](0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md):
  the repository's README names the modules as the landing page does, each beside its terms,
  and, from its section on them, links only their product pages
- **Date:** 2026-12-20
- **Deciders:** Daniel Bacher
- **Verified by:** each watched failing on 2026-12-20, its fault planted once and put back:
  - **`apps/site/src/readme.test.ts`**, which reads `apps/site/src/paid-modules.json`, the
    landing page's cards in `module-cards.ts` and `TERMS` and `HL7_MARK` in
    `products/product.ts`:
    - *Links its product page, with its promise and its terms beside it*, for each module:
      failed on all three against the README as it stood at the start of this change, whose
      cells lowered each promise's first letter after a dash and wrote the terms in another
      order (`expected 'Formancy Data — your existing Postgre…' to contain 'Your existing
      PostgreSQL or SQL Serve…'`), and on Formancy Data's with its card's promise changed on
      the site. *Formancy Health's cell carries HL7's sentence* failed with the sentence taken
      out.
    - *Link outside this repository only to the product pages*, which reads an address written
      out, a Markdown link, an `href` quoted either way or not at all, and a reference defined
      anywhere in the file: failed with a demo link in a cell, with a bare demo address, a
      single-quoted `href` and a reference to a booking page in the section, and with a
      reference used in the section and defined at the file's end.
    - *Says the terms beside every link to a paid module* failed against the licence section
      when its links to the modules' repositories had no terms beside them, and on a tight list
      whose second item linked a module's repository without them.
    - *Links none of a module's own pages* failed on the bare demo address and the
      single-quoted `href`, and on a demo address without its trailing slash or with `http://`;
      *links only formancy.ai, GitHub, npm and its badges* failed on a "Book a demo" link in the
      link row under the pitch, and on a booking address written from `www.` with no scheme.
    - *Gives no address, no telephone number and no price* failed with a `mailto:` link, an
      address at formancy.ai, another at another domain, numbers with their country code after
      `+` and after `00`, and prices written `CHF 1200 per year`, `Fr. 1'200 a year`,
      `1200 a year`, `99$/month`, `1,200 euros` and `per seat`, naming each.
    - Each reads the README as GitHub links it, without fenced blocks, inline code or
      comments: a sample's `curl` to `http://localhost:3000` with `mara@example.ch` in its body,
      `@formancy/mcp@0.15.0` in inline code, "kept for a month" and "per user" in prose, and a
      reference to a module's repository defined at the file's end, used in a paragraph that
      says the terms, each failed one of them before and passes now.
  - **`apps/docs/src/markdown-links.test.ts`**, which resolves the link row's
    `#paid-modules-built-on-formancy` against the section's heading, as it does every anchor in
    the root Markdown files.

## Context

The README is the page GitHub shows first for this repository, and until this change it named
the paid modules once: in its licence section, at the very end, below the contributor's
toolchain, the accessibility notes and the documentation's index. [0179](0179-the-paid-modules-are-named-as-not-free.md) put the modules
on the landing page where a visitor decides what is free, so that an evaluator learns a module
is paid before depending on it rather than on the way to production. The README still told them
last.

The product pages ([0242](0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md))
say what each module makes, its release and whether that is a developer preview, its terms in
full, and how to buy, which is an address to write to. Each is dated by its own reading of the
module's repository ([0273](0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)).

On 2026-12-20 the owner decided what the README does with a buyer: it names the modules and
sends them to those pages, and gives no address, no price and no demo to book.

## Decision

The README names the paid modules in a section of their own right after its pitch and its
status, before what can be built with formancy. Each module has one cell: its share card,
linked to its product page; its name, linked to the same page; its promise, in the landing
page's card's words; and its terms, `Not free · paid in production`, as every module link on
the site carries them. Formancy Health's cell carries HL7's sentence. The section's
introduction says that nothing formancy itself needs is behind them.

From that section, every link that leaves this repository goes to a product page; a link
within the repository, to a decision record, is not a way on and may stay. Anywhere in the
README:

- every link to a module — its repository, its product page, or one of its own pages — has the
  module's terms in the same paragraph, list item or table cell;
- no link goes to a module's own pages, its demonstrations among them, which its product page
  links after saying the terms, whatever its scheme or trailing slash;
- every web address, written with its scheme or from `www.`, is on formancy.ai, GitHub or npm,
  or is one of the two services that draw its badges, so a booking page or a form on another
  site fails until somebody adds its host;
- there is no `mailto:` or `tel:` link, no e-mail address, no telephone number written with its
  country code after `+` or `00`, and no price: an amount beside a currency (CHF, EUR, USD, GBP,
  Fr., francs, euros, dollars, pounds, €, $, £); an amount followed by what it is paid by
  (`/`, `per`, `a` or `an`, then month, mo, year, yr, seat, user or developer); or "per seat" or
  "per developer" with no amount, since only a licence is counted by those.

The README is read as GitHub links it: what a fenced block, inline code or a comment holds is
text, not a link or an address.

That is deliberately unlike the product pages, which do give an address: the page is where the
terms are said in full and dated, and the README sends a buyer there. The licence section still
links each module's repository, which is where each licence is, with the terms beside it.

## Consequences

**What it buys.** An evaluator reading the README learns, before the long part about what they
can build, which things beside formancy are sold and that none of what formancy needs is among
them. A buyer has one place to go, and it is the place that says the terms in full, names the
release it describes and dates what it says. And the README's words about each module cannot
drift from the site's: a card rewritten on the landing page fails a test until the README says
the same.

**What it costs.** A buyer who is ready to ask takes one more step than the product page asks
of them: the README gives them a page, not an address. The promises are written twice, once in
`module-cards.ts` and once in the README, and a change to a card is now a change to both; the test
holds them together but does not write the second copy. What the cards say was read from the
modules' repositories on a day (`READ_ON`), and the README inherits that: nothing here reads
those repositories again. The share cards in the cells are pictures, taken by hand, and only
their file names are checked. What the test forbids is a list of shapes, not an understanding:
a price spelled out in words, a telephone number without its country code, or a way to buy
hosted on formancy.ai itself, or on GitHub, would pass it. And a reader who came for an
Apache-2.0 form engine now meets three paid products before the engine's own story is told,
which is a cost to that story, paid so that a paid module is never discovered late.

**What it forecloses.** A price, an address or a demo to book in the README, without reversing
this record. A link from the modules' section to anything outside this repository but their product pages.
A link from the README to a site it does not link today, without that site being added to the
test's list. Describing a module in the README in words the site does not use.

## Alternatives considered

**Leave the modules in the licence section at the end.** That is where they were, and it is
the place 0179 moved them away from on the landing page: a reader who stops before the end, as
most do, never learns that a module they might reach for is paid.

**Give the address, as the product pages do.** The shortest way to a sale, and declined by the
owner: an address in the README is a second place the way to buy is stated, undated, in a
document written for developers, while the product page says the terms beside it and dates
them.

**Link each module's demo or repository from the section.** A demo link reached alone skips the
terms, which 0179 and [0241](0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md)
put beside every module link for that reason. The repository is linked from the licence
section, where the question is which licence applies.

**Write the section as prose, with no test.** It would read the same today. A promise copied
from a card goes stale silently on the day the card is rewritten, which is exactly what
[0060](0060-documentation-is-checked.md) is about.
