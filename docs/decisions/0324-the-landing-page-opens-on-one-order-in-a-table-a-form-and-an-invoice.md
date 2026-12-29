# 0324 — The landing page opens on one order in a table, a form and an invoice, and the rules at both ends come second

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Changes:** [0316](0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md): the engine's argument is the second thing on the page, and
  the share card no longer draws it. [0280](0280-a-part-opens-on-its-heading-the-landing-page-shows-the-paid-modules-once-and-a-product-page-opens-on-its-example.md): two of the
  paid modules are named at the top as well as in their own section.
- **Verified by:** `apps/site/src/one-order.test.tsx`: a row that is chosen is in the form and on the invoice; what is saved is in the row, on the invoice and in the payment code
  that is drawn, which the test reads back; what was typed and not saved is said to be gone when another order is chosen; and what the form refuses goes nowhere. `site.test.tsx`: the headline, and that each link to a paid module stands beside its terms, the
  two at the top among them. `og-card.test.tsx`: the share card has the page's headline and its order, and says that two of the three are paid for.
  `scripts/site-layout-browser-test.mjs`, in `test:browser`: nothing under the three moves, whichever order is chosen and saved, at five widths.

## Context

The page opened on "Same rules, both ends." and a plan of a form with two lines, one for the browser and one for the server. That is what is different about formancy, and it was said to
people who did not know yet what formancy is. The owner saw it on a banner made from the same words: it makes no sense where no form is to be seen, and nobody understands it as a way in.

The owner also asked whether formancy is more than a form builder. With Formancy Data and Formancy Report beside it, it is what somebody needs for an order from the table to the invoice, and
the page said so after nine sections.

## Decision

- **The page opens on "Forms, data, documents."** and on one order in the three places somebody meets it: a row of a table, a form, and an invoice. All three say the same.
- **The form is one.** It is drawn by the renderer the page is about, in a theme with two variables of the page's, and refuses what it would refuse anywhere. The table and the invoice are
  drawn for the page, and it says so.
- **What is saved is in the row and on the invoice, and nothing before it.** So the three are one order and not three pictures, and that is seen by whoever presses once.
- **Whose each is stands over it, with its terms**: Formancy Data and Formancy Report "not free, paid in production", formancy "free and open source". The first sentence says that the
  modules are paid. Somebody who finds that out further down has been misled further up ([0179](0179-the-paid-modules-are-named-as-not-free.md)). And it says under the three that
  reading an order from a database and saving it back is Formancy Data's part: a form over orders under "free and open source" was read as though that were free as well, by the first
  person who saw the page without having built it.
- **"Same rules, both ends." is the second section**, as the proof of what is different about the form in the middle. The plan stands still until somebody is sent through it, since
  nobody sees it arrive by itself there.
- **The share card draws the three.** The README keeps the plan: it is about the open-source part, for people who write code.

## Consequences

Two paid modules stand on the first screen of an open-source project's page. Whoever wants the form builder and nothing else reads past them. The button beside the sentence still leads to
the playground, and what follows is about the builder until the modules' own section.

The page does not show Formancy Health at the top. An order has nothing of it, and a fourth card would be one too many.

The payment code on the invoice is a real one, to SIX's example account, which no bank books. The table is no table of Formancy Data and the paper none of Formancy Report's: neither module
runs in the page, and their own pages show what they make.

## Alternatives considered

**Keep the plan at the top and say more beside it.** The sentence beside it said "an open-source form builder" already, and the picture said something else.

**Open on the builder.** It says what formancy itself is and nothing of what it is for, and it is the third thing on the page.

**A still picture of the three.** It is what the banner has, and right there. On the page it would be the first thing somebody presses, and nothing would happen.
