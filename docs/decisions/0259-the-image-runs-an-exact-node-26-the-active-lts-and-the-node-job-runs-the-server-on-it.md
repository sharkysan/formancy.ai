# 0259 — The image runs an exact Node 26, the active LTS, and the node job runs the server on it

- **Status:** accepted; *`verify`, the install, Angular and browser jobs and the release stay on 22* superseded by [0285](0285-ci-the-release-and-the-image-run-node-26-and-the-lowest-a-host-may-run-stays.md), which runs them on 26 too; extended by [0284](0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md), under which a pull request offers the image's next Node 26 on the same Alpine
- **Date:** 2026-12-14
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/compatibility.test.ts`, "and the image runs one exact Node at
  its digest, which the range admits and the node job runs the major of" -- both stages of
  `packages/server/Dockerfile` build on one image, an exact Node on an exact Alpine at its
  `sha256` digest, inside the root `engines`, of a major `compatibility.json` lists for Node,
  which the `node` job runs as its matrix, as "are what the workflow runs, each list as a job
  matrix" holds. Watched failing with the image on 26.15.0 while the list held 22.19.0 and 24
  alone, and with the runtime stage left on 22.24.0. "and the image installs the pnpm the root
  package.json pins" -- watched failing on `main` as it was, which started pnpm with corepack,
  and with the image installing pnpm 12.4.1. The `node` job's run on 26, the server's
  integration tests against PostgreSQL and Garage included, and the `container` job, which
  builds the image and starts it.

## Context

[0257](0257-the-image-runs-an-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md)
pinned the image to Node 22.24.0 at its digest and held it to the major `verify` runs, 22. By
Node's release schedule, 22 ends on 2027-04-30; 24 has been in maintenance since 2026-10-20 and
ends on 2028-04-30; 26 became the active LTS on 2026-10-28 and is supported until 2029-04-30.
Formancy Report's server image already runs 26 (formancy.ai-report 0046). The `node` job's
comment said it ran the newest LTS, 24, which stopped being the newest in October.

Node 25 and later ship no corepack: the Windows archive of 26.15.0 holds npm and nothing else
beside Node, checked on 2026-12-14. The image started pnpm with the corepack 22.24.0 bundles. A
corepack installed from npm, 0.37.0, starts pnpm 12.4.2 on 26.15.0, measured the same day, so
the `node` job's existing `npm install --global corepack@latest` serves its run on 26 too.

On 2026-12-14, on Windows, on Node 26.15.0, every suite the `node` job runs passed, the
integration tests aside, since Docker did not run there: spec 1227 tests, expressions 385, core
1141, server-core 289, server 347, mcp 54, cli 17. Every package the engine and the server
install declares it runs on 26, by
[0256](0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)'s
test, which reads up to the newest major the `node` job runs.

## Decision

**The image runs Node 26.15.0 on Alpine 3.25, at the digest of the tag's multi-platform index**,
`node:26.15.0-alpine3.25@sha256:86e5f875…`, read from the registry's `Docker-Content-Digest` on
2026-12-14, where `26-alpine` pointed too, in both stages, and installs pnpm with npm, with no
install script, at the version the root `package.json` pins. **The `node` job runs 26 as well**:
`compatibility.json` lists 22.19.0, 24 and 26, and the test holds the image's major to that list
rather than to `verify`'s. `verify`, the install, Angular and browser jobs and the release stay
on 22. The range formancy declares stays `>=22.19.0`.

## Consequences

- **A host's server runs on a Node two majors later.** What changed in Node between 22 and 26
  is not listed here. The server's suites pass on 26 in the `node` job, the integration tests
  included, and the `container` job starts the image; what a deployment reaches that no suite
  does, the TLS of a webhook's endpoint among it, meets 26's defaults untested here.
- **An image built on formancy's finds no corepack in it.** Node 25 and later ship none, so a
  Dockerfile `FROM` formancy's image that ran `corepack` installs it first.
- **pnpm's version is written twice**, in the root `package.json` and the Dockerfile; the test
  holds them equal, so the image cannot build with a pnpm the lockfile was not written by.
- **CI's toolchain stays on 22**, which ends on 2027-04-30. `verify`, the install and Angular
  runs, the browser job and the release build on it; moving them, Astro, Angular's build and
  ESLint with them, and each without a bundled corepack, is a change of its own before then.
- **One more `node` run on every pull request**, in parallel, under the job's own limit.
- **Nothing moves the pin**, as 0257 said: a Node security release leaves the image behind
  until a change here takes it. The `node` job asks for `26`, which setup-node resolves to a
  recent release, so once Node moves on CI runs one the image has not taken.
- **The image's size was not measured again**: Docker did not run on the machine this change
  was made on.

## Alternatives considered

- **Stay on 22.24.0 until 22 ends.** A line in maintenance, and a forced move within five
  months.
- **Node 24.** In maintenance since 2026-10-20 and ending on 2028-04-30: a smaller jump, and a
  move to 26 again before then.
- **Move `verify` to 26 with the image, as 0257 tied them.** The whole toolchain would move with
  the server, each job installing corepack from the network; the `node` job already runs the
  server's suites on each Node it names, so the tie to `verify` bought nothing it does not.
- **Raise the declared range to 26.** Every host on 22 or 24 would lose an engine and a server
  that run there; the range is what the packages need (0256), not what the image runs.
