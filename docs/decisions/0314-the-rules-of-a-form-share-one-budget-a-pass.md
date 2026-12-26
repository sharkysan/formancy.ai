# 0314 — The rules of a form share one budget a pass

- **Status:** accepted; adds to the budget of [0017](0017-expression-facade.md)
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** *a pass has a budget of its own* and *what a text is made into is charged by its length* in
  `packages/expressions/src/metering.test.ts`, and `packages/core/src/row-cost.test.ts`, which holds the growth from 100 to 1000 rows for a rule that
  reads a long amount and one that reads an answer over a limit, and that a rule which looks through its own list costs no more once the budget is spent;
  `packages/core/src/too-much.test.ts`, that a rule which had too much to look at is not taken for one that says no.

## Context

An evaluation has a budget of steps. How many evaluations there are is not the author's alone: a rule for a row is evaluated for each row
([0313](0313-a-list-holds-at-most-a-thousand-rows.md)). And a budget in steps bounds the time only as far as a step is a bounded amount of work.

## Decision

- **A pass over a form has a budget of a million steps**, which all its expressions spend together, `capturePass` in `@formancy/expressions`. Setting
  one up takes 20 of them. Where it is spent, the remaining expressions fail as one over its own budget does.
- **What a rule had too much to look at for is refused**, with the code `too_much` at the answer the rule is about: a `required`, a `computed`, a
  `visible`, a `validate` or a `skip` that is over a budget, or reads an answer over a limit of the expression language. Where that place is out of
  sight, as a helper is that a rule hides, or a page, it is said at the first field there is to see, and in a form that shows none, at its first field, so that the response is refused either way.
  It keeps nobody on a page: the long answer may be on another, and the whole form is refused for it when it is sent. A rule that fails for a reason of its own does what
  it did, which is its author's to mend. How much there is to look at is up to whoever writes the answers, and taken for a
  rule that says no it would let them decide which rules hold.
- **A step stands for about a microsecond of work, so what takes longer is charged for it.** Reading a decimal takes a step for every sixteen digits,
  writing one a step for every eight. Looking for a text in another takes the two lengths multiplied, by 2048, because that is how it is looked for at
  worst. A pattern takes a step for every four characters it is held against, a map of more than 64 keys one for each whenever it is asked for them, a duration 50, the
  calendar in a time zone 200, and an evaluation that fails 50.
- **A duration is written in 32 characters at most**, which has room for a number of each unit. `duration()` is the library's, which starts again
  from the front for each digit.
- **A time zone is written in the rule**, `getHours("Europe/Zurich")`, as a pattern is
  ([0312](0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md)). The calendar looks fifty milliseconds for one there is none of. Each is asked for
  once.
- **What was found over a limit is remembered for the pass**, as what was found within them is.
- **A rule that runs on one side alone spends apart from the others.** Out of one budget the server would lack, for a rule both sides have, what the
  browser still had, and refuse what the browser let through.

Steps are counted and not timed, so a response comes to the same end in the browser and on the server, as 0017 has it.

## Consequences

A rule that looks through its own list for each row, "no two rows may be the same", takes some ten steps for each row of the list, and that for every row.
One such rule is good for lists of about three hundred rows, three of them for 175, ten for a little under a hundred. For longer lists it refuses the rows it does
not come to, and says that there is too much. Such a list wants a `maxItems`, and past a few hundred rows a file.

A text of more than 16,384 characters is refused where such a rule reads it, and the sentence asks to shorten it. A `maxLength` says so while it
is written. A `disabled` rule stays as it was: it leaves the field open. So do `suggest` and `offered`.

The worst answers found for a thousand rows, after three rounds of a reviewer looking for them, take between one and two seconds a pass, and three to
four where a rule fails for each element of a list and `exists` goes on to the next, on a machine busy with other work (Node 26.15.1,
2026-12-25). A failure inside of a list is charged as the steps before it, since the library says nothing of it. That counts what a response holds beside its
answers as nothing: it is left out before ([0315](0315-a-response-is-kept-as-the-answers-to-its-form.md)). Between passes there is no common budget: a form whose rules change
what others read takes a pass more for each link, and how many there can be is in the form.

## Alternatives considered

**One budget for a response.** The browser goes over a form at each change and the server once or twice, so the two would run out at different
answers.

**A limit in milliseconds.** The browser would accept what a slower server refuses.

**Look through a list once and keep what was found.** An index over the rows would make "no two the same" cheap. It is a rule kind of its own and not
a bound.
