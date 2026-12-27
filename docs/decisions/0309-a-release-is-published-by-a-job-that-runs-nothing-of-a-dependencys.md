# 0309 — A release is published by a job that runs nothing of a dependency's

- **Status:** accepted; its `release` job is four since [0318](0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/workflow-actions.test.ts`: no job whose token can write runs a command that installs, builds, tests or fetches
  anything but the pnpm this repository names, the publishing job compares what it was handed with the digests of the jobs that made it before it
  publishes, and every action in `release.yml` is pinned to a commit. The first and the last failed on the workflow as it was.
  `apps/docs/src/release-hand-over.test.ts` holds the two scripts. The workflow itself runs on a pull request that changes it, up to the job that
  publishes.

## Context

One job made the release: it installed the dependencies, built, tested, packed, listed what is in the packages, published, signed and pushed the
image. All of it had the rights of its last steps: a token for npm, an identity to sign with, and write access to the repository and the
registry. Building and testing run several hundred packages, and the tool that lists what is in ours comes with a tree that no lockfile of ours
names.

## Decision

- **Five jobs.** `token` asks npm whether the token is good. `gates` builds, and runs the type check, the lint rules, the
  format, the tests and `check:pkg`. What CI runs besides, the installs, the browsers and the container, a release does not wait for. `pack` builds from the lockfile and packs. `sbom` installs those
  tarballs as a consumer does and lists what is in them. `release` publishes, signs, and builds and pushes the image. All but `release` have a token
  that can read the repository.
- **`release` runs the actions it names, `node` over scripts of this repository, `npm`, `cosign`, and the pnpm `packageManager` names.** It
  installs nothing else.
- **What it publishes is compared first.** The tarballs and the SBOM come as artifacts of the run. Their SHA-256 come as outputs of the jobs that
  made them, which no other job can write, where an artifact can be replaced by any job of the run. And it checks the SBOM itself, against the
  manifests.
- **The packages are published as the tarballs that were listed and tested for their licence**, and not packed again from the folders:
  `scripts/publish-tarballs.mjs`, each after the ones it needs, and none that npm has at this version.
- **Every action in the workflow is pinned to a commit**, GitHub's own as well. Elsewhere those may be named by their major.
- **A pull request that changes the workflow, or a script it runs, rehearses it**: `gates`, `pack` and `sbom`, and in place of `release` the checks
  before the publish, a dry run of it and the text of the release.

`release.yml`, the environment `npm` and the name of the job stay, because npm trusts the first two
([0230](0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)).

## Consequences

The build runs twice, in `gates` and in `pack`, side by side. What is published has not been near a test.

The image is still built in the publishing job, from the Dockerfile, which installs the dependencies inside the build. That runs in BuildKit's
container, which is not handed the job's identity or its tokens.

The rehearsal does not show that npm takes the packages, that cosign signs or that the image is pushed: all of it needs rights no pull request has.

A version of cdxgen that lists something wrong can still do so. `scripts/sbom.mjs` holds the list against the manifests and finds a package that is missing or of another version, and a direct
dependency that is missing. Of a dependency from outside it asks whether it is there at
a version the list names, and not whether that is one the manifest takes. It does not find one too many, or a wrong one further down.

## Alternatives considered

**A lockfile for cdxgen.** It names some hundreds of packages that nobody here chose, and each of their advisories would be one of this
repository's. In a job that can do nothing it can wait.

**Stay with one job and take the rights only at the end.** GitHub gives a job its rights, not a step.
