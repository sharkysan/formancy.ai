# 0257 — The image runs an exact Node 22 at its digest, the newest when it was pinned

- **Status:** accepted; the line, 22, and its tie to `verify` superseded by
  [0259](0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md), which runs Node 26 and holds it to the `node` job
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/compatibility.test.ts`, "and the image runs one exact Node at
  its digest, which the range admits and `verify` runs the major of" -- both stages of
  `packages/server/Dockerfile` build on one image, named as an exact Node on an exact Alpine at
  its `sha256` digest, whose Node `semver` finds inside the root `engines` and whose major is the
  `node-version` the CI workflow's `verify` job asks for. Watched failing with the runtime stage
  on another image, with Node 22.12.0, which the range refuses, and with Node 24, which `verify`
  does not run; and on `main` as it was, `node:22.19-alpine` being no exact release at a digest.
  The `container` job, which builds the image and starts it on every pull request.

## Context

`@formancy/server` 0.14.0's image runs Node 22.12.0. Its Dockerfile named `node:22.12-alpine`,
which no release here moved, and 22.12.0 was the only 22.12. Node has published ten security
releases of 22 since, from 22.13.1 on 2025-01-21 to 22.24.0 on 2026-12-07, by nodejs.org's
release index, and every image released here has had none of them. Nothing in the repository
could say so: a tag the Dockerfile names is a fact nothing compares with Node's releases.

The image followed the floor. 0134's page called 22.12 "the container's own", and
[0256](0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md),
which raised the floor to 22.19.0 for undici, moved the image with it. That keeps the image on
the Node the `node` job tests, and on the oldest Node formancy promises: 22.19.0 lacks seven of
the ten. The floor is a promise about what a host may run; what the image runs is formancy's own
choice, and the newest release is the one with every fix.

Node 22.24.0 bundles corepack 0.37.0, which starts pnpm 12.4.2, measured on Windows on
2026-12-13; 22.12's and 22.19's could not, so the image installed `corepack@latest` from the
network before anything else, at whatever release npm served that day.

## Decision

**The image runs Node 22.24.0 on Alpine 3.25, at the digest of the tag's multi-platform index**,
`node:22.24.0-alpine3.25@sha256:2dcba0c1…`, read from the registry's `Docker-Content-Digest` on
2026-12-13, in both stages, and corepack is the one it bundles. A test holds the image to an
exact release at its digest, inside the range formancy declares, of the major `verify` runs the
server's suites on. A newer Node is a change of two lines, made by hand.

## Consequences

- **A release's image runs a Node CI built and started.** The digest is what is pulled, so the
  image a release builds has the base the `container` job built, whatever the tag points at by
  then. BuildKit's provenance names it, and now the source does too.
- **Nothing moves the pin.** A Node security release leaves the image behind until somebody
  changes it, as 22.12 stayed for a year; the test cannot see a newer release, which needs the
  network. `verify` asks for 22, which setup-node resolves to a recent release, so once Node
  moves on it runs the server's suites on a release the image has not taken yet.
- **The image's Node is no Node of the compatibility table.** The `node` job runs 22.19.0 and the
  newest 24; `verify`, on a recent 22, is what runs the server on the image's line, the integration
  tests included, and the `container` job starts the image itself.
- **Node 22 ends on 2027-04-30**, by Node's release schedule. Before then the image moves to 24,
  a major release of the runtime under every self-hoster's server, which is a change of its own.
- **Nothing is installed from the network to run pnpm.** The image's build depends on corepack
  0.37.0's keys for npm's signatures, as it depended on the latest corepack's.
- **Alpine moves too**, from the Alpine 22.12's last image was built on to 3.25, the one
  `node:22.24.0-alpine` points at; the image's own packages, BusyBox and musl among them, are
  that release's.

## Alternatives considered

- **The floor, 22.19.0, as 0256 had it.** The Node the `node` job tests, and seven security
  releases behind.
- **A floating tag, `node:22-alpine`.** Every build takes the newest 22, with no change here. But
  a release builds its image on whatever the tag names that day, which no pull request built;
  the SOUP declaration could not say which Node an image runs but by its provenance; and a tag
  can be pointed elsewhere, where a digest cannot.
- **Node 24, which the `node` job runs.** The longer line, to 2028-04-30. But no image has run
  it, and moving every self-hoster's runtime a major version is a decision of its own, which 22's
  end will force; this one takes Node's fixes and nothing else.
- **Dependabot's updates for the Dockerfile.** They would open the bump as a pull request; every
  commit in one would be a bot's, which `cla.yml` refuses.
