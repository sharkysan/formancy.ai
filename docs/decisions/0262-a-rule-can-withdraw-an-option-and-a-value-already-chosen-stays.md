# 0262 — A rule can withdraw an option, and a value already chosen stays

- **Status:** accepted; `@formancy/server` refusing such a document for want of roles, and the
  admin's fill pane building its engine with none, superseded in part by [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md)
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
  - **`packages/spec/src/diff.test.ts`**, *an offered rule, compared across versions*: *is one rule
    per option, so dropping one of two is reported as removed* failed while a rule's identity left
    its option out; *says which option each change is about, under a path of its own* failed while
    every offered rule on a field had one path and a sentence naming no option, reading "A offered
    rule".
  - **`packages/expressions/src/check.test.ts`**: *allows the clock and hasRole() in an offered
    expression, and refuses random()* and *requires an offered expression to answer true or false,
    and says so in English*, both failing before the kind had a policy, and the second again while
    the sentence read "A offered expression".
  - **`packages/core/src/offered.test.ts`**. Against an engine whose offered rules withdraw nothing,
    re-run 2026-12-14, these fail: *withdraws its option while its expression is false, and offers it
    while it holds*, *that cannot be evaluated withdraws nothing*, *leaves a value already chosen as
    it is*, *neither refuses nor clears a withdrawn value set directly, on either side*, *follows the
    answers it reads, with a new snapshot when what it withdraws changes*, *keeps the withdrawn list
    itself when the field is rebuilt for another reason*, *next to another on the same field
    withdraws each option by its own condition* and *is worked out in a form opened read-only, which
    shows the stored value*. *That cannot be evaluated withdraws nothing* failed too with a rule that
    errors made to withdraw its option; *keeps the snapshot across a pass that changes nothing it
    withdraws* with every target reported changed on every pass; *keeps the withdrawn list itself
    when the field is rebuilt for another reason* with a new list made on every pass; and *is every
    option, as the same list, when nothing is withdrawn* with `withoutWithdrawn` filtering an empty
    list. *Neither refuses nor clears a withdrawn value set directly, on either side* pins the cost
    below, for a client's `setValue` and a server-mode engine's `initialValue`.
  - **`packages/core/src/prepared-form.test.ts`**: an offered rule is among *a rule of every kind*,
    which two engines over one prepared form agree on, and *two engines from one prepared form
    withdraw options by their own answers* failed with what the rules decided kept beside the
    compiled rules, shared by every engine built from them.
  - **`packages/renderer-suite/src/behaviours/offered.ts`**, run against each renderer, and against Material by
    **`packages/angular/material/src/offered.test.ts`**, one case per control: React's select, typeahead, radio group, list of ticks and tag picker, the same
    five of Angular's, and Material's select, radio group and group of ticks. Each *is not drawn
    while the rule's condition is false* case failed before the controls read `withdrawn`; each *the
    field already holds is drawn, chosen* case failed in React with `withoutWithdrawn` made to drop
    a withdrawn option the field holds. *A held, withdrawn box unticked hands the focus to the box
    drawn beside it* and *hands it to the group when no box is left drawn*, the second with an axe
    pass by the conformance suite's rules, failed in React's list of ticks, Angular's and Material's
    while focus fell to the page, and *the conformance driver, asked what a choice offers, refuses a typeahead and a tag
    picker* in both drivers while `optionsOf` answered an empty list. In
    **`sourced-ticks.ts`** beside it, *unticking a held row the source does not list hands the focus to
    a box still drawn*, failed in both before the same change.
  - **The conformance case `offered option`** — `packages/conformance/fixtures/offered-option.json`,
    named *an option a rule withdraws is not offered, and an answer that holds it keeps it* — run by
    React's, Angular's and Material's drivers. It failed in all three with `withoutWithdrawn` made
    to offer every option, and again in each with its radio group alone drawing every option, at the
    step where the radio group is answered otherwise. It fails for a driver without `optionsOf`,
    saying so. The drivers tick a list of ticks and read what a choice offers by accessible name: with
    the labels of React's or Angular's boxes rotated, one option's name on another's box, *several
    answers from one list, stored in the list's own order* and this case fail, where they passed
    while the drivers matched boxes by their stored value.
    **`packages/conformance/src/runner.test.ts`** and **`validate.test.ts`**, *expectOptions*, failed
    before the step existed, and *is refused for a choice drawn as a typeahead or a tag picker, or
    listed by a source* before the validator refused those.
  - **`packages/builder-core/src/logic.test.ts`**, *an offered rule the editor composes*, and
    **`rules-overview.test.ts`**, *for an offered rule, whether its option is offered now* and *when
    an offered rule cannot be decided*, each failing before builder-core knew the kind; and both
    builders' **`logic-panel` tests**, *an option offered*, whose two cases writing and forgetting
    the option failed in each before the panels had the picker, and whose *lists each rule with its
    option, and removes the one its button names* failed in each while two offered rules on one
    field were two identical rows with remove buttons of one name.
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
spec 7: `{ "target": "delivery", "kind": "offered", "option": "express", "cel": "country != \"DE\"" }`.
While the expression is false the option is *withdrawn*, out of what can be newly chosen. Positive,
as `visible` is: the rule says when the option is there. Offered to one viewer and not another, it
reads who is viewing: `{ "target": "status", "kind": "offered", "option": "rejected", "cel":
"hasRole(\"admin\")" }`, which needs the viewer's roles wherever the document is built, the server
included (below).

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
so dropping one of two is a removed rule rather than none, and each change has a path of its own,
`logic.rules.status.offered.rejected`, and a sentence naming the option. Every change to an offered
rule is `lossy`, as a change to any rule is: no stored answer converts or is lost, but which
answers a person may newly choose has changed.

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
directly reads what is offered now. A list of ticks whose held, withdrawn box is unticked hands the
focus to the box drawn beside it, the next or else the one before, and with no box left to the
group itself, named by its legend and focusable, out of the Tab order, only while it holds no box —
since focus on a box that goes would fall to the page (WCAG 2.4.3); a held row a source no longer
lists, unticked, goes the same way and now does the same. A list whose source the deployment lacks
also holds no box, but it draws the sentence saying so, and focus moved by the group's id lands on
that sentence (0221), so the group is not made focusable while the sentence is there
(`packages/renderer-suite/src/behaviours/control-id.ts`, which failed when it was).

**The builders write it with the condition editor**, as "Offer an option when", with a second
select for which option, holding nothing until the author picks one, and listing only the options
the validator would take — the field's own, none another offered rule there names yet. The kind is
offered only on such a field. A listed rule shows its option by its label, and its remove button
says it, so two on one field are told apart. The rules overview says, by the option's label,
whether it is offered now and why.

**The conformance suite reads what a control offers**, with an `expectOptions` step and the
driver's `optionsOf(path)`: the options a select, a radio group or a list of ticks draws, in order,
found by role inside the control its accessible name finds, each read by its own accessible name and
said as the value the document gives that label ([0034](0034-accessible-name-only.md)) — never by
the value it stores, which a renderer could put on the wrong box. A typeahead, a tag picker and a
list from a source draw no list a driver can read so: the validator refuses the step on them, and a
driver asked anyway throws rather than answer an empty list. The drivers tick a list of ticks by
each option's name, and refuse to tick a box that is not drawn, so a withdrawn value cannot be
ticked by a step either.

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
- **A rule asking for a role needs the roles everywhere.** An offered rule calling `hasRole` makes
  the document one that calls it (0261), so every engine built over it needs `roles` — the
  server's replay and publish included, though the server never uses what an offered rule decides.
  `@formancy/server`, which has no option for roles, refuses to publish such a document until it
  can supply them; a deployment composing `@formancy/server-core` hands its own. Exempting offered
  rules from that reading in server mode was measured at +0.038 kB on 2026-12-14, within the
  budget, and is not done, because it would not make such a document usable. The publish gate,
  `publishing.ts` in server-core, builds its engine in client mode, so the document would still
  be refused there; and moved to server mode, it would let through a document that then fails to
  open where formancy fills it in: the admin's fill pane, `fill-pane.tsx` in `apps/admin`, builds
  a client engine with no roles, which refuses a document calling `hasRole`. One
  rule — every engine over a document calling `hasRole` needs roles — keeps the refusal in one
  place, before anything is published.

  > **Superseded in part by [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md):** `@formancy/server` given `senderRoles`
  > supplies them — the sender's to the replay, none held to the publish gate — and publishes such a
  > document; given none, as the image is, it refuses it as said here. The admin's fill pane builds
  > its engine with the roles the server hands out with the form. The rule itself stands: every
  > engine over such a document needs roles, and an offered rule is not exempted on the server.
- **A withdrawn value, once changed, is gone.** A person holding a withdrawn value who chooses
  another cannot choose the withdrawn one back; that is what withdrawn means, and a host wanting
  otherwise keeps the rule true for them.
- **`FieldSnapshot` gains a required member**, so a snapshot built by hand — a fake in a host's
  test — does not compile until it gives `withdrawn`; and a conformance driver without `optionsOf`
  fails the new case, saying so. MIGRATIONS says what to change.
- **Size.** `@formancy/core` measures 19.859 kB brotli, 0.324 kB more, leaving 0.141 kB of its
  20 kB budget; §9.3 has the parts. `withoutWithdrawn` is 0.087 kB of it and only renderers call
  it, but it stays in the index beside `inOptionOrder` and `ticked`, the functions a control draws
  its options by: `@formancy/core/words`, the one other entry both renderers load, holds what a form
  says, and moving one of the three would split that family across entries for its own reason to
  change. `@formancy/react` measures 17.887 kB, 0.158 kB more, of which 0.137 kB is the focus a
  list of ticks hands on, to the box beside it or, with none left, to its group (re-measured
  2026-12-16).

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
