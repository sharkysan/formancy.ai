# 0302 — Responses are read one by one first, and counted a press away

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0296](0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md), whose place for
  responses this arranges. It takes back where [0206](0206-a-forms-responses-are-summarised-by-question.md) puts the summary, and
  nothing of what it counts
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/admin/src/workspace.test.tsx`, *the answers come first, each under the day it was sent*, *and together,
  each version’s summarised question by question* and *and a form nobody has answered offers nothing to read them with*;
  `apps/admin/src/responses-summary.test.tsx`. `scripts/admin-browser-test.mjs`, in `pnpm test:browser`, measures in Chromium that an
  answer stands in one line on a phone.

## Context

0206 put the counts above the submissions, since the first question anybody asks of a form's responses is what they say
together. Somebody who went through the admin as three people would found that it is not. In an office one opens Responses to
read the answer that has just come. With seven questions the counts took the first window, most of them saying "14 answered"
under a question that has nothing to count, and the first answer began at 788 pixels of 900.

On a phone the answers could not be read at all. They stood in the third column of a table, which had twelve pixels left for
them, so a name ran down letter under letter, and fourteen responses made a page of 21,494 pixels.

And each stood under a time as a machine writes it, `2026-12-25T03:11:55.135Z`.

## Decision

**The responses come first, the newest at the top, each on a sheet of its own** under the day and hour it was sent, in the
reader's time. It is a list and no table. Where there is room a question stands beside its answer, and otherwise over it.

**The counts are a press away, under "Together"**, beside "One by one", each version's under its number. Questions with nothing to
count are a list at the end, with how many answered each. That they could not be counted is said over the responses too, where the
number would stand.

**A form nobody has answered says so, and offers to look again**: no file, and no choice between two ways to read nothing. The page asks
the server when it is opened and when somebody presses Refresh, and not by itself.

**After "Show more responses" the focus goes to the first of the new ones**, where the reading goes on, unless somebody has gone
elsewhere meanwhile.

## Consequences

**The counts are asked for whether they are looked at or not**, since the number over the list is theirs. On a form with many
responses that is the dearer of the two questions. It was asked before as well.

**Responses cannot be compared column by column.** The table did not do that either: its answers were one cell. The CSV does.

**The day is written in English, the day before the month**, as the admin is English. The answers under it are in the form's
language, as before.

**A long form makes a long sheet.** Fourteen responses to a form of seven questions are 7,556 pixels on a phone. A list of
responses beside the one that is open is planned, and is another step.

## Alternatives considered

**The table, drawn as blocks on a phone.** Two arrangements of one list, and the table's own reason, comparing rows, did not
hold at any width.

**A column for each question.** It is what a spreadsheet does well, and the CSV gives one. A form of forty questions has no room
for it on any screen.

**The counts beside the responses.** On a wide window they would fit, and on a laptop the two would have half a line each.
