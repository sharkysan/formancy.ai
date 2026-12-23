# 0287 — A pass of the collector goes past a file the store refuses, and stops once refusals have taken a minute

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Extends:** [0270](0270-the-collector-takes-a-file-before-it-removes-its-bytes.md), whose take, and
  whose bytes before the row, stand for each file
- **Verified by:** `packages/server/src/file-collector.test.ts`, four cases:
  - a file refused between two others keeps its row, and both others lose their bytes and their rows;
  - a thousand files refused at once do not keep the one behind them;
  - a store that answers each request with its timeout, thirty seconds, is asked twice more after the
    file it removed, that file's row is deleted, and the pass ends. These three failed before the change;
  - a store that refuses every file has no row deleted, and is complained about once. This held before
    and has to stay so.

## Context

A pass takes the files it will collect, removes their bytes one after another, and then deletes their
rows. It stopped at the first file the store refused, and deleted no row at all. The files before that
one had lost their bytes and kept their rows; the files after it kept both. The next pass took them all
again, so a refusal that went away cost one pass.

One that did not go away stopped every pass at the same place. A file written by a server that ran as
another user, which the one running now may not delete, is enough. From then on nothing behind it was ever
collected, and the names people gave their files stayed in the table. Through `0.15.0`, before a pass took
its files (0270), it was worse: the files already removed stayed `stored`, and a response naming one was
accepted without it. Found on 2026-12-23 by the review of the change that deletes the rows in batches; no
such case is known from a deployment.

## Decision

**A file the store refuses is passed over.** It keeps its row and stays `collecting`, so the next pass
asks for it again. Every other file of the pass loses its bytes and then its row.

**A pass stops once the refusals in it have taken a minute**, and leaves the rest to the next one. The
rows of what it removed are deleted all the same.

**It throws the first refusal when it is done**, so the log has one `collector.failed` for a pass that
was refused anything, as before.

## Consequences

**What it buys.** A file that is always refused keeps its own row and its own bytes, and nothing else.

**What it costs.**

- **A file always refused is asked for at every pass, for ever**, and each such pass writes
  `collector.failed`. The line does not say which file or how many: the log has no field for either
  ([0168](0168-the-log-is-built-from-a-list-of-fields.md)). The rows left `collecting` are the answer,
  and `self-hosting` says how to read them.
- **A complaint comes at the end of the pass, not at the refusal**, up to a minute of refusals and the
  time of every other removal later.
- **Slow refusals still hold others back.** A few files a store answers only with its timeout, taken before
  the rest, end the pass each time. That is what a store that has gone away looks like, and the pass
  cannot tell the two apart.

**What it does not do.** It gives up on no file, and it does not ask twice in one pass.

## Alternatives considered

**Stop after some number of refusals in a row**, as a webhook is switched off after its failures. It is
the usual shape, and wrong here: files refused for one reason come from one time, so they stand together
and are the oldest, and a pass that counted them would stop before the files behind them, as it does now.

**Go on however long it takes.** A pass over the 450 files one client can offer between two passes would
wait almost four hours for a store that has gone away, and say nothing until the end.

**A state of its own for a file that was refused**, so that it is asked for less often. It needs a column
or a fifth state and a migration, for a case nobody has reported. The row left `collecting` already says it.

**Delete the row of a refused file too.** Its bytes would stay with nothing left that names them, the one
failure 0055 chose the order to avoid.
