# 0287 — A pass of the collector goes past a file the store refuses, and stops once refusals have taken a minute

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Extends:** [0270](0270-the-collector-takes-a-file-before-it-removes-its-bytes.md), whose take, and
  whose bytes before the row, stand for each file
- **Verified by:** `packages/server/src/file-collector.test.ts`, five cases:
  - a file refused between two others keeps its row, and both others lose their bytes and their rows;
  - a thousand files refused at once do not hold back the one behind them;
  - a store that answers some requests only with its timeout, thirty seconds, ends the pass at the second
    such file, one removed between the two not starting the minute again, and the rows of what was removed
    are deleted. These three failed before the change;
  - a store that refuses every file has no row deleted, and is complained about once;
  - a hundred files a store takes five seconds each to remove are all collected. These two held before and
    have to stay so; the last fails with the minute counted over the whole pass.

  And `s3-file-store.test.ts`, two cases: twenty removals an object store refuses with a megabyte of
  explanation use no more than two connections, where each used one of its own; and what is reported is the
  refusal, also where the rest of the answer never arrives.

## Context

A pass takes the files it will collect, removes their bytes one after another, and then deletes their
rows. It stopped at the first file the store refused, and deleted no row at all. The files before that
one had lost their bytes and kept their rows; the files after it kept both. The next pass took them all
again, so a refusal that went away cost one pass.

One that did not go away stopped every pass. A file in a directory another user made, which the server
may not write, is enough. From then on no row was ever deleted, so the names people gave their files stayed
in the table, and so did the bytes of whatever each pass had not reached. Through `0.15.0`, before a pass
took its files (0270), it was worse: the files already removed stayed `stored`, and a response naming one
was accepted without it. Found on 2026-12-23 by the review of the change that deletes the rows in batches;
no such case is known from a deployment.

## Decision

**A file the store refuses is passed over.** It keeps its row and stays `collecting`, so the next pass
asks for it again. Every other file the pass reaches loses its bytes and then its row.

**A pass stops once the refusals in it have taken a minute**, and leaves the rest to the next one. The
rows of what it removed are deleted all the same. The time a removal takes that succeeds does not count.

**It throws the first refusal when it is done**, so the log has one `collector.failed` for a pass that
was refused anything, as before. Where deleting the rows fails too, the database's error is the one thrown.

**An object store's refusal is read to its end.** Unread, an answer longer than the client's buffer keeps its
connection until the timeout, which cost one connection a pass and would now cost one a file.

## Consequences

**What it buys.** A file refused at once, as a directory's permissions refuse it, keeps its own row and its
own bytes, and holds back no other.

**What it costs.**

- **A file always refused is asked for at every pass, for ever**, and each such pass writes
  `collector.failed`. The line does not say which file or how many: the log has no field for either
  ([0168](0168-the-log-is-built-from-a-list-of-fields.md)). The rows left `collecting` are the answer,
  and `self-hosting` says how to read them.
- **A complaint comes at the end of the pass, not at the refusal**: later by up to a minute of refusals and
  one more, and by the time of every other removal.
- **Slow refusals still hold others back.** Two files a store answers only with its timeout, handed to a
  pass before the rest, end it, and can do so at every pass. So can very many quick ones: at 20 ms a
  refusal, three thousand fill the minute. A pass cannot tell either from a store that has stopped
  answering.

**What it does not do.** It gives up on no file, and it does not ask twice in one pass.

## Alternatives considered

**Stop after some number of refusals in a row**, as a webhook is switched off after its failures. It is
the usual shape, and wrong here. PostgreSQL hands a pass its files in no promised order, and on a small
table the refused ones were seen to come before every other, so a pass that counted them could stop before
the files it could remove, as it does now. A refusal that costs nothing is no reason to stop.

**Go on however long it takes.** An object store that takes a request and never answers costs thirty seconds
a file, one whose host does not answer at all about eleven. The 450 files one client can offer between two passes would
take the pass almost four hours, or well over one, and it would say nothing until the end.

**Hand the files to the loop in a random order**, so that no two slow ones hold the same others back at every
pass. Not taken: a file that alone costs its timeout, again and again, in a store that answers for the others,
is a case nobody has reported. It is a small change if somebody does.

**A state of its own for a file that was refused**, so that it is asked for less often. It needs a column
or a fifth state and a migration, for the same unreported case. The row left `collecting` already says it.

**Delete the row of a refused file too.** Its bytes would stay with nothing left that names them, the one
failure 0055 chose the order to avoid.
