# 0285 — CI, the release and the image run Node 26, and the lowest a host may run stays

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0259](0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md),
  which left `verify`, the install, Angular and browser jobs and the release on 22. Its image, and
  the `node` job on each Node of the list, stand.
- **Verified by:** `apps/docs/src/compatibility.test.ts`, "and every job of every workflow runs the
  image's major, but the one that runs each of the list": `.node-version` names the major of the
  image in the Dockerfile, and every `setup-node` of every workflow reads that file but the `node`
  job's, which takes its matrix. Watched failing on 2026-12-22 with the file on 24, and with the
  release left on 22. That each job then passes is the jobs' own run, on every pull request; the
  release's is not (below).

## Context

CI built, tested and released formancy on Node 22, and the server's image ran 26. 0259 moved the
image and put the server's suites on 26 beside it, and called moving the rest a change of its own,
to be made before 22 ends on 2027-04-30.

Two things made it due. Tools stop running on the older 22s: Astro 7.5.2 asks for 22.23.4 or newer
and Angular 22's build for 22.22.3. And the browser gate, the packaging checks and the two install
tests ran on a Node nothing formancy ships has.

By Node's release schedule 24 is in maintenance and ends on 2028-04-30, and 26 is the active LTS and
ends on 2029-04-30. The `node` job had built the whole repository on 26 since 0259, green. Of the 763
packages in the lockfile that declare a Node, one refuses 26.15.1, sharp's binary for 32-bit Windows,
which nothing here installs; read on 2026-12-22.

## Decision

- **`.node-version` holds 26, and every job of every workflow reads it**, but for the `node` job,
  which runs what `compatibility.json` lists. Eight steps named their Node each for itself.
- **pnpm is installed by npm, at the version the root `package.json` pins**, read from there by each
  job, with no install script. Node 25 and later ship no corepack, and 22.19's cannot start pnpm 12,
  so one line serves every Node here.
- **The image runs Node 26.15.1 on Alpine 3.25**, at the digest of the tag's index,
  `node:26.15.1-alpine3.25@sha256:5f34ae84…`, read from the registry on 2026-12-22. It is not a
  security release.
- **The range formancy declares stays `>=22.19.0`**, tested on 22.19.0, 24 and 26.

## Consequences

**The documentation, the site and both builders are built and tested on 26 alone.** Nothing here says
any longer that they build on 22 or 24. A contributor on 24 can, by what the tools declare, and is
told to use 26.

**The first release on 26 is the first time all of its job runs there.** No pull request runs
`release.yml`. Of what only it does, these were run by hand in the image's Node on 2026-12-22: npm
11.21.3 installing pnpm, and pnpm a package, with the `.npmrc` `setup-node` writes and no token set;
and the bill of materials made and checked from the seventeen packed packages. The token's check and
the publish, with npm and pnpm on 26, were not.

**npm checks what corepack checked by its own keys.** corepack compared pnpm's signature with keys it
carries, and failed when npm changed them, as 22.12's did. npm compares the archive with the integrity
the registry states. A registry that lied about both would be believed.

**What CI runs moves by itself within 26**, as it did within 22: `setup-node` takes a recent 26, and the
image an exact one, which Dependabot offers the next of
([0284](0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md)). A new
major is `.node-version`, the Dockerfile and `compatibility.json`, and the tests fail until all three
have it.

## Alternatives considered

**Node 24 for CI.** It ships corepack, so nothing about pnpm would have changed, and it is what the
maintainer's machine ran. Rejected: in maintenance already, a year shorter, and still not what the
image runs.

**Raise the declared range to 26 with it.** Rejected, as in 0259: a host on 22 or 24 would lose an
engine and a server that run there, and both lines are maintained. The range moves when 22 ends, or
when a package the server installs asks for more
([0256](0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)).

**corepack installed from npm in each job**, as the `node` job did. Rejected: a second tool from the
registry, at whatever release it serves that day, to install the first; in the release job as well,
which holds the token that publishes.
