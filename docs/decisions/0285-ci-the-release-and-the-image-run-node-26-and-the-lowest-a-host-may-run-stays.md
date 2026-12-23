# 0285 — CI, the release and the image run Node 26, and the lowest a host may run stays

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0259](0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md),
  which left `verify`, the install, Angular and browser jobs and the release on 22. Its image, and
  the `node` job on each Node of the list, stand.
- **Verified by:** `apps/docs/src/compatibility.test.ts`, "and every job that runs Node or pnpm runs
  the image's major and the pnpm pinned, but the one that runs each of the list":
  `.github/node-version` names the major of the image in the Dockerfile; every job with a command of
  Node's, npm's or pnpm's sets Node up from that file, but `node`, which takes its matrix, and
  `matrix`, which reads one JSON file on the runner's own; and every job with a command of pnpm's
  installs it by the one line. Watched failing on 2026-12-22 with the file on 24, and with the release
  on 22, without its `setup-node`, without its install of pnpm, and with `pnpm@latest`. That each job
  then passes is the jobs' own run, on every pull request; the release's is not (below).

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

- **`.github/node-version` holds 26, and every job that runs Node reads it**, but for the `node` job,
  which runs what `compatibility.json` lists, and `matrix`, which reads that list. Seven steps named
  their Node each for itself. Under `.github` and not at the root, because a hosting service reads a
  `.node-version` there: formancy.ai is built by one after each merge, no pull request shows it, and by
  its documentation it starts pnpm through corepack, which 26 has not.
- **pnpm is installed by npm, at the version the root `package.json` pins**, read from there by each
  job. Node 25 and later ship no corepack, and 22.19's cannot start pnpm 12, so one line serves every
  Node here. Its install script is let run, by name: it puts pnpm's program where npm put a script
  without a first line saying what runs it, and Turborepo cannot start that.
- **`@formancy/code-style` is tested on each Node of the list** beside the engine and the server.
- **The image's next Node 26 is offered the day after it is published**, by Dependabot, where
  [0284](0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md) had it
  wait a week and a Monday. Dependabot's security updates do not reach an image, and Node 26.15.1 is
  why that matters: it went out on 2026-12-17 as an ordinary release, was called critical afterwards
  (CVE-2026-143945), and `0.16.0` was released five days later without it. This record's first version
  called it "not a security release", from Node's release index, which still says so.
- **The range formancy declares stays `>=22.19.0`**, tested on 22.19.0, 24 and 26.

> **Corrected on 2026-12-23.** The file held `26`, and *a recent 26* below was 26.15.0: `setup-node` takes
> the release the runner has cached where that satisfies what it is asked for, and looks for no newer one.
> So CI built and tested, and the next release would have run, on the Node the image had been moved off the
> same day this was decided. The file now holds `^26.15.1`, and `compatibility.json` asks for the same in
> place of `26`: the least release taken, any later 26, and never 27. `compatibility.test.ts`, "and CI asks
> for no Node a release with CVE-2026-143945 would satisfy, and names the least it takes", refuses a file
> that names a major alone, and a range of either that lets a flawed release through; watched failing on
> `26` in each and on `^26.15.0`. *Verified by* above says the file names the image's major; it names a range
> the image's release has to satisfy.
>
> **The least release does not move by itself.** The next 26 that has to be taken is raised by hand in both
> places, with the image's. `check-latest`, by which `setup-node` asks for the newest at every run, would
> have moved by itself and was not taken: the file would still say `26`, which a test cannot tell from what
> went wrong, and a step that lost the option would be back on the runner's release with nothing failing.
> Neither keeps a Node that is new that day out of the job that publishes: where the runner has no release
> the range takes, as on this day, `setup-node` fetches the newest in its list.

## Consequences

**What only `verify` tested is tested on 26 alone.** The renderers, both builders, `tiptap`, the
conformance suite, the themes, the apps and the install of the packed packages ran on 22 until now.
The packages among them run in a browser or in a host's build, and TypeScript holds them to ES2023, so
what 26 has and 22 has not is a compile error there. `code-style` was the exception, a module nothing
compiles, and is why it joins the `node` job. A contributor on 24 can build the rest, by what the tools
declare, and is told to use 26.

**formancy.ai itself is built on another Node**, whichever its host takes by default. That was so
before and is not changed here.

**The first release on 26 is the first time all of its job runs there.** No pull request runs
`release.yml`. Of what only it does, these were run by hand in the image's Node on 2026-12-22: npm
11.21.3 installing pnpm, and pnpm a package, with the `.npmrc` `setup-node` writes and no token set;
and the bill of materials made and checked from the seventeen packed packages. The token's check and
the publish, with npm and pnpm on 26, were not.

**npm checks what corepack checked by its own keys.** corepack compared pnpm's signature with keys it
carries, and failed when npm changed them, as 22.12's did. npm compares the archive with the integrity
the registry states. A registry that lied about both would be believed.

**What CI runs moves by itself within 26**, as it did within 22: `setup-node` takes a recent 26, and the
image an exact one, which Dependabot offers the next of. A new major is `.github/node-version`, the
Dockerfile and `compatibility.json`, and the tests fail until all three have it.

## Alternatives considered

**No install script for pnpm**, as the server's image installs it. This change's first version, and
every job that starts Turborepo failed on it, with *Exec format error*. The image can, because it
starts nothing but pnpm.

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
