# 0296 — A form has three places in the admin, and what concerns the server stands outside it

- **Status:** accepted; its *nothing asks before the page itself is closed*, and that Try it shows the form as it is published and no
  other, superseded in part by [0301](0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md)
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/admin/src/workspace.test.tsx`, *the places of a form* and *what belongs to the server*.
  `scripts/admin-browser-test.mjs`, in `pnpm test:browser`, uses Build, JSON, Try it and Responses in Chromium.

## Context

The admin showed a form in seven tabs in a row: build, editor, translations, fill in, versions, submissions and
webhooks. They were seven things of three kinds. Four were ways to look at the form, two were what became of it, and
the last was about every form of the server and the same in each. Somebody who reads answers went past five of them, and
nothing said which of the seven was theirs.

Beside them stood the form's path, and `published 3f2a91c04b7e…`, which says to nobody which version is out.

## Decision

**A form has three places: Form, Responses and History.** They follow what somebody comes for: to change it, to read what
came back, to see what it was.

**Form has its views: Build, Languages, Try it and JSON.** Three of them edit one document, and one publish serves them.
Try it shows the form as it is published. The view somebody left is the one they come back to.

**A form that was opened stays open**, out of sight, when somebody goes to another or to the webhooks. Closed, it took
along whatever was written in it and not published.

**What concerns the server is in the list on the left**, under a heading of its own, and needs no form to be open. That is
Webhooks today.

**The bar says the form's title, and the version it was opened at**, which is the one a publish is compared with. The path
stands beside it as the address it is part of, and History has the start of each version's hash.

## Consequences

**Every view is one press further from an answer than it was.** From Responses to JSON takes two, where the tabs took one.

**The names changed, for whoever wrote them down.** Nothing in a form or in the API did.

**The builder forgets its undo when somebody goes to the answers and comes back**, as it did between tabs. The
document is kept, and its history is not. Going to another form and back keeps both.

**Nothing asks before the page itself is closed.** What is written in the forms that are open goes with it, as before.

## Alternatives considered

**JSON in a menu, "More".** A menu for one thing hides it and saves no room. It stands last among the views.

**Seven tabs in groups.** It would say that they are of three kinds, and still show all seven to everybody.
