# Releasing

Releases are cut by [`.github/workflows/release.yml`](.github/workflows/release.yml)
and nowhere else. A release built on a laptop cannot carry provenance — the
attestation is a statement *by GitHub* about which workflow, at which commit,
produced a tarball, and only the workflow can make it.

## Cutting one

```bash
# 1. Bump every package to the new version (one number across all of them)
node scripts/bump.mjs 0.3.0     # or edit the manifests

# 2. Write the entry in CHANGELOG.md, including what is knowingly missing

# 3. Verify locally — the workflow runs these again, but finding out here is cheaper
pnpm build && pnpm typecheck && pnpm test && pnpm check:pkg
pnpm lint && pnpm format:check
node scripts/verify-licenses.mjs

# 4. Commit, tag, push
git commit -am "Release 0.3.0"
git tag -a v0.3.0 -m "formancy 0.3.0"
git push origin main --follow-tags
```

Pushing the tag is what starts the release. Everything after that is the
workflow's job.

## What the workflow does

What builds and tests has no rights, and what has any runs nothing that came with a dependency
([0309](docs/decisions/0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md)).

1. **`token`** asks npm whether the token is good, and **`npm-identity`** whether npm takes the release's own identity in its place, for every
   package, while the rest is built. A no to the second is a warning on the run's page, and the package goes out with the token
   ([Trusted publishing](#trusted-publishing-which-pnpm-tries-before-the-token)).
2. **`gates`** runs the full gate: build, typecheck, the lint rules and the format
   ([0225](docs/decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)), test, `check:pkg`. A release must
   not be the first time these run against this tree.
3. **`pack`** refuses a tag that disagrees with the manifests: a tag saying `v0.2.0` on a tree saying `0.1.0` would publish the wrong version under
   the right name, which cannot be fixed afterwards. It builds, refuses a tarball without its licence (see below), packs, and says the SHA-256 of
   each tarball.
4. **`sbom`** installs the tarballs as a consumer does and makes a CycloneDX SBOM of it.

Then four jobs, one after the other, each with the rights it needs and no other
([0318](docs/decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
Each first compares what it is handed with the digests of the job that made it.

| Job | What it makes | What can stop it | If it fails, there is already |
|---|---|---|---|
| `sign` | a signature of the SBOM, with cosign, keylessly | an SBOM that leaves out a package the release publishes or a dependency one declares (see below); a version with no entry in the changelog; Sigstore | nothing |
| `image` | the server image, pushed, attested and signed, with the SBOM attached | the registry of images; Sigstore | a signature nobody has seen |
| `publish` | the packages on npm with provenance, each after the ones it needs | npm; any one of the packages | the image |
| `github-release` | the GitHub release with the SBOM and its signature | GitHub | the image and the packages |

**If one fails, run the failed job again** (*Re-run failed jobs*), and nothing before it is made twice. `publish` passes over what npm has already.
A version number on npm is taken for good, so npm comes as late as it can.

0.19.0, on 27 December 2026, was the first release these four made; up to 0.18.0 they were one job, `release`. None of them had to be run again, so that a
second run makes nothing twice has not been seen yet. A test holds their shape (`apps/docs/src/workflow-actions.test.ts`).

**A pull request that changes the workflow, or a script it runs, rehearses it**: `gates`, `pack` and `sbom`, and then the checks before the
publish, a dry run of it and the text of the release. Look at
it before you merge one.

## Provenance

`pnpm publish --provenance`, which `scripts/publish-tarballs.mjs` runs for each tarball, under `id-token: write` makes npm record a
[sigstore](https://www.sigstore.dev/) attestation binding each tarball to the
workflow run, the commit and the repository that built it. npm shows it as a
verified badge, and anyone can check it:

```bash
npm audit signatures
```

**Wait for the registry before checking.** A package the run says it published can be missing from
npm for minutes afterwards: on 2026-10-30, `v0.11.0`'s run published all sixteen at 14:29–14:30
UTC, and `@formancy/builder-core@0.11.0` was listed about five minutes after the others, with
`npm install` of it failing `ETARGET` until then. `npm cache clean` does not help; the registry's
own document for the package is what lags. Ask it directly, and install once every package is
listed:

```bash
curl -s https://registry.npmjs.org/@formancy%2fbuilder-core | grep -c '"0.11.0"'
```

This is the signing story for the packages themselves. There is no private key,
because there is no key at all — the identity is the workflow's OIDC token,
which cannot be leaked or lost.

**Requirements**: the repository is public, every manifest carries a
`repository` field matching it, and publishing happens from GitHub Actions. All
three are in place.

### The token, which is the part that bites

The only secret is `NPM_TOKEN`, and **its type matters more than its
permissions**.

It is a secret of the **`npm` environment**, not of the repository
([0176](docs/decisions/0176-the-npm-token-is-a-secret-of-the-npm-environment.md)).
A repository secret is handed to any workflow, on any branch a collaborator
pushes, that asks for it; an environment's only to a job that names the
environment, and the `npm` environment's deployment policy admits `v*` tags
alone. The jobs that read the token name it, and
`apps/docs/src/npm-token-environment.test.ts` fails when a job reads the token
without naming it. The environment and its policy are repository settings,
written down in [`.github/REPO-METADATA.md`](.github/REPO-METADATA.md) with
the commands that set them; nothing in the tree can read them.

npm accounts set to `auth-and-writes` two-factor authentication demand a
one-time password for every publish. A classic **Publish** token does not
bypass that, so CI fails with:

```
Error: ERR_PNPM_OTP_NON_INTERACTIVE
  × The registry requires additional authentication, but pnpm is not running
  │ in an interactive terminal
```

— and it fails *after* the whole gate has run and the image is out. Use one of these instead, both of which bypass 2FA:

- a classic **Automation** token, or
- a **Granular Access Token** with read-and-write on the `@formancy` scope.

Neither can be created from the CLI — `npm token create` only offers
`--read-only` and `--cidr`. They are made at
[npmjs.com/settings/~/tokens](https://www.npmjs.com/settings/~/tokens).

A preflight step checks the token authenticates before anything is built, and
warns if the account enforces 2FA on writes, so this is a ten-second failure
rather than an eight-minute one.

### Trusted publishing, which pnpm tries before the token

`pnpm publish` offers npm the `publish` job's GitHub identity before it reads the token. Where npm
has been told that a package trusts a run of `release.yml`, in this repository, in the `npm`
environment, npm takes it for a short-lived credential of that one package
([npm's documentation](https://docs.npmjs.com/trusted-publishers),
[0230](docs/decisions/0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)).
Where npm refuses, the package is published with the token, and pnpm does not say so.
`npm-identity` does, for every package, before anything is signed.

**No release has gone out this way yet, and the token has a date.** npm targets 28 February 2027 to end
direct publishing with a token that skips two-factor authentication
([GitHub's changelog](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).

**Set it on the day of the tag.** npm drops a trust whose first publish has not succeeded within two
days; one a release has used stays. The packages were set up once, on 2026-11-01, and 0.13.0 came on
2026-11-05: npm answered 404 for every one, and it went out with the token. That is the likely cause and not a
proved one. It takes an owner's npm login with two-factor authentication, npm 11.15 or later, and a
terminal: npm prints a link for the second factor, for each package, and waits about five minutes for it.

```bash
npm login
for name in angular builder-angular builder-core builder-react challenge cli code-style conformance core \
  expressions mcp react server server-core spec themes tiptap vue; do
  npm trust github "@formancy/${name}" --file release.yml --repo sharkysan/formancy.ai --env npm --allow-publish
  npm trust list "@formancy/${name}"
done
```

npm checks none of it when it is set. The first to ask is `npm-identity`, on the tag, and it cannot
see whether npm lets the workflow publish or only stage a version for a person to approve:
`--allow-publish` is what allows it. A trust that expired, or names the wrong thing, is not changed but
replaced: `npm trust revoke "@formancy/<name>" --id <the id npm trust list gives>`, then the command above.
Renaming the workflow or the environment makes a release a stranger to npm;
`apps/docs/src/npm-token-environment.test.ts` fails when the job that publishes leaves either.

**After a release, read who npm says published it**, for each of the packages:

```bash
npm view @formancy/core@0.19.0 _npmUser
```

For 0.19.0 that is the maintainer's account, `sharkysan`, by the token, for each of the packages: no trust had been set for that tag, and `npm-identity` said so. For a release npm took from the
workflow it is `GitHub Actions`. Ask for each on its own: one can go through while the next falls back. Once
it is that for every package, the token goes, by a pull request that takes out the `token` job, the token in
`publish` and `--token-stands-in`. Then delete `NPM_TOKEN` from the `npm` environment, and revoke it on npm if
no other repository publishes with it.

**A package the registry has not seen** has no trusted publishing to set up, so its first
release publishes it with the token, whatever the others use by then. For that release the
token must be one that may create a package in the `@formancy` scope, not only write the
packages it names; and trusted publishing for the new package can be set up only after it.
`@formancy/code-style` was one: the registry answered 404 for it before the tag on
2026-10-31, and 0.12.0's release published it that day.

**A new package needs no placeholder published by hand: the registry makes one.** On a new
package's first publish the registry lists a version `0.0.0-stage`, described as "Temporary
package placeholder for staged publishing", under the token's account and with no
attestation, before the release's own version. 0.12.0's run logged
`@formancy/code-style@0.12.0` as published at 17:23:13 UTC, the second the registry created
`0.0.0-stage`, and the registry listed `0.12.0` at 17:24:08, read from it on 2026-11-01.
`@formancy/cli` has one too, from two minutes before 0.8.0's version on 2026-10-28, which
this section once said nothing here explained. It is a prerelease below every release, so no
pinned version or range a host asks for resolves to it, and `latest` names the release.

## The SBOM

CycloneDX, generated by `cdxgen`, attached to the GitHub release and signed.

It describes what a consumer installs
([0187](docs/decisions/0187-the-sbom-describes-what-a-consumer-installs.md)).
Before publishing, the workflow packs the packages it is about to publish with
`scripts/pack.mjs`, the helper the install gates use; installs those tarballs
with npm into a project of their own under `RUNNER_TEMP`, outside the checkout,
with `--ignore-scripts`, so no package's install script runs, and
`--legacy-peer-deps`, so no peer is installed; and runs cdxgen with
`--required-only` over that project.

`scripts/sbom.mjs` then reads it, and the release stops before anything is
published when it:

- does not name a package the release publishes, at the release's version;
- does not give a published package, in its dependency graph, a dependency the
  package's manifest declares, or gives it one at a version it does not name, or
  a sibling at another release's version;
- gives no published package the CEL evaluator, `@marcbachmann/cel-js`, which
  decides whether a submission is valid, whatever the manifests declare.

**Until 0187 this section described an SBOM the release did not make.** It
was cdxgen over the pnpm workspace, which this section said "keeps every runtime
dependency and drops the test tooling — about 71 components instead of 1067".
`0.6.0`'s SBOM, read from its release page on 2026-10-21, has 109 components: it
names none of the packages it released, marks Playwright, TypeScript, Vite,
ng-packagr, `@angular/build` and the Testing Library packages as required, and
names no tslib, which both Angular packages depend on. Its one check, the CEL
evaluator somewhere among its package URLs, passed. Made the new way from
`main` on the same day, still at `0.6.0`, it has 199 components, none of them a
test tool.

**From the release that first publishes `@formancy/code-style`, it names lint tooling**
([0225](docs/decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)). The package is published like any other, so the SBOM is made with it
installed, and what its manifest declares is installed beside it and named as required:
`@eslint/js`, typescript-eslint with its parser and plugin, the React hooks plugin with the
Babel it parses with, the plugin for disable comments and `globals`, and what each of those
depends on. ESLint, Prettier and TypeScript are its peers, and the SBOM names no peer.
Nothing a form, a builder or the server runs imports any of it: it is what a repository lints
with ([`SOUP-DECLARATION.md`](docs/regulatory/SOUP-DECLARATION.md) says the same).

What it does not say:

- **No peer.** Not React or Angular, which the host brings at versions of its
  own, and not `@tiptap/extension-list`, which three of `@formancy/tiptap`'s list
  extensions ask for as a peer and a consumer's npm installs.
- **Versions on the day.** The install has no lockfile, as a consumer's has
  none, so each version is the one npm resolved during the release run — not
  necessarily the lockfile's, which the server image is built from. See *Not
  covered yet*.
- **No platform binary.** `--required-only` leaves out what npm marks optional,
  so it names `@node-rs/argon2` and not the native package a platform installs.

Note when reading it: CycloneDX splits an npm scope across `group` and `name`,
so `@noble/hashes` appears as `{"group": "@noble", "name": "hashes"}`. Search
the `purl`, not the name.

Verifying the signature:

```bash
cosign verify-blob \
  --bundle formancy-v0.2.0-sbom.cdx.json.sigstore \
  --certificate-identity-regexp 'https://github.com/sharkysan/formancy\.ai/.*' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  formancy-v0.2.0-sbom.cdx.json
```

## The server image

Published to GHCR on every release, signed by digest, with the SBOM attached as
an attestation:

```
ghcr.io/sharkysan/formancy-server:v0.2.0
```

**There is deliberately no `latest`.** The SOUP declaration tells a manufacturer
to pin an exact version and says in as many words that `latest` is not
characterised software. Publishing one anyway would be this project
contradicting its own advice in the most convenient place to do it — so a
deployment names a version, and finds out about a new one by reading the
changelog rather than by restarting.

Verifying the image. Note the **digest**: the signature is about the bytes, and a
tag is mutable, so verifying `:v0.2.0` would only ever tell you what that name
pointed at when you asked.

```bash
digest=$(crane digest ghcr.io/sharkysan/formancy-server:v0.2.0)

cosign verify   --certificate-identity-regexp 'https://github.com/sharkysan/formancy\.ai/.*'   --certificate-oidc-issuer https://token.actions.githubusercontent.com   "ghcr.io/sharkysan/formancy-server@${digest}"
```

And reading the SBOM out of the image itself, rather than finding the file on the
release page:

```bash
cosign verify-attestation   --type cyclonedx   --certificate-identity-regexp 'https://github.com/sharkysan/formancy\.ai/.*'   --certificate-oidc-issuer https://token.actions.githubusercontent.com   "ghcr.io/sharkysan/formancy-server@${digest}"
```

From `0.9.0`, the release attests the image with GitHub's own build provenance —
the same statement the npm tarballs make, that this workflow at this commit produced
these bytes. `v0.9.0`'s tag was the first run of that step, and GitHub's attestation API lists a
SLSA v1 provenance for that image's digest, from `release.yml` at `refs/tags/v0.9.0`, read on
2026-10-29. `--repo`, not `--owner`: the owner form asks the organisations' endpoint, and this
repository belongs to a user.

```bash
gh attestation verify --repo sharkysan/formancy.ai   "oci://ghcr.io/sharkysan/formancy-server@${digest}"
```

**No image up to `v0.8.0` has one, though this section said they did**
([0209](docs/decisions/0209-the-image-carries-githubs-build-provenance.md)). The
command answered 404 for every image, `v0.2.0` to `v0.8.0`, on 2026-10-28:
`provenance: mode=max` had made BuildKit's provenance, not GitHub's. Every one of them
has that, an SLSA document in an attestation manifest inside its index, naming the
repository, ref and commit it was built from. It is not signed on its own; the
cosign signature above is on the index's digest, and the index names it by digest,
so verify that first and then read it:

```bash
docker buildx imagetools inspect "ghcr.io/sharkysan/formancy-server@${digest}" \
  --format '{{json .Provenance}}'
```

## Licences

Apache-2.0 section 4(a) requires a copy of the licence to travel with the work,
and 4(d) requires the NOTICE file. The `license` field in `package.json` is a
claim *about* the terms, not the terms.

`scripts/sync-licenses.mjs` copies both from the repository root into every
publishable package during `pnpm build` — including Angular's `dist/`, which is
what it packs from. The copies are gitignored, so the root files stay the only
source of truth.

`scripts/verify-licenses.mjs` then refuses to publish if either is missing,
because the failure is otherwise silent: `npm publish` will happily ship a
tarball with neither, and the first person to notice is whoever audits the
dependency months later. npm always includes a `LICENSE` whatever `files` says;
it does **not** do that for `NOTICE`, so both are listed explicitly.

## Not covered yet

**The container image's SBOM describes npm and nothing else.** `cosign attest`
attaches the same CycloneDX document the release page carries, which is made from the
published tarballs as a consumer installs them — so it says nothing about the base image
or its system packages, and its npm versions are the ones a consumer resolved on the
release day, not the lockfile's the image was built from: on 2026-10-21 it named fastify
5.12.7 where the image would hold 5.12.5. A manufacturer characterising the container
needs both layers at the image's versions; this covers the npm packages the server runs, at a
consumer's, and not what the admin in the image is built of, Monaco and its DOMPurify among it. The [SOUP
declaration](docs/regulatory/SOUP-DECLARATION.md) names those.
Listed as debt in [§11](docs/architecture/11-risks-and-debt.md).

**Nothing verifies a release after it is published.** Every check above runs
*before* publishing, inside the workflow that publishes. There is no job that
installs the published tarballs from the registry and runs anything against them, so
"the tarball on npm works" rests on `check:pkg` having passed against the tree it was
built from. `pnpm test:e2e:install` through a local Verdaccio is the intended answer
and is not built.

*This section previously said there was no container image to sign, while the section
above it explained how the image is signed and how to verify it. The image shipped and
the caveat stayed — which is the failure the whole documentation policy exists to
prevent, in the document about shipping.*
