# 0268 — What the server runs beside its routes is started by one function, which the image and a host both call

- **Status:** accepted
- **Date:** 2026-12-17
- **Deciders:** Daniel Bacher
- **Extends:** [0267](0267-the-servers-connections-start-at-read-committed.md), whose `openDatabase`
  opens the database the same way for both; and [0059](0059-proof-of-work-not-a-captcha.md), whose
  challenge sweeper now runs whether or not the deployment hands out challenges
- **Verified by:**
  - **`packages/server/src/background-work.test.ts`**: `startBackgroundWork` starts the outbox
    worker, the file collector and the challenge sweeper, each asking the storage within an hour of
    fake time; one `stop` stops all three; without a file store it starts the other two and no
    collector; and each worker's failed pass is a line in the log it is given. With the outbox
    worker left out three cases failed, with the sweeper left out three, with the collector two;
    with the log not handed to the sweeper, the log case; with `stop` forgetting the collector, the
    stop case.
  - **`apps/docs/src/site-snippets.test.ts`**: the self-hosting page's snippet for a deployment
    composing the server imports `startBackgroundWork` and calls it on the storage, and imports
    nothing `@formancy/server` does not export. With the call taken out of the snippet, it failed.
  - **`packages/server/src/open-database.integration.test.ts`**: `openDatabase` given log settings
    writes the database's notices as the server's lines; with the settings dropped inside it, that
    case failed. `main.ts` itself, imported against a database a login trigger sets to
    `SERIALIZABLE`, is refused by the start check with no tables made; with `main.ts` opening the
    database inline instead of through `openDatabase`, that case failed, the import resolving.
  - That `main.ts` calls `startBackgroundWork` is held by review: nothing runs the image's start
    as far as its workers.

## Context

`createApp` builds the routes and starts nothing else. Beside them the image runs three timers:
the outbox worker, which sends queued webhook deliveries; the file collector, which deletes the
bytes nobody claimed; and the challenge sweeper, which forgets spent challenges past their expiry.
`main.ts` started each, by hand, after `createApp`. Only `startFileCollector` was exported.

0267 gave a deployment composing `createApp` itself — to pass `senderRoles` (0263) or
`optionsSources` (0252), which the image's variables cannot say — a page showing how to open the
database as the image does. That page led to a server that never delivered a webhook: its
deliveries queued in the outbox for ever, spent challenges were never swept, and nothing said so.
Two of the three workers could not be started from outside the package at all.

The same page's `openDatabase` took a logger, and the snippet gave it none, so the database's
notices and the rate limits' counter saying it had stopped answering went nowhere — the operator
SAFETY-ANALYSIS D19 says is told in the request log was told only in the image.

## Decision

**`startBackgroundWork(storage, options)` starts every worker the server runs beside its routes,
and returns one `stop`.** `main.ts` calls it, and the self-hosting page's snippet does. It takes
the app's log, the file store `createApp` was given, and the two webhook settings the image reads
from its environment. A worker added later is added there, and reaches every deployment that
composes the server without anybody editing its composition.

- **The sweeper runs whether or not the deployment hands out challenges.** Without them it deletes
  nothing, once an hour. A condition here would be a second place to say what `createApp`'s
  `challengeSecret` already says, and a host could give one and not the other.
- **The collector runs only with a file store**, which it needs to remove bytes from. That is the
  one thing a host must tell both `createApp` and this; the page says so.
- **`openDatabase` takes log settings, `{ sink, level }`, not a logger** — the same settings
  `createApp` takes as `log` — and makes the log by the server's rule (0168) itself. A host gives
  both the same value, and whatever logger it uses elsewhere, the database's and the counter's
  lines are the server's fields and nothing else: the driver's own message names the database's
  address.
- **`main.ts` stops the workers first on a signal, then closes the app, then ends the database**,
  in one handler. It had two, one stopping the workers and exiting once the app closed, the other
  ending the database after it, and the first's exit could cut the second short.

## Consequences

**What it buys.** A deployment composing the server starts what the image starts, by one call, and
a fourth worker reaches it. The snippet is held to calling it.

**What it costs.** A deployment without `FORMANCY_CHALLENGE_SECRET` now runs one delete an hour on
a table that is empty; not measured, because nothing is there to delete. The collector still needs
the file store handed to it as well as to `createApp`, and a host that gives one and not the other
gets no collection, with nothing saying so. And a host that wants one worker without the others —
the outbox on one replica only, as `startOutboxWorker`'s own comment advises until its claim takes
a lock — cannot say so: `startBackgroundWork` starts all of them, on every replica that calls it.

**What it does not do.** It does not make `createApp` start the workers: a host calls one more
function, and one that does not is not told. Nothing runs `main.ts` as far as its workers, so that
it calls this function is held by review.

## Alternatives considered

**Export each worker, and document the list.** What the round of review asked for if one function
was wrong. It leaves the list in two places, `main.ts` and every host's composition, and a worker
added to the first reaches none of the second — the failure this record is for.

**Start them in `createApp`, on its `onReady` hook, and stop them on `onClose`.** Nothing to call and
nothing to forget. But every test that makes an app — most of the server's — would start three
timers against its storage, and a host running several apps on one database, or one in a job that
only serves requests, could not choose not to. Possible later, behind an option; not without one.

**Keep the sweeper conditional, with a `challenges` flag.** Saves an hourly empty delete, and adds a
setting a host can get wrong in the direction that grows a table.
