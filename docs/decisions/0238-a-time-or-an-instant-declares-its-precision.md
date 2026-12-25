# 0238 — A time or an instant declares its precision, and every answer to it has that width

- **Status:** accepted
- **Date:** 2026-11-16
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0067](0067-a-temporal-answer-is-one-fixed-width-string.md), its "never a
  fractional part" and its one width per type, for a field that declares a `precision`. One width
  per *field* stays, and so does everything 0067 says of a field that does not.
- **Extends:** [0236](0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md),
  whose check this one refuses where 0236 warns, and whose `has()` for a field at the top it
  corrects; and
  [0125](0125-a-mask-stores-what-was-typed.md), whose mask core the typed control is built on.
- **History:** amended on 2026-11-16, when the builders' condition editors began to write a literal
  at the field's width. The consequence below that said they would not, and that a rule they wrote
  would be refused at publish, held for the length of the first change only. Amended again on
  2026-11-16, when changing a field's precision in a builder began to carry the field's bounds, its
  default and the literals in rules along, or to refuse, and the shape error under a typed date and
  time began to give its example as the person types it.
- **Verified by:**
  - `packages/spec/src/temporal.test.ts`, *the canonical shapes*: each type and precision accepts
    its own width and refuses its neighbours; answers of one width sort as text in the order they
    happen, generated from the shape function for every width, and *answers of two widths do not*;
    the schema's bound patterns are the function's output, compared as patterns rather than as key
    names; the bound descriptions' examples are each at the precision they name, which failed
    against the descriptions that gave `09:30` alone. *Whether an answer in its shape names a day
    the calendar has* pins `temporalDateExists`.
  - `packages/spec/src/precision.test.ts`: `precision` on `time` and `datetime` in a version 6
    document, 0 and 9 accepted, refused on a `date`, a `text` and a `number`, out of range, and in
    a version 5 document by name; adding, changing and removing it are each `field.changed`, lossy.
  - `packages/spec/src/temporal-bounds.test.ts`: a bound at another width is `bounds.width`, at
    either end and finer or coarser; a version 5 `time` bound with seconds is still refused; on a
    field with a precision, a bound on 30 February or in month 13 is `bounds.noSuchDay`, 29 February
    2028 is not, and a field without a precision is not looked at. The day cases failed before the
    check.
  - `packages/core/src/temporal-precision.test.ts`: the engine accepts
    `2026-10-08T10:34:56.789012Z` under precision 6 and refuses it without one, accepts
    `10:34:56.7890121` under precision 7, refuses 30 February only on a field with a precision, and
    writes a computed instant padded to the width and not at all when a non-zero digit falls beyond
    it. `packages/core/src/default.test.ts`: a `default` of the wrong width keeps the form from
    opening.
  - `packages/core/src/temporal-widths.test.ts`: a literal not at a precision field's width, and two
    fields of different shapes where either declares a precision, are reported, each told what
    works for its two kinds and `timestamp()` only between two dates and times, and *each
    expression a refusal offers runs on answers at the fields' widths*, which failed on the old
    sentence's `timestamp(a) < timestamp(b)`, written on no field of the form, as the cases for a
    time did while a time was offered `timestamp()`; shapes are compared, not lengths (a `date`
    and a precision-1 `time`); a field without a precision is left to 0236; an empty literal is
    answered with the test that asks, `==` with its opposite, each idiom compiled.
    `packages/server-core/src/use-cases.test.ts`, *refuses a rule comparing a temporal
    answer across widths, and persists nothing*; `packages/mcp/src/tools.test.ts` and
    `packages/builder-core/src/authoring.test.ts` report it as publish refuses it.
  - `packages/core/src/default.test.ts`, *of the wrong shape on a time or an instant says how an
    answer there is written*: it failed before the refusal named the width, and a field without a
    precision keeps 0.13.0's sentence. `packages/core/src/error-words.test.ts`, *an instant of the
    wrong shape, on a field with a precision, is asked for as it is typed*, and the `error.shape.day`
    case of `packages/renderer-suite/src/behaviours/words-announced.ts`, run against each renderer: the
    error under the control gives its example on the person's clock, `2026-10-08 09:30:00.000`, and
    each failed while it gave the stored form.
  - `packages/expressions/src/evaluate.test.ts`, *compares timestamps to the millisecond, cutting
    the rest, as the documents say*: a cel-js release that compared finer, or rounded, would fail
    it.
  - `packages/spec/src/temporal-entry.test.ts`: the mask, the conversion between a local wall
    clock and the stored instant with the fraction copied digit for digit, an incomplete entry held
    as typed, the night the clocks go back, a year before 100, and `pasteOutcome` against each
    paste the reviews found read wrongly.
  - `packages/renderer-suite/src/behaviours/typed-temporal.ts`, run against each renderer, and
    `packages/angular/material/src/controls.test.ts`: the typed control in each renderer, Material's
    being the default control's; in React and Angular, *a dropped UTC instant is stored as that
    instant, in Zurich*, which failed an hour off while a drop reached the mask as typing.
  - `packages/conformance/fixtures/temporal-precision.json`, run by every driver: a supplied
    six-digit instant and seven-digit time submitted byte for byte, typed digits stored at the
    width, and an entry that stops short refused as `shape`. Removing the typed control from a
    renderer failed it. `scripts/temporal-entry-browser-test.mjs`, in `pnpm test:browser`: the
    starter's precision-0 time typed key by key in Chromium, in both renderers.
  - `packages/builder-react/src/logic-panel.test.tsx` and
    `packages/builder-angular/src/logic-panel.test.ts`, *a time or a date and time with a
    precision*: *digits typed are written as the instant at the field width* types into the
    editor, adds the rule and asserts that `crossWidthComparisons`, publish's own check, finds
    nothing in the document, which failed with the editor writing the instant to the second, at
    version 5's width. `canPublish` is the validator's verdict, which reads no rule's condition, so
    it is not asked;
    a paste and a drop of an instant in the hour the clocks repeat are kept as they were, which
    failed, reading the later 01:30Z as 00:30Z, while a row held the typed digits. A dropped
    instant failed with the shared control's drop handling removed.
  - `packages/builder-core/src/condition-draft.test.ts`, *a time or a date and time with a
    precision compared*: a draft holding a version 5 wall clock on a precision field is written
    unchanged, not read in a zone, which failed with that branch removed. Its *rule written is not
    a comparison across widths* records the property and cannot fail at version 5's width, since
    the control's answer is already the instant.
  - `packages/builder-core/src/reprecision.test.ts`: widening pads a bound, a default, a rule's
    literal and the editor's value, a row rule is found by the way it reads the field, and
    `08:00:00` becomes `08:00`; narrowing `08:00:00.250` is refused, in the validator's sentence for
    a bound and in the builder's for a rule, in German too, and the document is the very object it
    was. Observed failing with the session's property command as it was. And
    `packages/expressions/src/compared-literals.test.ts`, *rewriteComparedLiterals*: only the
    literal's characters move. The panels offer the property on a time and a date and time only, in
    German and French, and a typed digit carries the bound: `property-panel.test.tsx` and
    `property-panel.test.ts` in the two builders. In `reprecision.test.ts` also: a field inside a
    page, a group under one and a repeater under one, each failing with the rules looked up by the
    key path; two fields compared with each other, refused when the change would split them and
    not when they already differ or stay alike, failing with that check removed; and a literal
    written with an escape, refused for its form, failing with that sentence routed to the width's.
    A default that cannot follow is refused, pointed at that default, at the top and inside a page,
    in German too, for a time, for a date and time and for a time losing its precision: each case
    failed while the default was left at the old width and the session said ok. A rule's refusal
    points at that rule, which failed while it pointed at the list; a value inside a group of the
    visual editor is carried and refused, which failed with the recursion removed; and a rule that
    does not parse is left alone, which failed with every rewrite error refused.
  - `packages/react/src/fields/typed-temporal-input.test.tsx`: the exported control reports the
    stored answer, not the digits, and a `ref` reaches its input.

## Context

A form can be asked to record when something happened to the second, or to a fraction of one: a
test run's start, its end and the steps between, where a minute is too coarse to be useful. The
values come from a person, typed from a clock or a stopwatch, and from a machine — a device's
log, an import, an API — which carries more digits than anybody types.

Through 0.13.0 a `time` answer was `HH:MM`, a `datetime` answer `YYYY-MM-DDTHH:MM:SSZ` whose
control shows minutes, so an edit set the seconds to `00`, and nothing could hold a fraction of a
second. 0067 made that a decision: one width per type, because text orders as time does only
between strings of one shape, and a rule or a bound compares an answer as text.

Two things constrained any answer. The first was measured on 2026-11-16 against the built
`@formancy/expressions` (`@marcbachmann/cel-js` 8.0.0, Node 24.21.0) by a throwaway probe:

| expression | values | result | right? |
|---|---|---|---|
| `a < b` as text | `…:56.000Z`, `…:56Z` (the same instant) | `true` | no |
| `timestamp(a) == timestamp(b)` | `…:56Z`, `…:56.000000Z` | `true` | yes |
| `timestamp(a) < timestamp(b)` | `…:56.789012Z`, `…:56.789013Z` | `false` | no, a is earlier |
| `timestamp(a) == timestamp(b)` | `…:56.7890121Z`, `…:56.789Z` | `true` | no |
| `a < b` as text | `…:56.789012Z`, `…:56.789013Z` | `true` | yes |

Text compares rightly within one width and wrongly across two; `timestamp()` compares rightly
across widths, but only to the millisecond, cutting what follows (`…:56.7899Z` is `…:56.789Z` to
it). The second is the browser's own controls: without a `step` they hold minutes, and an HTML
time string stops at three digits after the seconds, so none of them can show a seventh.

## Decision

**A `time` or `datetime` field may declare `precision`, an integer from 0 to 9: how many digits
follow the seconds, counted as a database counts them in `timestamp(p)`.** It is spec version 6.

| `precision` | `time` answer | `datetime` answer | control |
|---|---|---|---|
| absent | `HH:MM` | `YYYY-MM-DDTHH:MM:SSZ` | the browser's, to the minute, as in 0.13.0 |
| `0` | `HH:MM:SS` | `YYYY-MM-DDTHH:MM:SSZ` | typed, to the second |
| `n`, 1–9 | `HH:MM:SS.` and n digits | `YYYY-MM-DDTHH:MM:SS.`, n digits, `Z` | typed, every digit |

Every answer to one field has its one width, so 0067's ordering holds within a field. One
function, `temporalShape(type, precision)` in `@formancy/spec`, gives the pattern, and
`temporalExample` an answer in it. The engine, the publish check, the bound check and, for a field
with a precision, the error under the control, the printed type and a model's briefing read them;
the schema's bound patterns and its bound descriptions' examples are held to them by tests.
`TEMPORAL_SHAPES` stays as the no-precision case.

**What a field with a precision is held to:**

- **The engine checks an answer at the field's width**, in the browser and on the replay, and
  refuses a day the calendar does not have (30 February, month 13) as `shape`, which the digits
  alone let through. A field without a precision keeps 0.13.0's check, and accepts such a day as
  it did: widening a released version's check is what this decision rules out.
- **Its bounds are written at its width**, or the document is refused (`bounds.width`), and on a
  day that exists (`bounds.noSuchDay`). The schema's patterns admit every width of the type,
  because a bound cannot see its field's precision; `validateSchema` can.
- **A `default` of another width keeps the form from opening**, as any default the field would
  refuse does (0197).
- **A computed instant is written padded to the width.** One with a non-zero digit beyond it does
  not fit, and is not stored (0189): never rounded, never cut.
- **A rule comparing it across widths refuses the publish** (`invalid_logic`): a literal not at
  its width, or two temporal fields of different shapes where either declares a precision. The
  check compares shapes, not lengths. The publish, the MCP check and the builder's authoring loop
  all apply it. **The sentence says what works for what is compared**, written on the rule's own
  reads where it is an expression: a literal at the field's width; one precision for two fields of
  one type; `timestamp()` only where both sides are a date and time, because on a time or a date it
  is an error and a `visible` rule that errors shows its field; and for a date against a date and
  time, or a time against either, nothing to write. Which day an instant falls on depends on a time
  zone the rule does not have, and a time of day names no day. The instant's first ten characters,
  offered for a date while this was built, are its day in UTC, and an instant late at night in New
  York is the next day there: a rule copied from the sentence held on the wrong day for part of the
  world, which is worse than no remedy. An empty literal, `opens != ""`, is refused too, and the
  sentence gives the test that asks whether the field was answered, on the read the rule wrote:
  `opens != null` at the top, `item.at != null` in a row, `has(stay.at)` in a group; for `==`, the
  opposite, since the answered test copied into it would turn the rule round. That corrects 0236,
  which gave `has()` for a field at the top, where it does not compile. Refusing is possible here
  where 0236 could only warn: no valid document could declare a precision before version 6, so
  nothing valid becomes invalid. A field without a precision keeps 0236's warning.

**Its control is typed**, in React and Angular, on the mask core (0125): every declared digit is
shown and typed into, a `time` as stored and a `datetime` as the person's own
`YYYY-MM-DD HH:MM:SS` and its digits. A `datetime`'s whole seconds cross the zone through `Date`;
its fraction is copied digit for digit, and never passes through `Date`, which keeps
milliseconds. The control writes only on the person's input, so a supplied value nobody touched is
submitted byte for byte, and a read-only one never writes. An entry that stops short is stored as
the text typed, which the shape check refuses, and never completed by a guess. **Angular
Material draws such a time with the default control**, as it does a masked text: 0132 is followed
rather than superseded, since a mask is the default control's there.

**A paste is decided once, by `pasteOutcome` in `@formancy/spec`,** for every control, and **a
drop is decided by it too**, as a paste over the whole field: where a drop lands is a pointer
position, which the bindings do not turn into a place in the text and no gate here could check. Read
as typing instead, through `input`, a dropped `2026-11-15T13:03:27.415Z` lost its `Z` to the mask
and was stored in Zurich an hour off. The rules:

1. a whole time, or a whole instant with `Z`, `±HH`, `±HHMM` or `±HH:MM` and a space or a `T`
   (in lower case too), pasted on its own at any width, is the answer wherever it lands; a time
   with a zone is none. An offset becomes the same instant in UTC, and a width other than the
   field's becomes the field's where that is exact (zeros padded, only zeros cut) and stays its
   own otherwise, for the shape check to refuse;
2. a paste of nothing, or of the selected text over itself, changes nothing;
3. digits that fit the mask, or text with each separator exactly where the mask writes it, are
   typing;
4. anything else changes nothing, as a key the mask cannot place does.

## Consequences

**A test run timed to the second, and a device's log to the microsecond, are collected as they
are, and come back as they went in.** A field without a precision renders, stores, validates and
diffs as in 0.13.0, and a form that never declares one is version 5 in everything but its version
line.

**What it costs:**

- **A rule using `timestamp()` cannot tell apart two answers closer than a millisecond.** The
  publish sentence offers it for two dates and times of different widths, and nowhere else, and
  it is exact only to the millisecond in this build of `@marcbachmann/cel-js`, which cuts the
  rest. Named in `SOUP-DECLARATION.md` as the library's anomaly and in arc42 §11.
- **A computed instant above precision 3 is padded, not measured.** A rule computes through
  `Date`, which keeps milliseconds, so one second after `…:56.789012Z` is stored, on a field of
  precision 6, as `…:57.789000Z`: three zeros that read like digits a device gave, and the
  `012` it started from gone. Measured on 2026-11-16 by a probe against the built
  `@formancy/core`, pinned by *from an answer finer than a millisecond keeps the millisecond,
  padded to the width* in `packages/core/src/temporal-precision.test.ts`, and named in
  `SAFETY-ANALYSIS.md`, B12.
- **A comparison through a list rule's own variable is not seen.** `steps.all(s, s.at >= startedAt)`
  publishes whatever the two precisions are, and compares as text: wrongly, if they differ.
  `@formancy/expressions` takes `s.at` for no field, as 0236 chose, and teaching it what a
  comprehension's variable stands for is what 0236 avoided. The builders' condition editor writes
  no list rule, so only a hand-written one reaches it. The advice, given wherever this is
  documented: give fields compared in a list rule one precision, or, for two dates and times,
  compare them with `timestamp()`.
- **One form's submissions can hold two widths.** Submissions never migrate, so changing a
  field's precision leaves the answers already stored at the width they were written in, and an
  export or a sort across that change mixes them. The diff calls every change to `precision`,
  its removal included, `field.changed` and lossy; it stays out of `CONSTRAINT_DIRECTION`, which
  would call a removal a relaxation.
- **The typed control has no clock picker**, looks unlike a field without a precision, and its
  shape is fixed and ISO-like rather than the person's locale.
- **What it does not keep, at its edges** (each in `SAFETY-ANALYSIS.md`, B12): a supplied value
  wider than its field shows the digits that fit, and an edit drops the rest; a wall clock that
  happens twice, on the night the clocks go back, is the earlier instant, so a one-digit edit there
  can move the answer by an hour; an instant whose local year leaves 0000–9999 shows an empty
  control.
- **A field without a precision keeps its old losses.** A version 5 `datetime` still resets
  supplied seconds to `00` when edited. Declaring a precision is the remedy.
- **The error under the control cannot tell a missing digit from a missing day.** Both are
  `shape`, and the sentence is chosen without the answer, so on an instant with a precision it asks
  for both: "Enter it as 2026-10-08 09:30:00.000, on a day the calendar has." The example is written
  as the control takes it, on the person's own clock with a space, and not in the stored form,
  whose `T` and `Z` the mask has no place for. It is an example of the form, the same digits in
  every zone, not an instant converted to the person's clock.
- **The builders followed in a second change** (see **History**). Their property panels offered
  `precision` from the first change, read from the schema; their condition editors, in this one,
  type a literal on such a field into the renderers' own control, exported from `@formancy/react`
  and `@formancy/angular` so that the author and the respondent type through one implementation,
  and write the stored answer it reports as the literal, so the rule they write is not a comparison
  across widths. The session's `canPublish` cannot say so, being the validator's verdict, which
  reads no rule's condition; publish's `crossWidthComparisons` is the check. Before that change a
  rule they wrote on a time with a precision, or on an instant with one above 0, was refused at
  publish, loudly, rather than published wrong.
- **Changing a field's precision in a builder rewrites what is written at its width, or refuses.**
  The field's `earliest`, `latest` and `default`, the text of every literal a rule compares it with
  and the value the visual editor reopens that rule from are written at the new width when that is
  the same moment: widening pads with zeros, narrowing cuts only zeros, and a time without a
  precision is `HH:MM`, which has always meant seconds 00, so dropping the seconds is exact when
  they are zero. Otherwise the change is refused and the document is left as it was, because a
  session never holds a document the validator rejects and the builder never guesses a value: a
  bound that cannot follow is refused in the validator's own sentence, `bounds.width`; a default,
  which the validator does not hold to a width, in a sentence of the builder's naming it and pointed
  at it, since left behind it was accepted and the form then refused to open; and a rule literal in
  a sentence naming the rule, pointed at that rule, which the validator does not have, since it
  reads no rule's condition. It costs a step for the author who narrows a precision on a field whose
  bound or default has a fraction: that is changed first. When a default and a bound both cannot
  follow, the default is refused first, and the bound on the next attempt. A literal that was not at
  the old width is left, as it was a misshapen literal before. A comparison through a list rule's
  own variable is not seen here, as it is not seen at publish, so it stays at the old width. Saved
  examples (0166) are not rewritten; one that stops holding is named by publish's example warnings,
  as today. A field inside a page is found by its data path, which has no page in it. **Two temporal
  fields compared with each other** are refused, not rewritten: no edit to one changes the other, so
  a change that would split a pair written in one shape is refused naming the other field, and the
  author removes the rule, changes both and writes it again; a pair already split, or one that stays
  alike (a date and time between 0 and none), is not refused. **Changing between two precisions is
  one step**, by typing over the number: the panel reads a cleared box as removing the precision,
  which is exact when nothing written at the field's width has digits the removal would drop (a
  time's seconds and fraction, a date and time's fraction), and otherwise refused, leaving the old
  precision in place.
- **A document declaring version 6 cannot be read by 0.13.0 or earlier**, whether or not it uses
  `precision`, which refuses it as a validation error, as at every version; and this source writes
  `"6"` for every new form.

## Alternatives considered

**One wider shape for all of version 6**, nine digits always and a time always with seconds.
Rejected: every answer changes width, so a form republished from 5 to 6 mixes widths in one export
and one sort; every typed answer carries `.000000000`; and the released types would change meaning
by document version.

**Letting an unedited value pass unchecked**, so a machine's digits survive whatever the field
says. Rejected: the server cannot tell an unedited value from a forged one, and a value that skips
the shape check skips the bound with it, which is 0067's hostile-payload path.

**Carrying the digits without showing them.** Rejected by Daniel (2026-11-15): an edit to the
minute would reset seconds the person never saw.

**The browser's own time control with `step`**, for a field with a precision. Rejected by Daniel
(2026-11-15): it is not the same in every browser — as far as known, and not measured here, the
iPhone's picker offers no seconds — only Chromium is gated, and an HTML time string stops at three
digits, so a six-digit value could never be shown whole.

**Material's own typed time.** Planned in the design, and dropped when built: a typed control is a
mask, and 0132 gives a mask to the default control in a Material form. One policy for one mask core.

**A paste read once per control**, or kept as typed text the shape check refuses. Both tried while
building: three controls reading one paste three ways is 0091's silent divergence, and holding text
nobody could have typed showed an empty control under an error. Ignoring a paste that is neither an
answer nor typing is what an impossible keystroke already does, and it never stores a combination
of pasted and existing digits that nobody wrote.

**Rounding to the field's width**, for a computed instant or a paste. Rejected: a rounded value is
a reading the device never gave, and the next sort places it wrongly. Exact or refused.

**Each builder binding its own typed box**, a local copy of the mask's handling in each condition
editor, mirroring the renderers'. Built first and replaced: a paste and a drop are decided by
`pasteOutcome`, but where the caret goes and what a deletion removes are each control's binding,
and two more copies of that binding are 0091's silent divergence again. Exporting the renderers'
control makes it public surface in `@formancy/react` and `@formancy/angular`, which is what it
costs; the author and the respondent type through one implementation, which is what it buys.

**A condition row holding the typed digits**, converted to the instant when the rule is written.
Built first and replaced: a pasted or dropped instant became the author's clock in the row, and on
the night the clocks go back that clock names two instants, so the later 01:30Z came back as the
earlier 00:30Z. The row holds the stored answer the control reports, as the renderer's field does,
and only the control converts, on the person's input.

**Rewriting both fields of a compared pair**, or a command that changes both at once. Rejected:
the author changes one field's precision and would find another field changed that they did not
touch, its bounds, default and rules carried too, with refusals of its own to explain; and one
change cannot always say which precision the author meant the pair to share. **Allowing the change
and leaving the rule to publish** was rejected too: the builder would hold a document it knows
publish refuses, the refusal far from the box that caused it, which is what carrying the precision
exists to stop. Refusing, naming the other field, costs the author removing the rule, changing
both and writing it again.
