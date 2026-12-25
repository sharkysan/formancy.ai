# 0312 — A rule writes its pattern out, and it is analysed

- **Status:** accepted; extends [0045](0045-reject-backtracking-patterns.md)
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/expressions/src/literal-patterns.test.ts`, for what compiles, and *a pattern a rule matches with is analysed
  as a field’s is* in `packages/server-core/src/use-cases.test.ts`, for the publish: three kinds of rule, one of them in a row. The second fails
  where the gate leaves the rules out. *A pattern the analysis cannot read is refused*, in a field and in a rule, is held there too.

## Context

A regular expression runs in two places: a field's `pattern`, and `matches()` in a rule. How long one runs is decided by what it says, and it
cannot be stopped once it has begun, so it is analysed when the form is published (0045). That asks for a pattern that is there to be read
when the form is published, in a rule as in a field.

## Decision

- `matches()` takes text written in the expression. Anything else in its place, an answer, two texts joined, a choice between two, is
  refused where the expression is compiled, with the code `pattern_not_literal`.
- A compiled `Program` says its `patterns`, beside its `calls`. `rulePatterns` in `@formancy/core/authoring` gives those of a form's
  rules, and the publish analyses them with the fields' own: as they run, which is anywhere in the text and without flags.
- The refusal is the one there was, `unsafe_pattern`, at the target of the rule.

## Consequences

An expression that works its pattern out no longer compiles, in a form or for anybody who calls `@formancy/expressions`. None was
in a template, the playground or the documentation. To look for one answer in another there is `contains()`.

A version that is published already is not analysed again until it is published again, as with a field's pattern. One whose rule works its
pattern out is refused by the engine that is asked to run it.

An analysis that runs out of time lets a pattern through, for the reason 0045 gives. A pattern it cannot read is refused, in a field as in a
rule, with the complexity `unread`: it is the same each time, so nothing about the publish depends on the moment, and there is another way to
write it. `(?i:…)` is one that a current Node runs and the analysis does not know, and so is `\p{Script=…}` of a script newer than Unicode 14.

## Alternatives considered

**Take `matches()` away.** A rule on a part of an answer, or on two answers together, has no `pattern` to turn to.

**Match with an engine whose time grows with the text alone.** That ends the question instead of asking it at each publish. It is another
implementation of regular expressions in every form a browser loads, and it reads some patterns differently than a field's `pattern` is read.

**Charge a match by the length of the text.** The step count is the same everywhere, which is why it is a count. What a match costs is not in
the length of the text.
