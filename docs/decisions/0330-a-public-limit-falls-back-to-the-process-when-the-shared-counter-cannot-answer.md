# 0330 — A public limit falls back to the process when the shared counter cannot answer

- **Status:** accepted; 0170's *admitted, uncounted* for the public plane, and 0172's the same for a file's bytes, superseded in part
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/rate-limit-store.test.ts` (*a public write over its budget is refused while the counter cannot answer*, *a file's bytes over their budget are refused while the counter cannot answer*, *a respondent is admitted, counted in this process*, *a login is refused*, *the model is refused*, *the operator is told once*, *a thousand ended windows do not keep a later count from landing*, *a live fallback window is still counted after a thousand others are held*); `packages/server/src/shared-rate-limits.integration.test.ts` (*counts a respondent in this process*, *each replica spends its own fallback budget*). The two over-budget cases failed on the code through 0.21.0 with `404` where they expect `429`.

## Context

Every public-plane limit was written `limited(..., 'admit')`, which set `skipOnError`. When the PostgreSQL counter did not answer within a second, the plugin let the request through uncounted. Login and the model route refused with `503` in the same situation. [0170](0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md) chose that so a counter error would not make every form unreachable: every public route needs the database for its own work, and refusing first adds nothing when the database is down.

The load the public limits exist for is many parallel writes, which is exactly what slows the database past the bound. While the counter failed, submissions, drafts, challenges, file offers and a file's bytes were unlimited. A security review of `main` named that H2.

Failing closed on the public plane would keep the limit and take every form down for as long as the counter did not answer, including when only the counter's table was locked and storage still answered.

## Decision

**When the shared counter cannot answer, a public limit is counted in this process and the same budget applied.** Forms stay reachable. The limit does not go away. Login and the model route still refuse with `503`. `GET /f/:path` stays unlimited, as it was.

`limited(budget, 'fallback' | 'refuse')` is the declaration. `skipOnError` is false for both: skipping would drop the limit. `createApp` wraps the store it is given so that a failed count on a fallback route increments a fixed window in the process — the plugin's own window, from the key's first request, on this process's clock — and the plugin then applies `max`. A refuse route still sees the store's error.

The operator is still told once, as `ratelimit.unanswered`, when the shared counter stops answering, and once as `ratelimit.answering` when it starts again. That line is the signal that the fallback is in use.

An embedding that calls `createApp` without a store already counts in the process. There is nothing to fall back from, and nothing is wrapped.

## Consequences

**The fallback is per app instance.** `createApp` keeps one map for the store it wraps. The image runs one app in a process, so that is one budget a process; two replicas allow twice the budget until the shared counter answers. An embedding that starts several apps in one process has one budget each. Sticky sessions at the proxy would narrow the replica cost and are not assumed. A flood that can reach N replicas gets N times the public budget for as long as the counter is down, which is coarser than the shared count and still a bound.

**The fallback window starts empty, and it is this process's clock**, not the database's. A client that spent the shared budget just before the counter failed can spend the same budget again in that app, because the local window does not inherit the shared count. Replicas that cannot share a count also do not share a window's end.

**When the shared counter answers again, the fallback is not consulted.** Counts taken in the process were not written to `rate_limit_counters`. A client refused by the fallback may be admitted until they spend the shared budget, unless a count abandoned at the bound landed late. The shared window is the one that matters again.

**The map of fallback windows lives for the app.** A new key, once a thousand are held and the earliest window may have ended, drops those whose window has ended. A scan of every live window on every new key is not done: that work grows with a flood of distinct clients, and a live window is still counted without it. A flood from many addresses still grows the map by one entry per route and client until those windows end.

**Each limited request still waits up to the bound** before the fallback counts it. Login and the model still refuse after that wait. Nobody can sign in while the counter cannot answer (D19).

**`GET /f/:path` is still unlimited.** The fallback is for routes that already had a limit.

## Alternatives considered

**Keep admitting uncounted.** Forms stay reachable, and the limit is gone for the load it exists for. Rejected: that is the finding.

**Refuse the public plane with `503` while the counter cannot answer.** The limit holds, and a lock on the counter's table takes every form down while storage still answers. Rejected unless a local fallback could not work; it can.

**Fail open for a short time, then fail closed.** Extra state and a second failure mode, for a bound the local counter already gives.

**Write the fallback into PostgreSQL anyway.** The shared counter is what failed.

**Divide each limit by the number of replicas.** The server does not know the number.

**Count login and the model in the process too.** Guessing and spending are what those limits are for, and login needs the database anyway. They stay refused.
