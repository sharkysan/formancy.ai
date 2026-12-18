# 0269 — Spec 7 freezes with the rule kinds, properties and calls it gained, and nothing opens version 8 yet

- **Status:** accepted
- **Date:** 2026-12-18
- **Extends:** [0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md), which opened
  the version this closes, and [0239](0239-spec-6-freezes-with-the-property-it-opened-for.md), whose
  freeze this repeats
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/docs/src/claims.test.ts`, *and says every version the code speaks is
  frozen, and none is open* — every version in `SPEC_VERSIONS` has a FROZEN heading in
  `MIGRATIONS.md` and none says OPEN; it failed with version 7's heading still OPEN. Beside it,
  *and names one version as the one this package writes* holds that only version 7's section says a
  new document declares it. `packages/spec/src/version-ledger.test.ts`, *and is refused by name one
  version earlier*, refuses in a version 6 document each property and rule kind the ledger gives
  version 7, and `version-ledger.ts` is a `Record` over each type a document is made of, so a
  property added with no version does not compile; `packages/core/src/call-versions.test.ts`
  refuses in a document declaring 6 each call `ADDED_CALLS` gives version 7, and *a function the
  allow-list gains* fails on a name added to it that a version 6 document could call and still
  publish; and `spec-version.test.ts` fails on a field type or widget in no version's list. The
  landing page's footer names the newest frozen version, read from `MIGRATIONS.md` when the site is
  built: *the spec version on the landing page* in `apps/docs/src/counts.test.ts` fails when it
  names one below or above the newest frozen.

## Context

Version 7 opened on 2026-12-12 for one rule kind, `suggest`: a value worked out from the form that
fills a field until somebody answers it (0249). While it was open it gained more, each with a
record of its own: two suggestions reading each other as a pair (0250); `optionsReads`, the other
answers a sourced list's source is told (0252), and the choice cleared when a person changes one of
them (0253); `grouping` and `decimals` on a `number` field (0254); in a rule, `dec` of a number,
`round` with a rounding mode and `roundSignificant` (0255), and `hasRole` (0261), which the server
answers for a sender when the deployment says who they are (0263); and the `offered` rule kind with
its `option` (0262). Each property and rule kind is in the version ledger at 7, and each call in
`ADDED_CALLS` at 7, so a version 6 document carrying one is refused, naming it.

The rule from 0088, 0140, 0201 and 0239 is the question: is anything else close that needs a
version? The roadmap's remaining item is XLIFF, an exchange file rather than a document construct.
What these records named and left — a suggestion or an offered rule on a field in a repeater's
rows, an offered rule withdrawing an option a source provides, and a publish refusing `dec` of a
value neither reading types — is either the relaxation of a refusal, which nobody has designed, or
a check, which needs no version. None changes what a document may say today.

## Decision

**Version 7 is frozen**, and holds:

- two rule kinds: `suggest`, with two suggestions reading each other a pair, and `offered`, with
  the rule property `option`;
- on a `select` or `selectboxes` with an `optionsSource`: `optionsReads`;
- on a `number` field: `grouping` and `decimals`;
- in a rule's expression: `dec` of a number, with digits and without, `round` with a rounding mode,
  `roundSignificant` with one and without, and `hasRole`.

It adds no field type, widget or layout kind. It is frozen in the change that first releases it,
`0.15.0`, so no release carries it open.

**No version is open.** Version 8 opens when a construct needs one, and not before, for the reason
0140 gave: an open version is a format nobody can write a document against with confidence.

## Consequences

**A 0.14.0 reader cannot read what 0.15.0 writes**, loudly, as at every version so far: this source
writes `"7"` for every new form, whether or not it uses anything version 7 added, and 0.14.0 and
earlier refuse every document declaring it. `MIGRATIONS.md` says to upgrade the readers before the
documents.

**Moving a document to 7 is one line, and for one rule it is not only a line.** A version 6 rule
calling `dec` of a number fails at every evaluation, as it did on 0.14.0, because the engine
compiles a document's rules for the version it declares (0255); in the same document moved to 7 it
works, and a field its `visible` rule hides then has its answer cleared. `MIGRATIONS.md` says how to
find one.

**A manufacturer can characterise against version 7** from 0.15.0, the first release that reads
and writes it.

**What the constructs do not do is frozen with them.** A suggestion and an offered rule are refused
on a field in a repeater's rows, and an option a source provides cannot be withdrawn. Allowing any
of them later relaxes a refusal every version 7 reader makes, which costs a version as a new
construct does. A document calling `hasRole` needs the viewer's roles wherever it is built, the
server's publish and replay included (0261, 0263); that is the call's meaning, and is frozen too.

**The next construct costs a version event**, with its migration note and an upgrade for every
pinned reader — the cost the batching rule accepts on purpose.

## Alternatives considered

**Release 0.15.0 with version 7 open.** Every form a host authored with it would declare a version
that may still gain constructs, and the SOUP declaration would characterise a release whose own
new documents are of an unfrozen format. Nothing is waiting to join it, so holding it open buys
nothing.

**Keep version 7 open for a suggestion or an offered rule in a repeater's rows.** Neither is
designed: a suggestion's ownership and what an offered rule withdraws are kept for a field of the
form, not row by row, and nobody has said how they would be. Holding a format open for a design
nobody has started keeps every new document on an unfrozen version for as long as it takes.

**Freeze version 7 and open version 8 at once.** Rejected in 0140 for the reason it gives: the
source would write an unfrozen version again from the next day.
