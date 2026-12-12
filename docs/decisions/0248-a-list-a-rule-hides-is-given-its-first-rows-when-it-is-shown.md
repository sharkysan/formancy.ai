# 0248 — A list a rule hides is given its first rows when it is shown, not before the rules run

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/core/src/repeater.test.ts` — *a list a rule hides is given its first
  rows when it is shown, not before the rules run*. Against the engine before this, these fail: the
  server's replay of what the browser sends for a form whose reason is asked only while there are no
  children accepts it and stores the reason; a draft of it opens with the reason it was saved with;
  a list whose hiding keeps its answers holds no rows while it is hidden; and a list shown while its
  page is walked past has its rows when the page is walked into, which fails too when a skip holds a
  list back as it is shown. Against a version that topped lists up after the first pass but let that
  pass clear what it hid, these fail: a shown list handed over short keeps the answer its rows show,
  in the replay and in a prefill, and a field its rows show is not cleared and filled again as the
  form opens, which asked the deployment's check at open. Two controls: the list is given its first
  rows when it is shown, which fails without the top-up as a list is shown, and one on a page the
  answers walk past is given them from the start, which fails when a skip holds a list back as the
  form opens. And the ninth form `packages/core/src/replay.test.ts` walks, *a list a rule hides,
  given its first rows when it is shown and read while it is hidden*, which fails within its first
  few walks against the engine before this.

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

A list shown while its page was walked past was not topped up either, since a skip held it back as
it was shown, and nothing tops a list up as its page is walked into: it met the person below its
minimum and refused the form. Measured on 2026-12-12 against `main`, for a list whose hiding clears
it; the version below made it so for one whose hiding keeps it too.

The first version of this topped every list up after the first pass, and let that pass clear what
it hid. Its review measured the mirror image of the defect: a list shown but handed over short — a
prefill, or a body no browser sent — was read short, so the pass hid and cleared the answers its
rows show, and the top-up showed them again, empty. The replay refused a response the engine
before accepted, a prefill opened without the answer it named, and a default cleared and written
back asked the deployment's check about it as the form opened.

## Decision

**A list is topped up to its minimum once the first pass has said which lists a `visible` rule
hides**, and one it hides is not: it is given its first rows when it is shown, as a list shown
again after its hiding cleared it already was (0184). That holds for a new form, a draft, a prefill
and the server's replay alike, so the replay of what the browser sends reads the list as the
browser had it.

**While the form first settles, a hiding clears nothing** until the lists it shows are topped up:
then what is still hidden is cleared, and the rules run again over that
([0247](0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)), still filling no default into
a value handed over. So no answer goes by a list read short before its top-up.

**Only a `visible` rule holds a list back**, as the form opens and as a list is shown. A list on a
page the answers walk past is given its first rows, which are there when the page is walked into
([0246](0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)): nothing tops a list up
when a page is walked into, so held back by a skip it would meet the person below its minimum.

## Consequences

**What it buys.** The replay of what the browser sends no longer refuses it for rows the browser
never had, a draft opens with the answers it was saved with, a hidden list whose hiding keeps its
answers holds no rows nobody saw, and a list shown while its page is walked past has its rows when
the page is walked into. A short submission whose list is shown is still topped up, as 0184
decided, and the answers its rows show are kept.

**What it costs.**

- **A form runs its rules once more as it opens** where a hiding was held back while it settled, or
  a list was topped up, since either changes what they read.
- **A body no browser sent, with a list shown and short of its minimum, is still topped up with
  rows holding its fields' defaults rather than refused** — 0184's choice, an answer the response
  never gave (SAFETY-ANALYSIS A10). Refusing it would be a breaking change for an integrator that
  posts without the list, and it is not made here.
- **The core bundle grows by 0.034 kB**, to 17.936 of its 18 kB, measured 2026-12-12.
- **From the upgrade, a list a rule hides as the form opens holds no rows until it is shown**, in
  `value()`, in a draft and in what is stored; before, one whose hiding keeps its answers held its
  minimum.

**What it forecloses.** Rules deciding by rows that a hidden list was given before they ran.

## Alternatives considered

**Top up nothing that was handed over, and on the server nothing at all**, so that a short body is
refused by `minItems` rather than given rows. It would end the defaults the replay stores, and it
would also refuse every submission an integrator posts without a list it does not use, which 0184
chose not to do; and a prefill that names no list would open with that list below its minimum.

**Top up after the first pass and let that pass clear what it hides**, the first version: a list
read short cleared the answers its rows show, above.

**Top up before the first pass, as before, and clear a hidden list's added rows before the rules
read them.** The rules of that first pass would still read whatever the top-up wrote into a list
whose hiding keeps its answers, and it costs a second walk of the lists for the same result.

**Hold a list back for a skip as well as for a `visible` rule.** Built: a list on a page skipped
from the start, or shown while its page was skipped, was given no rows, then or when the page was
walked into, above.
