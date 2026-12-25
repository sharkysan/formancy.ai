# 0297 — What was begun in the admin outlives the session it was begun in, and only for the same account

- **Status:** accepted; its *nothing holds the page back* superseded in part by
  [0301](0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md)
- **Date:** 2026-12-25
- **Extends:** [0296](0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md), which keeps a form open that somebody leaves
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/admin/src/workspace.test.tsx`, *is still there after the session ran out and they signed in again*
  and *and gone once they sign out, or somebody else signs in*; `apps/admin/src/fill-pane.test.tsx`, *for whoever began it,
  and nobody else who signs in at this browser*. `scripts/admin-browser-test.mjs`, in `pnpm test:browser`, ends a
  session in Chromium.

## Context

A session lasts a quarter of an hour. The admin found out that it was over when the server refused something, and only
the list of forms did anything about it: it showed the sign-in, and signing in began with an empty admin. So the usual
way to learn of it was to press Publish after twenty minutes of work, and the work was gone.

## Decision

**The forms that are open stay as they are while nobody is signed in**, out of sight and out of reach, with the sign-in
in their place. It says that the session ran out and that the work is still there, and once somebody has signed in they
are where they were.

**They are there for the same account only.** Which one a session is of stands in its token, and the page reads it from
there, so it is known of a page that was loaded with a session as well. If it cannot be read, or is another, the admin
begins empty. So does whoever comes after "Sign out".

**A response begun under "Try it" belongs to who began it.** The browser keeps its key for longer than a session, and
the pane opens it for that account alone.

**An answer to a session that is over ends that one**, and not the one that has begun since.

## Consequences

**The work is in the page while the sign-in is shown.** Somebody who can use the developer tools of a browser that was
left open can read it, as they can read the forms of one where nobody signed out.

**Closing or loading the page again loses it**, as it always has. The sign-in says so, and nothing holds the page back.

**The account in the token is not checked by the page**, which has no key to do so. It decides what this browser shows of
its own, and nothing the server gives.

## Alternatives considered

**A longer session, or one that renews itself.** Either makes a token that got out worth more, and there is no way to take
one back. It would also only move the moment.

**Writing the work to the browser's storage.** It would survive a reload, and stay on a shared computer after everybody
had gone home.
