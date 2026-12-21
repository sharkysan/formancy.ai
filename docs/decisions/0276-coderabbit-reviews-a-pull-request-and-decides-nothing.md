# 0276 — CodeRabbit reviews a pull request and decides nothing

- **Status:** accepted
- **Date:** 2026-12-21
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/coderabbit.test.ts`, which parses `.coderabbit.yaml` and fails in
  each of these cases:
  - the file holds a setting nobody read against CodeRabbit's schema, or a value of a type or
    spelling the schema was not read to accept: a misspelt key, `language: 42`, `inheritance`,
    `enabled: "false"` as a string;
  - the summary is written into a pull request's description;
  - a finishing touch that commits to the branch is left on, by being named as on or by not being
    named at all: tests, fixes for its own comments, for a failing build and for a merge conflict;
  - another finishing touch or a post-merge action is added;
  - automatic approval is not stated as off, an author may have it approve their own pull
    request, or approval is turned on by its legacy spelling `request_changes_workflow`;
  - ESLint, Biome or Oxlint is left on;
  - a generated file is reviewed, or a path filter matches no file git holds, matches one nobody
    generates, or narrows the review to itself. The generated files are found by what each says
    of itself, not listed;
  - a guideline file names nothing, or the guidelines are turned off.

  Twenty-two edits to the file, each undoing or misspelling one setting, failed the case for that
  setting; an edit that adds a key nobody read fails the first case as well. The language, the
  title check and the two pieces of decoration are taste, and only the first case holds them, to
  values the schema accepts.

  That every key and value is one CodeRabbit knows was checked by hand on 2026-12-21. The file
  validates against its `schema.v2.json`, which refuses a key it does not know and refused
  `high_level_sumary`. Nothing re-checks it when CodeRabbit changes its schema. That nothing
  requires CodeRabbit's check is GitHub's configuration, read from the API on 2026-12-21, which
  [§11.6](../architecture/11-risks-and-debt.md) records as debt no test here can hold.

## Context

CodeRabbit, a hosted reviewer, was installed on the formancy repositories as a GitHub App. Its
first comment here was on #400 on 2026-12-20. It is free for a public repository and limited in
how many reviews it does. On #399 and #400 it hit that limit, and its check ended *neutral*,
"Review rate limited", which blocked nothing.

What it did on #400 without being asked is the reason for this record. It appended "Summary by
CodeRabbit" to the pull request's description, and the summary was taken out by hand before the
merge. A description is its author's account of what the change does. The reviewer of a regulated
change reads it as that, and text nobody wrote under the author's name is the kind of wrong
statement this repository holds worse than an absent one.

Its other defaults go further than a reviewer's comments, too:

- **Finishing touches** commit to the branch: unit tests it wrote, fixes for its own comments, for
  a failing build and for a merge conflict. Four are on by default.
  [`LIFECYCLE.md`](../regulatory/LIFECYCLE.md) accepts a test only when it was watched failing, and
  a fix nobody reasoned about is not one somebody can defend in review.
- **Automatic approval** is off by default, and one setting away.
- **Its linters** include Biome and Oxlint, which lint by rules of their own, and ESLint, which by
  CodeRabbit's documentation runs without type information. The four formancy repositories lint by
  one set of rules, type-aware ones included, and CI runs them
  ([0225](0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)).
- **A title check** asks for a concise title, and a title here is a sentence saying what is true
  after the change.

CodeRabbit reads `.coderabbit.yaml` from the pull request's own branch when its author belongs to
the repository. So a pull request can change how it is itself reviewed, and the edit that brings a
default back is one line in a diff. By CodeRabbit's documentation, a file that fails to parse or
holds a value of the wrong type is dropped for that review, and every default comes back with it.

Nothing on `main` requires any check to pass ([§11.6](../architecture/11-risks-and-debt.md)), so
whether CodeRabbit can block a merge is not a question its settings answer. What its settings do
answer is whether it writes into the description, commits to the branch, or approves.

## Decision

CodeRabbit comments and decides nothing. `.coderabbit.yaml` turns off what its defaults would have
it do beyond commenting, unasked: write a summary into a description, commit to a branch, approve.
It turns off ESLint, Biome and Oxlint, whose findings repeat or argue with the gate CI runs, and it
leaves the generated files out of a review. Nothing requires its check.
[`LIFECYCLE.md`](../regulatory/LIFECYCLE.md) names it as advisory, not as a gate and not as
verification evidence.

The summary is turned off rather than moved into CodeRabbit's own comment. With
`high_level_summary` off there is no summary anywhere, which #401 showed: CodeRabbit's comment there
held its walkthrough, which already says what the change does, and no summary.

## Consequences

Every pull request gets comments from a reader who is not its author, at no cost but reading time.
The description stays what its author wrote, and nothing lands on a branch that a person did not
ask for.

What it costs:

- **A fix it would offer is typed by a person.** That is slower, and it is the point.
- **A skipped review looks like a quiet one** unless somebody reads the check. At the rate limit
  the check ends *neutral* and the comment says so. A pull request it did not review carries no
  evidence of having been read, so its silence is not evidence of anything.
- **What Biome, Oxlint and CodeRabbit's ESLint would have found** beyond `@formancy/code-style`'s
  rules is not reported. That is a gap the shared rules decide, by 0225, and a rule worth having is
  added there. Its other tools stay on: markdownlint, Stylelint and the rest lint what the shared
  rules do not reach, and only comment.
- **The file is held to CodeRabbit's names as of one day.** A setting it renames is no longer
  read, and nothing here notices. The test fails only if this file changes.
- **The file turns off features, not permissions.** Whatever the GitHub App was granted at install
  is GitHub's setting. A command from somebody with write access can still have CodeRabbit commit
  to a branch or open a pull request; that is that person's request, made in a comment anybody can
  read. Two placeholders still act by CodeRabbit's own rules: a description that contains
  `@coderabbitai summary` gets the summary written into it, and a title that contains
  `@coderabbitai` is rewritten.
- **Formancy Data, Formancy Report and Formancy Health** are configured in their own repositories.
  This record decides formancy.ai only.

## Alternatives considered

- **The defaults, with the summary taken out by hand.** That was done once, on #400. It is a step
  somebody forgets, and then a merged pull request's description carries text nobody wrote.
- **Moving the summary into CodeRabbit's comment**, with `high_level_summary` on and
  `high_level_summary_in_walkthrough` on. CodeRabbit documents that placement. It lost because the
  walkthrough already says what the change does, and because one setting off keeps the summary
  out of the description whatever a second setting does with it.
- **Turning the summary off in CodeRabbit's web settings.** No reviewer of this repository sees
  them and no test can read them, and a `.coderabbit.yaml` on a branch would override them.
- **Making its check required.** GitHub accepts a *neutral* result from a required check. By its
  schema, CodeRabbit ends a review that hit the rate limit or stopped on an error as neutral, and
  on #401 its check passed with three findings open. So requiring it would stop no merge for
  anything it found. It would only make every merge wait until a third party's service finished.
- **Not installing it.** That would lose a free reader, whose only cost is the time spent reading
  its comments.
- **The `assertive` profile**, for more comments. Its own description warns that it may feel
  nitpicky. The default, `chill`, is kept until a few reviews show what it finds.
