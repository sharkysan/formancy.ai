# 0284 — Dependabot opens the pull request for a dependency's advisory, and merges nothing

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Extends:** [0098](0098-the-cla-is-checked-in-the-repository.md), whose record of machines gains
  the bot; and [0259](0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md),
  whose *Nothing moves the pin* ends: a pull request now offers the image's next Node 26.
- **Verified by:** each watched failing on 2026-12-22 with the thing it holds undone:
  - **`apps/docs/src/dependabot.test.ts`**: the bot's commits pass the CLA check, and a stranger's
    beside them do not; no step of a workflow a pull request starts needs a secret without leaving
    the bot's runs out; the directories the configuration names hold a lockfile and a Dockerfile;
    a release waits a week everywhere; a range that admits a release is not raised; nothing is
    ignored whole; and TypeScript is held where the catalog holds it.
  - **`apps/docs/src/overrides.test.ts`**: every override in the workspace is needed by a package it
    reaches, asked of the manifests installed, and names the package or the versions it is about.

  That the repository's settings are on, that GitHub opens a pull request for an advisory, and what
  it does with a package only the lockfile names, are GitHub's and no test here can hold them.

## Context

GitHub told this repository of vulnerable dependencies and nothing followed from it. On 2026-12-22
it listed 23 open alerts, four of them high, and no bot had ever opened a pull request here. An
alert is a line on a page somebody has to open.

All but Astro's own two were on a package something else brought in. Most were tools: what builds
the documentation, what the tests run in. One was in what formancy publishes: `semver` 7.8.5, under
Fastify in the server's image, whose fault is in parsing a version range somebody else wrote.
Fastify gives it the range a plugin declares, and nothing of a request.

[0257](0257-the-image-runs-an-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md) had
turned Dependabot down for the Dockerfile, because every commit in one of its pull requests is a
bot's and the CLA check refuses it. That was true and not final: 0098 records a machine as exempt,
with a reason, and has done since the first. A second thing would have made each of them red, and
was found by reading and not by meeting it: GitHub gives the bot's runs no secret, as it gives a
fork's none, and the coverage upload fails without one.

## Decision

**Dependabot opens the pull request, and what is merged is decided as before.**

- **A security fix comes at once**, by the repository's setting. Nothing in the configuration delays
  one or keeps one back.
- **Ordinary updates come on Mondays**, of releases that have been out a week, the minor and patch
  ones in one pull request, Angular's together, and each major alone. For the packages, the GitHub
  Actions and the Node the server's image runs.
- **A published range that already admits a release stays as it is.** Dependabot's default raises the
  lower bound, which is a promise to whoever installs the package
  ([0134](0134-the-versions-it-says-are-the-versions-it-runs.md)).
- **Three things are never offered as an update**: a TypeScript past 6.0.x
  ([0039](0039-pin-typescript.md)), a major of Node's types, and a major of the image's Node. They
  are ignored by the kind of update, which leaves a security fix alone; ignored by name, that would
  be held back too, in silence.
- **The bot is exempt from the CLA by its own address.** Whoever adds a commit to its pull request is
  checked as anybody is.
- **The coverage upload leaves the bot's runs out.** The tests run and the coverage is made.

**The 23 are cleared in the same change**: Astro 7.5.2, the newest a week old; testcontainers 12.2.3,
which has dropped the archiver `glob` came by; and `semver`, `parse5` and `probe-image-size` at a
release the ranges asked for already admitted. Three packages needed an override, because no release of what asks for them admits the fix, or, for
ESLint, the release that does is a change of the published lint rules' own bound:
`dompurify` under monaco-editor, `css-what` under svgo, and `minimatch` 10. A test takes each out when
it is no longer needed, by failing.

## Consequences

**What it costs.** A pull request a week that somebody reads, and a run of every gate for it. A
squashed pull request of the bot's is a commit on `main` by `dependabot[bot]`. Its title is Dependabot's and not a sentence
saying what is true afterwards, unless whoever merges it writes one, and it brings no line for the
changelog: a fix that reaches a published package needs one added by hand.

**Its pull requests can be right and red.** One that moves a range in a published manifest fails
`soup.test.ts` until the SOUP table says so, and one that moves the image's Node fails
`compatibility.test.ts` if only one of its two stages moved. That is the intent: the document is part
of the change.

**The bot may not reach what this repository's alerts are mostly about.** GitHub's documentation says
that Dependabot updates a transitive dependency for npm, does not name pnpm, and does not say what it
does where a parent pins the vulnerable version. Three packages needed an override here, which it is not
documented to write. An alert it opens nothing for is still a page somebody has to open.

**An override is a version its parent was never tested with.** monaco-editor's own copy of DOMPurify
is replaced across a minor, svgo's css-what and ESLint's minimatch across a major. The editor, the
documentation's build and the linter are run here on them, by the browser gate, `pnpm build` and
`pnpm lint`; a use of theirs no gate makes is not.

## Alternatives considered

**Renovate.** It would do as much, and more finely. Rejected for now: hosted, it is another GitHub App
with write access to the code, where Dependabot is GitHub's own and already has the alerts; and two
bots open the same pull request twice. A repository that outgrows this configuration is the reason to
come back to it.

**Merging a green one by itself.** Rejected. Nothing on GitHub requires the gates here
([§11.6](../architecture/11-risks-and-debt.md)), and a dependency is somebody else's code arriving
with the project's name on it.

**Raising ESLint to 10.17.0 instead of an override.** It asks for minimatch 11 itself. Rejected here:
the version the catalog pins is the lower bound of what `@formancy/code-style` publishes, so it is a
change of the four repositories' rules
([0225](0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)). It comes
as a pull request of its own, and the override's test then fails until it is taken out.

**Giving Dependabot the Codecov token.** GitHub keeps secrets for the bot apart from a workflow's.
Rejected: it would hand a token to a run made of code nobody here has read, for a number.

**Dismissing what cannot be reached.** Most of the 23 cannot be used against anybody here. Rejected: each
dismissal is an argument that has to stay true while the code around it changes, and an update is
less work than the argument.
