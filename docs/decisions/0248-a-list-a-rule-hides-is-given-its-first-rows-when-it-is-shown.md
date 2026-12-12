# 0248 — A list a rule hides as the form opens is given its first rows when it is shown

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/core/src/repeater.test.ts` — *a list a rule hides as the form opens is
  given its first rows when it is shown*. Against the engine before this, these fail: the server's
  replay of what the browser sends for a form whose reason is asked only while there are no children
  accepts it and stores the reason; a draft of it opens with the reason it was saved with; an answer
  the form hides as it opens decides no list; a list whose hiding keeps its answers holds no rows
  while it is hidden; a list the opening hides and then shows opens with its first rows; and a list
  shown while its page is walked past has its rows when the page is walked into. Against the engine
  before this and when the lists are topped up one at a time, these fail: a rule reads every shown
  list with its first rows as the form opens; and an answer shown by a list that another list shows
  keeps what it was handed. *A value computed as the form opens and cleared by a hiding is not given
  back* fails when what is given back is what the store held rather than what was handed. Against a
  version that topped the lists up after the first pass, these fail: the first of those two; a list
  another list shows keeps the rows it was handed; a shown list
  handed over short keeps the answer its rows show; a field its rows show is not checked as the form
  opens; and a computed field in a group hidden as it opens is not checked. *A list shown once a
  hidden list gives its rows up keeps the rows it was handed* fails when a list is topped up as it is
  shown while a value handed over settles, or when answers are given back before the hidden lists'
  rows are. Two controls: the list is given its first rows when it is shown, and one on a page the
  answers walk past is given them from the start. In `packages/core/src/engine-logic.test.ts`, *two
  questions each shown while the other is unanswered* fails when the answers are given back one at a
  time rather than together. `apps/docs/src/bundles.test.ts` holds core to the 18.5 kB §9.3 now
  gives it, which this fails at the 18 it was. And the ninth form `packages/core/src/replay.test.ts`
  walks, *a list a rule hides, given its first rows when it is shown and read while it is hidden*,
  which fails within its first few walks against the engine before this.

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
it.

Three versions of this topped the lists up after the first pass instead, and each review found
what that order changes. The first let the pass clear what it hid: a list shown but handed over
short was read short, and the answers its rows show were cleared. The second held every clear back
until the lists were topped up: an answer the form hides as it opens still decided which list was.
The third gave back, once the lists were topped up, what the pass had cleared. Its review found
what all three shared: **the first pass read every list empty**, so a rule that errs over the
empty row the top-up then writes kept what it computed over none — every fee counted as paid, and
the browser asked for a receipt the server's replay of its answers never shows. A list a list's
top-up showed was topped up in its turn before its rows could be given back.

The review of the fourth found two more, the first as old as the top-up. The lists were topped up
one at a time while the rules already ran on every write, so a pass between two top-ups read the
later list empty, and a rule erring over its row kept what it had computed over none, in a new form
as in a replay. And what a hiding cleared was given back as the store held it, which for a computed
field was a value its rule had written over rows a hidden list was never given — kept, and stored
by the server, where the rule over the list as handed computes nothing.

## Decision

**Every list is still topped up before the first pass, now all in one write**, so the rules read
every shown list with its first rows. **A list that pass hides gives back the rows it was topped up
with**, holding again what it was handed — nothing, in a new form — and is given its first rows
when it is shown, as a list shown again after its hiding cleared it already was (0184).

**What that pass cleared from a value handed over — a draft, a prefill, the server's replay — is
given back as it was handed, where its field ends shown and empty**, once the hidden lists hold what
they were handed: all of it in one write, once. As handed, so never a computed value, which a value
handed over does not carry ([0181](0181-a-computed-value-is-the-engines.md)), nor rows the top-up
added. A list shown while that value settles is topped up
after it, so that it is given back the rows it was handed rather than an empty one. So the replay
of what the browser sends reads every list as the browser had it. A new form has nothing to give
back: a field shown again takes its default ([0197](0197-a-default-is-where-something-fresh-starts.md)), and a
value computed into one is computed again.

**Core's bundle budget rises from 18 to 18.5 kB** in §9.3 to let this in: no form of the fix fits
the 0.098 kB left, and a replay refusing every answer that says there are no children is the worse
cost. The new figure is chosen, which 0208 said the next raise would be, and §9.3 says so.

**Only a `visible` rule holds a list back**, as the form opens and as a list is shown. A list on a
page the answers walk past keeps its first rows, which are there when the page is walked into
([0246](0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)): nothing tops a list up
when a page is walked into, so held back by a skip it would meet the person below its minimum.

## Consequences

**What it buys.** The replay of what the browser sends no longer refuses it for rows the browser
never had, a draft opens with the answers it was saved with, a hidden list whose hiding keeps its
answers holds no rows nobody saw, and a list shown while its page is walked past has its rows when
the page is walked into. A form whose lists are shown opens as it did, its rules reading the same
rows.

**What it costs.**

- **A form with a list a rule hides as it opens runs its rules again as it opens**, and again where
  an answer is given back, since either changes what they read.
- **An answer given back is a write**, so a field with a check asks the deployment about it as the
  form opens, as it would about an answer typed; before, the answer was lost and nothing was asked.
- **A list hidden and shown again while a value handed over settles is read, until it settles, with
  what is left of it**, and topped up after: an answer a rule hides by it in between, and shows again
  once it is topped up, is cleared and not given back. The walks found no value the browser sends
  that takes that road; a prefill or a body no browser sent, naming such a list short, can.
- **A body no browser sent, with a list shown and short of its minimum, is still topped up with
  rows holding its fields' defaults rather than refused** — 0184's choice, an answer the response
  never gave (SAFETY-ANALYSIS A10). Refusing it would be a breaking change for an integrator that
  posts without the list, and it is not made here.
- **The core bundle grows by 0.161 kB**, to 18.063 kB, measured 2026-12-12, and its budget by
  0.5 kB, to 18.5: 0.437 kB is left. Giving back alone, leaving a hidden list its rows, measures
  18.007, over the 18 kB as well.
- **From the upgrade, a list a rule hides as the form opens holds no rows it was not handed until it
  is shown**, in `value()`, in a draft and in what is stored; before, one whose hiding keeps its
  answers held its minimum.

**What it forecloses.** Rules deciding, once the form has opened, by rows a hidden list was given
before they ran.

## Alternatives considered

**Top up nothing that was handed over, and on the server nothing at all**, so that a short body is
refused by `minItems` rather than given rows. It would end the defaults the replay stores, and it
would also refuse every submission an integrator posts without a list it does not use, which 0184
chose not to do; and a prefill that names no list would open with that list below its minimum.

**Top up after the first pass**, the first three versions, above: the first pass reads every list
empty, and what a rule decides over none is not always undone by the rows that follow. **Give an
answer back as a pass shows its field again**: two answers that hide each other traded places until
the bound stopped them.

**Give back what the first pass cleared, and leave a hidden list the rows it was topped up with.**
It would measure 18.007 kB, but a list whose hiding keeps its answers would still hold rows nobody
saw, and a field shown only while it is empty would stay hidden by them.

**Make room in core first, and keep the 18 kB.** Nothing in the barrel is dead weight a form does
not run — what no form runs left it in [0217](0217-what-no-form-runs-leaves-the-engine-barrel.md) —
so room would come from shortening code that works, for a fix that waits on it meanwhile.

**Hold a list back for a skip as well as for a `visible` rule.** Built: a list on a page skipped
from the start, or shown while its page was skipped, was given no rows, then or when the page was
walked into, above.
