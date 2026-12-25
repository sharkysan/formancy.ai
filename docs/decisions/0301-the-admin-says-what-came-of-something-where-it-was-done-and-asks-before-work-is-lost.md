# 0301 — The admin says what came of something where it was done, and asks before work is lost

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0296](0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md) and
  [0298](0298-a-new-form-in-the-admin-is-named-and-starts-from-a-template.md). It takes back that nothing asks before the page is
  closed, which 0296 and [0297](0297-what-was-begun-in-the-admin-outlives-the-session.md) say, and that Try it shows a published form
  alone, which 0296 does
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/admin/src/workspace.test.tsx`, *publishing*, *work that is not published* and *Responses that did not load
  are not called none*; `apps/admin/src/publish-note.test.tsx`; `apps/admin/src/new-form.test.tsx`, *can be tried before it is
  published* and *is kept by whoever presses Enter twice*; `apps/admin/src/fill-pane.test.tsx`, *says that it was sent in place of
  the form*. `scripts/admin-browser-test.mjs`, in `pnpm test:browser`, measures in Chromium that what a publish came to stands
  inside the window at a laptop's height and a phone's, and what a response came to at a phone's.

## Context

Somebody who had not built the admin went through it as three people would: in an office for the first time, by keyboard alone,
and on a phone. They came to the same places and stopped.

- **What Publish came to was outside the window.** It stood at the end of the column with the questions, under the list of keys,
  in the two of the four views that could publish. A refusal stood there too. People pressed again.
- **"Submitted." stood under the sheet**, and the form stayed as it was, filled in, its button live.
- **Try it said "could not be loaded (404)"** of a form that was not published yet, with a "Try again" that could not succeed.
- **"No responses yet."** stood over a form with fourteen responses while they were on their way, and for good where the server
  had failed.
- **"Version 1" with its dot stood over a form that had been changed since.** Loading the page again threw the change away without
  a word.
- **Enter pressed twice on "Discard this form" discarded it.** The question came with the focus on yes.
- **Build drew the author's arrangement, and Try it and JSON did not**, so a form had its headings in one view and not in the
  next.

## Decision

**What came of something is said where it was done.** Publish stands in the bar, one button for every view and place, and what it
came to stands in a line right under it, with what comes next: Try it, See responses. The line is a live region that is there
before it has words. A response that was sent takes the place of the form.

**Publish is never grey.** Pressed on a form that the spec refuses it says what is wrong, and sends nothing. What only the server
can refuse, a rule that does not compile or a pattern it will not run, is sent, and its refusal is said in the same place, in words.

**It says no more than it knows.** That the list of forms could not be loaded again takes nothing back of a publish that worked.
Where no answer came, it is not known whether the form was published, and that is what it says.

**A form has a state between "Not published yet" and "Version 1": "Version 1, with changes not published".** The list has it too.
What is compared is the document, and not how it is written down.

**Before work is lost, somebody is asked.** The browser asks before the page is closed or loaded again, and the admin before
somebody signs out, each only while a form is not published as it stands. A question comes with the focus on what keeps the work,
and the focus goes back to where it came from.

**Try it shows the form that is being made until there is a published one.** Nothing of that is sent or kept, and it says so.
After that it is the published form as before, names its version, and says when what has been written since is not in it. A
publish draws it anew, and History too.

**An answer that did not come is no empty answer.** Responses and History say that they are loading, or that they could not be
loaded, and offer to try again.

**One component draws a form in the admin**, on its sheet, in its theme and in its first arrangement.

## Consequences

**The bar is fuller.** On a phone it takes three lines: the name, the version with Publish, and the places.

**The browser's question is in the browser's words**, and some ask nothing of somebody who has not touched the page. A phone that
puts the browser away to save memory asks nobody. What is written still lives in the page.

**A form that was tried before it was published was judged by the page alone.** The server has the last word on a response, and
it was not asked. A form that asks who is filling it in is drawn for somebody without a role, as every preview is
([0261](0261-a-rule-can-ask-who-is-filling-the-form-in.md)).

**A publish made from Try it draws that view anew.** What was being filled in there is a draft on the server and comes back, but for
the last two seconds of typing. What was filled in before the first publish does not, since it was kept nowhere.

**One reader's stops are not a study.** They were found by one critique and tried in three roles, and people who use the admin at work
have not been asked yet.

## Alternatives considered

**A message that floats over the page and goes by itself.** It covers what is under it, and is gone for whoever reads slowly or
was looking elsewhere. A refusal has to stay until it is dealt with.

**Publish grey until the form can be published.** It says that something is wrong and not what, and a button that cannot be
reached by keyboard cannot explain itself.

**Keeping the work in the browser's storage, so that nothing need be asked.** 0297 has the reason against it: it would stay on a
shared computer after everybody had gone home. Drafts of a form on the server would do it, and are a larger thing.
