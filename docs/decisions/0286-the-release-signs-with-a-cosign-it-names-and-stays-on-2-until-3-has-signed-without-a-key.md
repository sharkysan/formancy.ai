# 0286 — The release signs with a Cosign it names, and stays on 2 until 3 has signed without a key

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/workflow-actions.test.ts`, "is a Cosign named by its version, and not
  whichever the installer takes by default": every step that installs Cosign names a version of its
  second major. Watched failing on 2026-12-22 with the version left out, and with v3.1.7. That the
  release's own steps pass is seen only at a release.

## Context

Five actions of `release.yml` were a major behind: the four of Docker's and GitHub's release, whose new
majors run on Node 24 where the old ones declare Node 20, which GitHub's runners no longer have, and
sigstore's `cosign-installer`, which is a shell script before and after. The last is not like the others. Its v3.9.1 installed Cosign 2.5.2 unless
told otherwise, and its v4.1.4 installs 3.1.5. Dependabot offered it as one more green pull request, and
green says nothing here: no pull request runs the release.

Cosign signs the bill of materials, the image, and the bill of materials attached to the image, and it
does so after the packages are on npm, which cannot be undone. A failure there is a release with
packages and no signed image.

On 2026-12-22, with a key and a registry on this machine, Cosign 2.6.6 and 3.1.7 each signed an image,
attested a bill of materials and signed a file by the commands the release uses, and each verified what
the other had signed. They store it differently: 2 writes `.sig` and `.att` tags beside the image, and 3
a bundle the registry lists as a referrer. **What the release does was not tried**: it signs without a
key, by the workflow's identity, and only a workflow has one.

## Decision

The five actions move to their newest major, each by its commit. **Cosign is named, at 2.6.6**, the
newest of the major every release so far was signed with. It moves to 3 when a workflow has signed
without a key by it, somewhere that is not a release.

## Consequences

- **The next release is the first run of all five**, and they run after the packages are published. What
  could be read beforehand was, on 2026-12-22: each still takes every input and gives the one output
  `release.yml` uses, by its `action.yml` at the commit pinned, and each commit is the one its tag names.
  If one fails, the packages are out and the way on is the next patch release: running the job again
  runs the same commits, and signing by hand would sign as a person, where `RELEASING.md` tells a reader
  to accept this repository's workflow alone.
- **What a reader runs to verify does not change**, and `RELEASING.md`'s commands stay as they are.
- **Dependabot does not see this version.** It moves the installer and not what the installer is told to
  fetch, so a Cosign 2.6.7 is somebody's to notice. The installer's own page discourages naming one, for
  that reason.
- **Cosign 2 ends some day**, and this then has to be done, with less choice of when.

## Alternatives considered

**Take Cosign 3 now.** Its signatures verify with both majors, by the trial above. Rejected: the one part
not tried is the one the release uses, at the point where a failure costs the most.

**Leave the installer at v3.9.1.** Rejected: it keeps Cosign 2.5.2, a minor and seventeen months behind
2.6.6.

**Sign before publishing.** It would make a failure cheap for the bill of materials, which exists by
then. The image could be built and signed first as well. Left for its own change: the order of the
release is what 0187 and 0209 argue about, and nothing here needs it.
