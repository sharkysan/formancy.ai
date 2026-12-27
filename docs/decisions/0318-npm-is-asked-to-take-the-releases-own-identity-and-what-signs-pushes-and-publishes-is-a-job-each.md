# 0318 — npm is asked to take the release's own identity, and what signs, pushes and publishes is a job each

- **Status:** accepted; splits the `release` job of [0309](0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md) in four
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/docs/src/workflow-actions.test.ts`: what each job of the release may do; that the two whose identity npm takes run GitHub's own actions,
    scripts of this repository and the pnpm it names; the order of the four; that each compares what it takes before it does anything else, with the
    digests of the very directory it came from; and that npm's no is a warning exactly as long as a job reads the token.
  - `apps/docs/src/npm-trust.test.ts`: what is asked of GitHub and of npm, that every package refused is named and no credential is, and that the
    command in `RELEASING.md` names every published package, the workflow and the environment.
  - The workflow's cases were watched failing on the workflow as it was. **What no test holds is that npm agrees.** Only a tag's run can ask, and no release had run these jobs by
    27 December 2026.

## Context

Every release so far was published with `NPM_TOKEN`, a token that skips two-factor authentication. npm targets 28 February 2027 to end direct
publishing with such tokens
([GitHub's changelog, 14 December 2026](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).
In their place npm takes the identity GitHub gives a job. Every package was set to trust this workflow for that on 1 November 2026
([0230](0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)), and 0.13.0, four days later, was refused for every
one and went out with the token. The cause was not found then.

Two things are known since. npm drops a trust whose first publish has not succeeded within two days, which is the likely cause and not a proved one.
And formancy.ai-health published 0.3.0 this way on 26 December 2026, on its first attempt, with its trust set the same day
([its 0035](https://github.com/sharkysan/formancy.ai-health/blob/main/docs/decisions/0035-a-release-publishes-to-npm-by-its-own-identity-and-stores-no-token.md)).

So setting the trust again, on the day of a tag, is all it takes, and two things about that were wrong here. pnpm says nothing when npm refuses, and
goes on with the token. And GitHub gives an identity to a job: every step of `release` could have asked for the one npm takes, the actions that install
Cosign, build the image and make the GitHub release among them.

## Decision

- **npm is asked beside the gates, for every package.** `npm-identity` runs `scripts/trust.mjs`, which makes the exchange `pnpm publish` will make and
  drops what it gets. Where npm refuses, it says for which package and in what words, as a warning.
- **The token stays until one release has gone without it.** `token` still stops a release whose token does not work. Once npm names `GitHub Actions`
  as the publisher of every package of a release, the token, that job and `--token-stands-in` go together, and a no of npm's stops the release.
- **Four jobs take the place of `release`, one after the other.**

| Job | May | Runs of somebody else's |
|---|---|---|
| `sign` | ask for an identity, in no environment | Cosign and the action that installs it |
| `image` | the same, write to the registry of images and attest | those, and Docker's actions |
| `publish` | ask for an identity, in the `npm` environment, and read the token | the pnpm `packageManager` names |
| `github-release` | write to the repository, with no identity | the action that makes the release |

npm trusts this workflow in the `npm` environment alone, so it refuses the identity the first two can ask for. The signature crosses from `sign` to
`github-release` as the tarballs and the SBOM do, with its digest an output of the job that made it.

## Consequences

**What it buys.** The next release says whether it still needs the token, before anything is signed. No action of somebody else's runs in a job whose
identity npm takes. npm, which nothing takes back, comes after the signature and the image, where a Sigstore that did not answer used to leave the
packages out and the rest not. And a step that fails is run again by itself: a GitHub release that failed meant pushing and signing the image again.

**What it costs.**
- **A path no rehearsal runs has changed.** The next release is the first to run these four jobs. It was 0.19.0, on 2026-12-27, and each went through at once.
- **An image can be out before its packages**, where npm fails after it. The job is run again; until then the version is in the registry of images alone.
- **The trust is set by hand on the day of the tag**, for each package, with a second factor each time, and nothing here can read whether it was.
- **A yes from npm is not the whole answer.** A trust that allows staging alone passes `npm-identity` and is refused at the publish, with the packages
  before it out. The command in `RELEASING.md` allows publishing.

## Alternatives considered

**Set the trust again, and change nothing here.** The image's and the GitHub release's actions could then have published, and nobody would have known
whether a release still used the token.

**No token from the next release on**, as formancy.ai-health did. It had two releases behind it and four packages. Here a refusal would stop a release
for a reason only npm knows.

**npm in pnpm's place for the publish**, since the exchange is seen working with npm and with pnpm not yet. pnpm asks the same address, read in 12.30.1,
and every release here went out with it. Changing it as well would leave two causes for one failure.

**Two jobs, npm and all the rest.** The action that makes the GitHub release would keep an identity to sign with, and what builds the image the right to
write to the repository.
