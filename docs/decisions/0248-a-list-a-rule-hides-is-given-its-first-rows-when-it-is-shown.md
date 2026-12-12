# 0248 — A list a rule hides is given its first rows when it is shown, not before the rules run

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/core/src/repeater.test.ts` — *a list a rule hides is given its first
  rows when it is shown, not before the rules run*: the server's replay of what the browser sends
  for a form whose reason is asked only while there are no children accepts it and stores the
  reason, and a draft of it opens with the reason it was saved with, both failing against the
  engine before this; a list whose hiding keeps its answers holds no rows while it is hidden, which
  fails against it too; and two controls — the list is given its first rows when it is shown, which
  fails when nothing tops a list up after the first pass, and one on a page the answers walk past is
  given them from the start, which fails when a skip holds a list back as a `visible` rule does. And
  the ninth form `packages/core/src/replay.test.ts` walks, *a list a rule hides, given its first rows
  when it is shown and read while it is hidden*, which fails on its first walk against that engine.

## Context

A list with a `minItems` opens with that many rows: the engine tops it up while it is built, before
any renderer exists ([0023](0023-model-properties-in-engine.md)), and the server's replay opens a
short submission the same way rather than refusing it
([0184](0184-a-repeater-is-validated-as-a-field-is.md)). It topped every list up before the first
pass of the rules — whether or not a rule hid it, and whatever it was handed. Read from `0.1.0`'s
engine, the order has been that since the first release.

So the first pass read rows the person was never given. The review of
[0247](0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md) measured it on 2026-12-11, on
`main` as with 0247: a form asking for a reason only while there are no children, the children's
list shown only once somebody has some. The browser sends `{ "hasKids": false, "reason": "none" }`,
the list long since hidden and cleared, and accepts it. The replay topped the hidden list up, so
its first pass hid the reason by a row nobody added and cleared it, and the next pass, the list
hidden and cleared in its turn, showed the reason again, empty: **every response saying there are
no children was refused, with an error on the answer the person gave.** A draft of it opened in the
browser with that answer gone. And a list whose hiding keeps its answers, `clearOnHide: false`,
kept the rows it was given before the rules ran, and stored them, though nobody was shown them.

## Decision

**A list is topped up to its minimum once the first pass has said which lists a `visible` rule
hides**, and one it hides is not: it is given its first rows when it is shown, as a list shown
again after its hiding cleared it already was (0184). That holds for a new form, a draft, a prefill
and the server's replay alike, so the replay of what the browser sends reads the list as the
browser had it.

**Only a `visible` rule holds a list back.** A list on a page the answers walk past is given its
first rows from the start, which are there when the page is walked into
([0246](0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)): nothing tops a list up
when a page is walked into, so held back by a skip it would meet the person below its minimum.

## Consequences

**What it buys.** The replay of what the browser sends no longer refuses it for rows the browser
never had, a draft opens with the answers it was saved with, and a hidden list whose hiding keeps
its answers holds no rows nobody saw. No document is refused that was not before, and a short
submission whose list is shown is still topped up, as 0184 decided.

**What it costs.**

- **A form with a list to top up runs its rules once more as it opens**, since the top-up changes
  what they read.
- **A body no browser sent, with a list shown and short of its minimum, is still topped up with
  rows holding its fields' defaults rather than refused** — 0184's choice, an answer the response
  never gave (SAFETY-ANALYSIS A10). Refusing it would be a breaking change for an integrator that
  posts without the list, and it is not made here.
- **From the upgrade, a list a rule hides as the form opens holds no rows until it is shown**, in
  `value()`, in a draft and in what is stored; before, one whose hiding keeps its answers held its
  minimum.

**What it forecloses.** Rules deciding by rows that a hidden list was given before they ran.

## Alternatives considered

**Top up nothing that was handed over, and on the server nothing at all**, so that a short body is
refused by `minItems` rather than given rows. It would end the defaults the replay stores, and it
would also refuse every submission an integrator posts without a list it does not use, which 0184
chose not to do; and a prefill that names no list would open with that list below its minimum.

**Top up before the first pass, as before, and clear a hidden list's added rows before the rules
read them.** The rules of that first pass would still read whatever the top-up wrote into a list
whose hiding keeps its answers, and it costs a second walk of the lists for the same result.

**Hold a list back for a skip as well as for a `visible` rule.** Built: a list on a page skipped
from the start was given no rows, then or when the page was walked into, above.
