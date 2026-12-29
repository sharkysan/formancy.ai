# 0316 — The landing page has the engine make its argument, and the site stands in the light room

- **Status:** accepted; changed by [0320](0320-the-bar-has-what-everybody-looks-for-and-the-builder-is-shown-by-a-drag.md): the plan opens on the total somebody changed; and by
  [0324](0324-the-landing-page-opens-on-one-order-in-a-table-a-form-and-an-invoice.md): the plan is the second thing on the page
- **Date:** 2026-12-26
- **Deciders:** Daniel Bacher
- **Supersedes:** [0282](0282-the-running-submission-steps-aside-where-it-would-cover-something-and-no-band-keeps-a-lane-for-it.md): there is no running
  submission any more to step aside.
- **Changes:** [0053](0053-the-page-is-the-product.md): a real form is still on the page, and it is no longer filled in by reading.
- **Verified by:** `apps/site/src/start-page.test.tsx`, each trip through the plan as the two engines have it, the code of each framework, the four themes and the templates by what they are for; `apps/site/src/ticket.test.ts`, what the two engines say; `apps/site/src/og-card.test.tsx`, that the share card says what the page
  does; and `apps/docs/src/site-snippets.test.ts`, that the code installs published packages, imports what they export and starts the server with files
  that are there.

## Context

The page opened on a slogan any form builder could have. What is different about formancy, that one engine answers in the browser and on the server, came
after it, below three steps, a running band of words and a row of figures. And the page ran a second story beside its own: reading it filled a form in, in
a panel that had to be kept out of the way of the words.

The admin and the modules' own pages stand in a light room with one accent ([0292](0292-the-room-is-light-and-has-one-accent.md)). The site was dark, with
drifting lights, a serif and glass, so somebody who came from the page to the tool met another product.

## Decision

- **The first thing on the page is the argument, made by the engine.** A form for a conference ticket is drawn as a line with a stop for each question,
  once for the browser and once for the server. Four buttons send somebody through it: with the workshops, without, with a mistyped email, and with a total
  changed by hand. What is drawn is what `createFormEngine` says in each mode, and nothing of it is written into the page. It is there in words as well, as a table for who does not see it.
- **Then what somebody asks next, in the order they ask it**: how a form is built, how it gets into their application, whether it looks like theirs, what a change does, whether
  there is a form already, where it runs, whether an agent can write one, what is sold beside it, and what it costs.
- **The page says what it is not where it matters**: that it is a beta, beside the first buttons; that the server is for evaluating yet, beside the lines
  that start it; and that forms run in Vue while the builder is there for React and Angular, by saying which of the two it means.
- **Every page of the site stands in the light room**, from the one stylesheet they share ([0106](0106-one-shell-for-every-page-of-the-site.md)): violet for
  what somebody acts on and for the browser, teal for the server. No drifting lights, no glass, no serif in a headline. The playground stands in it too, from the same `room.css`: whoever opens it from the page met a dark application before.
- **The share card draws the same plan**, on the trip with the changed total.

## Consequences

The page needs the engine before its plan answers a press, as its form did before. Without a script the plan stands as its first trip left it, and the
page can be read.

The examples and the figures of the old page are gone, and with them a form of every kind. The playground has that one, and the templates have eighteen.

A page that shows no more than one form has to say in words what else there is. Somebody who looks for a feature by scanning finds fewer of them named
here, and more in the documentation.

## Alternatives considered

**Keep the running submission.** It showed that a form can be filled in, which no visitor doubts, and it took a check of its own to keep it off the words.

**Open on the builder.** It is what somebody buys a form builder for, and what every other one opens on. What is different here is what happens after the
form is built.

**Leave the site dark.** It costs nothing, and whoever comes from it to the admin or to a module's page would go on meeting two looks.
