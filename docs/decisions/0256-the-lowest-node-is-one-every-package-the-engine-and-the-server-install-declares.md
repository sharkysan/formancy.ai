# 0256 — The lowest Node is one every package the engine and the server install declares

- **Status:** accepted; the image at the floor superseded by 0257
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/compatibility.test.ts`, "and Node's are ones every package the
  engine and the server install declares it runs on" -- every package from the registry that the
  packages CI's `node` job runs install, read from `pnpm-lock.yaml` as pnpm resolved it through
  their `dependencies` and `optionalDependencies` and the workspace packages they link, never a
  `devDependency`, declares an `engines.node` that `semver` finds admitting the lowest Node of
  `compatibility.json` and the first release of each major after it, up to the newest; the
  packages read from the job's own `--filter`s, and an entry the lockfile does not hold, or a
  resolution the reader does not know, thrown. Watched failing on `main` as it was, with
  `undici@8.10.2, >=22.19.0, refuses Node 22.12.0` and nothing else; and with devDependencies
  followed, on the alias `string-width-cjs`, thrown rather than read. The `node` job, which now
  runs the engine and the server's suites, the integration tests included, on 22.19.0 with undici
  8.14.1 loaded; and 0134's cases, which hold the root `engines`, `compatibility.json` and the
  compatibility page to one another.

## Context

Dependabot listed five advisories against undici on 2026-12-13, four of them high: cache
poisoning across a redirect, TLS options an `Agent` drops, and two denials of service, with a
WebSocket one of medium severity. They are the server's own, not a development tool's: it delivers
webhooks through an undici `Agent` whose lookup returns only the address it checked
([0048](0048-webhook-delivery.md)), and times the object store through another
([0155](0155-the-object-store-is-timed-on-its-silence.md)). Each was not weighed against that use;
the fix, undici 8.12.2, is taken instead.

**Every release of undici 8 declares Node `>=22.19.0`**, 8.10.2, the lockfile's, as well.
formancy declared `>=22.12.0` and ran its `node` job on 22.12.0, where 8.10.2 happens to load.
8.12.2 does not: its `lib/interceptor/decompress.js` binds `zlib.createZstdDecompress` as it
loads, which Node 22.12 does not have. Measured on Windows on 2026-12-13, importing each release
and building the `Agent` `deliver.ts` builds: 8.10.2 and 8.11.2 load on 22.12.0, 22.14.0, 22.15.0
and 22.19.0; 8.12.2 and 8.14.1 throw `TypeError: Cannot read properties of undefined (reading
'bind')` on 22.12.0 and 22.14.0, and load on 22.15.0 and 22.19.0.

**The published 0.14.0 already meets it.** `@formancy/server` 0.14.0 asks for `undici ^8.10.2`,
so a host installing it from npm today resolves 8.14.1, and its `dist/main.mjs` stops with that
`TypeError` on Node 22.12.0 and 22.14.0, before it reads its configuration; on 22.15.0 it starts
and asks for `DATABASE_URL`. Measured the same day, in an npm project holding that release
alone. The image is built from the lockfile, at 8.10.2, and runs. Nothing here could see it:
the run at the floor proves the releases the lockfile holds, and what a dependency declares was
read by nobody.

Read from the lockfile, undici is the only package the engine, the server, the MCP server and
the command install that refuses 22.12; the next floor down is openai's `>=22.0.0`. The
workspace's development tools ask for more -- Angular 22 for `^22.22.3 || ^24.15.0 || >=26.0.0`,
jsdom for `^22.22.2` on 22, testcontainers for `>= 22.22` -- and are not what a host runs: the
floor here is a promise to a host ([0134](0134-the-versions-it-says-are-the-versions-it-runs.md)).

## Decision

**formancy runs on Node `>=22.19.0`**, undici's floor and the highest any package the engine and
the server install declares, and the server asks for undici `^8.14.1`, the release the lockfile
holds, which fixes the five. A test holds the lowest Node of `compatibility.json` to what every
such package declares, read from the lockfile, so a dependency raising its floor fails a pull
request rather than a host. The image moves with the floor, to `node:22.19-alpine`, as it was
22.12's.

## Consequences

- **A host on Node 22.12 to 22.18 upgrades Node before it takes the next release**, a breaking
  change the CHANGELOG names. A host on 0.14.0 installed from npm on 22.12 to 22.14 has a server
  that does not start, and the remedy there is the same: 22.19.0, released on 2025-08-28, or
  later. The CHANGELOG and the SOUP declaration name it as an anomaly of 0.14.0, which stays as
  published.
- **A dependency that raises its declared floor fails `pnpm test`**, naming the release, its
  range and the Node it refuses. The floor then moves in a commit of its own, with a CHANGELOG
  line, or the dependency is held back. A development tool raising its floor does not fail it.
- **What is held is what a package declares.** A package that needs more than its `engines`
  says passes here and fails only where it runs; the `node` job at the floor catches that for
  the releases the lockfile holds, and only for those.
- **The packages held are those the `node` job runs, and what they link.** The React and Angular
  packages and theirs are not: they run in a browser, and server-side rendering is not tested
  (0134). Nor is `@formancy/code-style`, which runs on ESLint's Node, as its README says.
- **The published packages still declare no `engines`**, so npm installs them on any Node without
  a word; the range is the root manifest's, the compatibility page's and the SOUP declaration's,
  as before.
- **The image runs Node 22.19.0, as it ran 22.12.0**: the floor, which the `node` job tests. Node
  22 has had security releases since -- 22.22.0 on 2026-01-12 the first, 22.24.0 on 2026-12-07 the
  latest, by nodejs.org's release index -- and the image has none of them. Running a later 22
  than the floor is a change of its own: the container would no longer be the Node the floor's
  run tests, and `verify`, on the newest 22, would be what runs the server where it ships.
- **The image's build stage installs development tools that ask for more** -- testcontainers'
  `>= 22.22` among them -- and builds with pnpm's warnings, as it did on 22.12.
- **Node 22.19's own corepack, 0.34.0, cannot start pnpm 12**: it looks for a `bin/pnpm.cjs`
  that pnpm 12 does not ship, measured on Windows on 2026-12-13. The image and the `node` job
  install a current corepack first, as they did for 22.12's, whose fault was a signature. The
  current one, 0.37.0, declares `^22.22.2` on 22, and started pnpm 12.4.2 on 22.19.0 when tried.
- **`semver` and `yaml` are new development dependencies of the docs app**, for this test.

## Alternatives considered

- **Hold undici at 8.11 and the floor at 22.12.** Five advisories open, four high, in what the
  server sends webhooks and reaches the object store through; and a floor undici refused by
  declaration all along, which 0.14.0's hosts installing afresh meet as a server that does not
  start.
- **A floor of 22.15, where 8.12 measurably loads.** Below what undici declares, so a later 8.x
  may use what 22.19 added and nothing here would know until a host did. A floor written from
  one measurement of one package is the guess the test replaces.
- **The workspace's floor, `^22.22.3 || ^24.15.0 || >=26.0.0`, as Formancy Data took
  (formancy.ai-data 0148).** It is what Angular's build tools ask of a contributor, not what the
  server asks of a host: it would turn away a host on 22.19 to 22.22.2, or on 24.0 to 24.14,
  that runs everything the server installs, and a union has no one lowest version for 0134's
  run to start at.
- **Node's global fetch in place of undici.** Node's fetch is undici too, but the release built
  into the host's Node, so the fixes would arrive when a host upgrades Node rather than with a
  release here; and the lookup that pins a webhook to the address checked needs an `Agent` from
  the same undici as the fetch that uses it, which Node does not export -- handing the global
  fetch one fails at connect time, as `deliver.ts` records.
- **Read `engines` by hand, as Data's guard does.** A reader of the forms the lockfile uses today
  is a second semver to keep right; `semver` is the one npm reads `engines` with.
