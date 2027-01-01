# 0330 — An address that names another isolation or timeout is refused on postgres.js 4.4

- **Status:** accepted; 0267's check reading only the driver's merge superseded in part
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/isolation.test.ts` (a pool whose address replaces the level, named as the pool names it and in capitals); `packages/server/src/open-database.test.ts` (the start refused before it connects when the address gives the level or the counter's timeout another value, including `1s` for `1000`); `packages/server/src/rate-limit-store.test.ts` (the counter refused as it is made). On postgres.js 4.4.0 those six cases failed before the address was read: the same-key query no longer appeared in `sql.options.connection`, the storage took the pool, and a start on a missing database reached `ECONNREFUSED`. The capitals case still failed the merge, because 4.4.0 treats a different spelling as another key.

## Context

[0267](0267-the-servers-connections-start-at-read-committed.md) refused an address giving `default_transaction_isolation` or `statement_timeout` another value by reading `sql.options.connection`. That worked because postgres.js laid the query over the caller's `connection` options, and the merge kept no query string. postgres.js 4.4.0 lets a `connection` option override the same setting in the URL query. A start that still read only the merge would accept `?default_transaction_isolation=serializable` and `?statement_timeout=0`. The published range is `^4.3.0`, which still admits 4.3.0, where the query does replace the option.

## Decision

The start reads the address query the way postgres.js parses it, and still refuses one that names another value for either parameter, in any case. The driver's merge is still read, so 4.3.0's overlay and a name in other capitals stay refused. The storage, given the address, refuses a pool whose query names another level even where 4.4.0 would keep the caller's option.

## Consequences

An operator whose `DATABASE_URL` names either parameter still cannot start, on 4.3.0 or 4.4.0. The check now parses the query as well as the merge: two readings of one address, kept in step with postgres.js's own `parseUrl` tail. A host that hands `createPostgresStorage` a pool and no address is judged on the merge alone: on 4.4.0 a same-key query is not in that merge, and 4.4.0 would send the option; on 4.3.0 the merge still shows the query.

The cost is that second reading. Following only the merge, as 0267 did, would make the refusal depend on which patch of `^4.3.0` was installed.

## Alternatives considered

**Follow the merge, and accept a same-key query on 4.4.0.** Rejected: the range still admits 4.3.0, which would apply that query, and an address that names another value is the deployment mistake 0267 refused.

**Pin the manifest to 4.3.0.** Rejected: the published range is `^4.3.0`, and a host installing from npm would still resolve 4.4.0.

**Drop the refusal, because 4.4.0 would keep the option.** Rejected: the same address on 4.3.0 would still replace it, and the capitals spelling still replaces it on 4.4.0.
