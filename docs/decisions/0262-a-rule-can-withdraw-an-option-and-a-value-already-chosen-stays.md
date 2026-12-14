# 0262 — A rule can withdraw an option, and a value already chosen stays

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/spec/src/offered-errors.test.ts`**, every case of which failed before the kind
    existed: an offered rule naming one of a select's, a radio group's or a list of ticks' own
    options is valid in a version 7 document and refused in a version 6 one; without an option, or
    with an empty one, it is refused at the option, and an option on any other kind is refused; a
    misspelt value, a field with no options, a select or a list of ticks whose options come from a
    source, a ranking and a matrix are `rule.unknownOption` at the option; a field in a repeater's
    rows is `rule.offeredInRow` at the target; two rules naming different options are valid and two
    naming the same are `rule.duplicate`, in a sentence saying one per option. *On a list of ticks
    whose options come from a source is refused, though it lists the value* and *offerableOptions
    are a choice field's own* failed again with the source check taken out of `offerableOptions`.
  - **`packages/spec/src/diff.test.ts`**, *an offered rule, compared across versions*: dropping one
    of two offered rules on one field is `rule.removed`, which failed while a rule's identity left
    its option out and the two rules counted as one.
  - **`packages/expressions/src/check.test.ts`**: *allows the clock and hasRole() in an offered
    expression, and refuses random()* and *requires an offered expression to answer true or false*,
    both failing before the kind had a policy.
  - **`packages/core/src/offered.test.ts`**, eleven of whose cases failed against a stub before the
    engine evaluated the rules. *That cannot be evaluated withdraws nothing* failed with a rule that
    errors made to withdraw its option; *keeps the snapshot across a pass that changes nothing it
    withdraws* with every target reported changed on every pass; *keeps the withdrawn list itself
    when the field is rebuilt for another reason* with a new list made on every pass; and *is every
    option, as the same list, when nothing is withdrawn* with `withoutWithdrawn` filtering an empty
    list. *Neither refuses nor clears a withdrawn value set directly, on either side* pins the cost
    below, for a client's `setValue` and a server-mode engine's `initialValue`, and *is worked out
    in a form opened read-only* what such a form does with one.
  - **`packages/react/src/offered.test.tsx`** and **`packages/angular/src/offered.test.ts`**, one
    case per control: React's select, typeahead, radio group, list of ticks and tag picker, the same
    five of Angular's, and Material's select, radio group and group of ticks. Each *is not drawn
    while the rule's condition is false* case failed before the controls read `withdrawn`; each *the
    field already holds is drawn, chosen* case failed in React with `withoutWithdrawn` made to drop
    a withdrawn option the field holds.
  - **The conformance case `an option a rule withdraws is not offered, and an answer that holds it
    keeps it`**, `packages/conformance/fixtures/offered-option.json`, run by React's, Angular's and
    Material's drivers. It failed in all three with `withoutWithdrawn` made to offer every option,
    and fails for a driver without `optionsOf`, saying so. **`packages/conformance/src/runner.test.ts`**
    and **`validate.test.ts`**, *expectOptions*, failed before the step existed.
  - **`packages/builder-core/src/logic.test.ts`**, *an offered rule the editor composes*, and
    **`rules-overview.test.ts`**, *for an offered rule, whether its option is offered now* and *when
    an offered rule cannot be decided*, each failing before builder-core knew the kind; and both
    builders' **`logic-panel` tests**, *an option offered*, whose two cases writing and forgetting
    the option failed in each before the panels had the picker.
  - **`apps/playground/src/starter.test.ts`**, *demonstrates an option a rule withdraws*, and
    **`wizard.test.ts`**, *every rule kind*, both failing before the starter carried the rule.
  - **`apps/docs/src/size.test.ts`**, whose ceiling for `engine.ts` came down with the template walk
    moved out of it, and **`apps/docs/src/bundles.test.ts`**, which holds core to its budget and
    §9.3 to the figures measured here.

## Context

A choice is often not the same choice for everybody. A status an administrator may set to
*rejected* and a reviewer may not; a delivery option not offered to one country. A document could
hide a whole field with a `visible` rule and could not hide one of its options, so a host did it
outside the document: a second document per viewer, or its own filter over the options. Either
way the server's replay and the builders could not see it, and two documents drifted.

Three earlier decisions shape this one. A `visible` rule that errors shows its field
([0022](0022-fail-open-fail-closed.md)), so a broken rule never takes something away. A rule may
ask who is filling the form in, `hasRole`, from spec 7
([0261](0261-a-rule-can-ask-who-is-filling-the-form-in.md)), which is what most such rules will
read. And a document's rules are compiled once into a prepared form
([0260](0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)), where a new kind
is compiled with the others.

The case the design turns on is the record somebody else set. An administrator rejects a request;
a reviewer opens it to add a note. *Rejected* is not on offer to the reviewer, and the record holds
it. A rule that cleared the value, or a control that dropped it from the list, would show the
reviewer an empty status and store that emptiness with the note.

## Decision

**An `offered` rule keeps one of its field's own options on offer while its expression holds**, in
spec 7: `{ "target": "status", "kind": "offered", "option": "rejected", "cel":
"hasRole(\"admin\")" }`. While the expression is false the option is *withdrawn*, out of what can be
newly chosen. Positive, as `visible` is: the rule says when the option is there.

**A rule that cannot be evaluated withdraws nothing**, as a `visible` rule that errors shows its
field. A broken rule leaves the choice where it was rather than taking it from somebody.

**A value already chosen stays.** The engine never clears or refuses a withdrawn value: it is
stored, kept on every pass, submitted and accepted. A control leaves a withdrawn option out of what
it lists, except the field's own value — one answer, or any of a list of ticks' several — which it
still lists, chosen. So the reviewer sees *Rejected*, selected, and saves the note without touching
it. Once a list of ticks' withdrawn box is unticked it goes, like any option not on offer.

**`FieldSnapshot.withdrawn`** says which option values are withdrawn now: one frozen empty list,
shared, when none is, and a list replaced only when what it says changes, so the snapshot keeps its
identity across a pass that changes nothing there. `withoutWithdrawn(options, field)`, exported
from `@formancy/core`, is what a control draws by — every option but the withdrawn ones, except
those the field holds, and the same list when nothing is withdrawn — so the renderers make the
decision once, in one place.

**Where.** The `option` property, 1 to 200 characters, is required on an offered rule and refused
on every other kind (`shape.required`, `shape.notAllowed`). It names one of the options a dropdown,
a radio group or a list of ticks lists itself, with no `optionsSource`: a value it does not list, a
field with a source — a list of ticks listing the value beside its source too — or a ranking's or a
matrix's, which use every option, is `rule.unknownOption` at the option. A field in a repeater's
rows is `rule.offeredInRow` at the target: an option is offered on a field of the form, not row by
row. `offerableOptions`, exported from `@formancy/spec`, is what the validator and the builders'
pickers both read.

**One rule per option.** Two offered rules on one field naming two options are two rules; two
naming the same option are `rule.duplicate`, whose sentence now says a field carries one rule per
kind and, of offered rules, one per option. `diffSchemas` keys an offered rule by its option too,
so dropping one of two is a removed rule rather than none.

**Its expression is held to what `visible`'s is**: the clock and `hasRole` may be read, `random()`
may not, and it answers true or false. An option offered on a coin toss would be on offer one
moment and gone the next, with nobody able to say which a person saw.

**It is worked out every pass, after the rules that write values and decide visibility**, against
the same values, in a module of its own, `offered-options.ts`: nothing else waits on it, since it
writes nothing. A form opened read-only works it out too, as it does every rule deciding what is
drawn ([0258](0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)), and shows
the stored value, withdrawn or not.

**Every control choosing from a field's own options honours it**: in React, Angular and Angular
Material, the select, the typeahead — where a withdrawn option is not found by typing either — the
radio group, the list of ticks and the tag picker. A control reading the document's options
directly reads what is offered now.

**The builders write it with the condition editor**, as "Option offered", with a second select
for which option, holding nothing until the author picks one, and listing only the options the
validator would take — the field's own, none another offered rule there names yet. The kind is
offered only on such a field. The rules overview says, by the option's label, whether it is
offered now and why.

**The conformance suite reads what a control offers**, with an `expectOptions` step and the
driver's `optionsOf(path)`: the option values a select, a radio group or a list of ticks draws, in
order, found by role inside the control its accessible name finds
([0034](0034-accessible-name-only.md)). The drivers fill a list of ticks from the boxes drawn
rather than the document's options, so a withdrawn value cannot be ticked by a step either.

## Consequences

**What it buys.** One document serves every viewer: the option a viewer may not choose is not
offered, in the document, where the builders show it and the rules overview explains it. A record
holding a withdrawn value opens showing it, and is saved without anybody re-choosing it.

**What it costs.**

- **It is presentation, not access control.** Nothing refuses a withdrawn value: set with
  `setValue`, handed in as a draft, or posted to the server, it is stored and passes validation,
  and the server's replay accepts it. A host that must refuse it refuses it in its own
  authorisation, which can tell a changed value from a kept one; a `validate` rule saying the same
  as the offered one cannot, and would refuse the reviewer's note on the administrator's
  *rejected*. *Neither refuses nor clears a withdrawn value set directly* pins it, and
  SAFETY-ANALYSIS A17 says what it means for an integrator.
- **Static options only.** An option a source provides cannot be withdrawn: the rule is checked
  against what the document lists, and a source's rows are not known until it answers. A source
  that should offer less to some viewers is told so itself, through `optionsReads` (0252) or the
  host's own knowledge of who is asking.
- **One rule per option.** Withdrawing four options is four rules, each with its own condition,
  even when the conditions are the same.
- **Not in a repeater's rows.** A row's field cannot carry one.
- **A withdrawn value, once changed, is gone.** A person holding a withdrawn value who chooses
  another cannot choose the withdrawn one back; that is what withdrawn means, and a host wanting
  otherwise keeps the rule true for them.
- **`FieldSnapshot` gains a required member**, so a snapshot built by hand — a fake in a host's
  test — does not compile until it gives `withdrawn`; and a conformance driver without `optionsOf`
  fails the new case, saying so. MIGRATIONS says what to change.
- **Size.** `@formancy/core` measures 19.859 kB brotli, 0.324 kB more, leaving 0.141 kB of its
  20 kB budget; §9.3 has the parts.

**What it does not do.** It does not make a choice depend on data a document cannot read, and it
does not hide that an option exists: the document lists every option, and anybody reading it, or
the browser's copy of it, sees them all.

## Alternatives considered

**The host rewriting the options per viewer**, a document per role or a filter in its own markup.
It needs nothing new, and is what hosts did. The server's replay cannot see it, the builders cannot
show it, and two documents for one form drift the first time one is edited.

**A condition on the option itself**, `{ "value": "rejected", "label": "Rejected", "visible":
"hasRole(\"admin\")" }`. It reads well beside the option. But it puts an expression inside the
model, where nothing else has one: every reader of expressions — the compile into a prepared form,
the version checks, the rules overview, the diff, the builders' condition editor — walks
`logic.rules`, and each would need a second place to look.

**An expression answering the list on offer**, one rule per field. It is shorter for many options.
It needs a list-typed result checked against the options, a misspelt value inside a string
expression that the validator cannot see, and a failure that withdraws everything or nothing, where
one rule per option fails open for its option alone.

**Withdrawing when the expression holds**, the negative. It reads as "hide this option when", and
fails open the wrong way round: a broken rule would withdraw nothing either way, but a positive
rule's failing open and a `visible` rule's are then the same sentence, which is easier to hold.

**Clearing a withdrawn value**, as hiding a field clears its answer. It would empty a record
somebody else set, the moment somebody else opened it.

**Refusing a withdrawn value on submit.** It would make the option access control, and refuse a
record holding a value set by somebody allowed to set it whenever anybody else saved it — the
reviewer's note would fail on the administrator's *rejected*. Refusing only a *changed* value needs
the value before the change, which a submission does not carry.
