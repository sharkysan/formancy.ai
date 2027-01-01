# Software failure mode analysis

What this software can do wrong, how each failure could arise, and what in the
design constrains it.

**This is not a risk management file.** It assigns no severity, no probability
and no acceptability, because those are properties of a device in a use
context, not of a component. A failure that is an inconvenience in a newsletter
sign-up may be significant in a clinical intake form, and only the manufacturer
knows which. Read [`MDR-CONTEXT.md`](MDR-CONTEXT.md) for the boundary.

It is written to be usable as an **input** to an ISO 14971 analysis: each entry
names a software failure mode precisely enough that a manufacturer can trace it
to a hazardous situation in their own device.

## How to read the table

**Constraint** names what in the repository prevents or limits the failure, and
is a claim you can check. **Residual** says what is still possible, stated
plainly. Where a constraint is a design decision, it links to the record that
explains why it exists.

**Which renderer.** *Both renderers*, in what follows, are React's and Angular's, the two there were through `0.17.0`. Vue's
(`@formancy/vue`, [0305](../decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md))
is there from `0.18.0`. A constraint held by the conformance fixtures or by a case in `packages/renderer-suite`, run against
each renderer, is held in Vue's as well, since every one of them runs there and none is skipped. One held by a test of React's or
of Angular's own, or measured in a browser, says nothing of Vue's unless Vue is named. What the engine or the server constrains is the
same under each.

---

## A — Wrong data is accepted

### A1. A submission is accepted that violates the form's own rules

*How it arises:* a client is modified, or a request is made directly to the
API, bypassing browser-side validation entirely.

*Constraint:* the server rebuilds the engine from the exact version the client
declared and revalidates every rule on every field
([0030](../decisions/0030-never-trust-client-state.md)). Client validation is
treated as a user-experience feature and never as a check. Verified by an
integration test that posts directly to the API.

*Residual:* a rule the form author did not write is not enforced by anything.
The software validates what it was told to validate.

*And an answer that contradicts itself.* An option marked `exclusive` — "None of these" — is
chosen alone or not at all ([0199](../decisions/0199-an-option-can-be-chosen-only-on-its-own.md)): a list holding it with
another option is refused with `exclusive` by the engine, browser and server alike, and no
control produces one, because every control computes its next list with core's `ticked`.
Verified by `packages/core/src/exclusive.test.ts`,
`packages/renderer-suite/src/behaviours/exclusive-option.ts`, run against each renderer, and
Material's case in `controls.test.ts`.

*And what a check of the deployment's refused, which through `0.17.0` it stored.* A `check` rule names a validator that only the
deployment can answer: whether a customer is known, a number is assigned. Its answer was drawn beside the field and decided nothing.
`submit()` took the form with it, in the browser and on the server; the server asked only about what its own rules had worked out,
and did not heed the answer, since a check was asked where an answer is written and the replay is handed its answers; and a check of
a list, of a list's column or of a group was asked nowhere. One that failed or that nobody
supplied, which [0086](../decisions/0086-a-check-is-named-and-answered-elsewhere.md) has fail closed, stored the answer like any
other. From `0.3.0`, which brought checks. The case that was named as holding the server's half held it for an expression alone. Now
a check's answer is one of the field's errors wherever the engine asks whether a form is right, it is asked about every answer an
engine is handed, for each row and for a group as a whole, after the rules have worked out what follows from the answers, and a
publish names the checks this server does not have. Verified by
`packages/core/src/checks.test.ts`, whose cases about this failed against the engine before, and by *a check, asked on the server* in
`packages/server-core/src/submitting.test.ts`, which sends an answer the check refuses, one it cannot be asked about, and asserts that
nothing is stored. *Residual:* an answer of a hidden field that keeps it (`clearOnHide: false`) is stored whatever a check, or a
`validate` rule, says of it, and whoever sends a response can answer so that the field is hidden. A browser does not wait for an answer that is still out unless the host awaits `settle()`, so a form can
be sent before it comes; the server waits, and has the last word where the rule has it ask. A rule that says `"runsOn": "client"` is
checked nowhere else. What was stored before is not looked at again.

*And what it is told about a repeater, which until 2026-10-18 it did not check.*
The engine validated fields, and a repeater is not one: its `maxItems`, `required`
on it, and a `required` or `validate` rule whose target was the repeater were
accepted at publish and evaluated nowhere, in the browser or on the server. A
submission with more rows than `maxItems`, or none where the repeater was
required, was stored, and a rule aimed at the repeater failed open where A5 says
validation fails closed. A repeater is now validated as a field is
([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)): its rows
against `minItems` and `maxItems`, `required` as at least one row, a `required` or
`validate` rule aimed at it, and rows that are not a list of objects as `type`.
Verified by `packages/core/src/repeater-bounds.test.ts`, and on the server by
`packages/server-core/src/repeater-bounds.test.ts` and the *a repeater's rows,
posted straight at the API* block of `packages/server/src/server.integration.test.ts`,
which post too many rows, none, and rows a rule forbids straight at the API and
assert each refused with the engine's code and nothing stored; each failed against
the engine before the change. A form version published before carries the same
document and is enforced from now on, so a submission it would have stored is
refused. A rule on a field inside each row, or on a field beside the repeater that
reads `size()` of it, was always evaluated as any other.

*And a rule about a whole group, which was told nothing through `0.19.0`.* A `validate` or a `required` rule whose target is a **group** was accepted by the validator and offered by both
builders, and the engine evaluated it nowhere, in the browser or on the server: what a rule finds wrong is an error of a question or of a list, and a group is neither. The
response was stored whatever the rule said, which is this hazard. Run on 2026-12-27 with a `validate` rule that is always false and a `required` one that is always true, each on a
group: `submit()` reported the form as valid. From `0.20.0` a `validate` rule about a group is asked on both sides, and what it finds is said at each question of the group that is
shown ([0323](../decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)); a form published before is held to its rule from the upgrade. Held by
`packages/core/src/group-rules.test.ts`; the cases that say that a response is refused, where and by which side failed before.

*Residual:* such a rule is not asked where nothing of the group is shown, because the group is hidden or because each thing in it is, as a rule about a hidden question is not. A text, or an answer that is of the
type `hidden`, counts as shown, and then the rule is asked and refuses. Whoever sends a
response can answer so that all of it is hidden, and an answer that is kept while it is hidden (`clearOnHide: false`) is stored whatever the rule says. A rule that has to hold in any case is
about a question that is always shown.

*Residual:* `required` on a group or a page, and a `required` rule about a group, still ask for nothing, since the format does not say whether one of the questions is meant or each
of them. No builder offers it, and a publish names each one it finds in a warning, which does not stop it. **A manufacturer looks for them in the forms that are published already**,
and marks the questions that have to be answered.

*Residual:* `minItems` is met rather than refused. A submission with fewer rows is
topped up with empty rows, as the browser opens the form
([0023](../decisions/0023-model-properties-in-engine.md)), and is refused only if a
field in those rows is required. A form whose minimum means "this many answers"
rather than "this many rows" has to say so with `required` on the row's fields.

### A1a. An answer is stored in a shape its field cannot hold

*How it arises:* a request made directly to the API posts an object, a number or a
list for a field whose answer is a string, or the reverse.

*Constraint:* the format states each field type's answer as data — `ANSWER_KINDS` in
`packages/spec/src/answers.ts` — and the engine checks every answer against it before any
constraint reads it, in the browser and on the replay alike
([0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md)). A value of another
shape is refused as `type`. `null` means unanswered only for a single answer; a list is
empty as `[]` and a matrix as `{}`, and an empty string is an answer only to a text field.
A group's value is an object, or it is refused, at the top level and in every row. Shape is
checked whether or not a field is shown: a field a rule hid but kept (`clearOnHide: false`)
is not validated, but its stored value is refused if it has the wrong shape. A `static` field
collects nothing, so a value handed in for one is dropped. Verified by
`packages/core/src/answer-shapes.test.ts`, which posts a value of the wrong shape at every
answering type, and on the server by *refuses an answer of the wrong shape on a field with
no constraints* in `packages/server-core/src/use-cases.test.ts`, which failed against the
engine before the change with the object stored.

Until 2026-10-26 the shape was read only by a constraint that needed it. A `number` with no
`min`, `max` or `step`, a `text` with no length, pattern, format or mask, and every
`hidden`, `richtext` and optional `checkbox` were stored as whatever was posted: every
release up to `0.7.0`, read from their engines' code. A form version published before is
enforced from now on, so a submission it would have stored is refused.

*Residual:* what a field's answer *holds* beyond its shape is each constraint's own check,
as before: a `text` field with no constraints accepts any string, of any length up to the
request body cap. Submissions stored before the change are not re-examined, and may hold
an answer of another shape.

### A2. Client and server disagree about whether a submission is valid

*How it arises:* the classic split-implementation defect — two codebases
implementing the same rules, drifting apart over time.

*Constraint:* structurally prevented rather than tested against. The *same
compiled engine* runs in the browser and on the server
([0006](../decisions/0006-one-engine-build.md)), and it reads no ambient clock
or random source, so a replay is byte-identical
([0019](../decisions/0019-injected-capabilities.md)). An engine constructed
without a capability source throws rather than falling back to `Date.now()`.

*Residual:* a validate rule marked `runsOn: "client"` is by definition not
enforced on the server, and whoever authors rules has to understand that. Every
other validator runs in both places
([0043](../decisions/0043-runs-on.md)).

The same engine is not the same history. The replay builds an engine from the answers once; the
browser reached them answer by answer, and what an engine keeps between passes can differ by the
road. Until 2026-11-26 a field on a page a `skip` rule walks past, with a `visible` rule of its own
that showed it, was hidden by one switch the two shared: the browser's next pass re-ran the rule
and showed the field again, so a required one was refused in the browser, on a page nobody could
reach, where the replay of the same answers accepted it. A skip and a rule now hide apart,
either one hiding the field
([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). Verified by
`packages/core/src/skip.test.ts` (*stays hidden while the page is skipped, whatever a rule of its
own says*). And the replay judges what the browser judged about a skipped page: its answers stay
in the value the browser sends and the server replays, and are left out only of what the server
stores ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). A first repair left them out
of the value instead, and measured on 2026-11-27 the browser accepted what the replay refused, and
asked what the replay dropped. Held by the cases under *the replay of what the browser hands over*
in `packages/core/src/skip.test.ts`, which reach each state answer by answer in the browser,
replay exactly what it hands over and ask for the same verdict, pages and stored value.

Since 2026-11-27 the road is also chosen at random. `packages/core/src/replay.test.ts` walks every
form it lists, each holding a road the engine has got wrong or one beside it: answers to what is
shown, enabled and the person's to give, rows added and removed where the buttons allow, up to thirty
steps. After each walk it builds the replay from a JSON copy of `value()`, as the server receives
it, and asks for the same verdict, errors, pages walked past and stored value, and the same value,
visibility, requiredness and disabledness of every field. It fails against the engines before
#358 and #363, against one that leaves a skipped page's answers out of `value()`, and against one
whose server ignores `disabled` rules. The seed is random on every run, and a failure prints it
with a walk shrunk from the one that broke it. It walks those forms with the answers it
lists and compares those readings, and nothing more:

- **No row moves, no page navigation**, and no field type or rule kind none of the forms holds;
  a walk that would reach a field of a type it has no answers for refuses to run rather than
  leave the field alone.
- **Not a disagreement both sides share.** A rule wrong in the browser and on the server alike
  agrees with itself.

**A body whose rows carry no `_id` is judged as the same body with them.** The browser sends each
row's `_id`; a client of the HTTP API need not, and the engine gives such a row an id as it opens.
That write reaches the listener that runs a pass, so such a body is settled one pass further than
the same body with ids — found 2026-12-12. A pass over answers the pass before settled changes
nothing, and the same walks hold it: after each, the body, with some of its top-level answers left
out, is replayed with its row ids and without them, and every reading above compared. Every form
agreed at 1,000 runs, measured 2026-12-13; against an adoption that kept a row's id and dropped its
answers, three failed within a few runs. Held by *a body whose rows carry no ids replays as the
same body with them* in `replay.test.ts`. It shows that the two bodies are judged alike, not that a
body a client builds by hand is judged as a browser would judge it: every body it replays began as
a browser's.

Until 2026-12-12 the walks gave no number `null`, which a control writes for an emptied box,
because **a computed rule that could not be worked out kept in the browser what it last wrote**,
while the replay, which works every computed value out again, held nothing — A3's accepted
residual. It was more than a figure on the screen. Given `null`, the walks failed against `main` on
2026-12-12 on each form that reads a number into a computed rule, the payment page among them: a
quantity of 0 and then emptied, the browser walked past the payment page by a total kept at 0 and
accepted, while the replay showed the page and refused the response for want of a card number,
**an error on a page the browser did not show**. A computed rule that cannot be worked out now holds
nothing, in the browser as on the replay
([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)), and the
walks give numbers `null`. Their form *a group hidden as the form opens, its default and suggestion
read by rules that err once it is cleared* holds the first pass's road, below; against the engine
before it failed on a walk of one step that changes nothing, the browser refusing for want of a
receipt that a fee kept at 60 required and the replay accepting. Against this engine every form
agreed at 300 runs and twice at 4,000, measured 2026-12-12.

Until 2026-12-11 **a rule reading an answer that a hiding clears in the same pass decided as
though it were still there**, in every release through `0.14.0` — found by those walks on
2026-11-27, against `main`, and read from `0.1.0`'s engine. The rules of a pass read the answers as
the pass began; a `visible` rule's clear reached the store, not what the pass read, and nothing ran
the pass again for it. In the browser whatever the cleared answer decided stayed decided, while the
replay started without it, both ways round: the browser refused what the server accepted, or
accepted and sent what the server refused — and where the cleared answer had hidden a required
field, **the error was on a field the browser did not show, which left the person nothing to
answer**. A pass that clears an answer now runs again, as one that fills a default or tops a list up did, at
most once more for each place a rule runs: in the browser a row rule once for each row, on the server
each rule once, since what a browser sends has settled already and needs no pass for each row, and
the rows of anything else are the client's to choose ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)).
Verified by *a rule reading an answer a hiding clears in the same pass* in `replay.test.ts`, four
cases that each failed against the engine before, by the eighth form the walks take — answers a
hiding clears and a default refills, read by rules that show, hide, compute and require by them —
which failed against it within its first few walks, and by *an answer a hiding clears, read by the
rules reading it* in `packages/core/src/engine-logic.test.ts`, which holds a chain a link a row down
five rows to the count of each row, the replay of forty rows to the passes of five, and an answer a
host sets, or a moved row carries, into a field a hiding cleared to the verdict of the replay.

**A suggestion is the browser's alone, so once a hiding has cleared a field nothing is suggested
into it** ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)). The
replay suggests nothing, since it starts from a value handed over, and the browser sends what it
suggested as an answer, so the two agree wherever the field is shown. In a branch a hiding cleared
they would not: written there and read by a rule, the suggestion decided a fee in the browser that
the replay, reading the field empty, computed as nothing. The walks' form *a field suggested from
another, typed over, hidden and shown again, and read by the rules* found it, with a one-step walk,
against the first version, which wrote a suggestion there as it writes a computed value (0247). Nothing is suggested into a field a hiding has cleared until it is shown,
and the field is read empty there, as the replay reads it. Verified by *a suggestion is neither kept
nor read, so the browser computes what the replay stores* in `packages/core/src/suggest.test.ts`,
which fails against that version, and by the walks. Not in the pass in which the hiding happens —
the form's first pass among them. There the suggestion is written before the pass's `visible` rules
run, as a default is filled, and read before it is cleared; the pass then runs again over the
cleared field (0247), and every rule decides as the replay does. Until 2026-12-12 a computed rule
that could not be worked out over the cleared field kept what it computed from the suggestion — A3's
residual, reached by a value a new form starts with. It now holds nothing (0251). A suggestion
outside the branch that reads into it keeps what it wrote from it — a suggestion of `g.code` with
`g` hidden as the form opens and its default `'X123'` stores `'X123'`, pinned by *a suggestion
outside it that read into it keeps what it wrote* in `suggest.test.ts` — which is sent as an answer
and stored as sent, so the two agree on it; nobody gave it (A10).

Two suggestions reading each other are a pair
([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)), and the replay owns
neither of them as it owns no suggested field, so it stores both as the browser sent them, one worked
out from the other there. The walks' form *two numbers suggested from each other, neither the inverse
of the other, one in a group hidden and shown again, read by a fee and a requirement* holds a pair
that is not one quantity in two units, so that worked out again from the other, either field comes
out otherwise than the browser left it. A rate moves the later field, a hiding of its group clears
it, a fee reads both and a requirement the earlier, and the form is walked from a draft as well as
from a new form. Against an engine whose replay owns the later field of a pair it fails, measured on
2026-12-12, with a one-step walk from a draft and with a two-step walk from a new form, each as
fast-check shrank it; against this engine its walks agreed at 300 runs and once at 4,000 the same
day. The form it replaced, litres and cubic metres, could not fail: one of the two
was always worked out from the other, so a replay working either out again stored the same figure,
and against that engine every walk passed.

*Residual:* **a form whose rules reach, through each other, what they change themselves stops at
that bound**, in whichever state its last pass left, which its rules do not agree with, and the
server's replay, which starts from what the browser sends rather than from where the browser stood,
can stop in another. Measured on 2026-12-11, and so before the change: two fields, each shown only
while the other is empty, both with a default and one required, are accepted by the browser with
both hidden, and refused by the replay, which shows both, with an error on the required one — **a
field the browser does not show, which leaves the person nothing to answer**. Nothing refuses such a
form at publish, because the refusal would also refuse forms that settle — two questions each shown
while the other is unanswered reach each other the same way — and every published version like them.
Kept as debt (arc42 §11), and pinned as it is by *residual: a form whose rules loop* in
`engine-logic.test.ts`; *stops rather than running forever* there fails out of stack without the
bound. A computed value that hides what it is worked out from is such a form, and since a computed
rule that cannot be worked out holds nothing
([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)) it does not
stop still: measured on 2026-12-12, a fee worked out from a default in a group shown only while
there is no fee is removed, the group shown with its default, and the fee worked out again and the
group hidden, a state for each answer given anywhere in the form, where the engine before stopped at
the fee, the group hidden, and stayed there. Pinned as it is by *residual: a computed value that
hides what it is worked out from turns over with every answer elsewhere* in the same file.

*Residual:* **a value no browser sent is judged after a pass for each rule, not settled.** Where its
form has a chain down the rows of a list, a row a full settling would hide can still show, and be
stored with, the answer the client put there — as before the change, when the replay ran one pass.
Counting the rows on the server too would settle it, at a cost the client sets: a chain down 400
rows took 20.5 s to settle that way, against 0.3 s, measured 2026-12-11. Pinned as it is by *the
replay of a value no browser sent* in `engine-logic.test.ts`.

### A3. A calculated value is supplied by the client rather than computed

*How it arises:* a computed field's value is attacker-controlled in the request
body like any other field.

*Constraint:* every `computedValue` is recomputed on the server, and nothing
that arrived for a computed field is kept: the engine drops a computed field's
value from what it is handed before its first pass, so what is stored is what
the replay computed, or nothing where it could not compute anything
([0030](../decisions/0030-never-trust-client-state.md),
[0181](../decisions/0181-a-computed-value-is-the-engines.md)). What is stored is
the canonical result, not the request body. Verified by
`packages/server-core/src/use-cases.test.ts` — *never trusts the client:
hidden-branch data is stripped and computed lies are overwritten*, and *stores
no computed value it did not compute, even when it cannot compute one* — and by
`packages/core/src/computed-targets.test.ts`. Since the first pass also removes
what it cannot work out
([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)),
those cases hold what is stored and not the drop itself, and an engine that kept
a value handed in passed them, measured on 2026-12-12. The drop shows only where
the order lets a rule read a computed field before it is worked out (A5), and is
held there by *a total sent in the body is not read, even by the rule the order
lets read before it is computed* in `packages/core/src/engine-logic.test.ts`,
where without it the replay stored a total worked out from the 100 the body sent.

This entry said "none known" while the second of those cases would have failed.
The replay overwrote a value sent for a computed field only when it could
evaluate the field's expression. A computed rule that could not be evaluated
wrote nothing ([0054](../decisions/0054-expressions-that-never-work.md)), so
with an input the expression reads left out — `qty` absent from `price * qty` —
the total that arrived was stored as the computed total. Every release up to
`0.5.0` does this, read from their engines' code. A value typed into the field in
the browser while an input was empty reached the server the same way. Found on 2026-10-18 by
following up a report that a computed total was drawn as an ordinary input.

The same rule holds in the browser. The engine refuses a value set on a computed
field, and the renderers draw the text, paragraph, number, date, time and
date-and-time controls read-only. Held by
`packages/renderer-suite/src/behaviours/computed-field.ts`, run against each renderer,
and by the `calculated-value` conformance fixture, whose first step expects a
value handed in for the total not to be shown. A pass now undoes a value set on
a computed field whether or not it was refused, so the refusal itself is held by
*and wakes nobody, even where the rule can be worked out* — a value let in is told
to every listener before the pass undoes it — and by *nor one made while a pass is
telling what it changed, which no pass follows to undo*, where a host writing
from a listener left a 999 to be sent, both in `computed-targets.test.ts`; an
engine whose `setValue` let a computed field through passed every other test.

*And what the screen showed was not always what the form held.* Every other control had no
read-only state and was drawn as an ordinary one — a tick box, a choice, a list, a ranking, a
matrix, a rating, a slider, a picker, rich text, a file, a signature. A change made in it did not
take, and the Angular binding went on showing it: measured in jsdom on 2026-10-18, a ticked box
over `false` and a select showing `b` over `a`. Every release from `0.6.0`, which made computed
values the engine's, to `0.9.0` draws them so. Now each is drawn as its answer in words, in a
read-only box, wherever the renderer picks the field's component, Material's controls included
([0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)). Held over every type and
widget by *written by a computed rule, has nothing in it a person can change* in
`packages/renderer-suite/src/behaviours/control-id.ts`, run against each renderer, and Material's
`controls.test.ts`, which failed before the change on fourteen
controls in each.

*And a repeater a rule writes was the rule's only at its top.* Its rows' fields said they were not
read-only, and a row could be added, removed, moved or typed into. While the expression could not
be evaluated, the rule wrote nothing back, so a row a person added stood on the screen, and the
server, which drops what arrives for a computed field, stored none of it. A repeater's minimum was
met with an empty row, which the server's replay stored as `[{ "_id": "r1" }]` for a submission
that sent nothing. And the rows a rule writes had no ids, so as soon as it wrote one, both
renderers threw drawing the repeater. Measured on 2026-10-29 on `0.10.0`'s code; earlier releases
were not run. Now a field inside a computed one is read-only, a computed repeater's rows are not
topped up, added, removed or moved, and the rows a rule writes are given ids
([0218](../decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md)). Held by
`computed-targets.test.ts` in core, and by the rule above, which now writes a repeater two rows.

*And a computed rule that could not be worked out kept what it last wrote, in the browser only*, in
every release through `0.14.0`, read from `0.1.0`'s and `0.14.0`'s engines. The replay works every
computed value out again from the answers sent and holds nothing where it cannot, so a value kept
in the browser was one the server never stored, and every rule reading it — a `required`, a
`validate`, a `skip` — judged by another value there than on the server (A2). It was accepted as a
residual ([0181](../decisions/0181-a-computed-value-is-the-engines.md)) for the road it was known
by, an input emptied after the total was worked out. There were more:

- **a value a new form starts with, in a branch its first pass hides.** A `default` and a suggestion
  ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)) are written
  before the pass's `visible` rules run, so its computed rules read them; the hiding clears them,
  the pass runs again over what it cleared
  ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)), and a rule that
  could not be evaluated over the emptied branch kept what it computed from them. Measured on
  2026-12-12: a group hidden as the form opens, `'X123'` suggested into it and a fee of 60 computed
  from it while it holds `'X123'` — the browser stored `{ "fee": 60 }` from a value it never sends,
  and the replay, handed no such value, `{}`. A default in the same group did the same;
- **a group somebody typed into and then hid**, by the same rerun, `g.code` read from a group the
  hiding cleared, which reads as `{}`;
- **a result of the wrong shape after a good one**, which
  [0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md) leaves unwritten over the good
  one;
- **a host writing a whole row or group** with `setValue`, whose computed member stood until its
  rule could be evaluated;
- **and on the server**, a body no browser sends with an answer in a branch its own rules hide: the
  replay's first pass worked a fee out from the answer, then stripped it, and stored the fee beside
  nothing it could have come from.

A `computed` rule whose result is not written, because it cannot be evaluated or because the field
cannot hold it, now removes its field's value, at the top level and in each row, and the rules after
it in the pass read the field empty
([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)). So a total
empties while an input it reads is empty, and the browser holds what the replay holds by every road
above. Verified by *a computed rule that cannot be worked out holds nothing, as the replay does* in
`packages/core/src/computed-targets.test.ts`, each of whose cases failed against the engine before —
a chain emptied link by link in one pass among them, which fails against an engine that removes
without reading the value back — by *in a branch the first pass hides* in `suggest.test.ts` and its
twin with a default in `default.test.ts`, which pinned the residual as it was and now expect `{}` on
both sides, by the walks of `packages/core/src/replay.test.ts` (A2), and by the `calculated-value`
conformance fixture, which empties its quantity and expects the total drawn empty under each driver.
A suggestion is unchanged: one that cannot be worked out keeps its last value, which is sent as an
answer and stored as sent (A10).

*Residual:*

- **What the person saw is not always what is stored**, by one road left, from the order the
  computed rules run in: inside a group, a row's whole read of rows a rule computes, a running total
  among them, can be a pass behind in the browser, and the replay stores another value (A5, kept as
  debt). A field reading a row of a repeater inside a group, the other such road, was fixed on
  2026-11-22.
- **A stored record can hold a value computed from an answer it does not hold.** A computed
  field reading an answer on a page the answers walked past is computed from it in the browser
  and on the replay alike, and stored, while the answer is left out of what is stored
  ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)): a fee computed from a passport
  number typed before the person said they need no visa is stored without the passport number,
  and replaying the stored record alone would not give it back. Pinned by *reads it as it did
  before* in `packages/core/src/skip.test.ts`.
- **A host writing a whole row or group** with `setValue` on its parent path
  writes a computed member's value with it, which the pass that write starts
  overwrites, or removes where the rule cannot be worked out (0251), before
  `setValue` returns. A field listener reading the field as that write is told
  sees the host's value first and then the rule's, measured on 2026-12-12. The
  server is not exposed, because it starts from the request body, which is
  stripped.

*A computed result is stored only in its field's shape*
([0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md)). A rule's result
can be any type, and until 2026-10-26 it was stored as it came: `42.0` computed into a text
field stored a number, and a decimal — the documented way to add up money — stored an
object whose units are a `bigint`, which made the form's value impossible to serialise. A
result of another shape is now not written, and what the field held is removed, as when the
expression cannot be evaluated (0251); a
decimal into a number field is stored as the number it writes when a double holds it
exactly, and not written when one does not. Verified by the *a computed value is stored
only in the shape of the field it fills* block of `packages/core/src/answer-shapes.test.ts`.
The residual is the author's: a total of more than fifteen significant digits, or a
result of the wrong type, leaves its field empty, and nothing at publish says so.

A field that is *not* declared computed is stored as sent, which is correct
behaviour and not a defect.

*A suggested value is not a calculated one, and is stored as sent*
([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)). A `suggest`
rule fills its field only in a form opened with nothing handed in; the server's replay starts from
the request body, so it suggests nothing, recomputes nothing and stores the field as the response
sent it — the value the browser suggested and the person kept, one they typed, or none. **A
suggested value therefore reaches the server as an answer**, and a client can send any value for
it, as for any field that is not computed; validation judges it as it judges an answer. Verified by
*a suggestion is stored only as the response sent it* in
`packages/server-core/src/submitting.test.ts`, which fails against an engine that suggests into a
value handed over.

### A4. Data is smuggled into a branch of the form the person could not see

*How it arises:* a client sends values for fields that a visibility rule hid.

*Constraint:* the server evaluates visibility from its own context and strips
values under server-hidden subtrees
([0013](../decisions/0013-hidden-field-semantics.md)). Verified by an
integration test that posts a value in a hidden branch and asserts it is absent
from the stored row.

*Constraint, for what is in no branch of the form at all, from `0.18.0`:* a key that no field has, in the response, in a group or in a row, is left out before the response is judged, and the first twenty are named in the reply as `leftOut` ([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)). Verified by
`packages/server-core/src/kept-answers.test.ts`. *Residual:* **an answer sent under a wrong key is not kept**, and whoever sent it learns of it from `leftOut` in a `201` and from nothing else, which names twenty at most and does not say that there were more. The renderers send no such key; a program that posts responses may. What stands under `__orphaned`, where a
draft keeps answers whose questions are gone, is kept as it was sent, with a draft or without one, and looked at only for how deep it is nested.

A page a `skip` rule walks past is such a branch. What it holds is left out of what the server
stores with a response and hands to a webhook — the engine's `submission()` — each field, group
and list whole by its own `clearOnHide`, while the value the browser sends, a draft keeps and the
replay judges keeps it, so the two judge alike ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). Until 2026-11-26
it was stored: the replay stored what a client sent for a skipped page, and what somebody typed
there before the answers walked past it. Measured that day against `main`, and read from the code of `0.3.0`, the first release
with a `skip` rule; no release between was run. Verified by
`packages/server-core/src/use-cases.test.ts` (*never trusts the client with a page the answers
walk past*) and the cases under *what a skipped page holds* in `packages/core/src/skip.test.ts`.

*Residual:* the one an author chooses — `clearOnHide: false`
keeps a hidden field's answer, by design. Since 2026-10-18 that is read on a group
and a repeater too, where it was read from nothing and their answers were stripped
whatever it said; a hidden group or repeater that keeps its answers is not
validated, and neither is anything inside it
([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)).

A rule reading a skipped page's answer reads it, in the browser and on the replay alike, as in
every release: a field shown because of one is shown, asked and stored, and a value computed from
one is stored, while the answer itself is not ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md),
pinned by *reads it as it did before* in `packages/core/src/skip.test.ts`). So what a client sends
for a page whose answers are not stored can still decide which fields are asked and what is
computed — as a person's answer can, given before the page is walked past.

A response stored before 2026-11-26 may hold answers from a page its answers walked past;
responses never migrate, and nothing here finds them for the operator.

Until 2026-12-11, in the browser, a computed field a `visible` rule hides was written again by the
next pass that re-ran its rule, and was in the value the browser sent, and in a draft, while it
stayed hidden; measured on 2026-11-26 against `main`. What a pass computes into a branch a `visible`
rule hides and whose hiding clears it is now read by the rules of that pass and removed before the
pass ends, in the browser as on the replay, as is an answer a host sets into it or a moved row
carries there, the pass running again over that; one with `clearOnHide: false` keeps it
([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)). Verified by *a
computed field in a branch a rule hides and clears* in `packages/core/src/engine-logic.test.ts`. A
skipped page's computed fields are left out of what is stored with the rest of the page.

### A5. An expression fails at runtime and the failure is interpreted as a pass

*How it arises:* an expression type-checks at save time but throws when
evaluated — a null where an object was expected, or an exhausted budget.

*Constraint:* deliberate and asymmetric. Metadata expressions fail **open**;
validation expressions fail **closed**
([0022](../decisions/0022-fail-open-fail-closed.md)). A validation rule that
throws rejects the submission rather than accepting it. Verified by tests that
drive a real runtime failure through all four rule kinds, and confirmed by
inverting each branch and watching them fail.

Worth noting for an assessor: those tests did not exist until writing the
decision record revealed that nothing enforced the split. That is the process
described in [`LIFECYCLE.md`](LIFECYCLE.md) working as intended, and it is also
a reason to read the **Verified by** field on every record rather than assuming
a stated behaviour is covered.

*Residual:* **a form whose visibility rules are failing looks as though it is
working, and shows more fields than intended.** This is the most
consequential residual risk in this document. Since 2026-10-09 an author can see it
before publishing: the builders' rules overview, given a preview's answers, marks a rule
that cannot be decided and says that its field is shown because of it — tested to agree
with the engine ([0128](../decisions/0128-a-form-says-why-a-field-is-hidden.md)). A rule on
a field in a repeater row had no verdict there until it was given one per row, evaluated
with the row bound as the engine binds it and tested to agree with the engine row by row
([0147](../decisions/0147-a-rule-in-a-repeater-row-is-explained-row-by-row.md)); before that,
such a rule failing in every row could not be found this way. That is a way to find one,
not a guarantee that one is found. In a context where a hidden field
must stay hidden for reasons other than tidiness, a manufacturer should not
rely on `visible` expressions alone.

*And the condition most likely to be failing is one written defensively.* An
unanswered field is `null`, and so is an unopened group, so `!needsVisa` errors
(CEL has no `!` for null) and `address.country == "CH"` errors (the group is
null, so reading a member of it fails). The obvious repair,
`address.country != null && address.country == "CH"`, **errors identically** —
it has to read the path in order to compare it. Only `has(address.country)`
answers. Both of the failing shapes shipped in this project's own demonstration
form and were found by evaluating it rather than reading it; a manufacturer
writing visibility rules should expect the same and test for presence rather
than against null. Measured and held by
`apps/docs/src/empty-answer-guards.test.ts`, which parses the table in the user
documentation and evaluates every row.

*And the builder wrote those shapes itself, until 2026-10-09.* Its condition editor
compiled "City is Bern" on a field inside a group to `address.city == "Bern"` and "Age is
more than 18" to `age > 18.0` — the second throws on an empty number, since CEL has no
`>` between null and a double. A `visible` rule written in the builder on either kind of
field showed its target on every form nobody had touched. Measured before the fix: the
target of a builder-written rule on a group child was visible on an empty form. The
editor now asks first — `has()` before reading into a group, `!= null` before ordering or
searching a value, and a length for a list, which the checker will not compare with null
— and `condition-draft.test.ts` runs each comparison it builds against an empty form in
the engine ([0127](../decisions/0127-a-condition-nests-one-level.md)). **Rules written by
an earlier builder keep their expression**, since the CEL is the stored truth and nothing
recompiles it; they are corrected only when written again, and the table above is how to
recognise one.

*And a repeater row presents an empty answer differently from the top level.* Measured
2026-10-09: a fresh row has every key, null until answered — so an untouched list there is
null, where at the top level it is `[]`. The compiler's list shape, a length or `in` with
no null test, is right at the top level and threw in a row; `compileCondition` already
accepted a row path and is exported, so a `visible` rule it wrote on a list in a row showed
its field on every new row. It now tests `!= null` first in a row. The user documentation
had the opposite advice — `has()` "for a path inside a group or a row" — and `has()` is
always true in a row. Both are corrected, and `apps/docs/src/empty-answer-guards.test.ts`
evaluates the row cases of the guide's table and asks the engine whether a fresh row is
presented as that table assumes ([0129](../decisions/0129-a-row-rule-is-written-in-the-row.md)).

*And the engine itself handed a rule part of a group where the whole group belongs, in every
release through `0.14.0`.* The rules of one pass read one set of answers, and what a computed rule
wrote was put into it at its target's top-level name. For a field inside a group that name is the
group's, so a rule computing `addr.zip` left `addr` as the zip itself for every rule after it in the
pass, and a row rule in a repeater inside a group left the group as the repeater's rows. A rule
after it that read a member of the group could not be evaluated whenever the computed rule had
written, which once its inputs are answered is every pass, and so on the replay of any response
that answers them: a computed rule wrote nothing, so its field kept what it had, and a `visible`,
`required` or `disabled` rule failed open, in the browser and on the server's replay alike. While
the computed rule's own inputs were unanswered it wrote nothing, and the rules after it read the
group as it was. The guard recommended above did not help, since `has(addr.city)` could not be
evaluated either. Measured on 2026-11-22 against `0.14.0`'s engine, in server mode as the replay
runs it: a submission leaving out a field a rule made required was accepted, and what was typed
into a field a rule hides was in the value it stores — A1 and A4 by another road. A `validate` rule
reads a set of answers of its own and was not affected, measured the same day. Both lines have put
what was written at the target's top-level name since `0.1.0` — the field's wrote the rule's result
unconverted until `0.8.0` — read from each release's code; no release before `0.14.0` was run. What
a rule writes is now read back whole at its top-level name, so a field is read with the group
around it and a repeater's rows likewise, and a group nothing is stored in yet stays as the pass
began with it. A form version published before is held to its rules from the upgrade, so the same
version refuses a body it accepted, fills a computed field it left empty and strips a value it kept
under a field its rule hides. Responses stored before keep what they were stored with, and are
never migrated. Held by the *what a computed rule writes inside a group, read by the rules after it
in the same pass* block of `packages/core/src/engine-logic.test.ts`, whose six cases failed against
`0.14.0`'s engine and whose two controls, a target and a repeater at the top level, passed before
as after; each of the two lines reverted on its own was caught by the cases meant for it.

*And a list stored as `null` could not be counted, in every release through `0.14.0`.* Validation
takes a repeater handed `null` for no rows, so an API body can carry one, but the pass read each
top-level name as stored and gave the empty value only to an absent one. `size(lines)` against
`null` could not be evaluated: a computed field over it was never written, and a `visible` rule
reading it failed open, in the browser and on the server's replay alike, so a field the rule hides
was shown and what was typed into it stored. A `required` rule failed open the same way, so a field
it makes required was not asked for and a submission without it was stored — A1 by another road —
while a `validate` rule failed closed, so a body with no rows was refused, and a `skip` rule did
not skip, so the page it should have skipped had its required question asked and the body was
refused for that. Inside a
group the `has(order.lines)` guard recommended above answered for an absent list and failed open
for a null one. Where the form at the top level also had a row rule the pass read the list back as
`[]` and answered correctly, so the same form read two ways. Measured on 2026-11-22 with `lines:
null` stored, against main at `f4bc69aa`: the form without a row rule gave no count and a visible
field, the one with it a count of 0 and a hidden field; inside a group, the guarded rule
`has(order.lines) && size(order.lines) > 0` hid its field for an absent list and left it visible for
a null one. The line that reads the answers has been as it is since `0.1.0`, read from
each release's code. The new tests were also run on 2026-11-22 against `0.14.0`'s `engine.ts` and
`top-level-fields.ts`, set into the tree as it stands on main; no other release was run. A list
stored as `null` now reads as no rows in every rule — at the top level, and inside groups and pages,
where the `has()` guard answers for it as for an absent list — and the pass reads it so again after
a computed write and after a row rule, since a read-back of the raw group would bring the null back
for every rule after it. A repeater's rows are left as stored, where an untouched list is `null` as the guide's table of
empty answers says. **A group stored as `null` is not read as empty**: validation refuses it as
`type`, in the browser and on the replay, so no accepted form reaches a rule with one, and tests hold
that it is refused. A form version published before is held to its rules from the upgrade: it
refuses a body it accepted, since a field a `required` rule makes required over such a list is now
asked for; it fills a computed field it left empty and strips a hidden value it kept; and it accepts
a body that a `validate` rule could not vouch for, or that was refused for a required question on a
page a `skip` rule did not skip, because the rule could not be evaluated. Held by the *a
list stored as null, read by the rules* block of `packages/core/src/engine-logic.test.ts`, whose
thirteen cases for the null list failed against both `0.14.0`'s engine and main's, and whose
remaining three, the stored value and the null group in each mode, passed before as after; the two
read-backs reverted on their own were caught by the cases meant for them. Stored responses keep what
they were stored with, and are never migrated.

*And a computed field read a row of a repeater inside a group before the row rule had written it, in
every release through `0.14.0`.* The pass runs the computed rules in the order of what they read,
and that order was worked out on top-level names. A read of `order.lines[0].twice` was a read of
`order`, and the one edge ordering an aggregate after its rows led from `order.lines`, which
nothing read under that cut. So `first = size(order.lines) == 0 ? 0.0 : order.lines[0].twice` ran
before the rule writing `order.lines[].twice`, and read the rows as the pass before had left them.
Measured on 2026-11-22 on `main` at #355, the group fix two paragraphs up, before the null list's:
with the quantity changed from 2 to 3 the row showed 6 and `first` 4, and the server's replay of the browser's answers, which carry the rows'
ids, stored no `first`: in its pass the member `first` reads was not computed yet. The browser
showed a value the server did not store, A3's first residual reached with every input answered. A
body sent without the rows' ids stored 6. At the top level the read and the edge met at `lines`,
and the order was right there; but the same edge ran a row rule on a list another rule computes
whole before that rule, which then replaced what the row rule had written, so its field stayed
empty in the browser and on the replay. The three lines that make this order are the same in every
release's code from `0.1.0`; only `main` was run. Now a computed rule's node is the field it
writes, a read is the field it names, a rule runs after every computed rule whose field one of its
reads overlaps, and a rule writing inside a field another computes whole runs after it
([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)). A form version
published before computes such a field from its rows from the upgrade, in the browser and on the
replay; responses stored before keep what they were stored with, and are never migrated. Held by
the *a computed rule is ordered by the field it writes and the fields it reads, not their top-level
names* block of `packages/core/src/engine-logic.test.ts`, which builds the server's replay from the
browser's answers and compares the two, and by `packages/core/src/computed-order.test.ts`; each case
of the first failed against the order as it was, moved unchanged into the module the second tests.

*What is left, on purpose: inside a group, a row's whole read of rows a rule computes takes them as
the order leaves them when it runs, and the value can change with the order the document lists the
rules in.* A row rule in a repeater inside a group that reads a list inside a group, or a group,
whole waits for no row rule of a list inside a group, and is placed where `main` ran it, after the
rules on every top-level field and then in the document's order, because a row count, the row
before, the last row and another list's count computed right that way and versions published with
one must go on opening (0240). The order keeps `main`'s place for these rules where it can: of the
rules free to run, the one with the earliest key runs first, a rule that another of its rank waits
for taking that rule's place, as `main`'s depth-first order ran what a rule waits for just before
it. Measured, it gives `main`'s values on every case below but one, which it computes this pass
where `main` was a pass behind; it is not shown to equal `main`'s order in general. So a member
another row rule computes is this pass's value if that rule runs first, and the pass before's
otherwise; the rule's own member is always the pass before's; and such a read can take a computed
member a pass behind where `main` took it fresh, or fresh where `main` took it a pass behind. When
it is the pass before's, the replay of the browser's answers, one pass from them, stores none. Three
shapes, each measured on `main` on 2026-11-22 and pinned at its figures:

- **a running total down the rows**, `order.lines[index - 1].x + item.qty`, reads its own member in
  the row before: with quantities 2 and 5, the first changed to 3, the browser shows 3 and 7 where 8
  is due, and the replay stores 3 and no second total;
- **a count of what another list inside a group computes**, `order.other.filter(o, o.y > 2.0)`
  beside `order.other[].y = item.qty * 2.0`, or the same over `other.lines` in another group: with
  that list's quantity changed from 1 to 2 its row computes 4, and with the list's rule listed after
  the count, the count stays 0 where 1 is due and the replay stores none; listed before, it is 1 in
  the browser and on the replay;
- **a count over the row's own list of a member another row rule computes**,
  `order.lines[].y = double(order.lines.filter(l, l.x > 4.0).size())` beside
  `order.lines[].x = item.qty * 2.0`: with the first quantity changed from 1 to 3, the count stays
  0 where 1 is due with `x`'s rule listed after it, and the replay stores none; listed before, 1 on
  both.

The other cases measured on 2026-11-22, each pinned, are these:

- **at `main`'s figures**: a row count, the row before and the last row; two lists each reading the
  other whole, in one group or in two; a top-level rule waiting for a row rule in a group, `first`
  or a top-level row counting `g.lines`, beside `g.lines[].x` counting `g.other` after
  `g.other[].y`: 1 in the browser and on the replay; and a count `g.other[].share` placed between
  `g.lines[].x = item.y` and `g.lines[].y = item.qty * 2.0`: 1 on both, where the order by place
  alone gave 0 and stored none;
- **beside a wait `main` did not have**, a read into a row that now waits for the field it names:
  `h.lines[].x = g.other[0].x + 1.0` waits for `g.other[].x`, which runs first, and `g.lines[].y`,
  counting `h.lines` whole, after them, so with `g.other`'s quantity changed from 1 to 2 this order
  shows x 3 and y 1 and stores both, where `main` showed x 2, with 3 due, and y 1, and stored
  neither — the one case measured that is not `main`'s; and with `g.lines[].x` also reading
  `g.third[0].z`, it counts `g.other` before `g.other[].y` runs, 0 where 1 is due and none stored,
  as `main` counted.

At the top level the running total and the count over the row's own list are refused as cycles,
since a row reading its own list reads its own row, and a count of another list waits for that
list's rows. A manufacturer should treat any whole read of computed rows inside a group as wrong in
some order and not write one. Held, so that this entry cannot go untrue unnoticed, by *a row count,
the row before and the last row compute as on main, in the browser and on the replay*, *two lists
of the group each reading the other whole compute as on main* and its twin for *lists of two
groups*, *debt: a running total down the rows of a repeater inside a group is a pass behind, as on
main*, *debt: a
whole read of a member another row rule computes is this pass's when that rule runs first, the
pass before's after, as on main*, *a whole read inside a group reads as on main when a top-level
rule waits for its row rule*, *a count placed between a row rule and the member it reads through
item reads it as on main* and *a whole read beside a wait main did not have is pinned where the
order leaves it* in `engine-logic.test.ts`, each in the browser and on the replay. The loops refused
now are under D1.

### A6. A presentation hint changes what the field collects

*How it arises:* a widget replaces a control with one that can express more than the
field can store. The concrete case is `widget: "typeahead"`, where the control is an
editable text box over a `select`: the obvious handling of "somebody leaves the field
with `ital` typed in it" is to keep the text, and the submission then carries a string
no offered option produced, which every reader downstream will treat as an answer.

*Constraint:* the rule is stated as a format rule — a widget may change how a field
looks and may not change what it collects
([0065](../decisions/0065-a-widget-is-authored-not-registered.md)) — and it is made
structural in the controls rather than remembered: in both renderers the typeahead
reaches `setValue` from two places, with an option's own value or with `null`
([0072](../decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md)). Each
renderer's widget test asserts a submission byte-identical to the default control's,
and asserts that typing, Escape, and leaving with an unmatched query store nothing.

*And the same constraint made structural in the ENGINE, which is the half that was
missing.* Until [0076](../decisions/0076-an-answer-is-one-of-the-options.md) the
guarantee was a property of the controls only: measured against the built engine, a
`select` offering CH and DE accepted `XX`, a `radio` offering only `red` accepted
`plaid`, and `validate()` returned `{"valid":true,"errors":{}}` — while this format's
own schema documented "The answer is still one of the options offered". `modelViolations`
now refuses a value no option offers, with the code `option`, in the one function the
browser and the server both run.

*An input mask is the case where a control is meant to store less than it shows*
([0125](../decisions/0125-a-mask-stores-what-was-typed.md)): the brackets and spaces are
drawn, not stored. What keeps that from becoming this hazard is that the control's text is
always rendered *from* the stored answer — `formatMasked` after every edit, written to the
control by both renderers — so a character that was refused, cut off or not stored is not on
screen either; and the engine refuses, with `mask`, an answer that does not fill the mask,
so a payload carrying the formatted text is not stored as an answer. Held by
`packages/renderer-suite/src/behaviours/masked-text.ts`, run against each renderer, and the `masked-answer` conformance fixture, which fails in
both without the engine's check.

*A picture on an option is presentation, and is refused where it would be inert*
([0126](../decisions/0126-an-option-may-carry-a-picture.md)): the answer is still the
option's value, and a dropdown or a tag picker, which cannot show a picture, is a document
the validator refuses rather than one that validates and shows nothing.

*Residual:* the engine checks a value against the options **the document carries**. A
field that carries none has nothing to be outside of, by design — it is the seam
`optionsSource` uses (A7). And a component supplied through `registry.byType` or
`registry.byPath` renders in the same slot and can still store whatever the engine
accepts for every other kind of field; nothing in the renderers constrains a consumer's
own component, and the engine validates the value rather than its provenance. **An
answer stored before a mask was added**, and not fitting it, is shown position by position
and refused by the engine; the first keystroke in that control drops the characters no
position takes. An author adding a mask to a field with stored drafts should expect those
answers to need retyping — which is why `diffSchemas` reports adding one as lossy.

---

### A7. An answer is accepted that the list it came from does not offer

*How it arises:* `optionsSource` lets a `select` name a list the deployment resolves
rather than carrying its answers in the document
([0077](../decisions/0077-options-may-come-from-a-named-source.md)). The legal set is
then **not in the frozen document**, so the check A6 relies on has nothing to compare
against — deliberately, because a list living outside the document cannot be checked
against the document.

*Constraint:* the server asks the deployment. `ServerDeps.optionsSources[name].members`
is given the submitted values and returns the ones it does not offer; a non-member is
refused with the same `option` code a document option produces, after the engine has run
and **before anything is written**. At publish time, where the deployment configures any
sources, a document naming one it has never configured is refused outright, so a form
cannot be frozen with a list nobody can resolve. A source that throws fails the submission
**closed** — 503 and retryable — because an accepted bogus value is undetectable afterwards
while a refusal leaves the draft holding the answers.

*Residual, and it is the point of the hazard rather than a footnote:*

- **`members` is optional.** A deployment may declare a source and not supply one, which
  means *this source exists and I cannot check membership*. Then nothing checks, and the
  stored value is whatever was sent.
- **A deployment that configures no sources checks nothing.** It cannot judge a name, so it
  publishes a document naming any list and asks no source about any answer. The server's own
  `main.ts` passes `createApp` no `optionsSources` (read on 2026-10-18; no test imports a
  composition root), so the image as shipped is such a
  deployment: a manufacturer relying on this constraint composes `createApp` with its sources.
  `use-cases.test.ts` holds the publish half (*while a deployment that configures no sources at
  all publishes it unchecked*) and `options-membership.test.ts` the submission half (*a
  deployment with no sources configured at all cannot judge, and says nothing*).
- **Membership NOW, never membership THEN.** A value legal when it was chosen can be
  refused minutes later; there is no re-offer path, because a published version is frozen
  and `staleVersionPolicy` does not negotiate.
- **A stored answer cannot be re-judged.** `schemaHash` no longer determines what a valid
  answer was for such a field, so an auditor cannot reconstruct the legal set of the day.
- **The answer may stop being readable.** A document with `options` carries value→label
  forever in an immutable record; a source is under no such obligation, and recording the
  label would change what the field collects.
- **A `members` that ignores the answers checks against the whole list.** Where a field reads
  other answers (below), a deployment's adapter is handed them and nothing makes it read them; one
  that does not accepts a value from the list for other answers — a canton of another country, a
  room of another building — as before the answers were passed.
- **A choice a rule's change leaves standing is not cleared.** A person changing an answer a list
  reads clears the answer chosen from that list, in the browser
  ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md);
  B14). A change a `computed` or `suggest` rule makes and a hiding that clears the answer read clear
  nothing, nor does a value handed over whose pair does not match, so a list reading a rule's answer
  keeps a canton chosen under the old one, shown under the new one until somebody chooses again;
  only the server's check at submission refuses it, and only where `members` reads the answers.

*And every page is opened.* Until 2026-11-27 the walk that finds the sourced answers took a page
for a group: it looked for the page's key in the answers, found nothing, and asked the source about
none of the fields on it, so on any paged form, in every release since `0.2.0`, the first with this
check, a value the list does not offer was stored — measured that day against `main`, and read from
`0.2.0`'s code; no release between was run. A page now contributes nothing to the walk,
by the function the walk for files uses. The walk reads what the replay judged, not what is stored,
so an answer on a page the answers walk past is checked too: it is not stored, but the rules read
it ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). Verified by
`packages/server-core/src/options-membership.test.ts` (*is checked like any other, because a page is
no segment of its path*) and `use-cases.test.ts` (*and still refuses an answer there that its list
does not offer*).

*And a list narrowed by other answers is checked narrowed.* A field may name, in `optionsReads`, the
other answers its source is told, so its list is the cantons of the country chosen or the rooms of
the building in its row ([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
Asked with the values alone, `members` checked a value against the whole list, so a canton of
another country, chosen and then left standing when the country changed, was a member. `members`
is now handed the answers too, worked out by `optionsAnswers` in `@formancy/spec` from the value the
replay judged — the function both renderers' searches are told with — so the value is checked
against the list for the answers as they were submitted, once for each source and each set of
answers, and refused with `option` where the adapter reads them. That is the list the person chose
from: a person's change of an answer it reads clears the choice in the browser (B14), so what is
submitted was chosen from the list for the answers submitted, unless a rule's change moved them
after the choice, which is the case above, refused here where the adapter reads the answers and the
new list lacks it.
The validator refuses an entry with no row to read or no answer of its own, so no field is told an
answer the server would read differently. The answers are handed over as read-only copies, nested
values too, because the values are the submission's own lists: an adapter that sorted one in place
would rewrite the response that is stored and sent to webhooks after the replay judged it. Such a
write throws, and the submission fails closed, refused as the source unavailable, as for a source
that throws. In the browser, the rows asked for with other answers leave the list as soon as an
answer changes, before the new search answers, so nobody chooses from the old country's cantons
under the new one. Verified by `packages/server-core/src/options-membership.test.ts` (*a source
told the answers its field reads*, with *cannot change what was judged, and is stored, through the
answers it is handed*), `use-cases.test.ts` (*refuses, rather than stores rewritten, a response
whose source writes into the answers it is told*), `packages/spec/src/options-reads.test.ts`,
`packages/spec/src/options-reads-errors.test.ts`, and
`packages/renderer-suite/src/behaviours/options-reads.ts`, run against each renderer, with
*the rows on screen when an answer changes*.

*And the name is looked up among the deployment's own.* Through 0.6.0 the lookup read
`optionsSources[name]`, so a source named `constructor` was found in every object's prototype: a
document naming it was published against a deployment that configures other sources, and its
answers were stored unchecked, since what was found has no `members` — measured on 2026-10-18. A
name is now one the deployment configured or none, at publish and at submission ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md); B11).
Verified by `packages/server-core/src/own-properties.test.ts`.

A manufacturer incorporating formancy should treat `optionsSource` as an explicit,
per-field weakening of A6's guarantee — greppable in every published version, and named in
the `form.published` audit row's `optionsSources` detail, sorted and once each — rather
than as an equivalent alternative to a listed `select`. That detail was claimed here before
it existed: the record held the version and the hash and nothing else, so an operator told
to compare a form's lists against their configuration had nowhere to read them. It is now
written, and asserted in `packages/server-core/src/use-cases.test.ts` both ways round — a
form naming sources records them, a form naming none records no such field.

### A7a. A list from a source looks complete when it is not

*How it arises:* a select or a list of ticks whose answers come from a source (A7) shows at most
`maxRows` of the rows the source answered. A source backed by a database pages and does not count, and
until [0177](../decisions/0177-a-source-may-say-its-list-goes-on.md), in `0.6.0`, it could answer rows and
nothing else: one page was indistinguishable from every row there is, so it looked complete,
or claimed a total of `limit + 1`. A row the source matched and could not hand over — a value
a select cannot store — had nowhere to go but out, unsaid. Either way the person looking for an
answer that exists sees a list without it, reads it as not offered, and chooses the nearest
row that is. The membership check passes that row, because it is a member: the wrong answer is
a valid one, and nothing afterwards can tell it from a right one.

*Constraint:* a source may answer a page, `{ options, more, withheld? }`, beside every row, and
`acceptRemoteAnswer` in `@formancy/spec` refuses the whole answer for anything ambiguous — a
`more` missing or not a boolean, a `withheld` that is not a whole count, any other key — so a
misspelt or unasked-for key cannot make a cut list read as the whole one; a refused answer is
shown as a source that failed. `capRemoteAnswer` never reports a list complete when the control
cut it, the source said more rows match, or the source withheld any, which a fast-check property
holds over every answer and limit. `optionsStatus` in `@formancy/core/words` says which, in one
sentence for both renderers, and the sentence stands while a newer search is in flight, since
the rows it describes are still on screen. Verified by `packages/spec/src/options-source.test.ts`,
`packages/core/src/options-status.test.ts` and
`packages/renderer-suite/src/behaviours/options-status.ts`, run against each renderer, which on
0.5.0's renderers failed with a page refused as a failure and a capped sentence left standing
under a closed list. A list of ticks says it in a select's words, and a tag picker in a
typeahead's ([0215](../decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)): held for the
tick boxes by *says what its list leaves out, in a select's words* in
`sourced-ticks.ts` beside it, written after the change and passing at once, since `optionsStatus`
decides it.

*And rows that are for another text.* The rows of the search before stay on the screen until the source has answered for what was typed since. Through `0.20.0` Enter took one of them: the first in a tag picker, from `0.10.0`, and in a typeahead the one that Down had gone to, from
`0.2.0`. Somebody who typed `land` and pressed Enter at once had Aarau in the form, found for `a` before. The box or the chip names it, and nothing says that it is not what was typed (run in all three renderers on 2026-12-29). *Constraint:* where a text is typed, Enter takes a
row only once the rows are there that were found for it, and until then does nothing and does not send the form ([0327](../decisions/0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md)). Verified by
`packages/renderer-suite/src/behaviours/enter-while-searching.ts`, run against each renderer. A name typed in full is taken as the option that is called so, and a list that the source cut may leave out a second one of that name: the control says that the list goes on, and takes the one it
shows.

*Residual:*

- **The control believes the source.** A page that says `more: false` when more rows match, or a
  source that drops a row without counting it, is the silently partial list again, and nothing
  here can detect it. A deployment's source is part of the device's own verification.
- **Completeness is not said while a typeahead's list is closed, nor under a field a rule has
  disabled**, by design: nobody is choosing from a list there. It is said again when the list
  opens.
- **One sentence at a time.** While `more` is said, a `withheld` count is not, being a lower
  bound; and over a list the control cut, the rows the source withheld go unsaid.

### A8. One response is stored twice

*How it arises:* the answer to a submission never reaches the page — a dropped connection, a
proxy that timed out, a phone that changed networks before the `201` arrived — and the page,
or the person, sends it again. Or a request is replayed as it was sent. Until the change below,
each copy was stored: without `FORMANCY_CHALLENGE_SECRET` an exact replay was accepted as often
as the rate limit allowed; with it, a retry asked for a fresh challenge, solved it and was
accepted, since a challenge proves work per attempt and cannot say two attempts are one
response; and a signed-in submitter is never asked to solve one. Every copy is a
submission with its own id, audit row and webhook. A delivery's event id lets a receiver drop
a delivery it got twice; nothing let anybody tell a response sent twice from two people who
gave the same answers — two intake records, two orders, two appointments.

*Constraint:* **a response is stored once, under the id it was handed with its form**
([0169](../decisions/0169-a-response-is-stored-once.md)). `GET /f/:path` hands out a token,
new on every reading, naming that id and signed for that form with `FORMANCY_AUTH_SECRET`; a
draft hands out one naming the draft, the same on every resume. An anonymous submission without
it is refused, `400 submission_token_required`; one the server did not sign for that form is
`400 submission_token_invalid`. The id is the submission's primary key: the insert is written
first, with `ON CONFLICT DO NOTHING`, and when it conflicts nothing else is written — no
delivery, no claim, no audit row — and the send is answered `409 submission_token_spent` with
the stored id. A lookup before the replay gives a second send that answer rather than "unknown
file" for the attachments the first one claimed. A refused attempt spends nothing. The insert runs
on a connection that asked for `READ COMMITTED` as it started, so a second send that waited on the
first's uncommitted key finds it taken whatever level the database's sessions default to, provided
the request reaches PostgreSQL and nothing sets the level after it. The server's start check refuses
to start where something does at start, asking one connection, once; past it are
a connection pooler that drops the parameter in front of a default made stricter after the start,
a login trigger made after the start, and a pooler handing over a server connection another of its
clients set to another level (0267). At `REPEATABLE READ` or `SERIALIZABLE`
PostgreSQL refused that insert with `40001` instead, and the respondent was answered `500`, through
`0.14.0` (SOUP-DECLARATION, *Known anomalies*;
[0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)). Held by
`packages/server-core/src/submitting.test.ts` and, on real PostgreSQL, by *a response is stored
once* in `packages/server/src/server.integration.test.ts` — including two sends held at the
insert until both are there, which a plain insert answers with a `500` (observed) — by
`packages/server/src/racing-writes.integration.test.ts`, which holds the first send's insert open
while the second waits on it, with the deployment's sessions at each of the three levels, and failed
at the two stricter ones before the level was asked for; and by
`apps/admin/src/fill-pane.test.tsx`, *sending the response*, for the one browser client in the
repository: it sends the draft's token once it has one, and once the response is stored — a
`201`, or a `409 submission_token_spent` — forgets the draft and lets no save that was still
waiting or still starting its draft leave one behind (each watched failing). The token does not
expire, which the server-core cases hold by sending the tokens a form and a draft handed out a
month on — the draft's twenty-nine days on since 0271, inside the thirty days a draft is kept after
its last save, since an expired draft is not resumed — watched failing under a seven-day expiry that
every other case passed.

*Residual:* **a signed-in client that sends no token is stored as often as it sends**, as
before: an integration posting with an API key was handed no form, and is not asked for one. **A
new reading is a new response**: a host that reads the form again for every attempt, or a
person who reloads a page that kept no draft and sends again, makes a second response, and
nothing here can tell it from a second person. **A page holds two tokens once a draft starts**,
and a host that keeps sending the form's has a duplicate back through the reload that resumes
the draft — the documentation says to send the draft's, and the admin does; nothing makes a
host. **A draft can outlive its response** in a host that keeps the draft's key after the
response is stored, or lets a debounced save fire after the send: the first resumes a finished
draft whose every send is refused, the second starts a new draft holding the stored answers and
sends its unspent token on the next visit — the duplicate again. The documentation says to
forget the draft on a `201` and on `409 submission_token_spent` and to drop the pending save,
and the admin does; nothing makes a host. And the token is not an anti-automation measure: a
script reads the form for one like anybody else (C1's residual, and 0059's reasoning).

---

### A9. Code reading submissions is given a type the stored data does not have

*How it arises:* an integrator types a form's submission data with what `formancy types`
printed, and the type says a field holds a string where a stored submission holds something
else — so code that trusted the type mishandles real data without a compiler noticing.

*Constraint:* the type is printed from `ANSWER_KINDS`, the table the engine refuses a
submission against, and is never re-derived from documentation
([0190](../decisions/0190-a-form-has-a-type.md),
[0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md)). Every key is
optional, because no static reading of a document can say which fields a replay will find
answered. Verified by `packages/cli/src/agreement.test.ts`, which compiles values the engine
keeps and refuses for every field type against the printed type, and by the install test,
which runs the packed bin and type-checks its output outside the workspace.

*Residual:*

- **The type describes one version of the form.** A submission bound to another version
  holds that version's answers. The printed header names the schema hash it came from; using
  it for submissions of another version is the integrator's mistake to make.
- **It is wider than the data in one place**: `''` for a date, a time or a choice with no
  listed options compiles, and the engine refuses it.
- **Submissions stored before 0189** were not checked for their shape and may hold answers the
  type does not describe.

### A10. An answer the person did not give is stored as theirs

*How it arises:* a field has a `default`, and either the person submits without reading the
question — so the author's answer is stored as one the person gave — or a default is filled in
where nothing was fresh: a resumed draft gets back an answer somebody cleared, or the server's
replay stores one a response never sent.

*Constraint:* a default is applied only where something is fresh — a form opened with nothing
handed in, a row added, a field shown again after its hiding cleared it — and never to a draft, a
prefill or the server's replay, which start exactly as handed in; the server replays a response
with no data as `{}`, not as a new form. The engine refuses to open a document whose default its
field would refuse, with the check every answer gets, so a default cannot be an answer the
server rejects ([0197](../decisions/0197-a-default-is-where-something-fresh-starts.md)). Verified by
`packages/core/src/default.test.ts` (nothing handed in is filled; a refused default keeps the
form from opening) and `packages/server-core/src/submitting.test.ts` (a response without the
answer, or with no data, is stored without it). No field's default is filled into a value handed
over while it first settles, a field its settling hides and shows again included
([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)), verified by *a
value handed over fills no default* in `packages/core/src/engine-logic.test.ts`.

A new form's defaults, and its suggestions, are written before its first pass's `visible` rules run,
so in a branch that pass hides they are read by its rules before the hiding clears them — answers
nobody gave, to questions nobody was shown. Until 2026-12-12 a computed rule reading one that could
not be worked out once the branch was cleared kept what it had computed from it, so the browser
stored a value worked out from an answer nobody gave and nobody sent, which the server's replay did
not store, and judged by it: a fee of 60 from a hidden default of `'X123'` required a receipt in
the browser and not on the replay. The pass runs again over what it cleared
([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)), and a computed
rule that cannot be worked out now holds nothing
([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)), so no
computed rule keeps a value it worked out from such an answer once the answer is cleared. Verified
by *in a branch the first pass hides leaves no value computed from it* in
`packages/core/src/default.test.ts`, its twin for a suggestion in `suggest.test.ts`, and the walks'
form *a group hidden as the form opens, its default and suggestion read by rules that err once it
is cleared* in `replay.test.ts`, each of which failed against the engine before. A suggestion
outside the branch that reads into it keeps what it wrote from it, and a computed value worked out
from that suggestion is worked out from an answer that is there: a copy of a hidden group's default
`'X123'` and a fee of 60 worked out from the copy are stored by the browser and the replay alike,
pinned by *a suggestion outside it that read into it keeps what it wrote* in `suggest.test.ts`.
That is the residual below.

Until 2026-12-12 the engine topped every list up to its `minItems` before the first pass of the
rules, whatever it was handed and whether or not a rule hid it, so that pass read rows the person
was never given; read from `0.1.0`'s engine, in every release. Measured on 2026-12-11 against
`main`: where a rule reads a list while it is hidden — a reason asked for only while there are no
children, the children's list shown only once somebody has some — the replay of what a browser
sends read the rows it added, hid the reason, cleared it and refused the response for want of the
reason the person gave; a draft of it opened with the reason cleared; and a hidden list whose
hiding keeps its answers stored the rows it was given, though nobody saw them. A list the first
pass hides now gives back the rows it was topped up with and is topped up when it is shown, and what
that pass cleared from a value handed over is given back where its field ends shown and empty
([0248](../decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)); the
lists are still topped up before that pass, now in one write, so its rules read every shown list
with its first rows, where one at a time a pass between two read the later list empty. *Residual:*
an answer hidden while a list the settling hid and showed again is still short, and shown once the
list is topped up, is cleared and not given back; the walks found no value a browser sends that
takes that road, and a prefill or a body no browser sent can.
Verified by *a list a rule hides as the form opens is given its first rows when it is shown* in
`packages/core/src/repeater.test.ts` — the replay, the draft, the answer hidden as the form opens
and the hidden kept list each failed against the engine before, and a rule reading every shown
list with its first rows against it and against a version that topped the lists up after the first
pass — and by the
ninth form `replay.test.ts` walks, which failed against the engine before within its first few
walks.

*Residual:* **a body no browser sent, with a list shown and short of its `minItems`, is topped up
and the rows added take their fields' defaults**: measured on 2026-12-11, the replay of
`{ "items": [] }` for a list with `minItems: 1` stores a row holding the default of its field, an
answer the response never sent. A short submission is topped up rather than refused by choice
([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)), so an integrator that posts
without a list it does not use is not refused; a browser never sends a shown list short of its
minimum.

Not on a page the answers walk past, where a default would be an answer to a question nobody was
asked: a new form's defaults, and a list's first rows, on a page skipped from the start are left
out of what is stored unless the field's own `clearOnHide` is false, and are there when the page
is walked into ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). They still answer
every rule, in the browser and on the replay alike, so a value computed from one is stored without
it (A3). Until 2026-11-26 they were stored; measured that day against `main`. Verified by
`packages/core/src/skip.test.ts` (*leaves out a default and a list of rows nobody was asked for*).

*Residual:*

- **A submission does not record that an answer was left at its default.** A default left alone
  and the same answer chosen are stored identically, and nothing here can tell them apart. Where
  that difference matters — a clinical question, a consent — the field should have no default;
  `required` without one makes the person answer.
- **A required field with a default is answered before anybody reads it**, so `required` does
  not make a person look at that question. A form can ask for a review before sending
  ([0204](../decisions/0204-answers-can-be-checked-before-they-are-sent.md)), where every answer, a default left alone included, is shown in
  words — but nothing records that the person looked.
- **A field shown again shows its default again**, including to somebody who cleared it, changed
  the answer that showed it and changed that back.

**A suggestion is an answer nobody gave until somebody keeps it, and is stored as theirs**
([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)). Like a default,
a `suggest` rule fills its field only in a form opened with nothing handed in, and in a field shown
again after its hiding cleared it, never while a value handed over first settles; unlike one, it
follows what it reads until somebody writes the field. A draft, a prefill and the server's replay
start as handed in. Verified by *a value handed over is filled by no suggestion* and *but not while
a value handed over first settles* in `packages/core/src/suggest.test.ts`.

*Residual:*

- **A submission does not record that an answer was suggested.** A suggestion left alone and the
  same answer typed are stored identically. Where that matters, the field should have no
  suggestion.
- **A required field with a suggestion is answered before anybody reads it**, as one with a default
  is, and a review before sending shows it in words without recording that the person looked.
- **The form says nothing about a suggested value being one.** The control shows it as an answer,
  in the field's own box; an author who wants it marked says so in the field's `description`.
- **A suggestion that stops being evaluated keeps the last value it wrote, and that value is
  submitted as the person's answer**, where a computed value in its place is removed (0251). A
  result that errors is not written (0189), so an estimate
  suggested as twice a quantity keeps the 6 it wrote for a quantity of 3 once a hiding clears the
  quantity, and the server stores 6, with no quantity. The browser and the replay agree, and the
  person saw 6, but nobody gave it, and what it was worked out from is not sent. Measured on
  2026-12-12, and pinned as it is by *a suggestion that stops evaluating keeps the last value it
  wrote* in `packages/core/src/suggest.test.ts`, which fails against an engine that clears the field
  instead.

### A10a. A number is stored as another than the one typed

*How it arises:* every key pressed in a number box makes another answer, and a renderer draws the answer. Written back into
the box while somebody is still typing, it takes away what was on the way to being a number: `-0` is minus nought, which
is written `0`, so the minus is gone and `-0.5` is stored as `0.5`. The box shows the wrong number and nothing is said.

*Severity:* a temperature, a correction or a balance with its sign lost is a plausible answer, so no rule and no reader has
a reason to doubt it. Through `0.17.0` the Angular renderer did this in every release, `0.1.0` included,
in a number field with neither `grouping` nor `decimals`: for a number between minus one and nought typed a key at a
time, and for one typed with an exponent, where `1e5` became 5. The adapter for Angular Material lost the sign too.
React's own number box leaves a text alone that means the same number, so its renderer did not. A field with `grouping` or
`decimals` is a text box of its own (A13) and was not affected, and neither was a number pasted in whole.

*Constraint:* a box of the browser's own, a date's or a time's, is written only where it does not already say the answer, decided in one place, `boxSays` in
`packages/spec/src/box-says.ts`. A number's keeps the text typed for as long as the answer is the one it made (A13). Verified by the test of the first, by *keeps the sign of a negative decimal* in
`packages/renderer-suite/src/behaviours/number-field.ts`, run against each renderer, and its twin in
`packages/angular/material/src/controls.test.ts`, and by
`checkTypedAtPace` in `scripts/number-entry-browser-test.mjs`, which types into both renderers in Chromium at the pace of
a person. Each failed before, in Angular.

*And a key that the browser leaves out.* Through `0.20.0` a number field with neither `grouping` nor `decimals`, a rating or a slider that lacks a bound among them, was the browser's number input in every renderer, Material's included. Which decimal mark that takes is decided by neither the page nor the form in Chromium, but by the browser's own
language, and on Windows, where the region set there has the same language, by how that region writes a number. A key it does not take it leaves out, as WebKit does. `500,50` was stored as 50050, a hundred times the amount, in a Chrome set to English **and in a German one on a Windows set to Switzerland**, and `12abc` as 12; the box showed the wrong number and nothing was said. Firefox kept the text and handed out nothing, so the answer was stored as none, and a question that has to be answered said that it needs an answer. In Chromium the mouse
wheel over the box counted the number up or down while it had the focus. Measured on 2026-12-29 on Windows, in Chromium in four languages with the region set to the United States and to Switzerland, and in Firefox and WebKit.

*Constraint:* a number field is a text box, which keeps every key, in every renderer and under Material. What is typed is read by one function, `parseNumberEntry`: with a point or a comma where only one number can be meant, and with one mark for its groups and another for its places. What can be two numbers is read with the form's own decimal separator, `1.234` in an English form as it always was, and refused with the other: `1,234` there. What is
none is refused: `12abc`, `12,34,5`, `1.234 567`. The sentence shows how to write one. Before an exponent the mark is
the decimal one in every form: `1,234e5` is 123400. What was read stands in the box once the person leaves it
([0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). Verified by *in a field that says nothing of its look* in `packages/spec/src/number-display.test.ts`, by *a number field with neither* in
`packages/renderer-suite/src/behaviours/number-field.ts`, run against each renderer, by its twin for Material, and in Chromium by `checkTypedAtPace`. Each failed before.

*Residual of that:* a thousand and more, typed with the group mark of another language, is stored as one and a bit: `1,234` in a form whose decimal separator is the comma, which Firefox and a Chrome that takes a comma read so before, and one that drops it as 1234, and `25.000` in an English form, stored as 25 as in every
release. The box then says 25, and `1,234` stays as it was typed. `12,50` typed for `1250` is 12.5, and only the box says so. **The builders' own boxes** for a bound, the width of a column and the value of a condition had the same fault, so an author with
such a browser who typed `0,5` wrote 5 into the form, and half a number took a bound away. They are read by the same function from `0.21.0` on ([0326](../decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md); verified by `packages/builder-core/src/number-box.test.ts`, and by the same cases in `packages/builder-react/src/number-box.test.tsx` and `packages/builder-angular/src/number-box.test.ts`). **A form that was
built before is not changed by it**: compare its bounds, the widths of its columns and the values its rules compare with to what was meant, the whole numbers among them, since a half was stored as 5.

*Residual, and it is the general one:* the cases that existed typed a number at once, or asked only for the end of it. The
box was right again whenever the next key came before the renderer had drawn, which a test's always does. A control that a
host writes itself has the same trap. In Angular the way round it is, for a number, `[formancyNumberEntry]` with `[value]` bound to what it shows, as `MIGRATIONS.md` writes it, and for a date or a time `[formancyBoxValue]` in place of `[value]`.

### A11. A condition the builder wrote compares another moment than the one its author chose

*How it arises:* an author compares a date-and-time field in the builder's condition editor.
The editor's box holds the author's wall clock with no zone, and every release through `0.13.0`
wrote that text into the rule as typed. Answers are instants in UTC with seconds, and a rule
compares the two as text. So the rule held at the wrong moment, off by the author's offset from
UTC, and a rule using *is* never held. A `visible` rule showed or hid its field at the wrong
time, a `required` one asked or did not, and a `validate` one accepted what its author meant to
refuse or refused what they meant to accept. Every gate passed it: the expression type-checks,
and it decides something for every answer.

*Constraint:* `conditionOf` in builder-core, which both builders' editors call, reads the
editor's date and time as the author's wall clock in their own zone and writes the instant as
every answer is written
([0235](../decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md)).
Verified by `packages/builder-core/src/condition-draft.test.ts`, *a date and time compared*,
which pins Zurich and New York and runs the rule through the engine. Observed failing before the
change. And a publish names, as a warning, every rule comparing a date, a time or a date and time
with a string literal not in its answers' shape, whoever wrote it
([0236](../decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)).
Verified by `packages/core/src/temporal-literals.test.ts` and, at the publish,
`packages/server-core/src/use-cases.test.ts`. Both were observed failing before the change.
A date and time with a `precision` takes a second path in the same editor: its row holds the
stored answer the typed control reports, and `conditionOf` writes that, the control converting
the author's wall clock to the instant with `storedFromTyped`. Verified by *a time or a date and
time with a precision compared* in the same test file, which pins Zurich, and by the builders'
`logic-panel` tests that type, paste and drop through the control, including a paste and a drop
in the hour the clocks repeat, which failed in both builders when the row held the typed digits
and read the later 01:30Z back as 00:30Z.
Changing the `precision` of a field in a builder carries its bounds, its default and the literals in
rules that compare it along when the rewrite names the same moment, and refuses, leaving the
document as it was, when it does not: `08:00:00.250` is not cut to the second. A bound is refused by
the validator (`bounds.width`); a default and a rule literal by the builder, pointed at that default
or that rule, because the validator holds no default to a width and reads no rule's condition. A
default left at the old width was accepted, and the form then refused to open. Every value the
rewrite writes is checked against `temporalShape` before it is used, so a fault in its hand-written
spelling refuses the change rather than writing a value of another shape: observed once by breaking
the spelling by hand, when a default was refused rather than written as `09:00.000`, and pinned by
no test, since no value in the shape reaches it. A field inside a page is carried like any other,
and a rule comparing two temporal fields with each other is refused when the change would give them
two shapes, because no edit to one field changes the other. Verified by
`packages/builder-core/src/reprecision.test.ts`, which failed with the session's property command as
it was; for a field inside a page, with the rules looked up by the key path instead of the data
path; and, for a default, while the default was left at the old width and the session said ok. A
comparison through a list rule's own variable is not rewritten, being not seen at publish either,
and a saved example is not rewritten.

*Residual:*

- **A rule written by an earlier builder keeps the expression it was published with.** The
  author's zone was never recorded, so nothing converts it. A publish names it, but warns rather
  than refuses, and only when its form is published again: a version nobody republishes is never
  looked at. `MIGRATIONS.md` asks a deployment to republish each form.
- **The zone is the author's machine's.** A builder in a browser set to another zone than the
  author's wall clock writes that zone's instant, as a renderer stores a respondent's answer in
  their browser's zone.
- **Only a literal compared directly with the field is named.** One built by a function, passed
  through `timestamp()`, held in a list for `in`, or a comparison of two fields, is compared as
  written and named by nothing.

### A12. A time or an instant is compared with something of another width, and the rule answers wrongly

*How it arises:* a `time` or `datetime` field declares a `precision` (spec version 6), so every
answer to it has one width: `09:30:00.000` at precision 3. A rule compares an answer as text, and
text orders as time does only between strings of one width: `"…:56.000Z" < "…:56Z"` is `true` for
the same instant, measured on 2026-11-16. A rule comparing such a field with a literal at another
width, `opens > "09:00"`, or with a temporal field of another width, holds at the wrong moment, and
one using `==` holds for nobody. A `visible` rule shows or hides its field at the wrong time, a
`required` one asks or does not, and a `validate` one accepts what its author meant to refuse.
Every gate passes it: the expression type-checks, and it decides something for every answer.

*Constraint:* `crossWidthComparisons` in `@formancy/core/authoring` finds each comparison (`==`,
`!=`, `<`, `<=`, `>`, `>=`, on either side, `item` resolved to its repeater in a row rule) of a
field that declares a precision with a literal not in its shape, and of two temporal fields of
different shapes where either declares one; shapes are compared, not lengths. A publish
refuses such a rule with `invalid_logic` and stores nothing, and the MCP check and the builder's
authoring loop report it as the publish refuses it
([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)). The sentence says what
to write for what is compared, and offers `timestamp()` only between two dates and times: on a time
or a date it is an error, and a `visible` rule that errors shows its field, so the advice would
have published this hazard's own outcome. For a date against a date and time it offers nothing:
which day an instant falls on depends on a zone the rule does not have, and the instant's day in
UTC, offered while this was built, held on the wrong day for part of the world. For one fixed set
of comparisons the expressions offered are run on answers at the fields' widths, by *each
expression a refusal offers runs on answers at the fields' widths*: two dates and times, at the
top of a form and in a row, which are offered `timestamp()`, and a date against a date and time
on either side, which must be offered nothing. It failed on the old sentence's
`timestamp(a) < timestamp(b)`, written on no field of the form; the cases for a time
failed while a time was offered `timestamp()`. The empty-literal idioms are compiled, not run, by
*each way the empty literal message offers compiles as the rule it would replace*. An empty
literal, `opens != ""`, is refused with the test that asks whether the field was answered, and
`opens == ""` with the one that asks whether it was not. Verified by
`packages/core/src/temporal-widths.test.ts`, by *refuses a rule comparing a temporal answer across
widths, and persists nothing* in `packages/server-core/src/use-cases.test.ts`, and by
`packages/mcp/src/tools.test.ts` and `packages/builder-core/src/authoring.test.ts`. A bound, which
the engine compares as text, is held to its field's width by the validator (`bounds.width`) and to a
day that exists (`bounds.noSuchDay`), in `packages/spec/src/temporal-bounds.test.ts`. Each was
observed failing before its change. The constraint holds for a rule the builders' condition editors
write too: they write a literal on such a field at its width, and each builder's *digits typed are
written as the instant at the field width* (`packages/builder-react/src/logic-panel.test.tsx`,
`packages/builder-angular/src/logic-panel.test.ts`) types into the control, adds the rule, asserts
that `crossWidthComparisons`, the check publish applies, finds nothing in the document, and reads
the rule's CEL. Those are the cases that failed with the editor writing the instant to the second,
at version 5's width. The session's `canPublish` is not asked: it is the validator's verdict, which
reads no rule's condition, and is valid for a document holding a comparison across widths. The
builder-core cases cannot fail so: the answer the control reports is already the instant at the
width, so version 5's path writes the same text for it, and *the rule written is not a comparison
across widths* there records the property rather than guarding it.

*Residual:*

- **A comparison through a list rule's own variable is not seen.**
  `steps.all(s, s.at >= startedAt)` publishes whatever the precisions of `steps[].at` and
  `startedAt` are, and compares as text: wrongly, when they differ. `@formancy/expressions` takes a
  comprehension's variable for no field, as 0236 chose, pinned by *gives none through a
  comprehension's variable* in `packages/expressions/src/compared-literals.test.ts`. The builders' condition editors write no
  list rule, so only a hand-written one reaches it, by an author or by an agent through
  `@formancy/mcp`. The advice, in the record and the documentation: give the fields compared in a
  list rule one precision, or, for two dates and times, compare them with `timestamp()`.
- **`timestamp()` compares to the millisecond.** The refusal offers it for two dates and times, and
  in `@marcbachmann/cel-js` 8.0.0 it cuts every digit after the third:
  `timestamp(a) < timestamp(b)` is `false` for two instants a microsecond apart, measured on
  2026-11-16 ([`SOUP-DECLARATION.md`](SOUP-DECLARATION.md)), and pinned by *compares timestamps to
  the millisecond, cutting the rest, as the documents say* in
  `packages/expressions/src/evaluate.test.ts`. A rule
  using it cannot tell apart two answers closer than that.
- **Only a literal or a field compared directly is seen.** A literal built by a function, passed
  through `timestamp()`, held in a list for `in`, or compared through a computed index is not.
- **A field without a precision is not refused.** A literal not in its shape is warned about
  (A11), and a comparison of two such fields, a `date` with a `datetime`, is named by nothing, as
  in 0.13.0 (*is not reported for two fields neither of which declares precision*, in
  `temporal-widths.test.ts`).
- **One form's submissions can hold two widths** once its precision changes, since submissions
  never migrate. A rule reads one submission at a time, at its version's width, but an export or a
  sort across the change mixes them. The diff calls every change to `precision` lossy.

### A13. A number is shown, or said, as another number than the one stored

*How it arises:* a number passes through a formatter on its way to a person, and the formatter
decides how many digits it keeps. Through 0.14.0 the answers checked before sending and a
submission read back said every number through `Intl.NumberFormat` with its defaults, which keep
three places after the separator: 0.0001 was said "0", -0.0004 "-0" and 12.3456 "12.346", and the
error under a field said a `min` of 0.0005 as "Enter 0.001 or more" — measured on Node 24.21
(ICU 78.3). A reviewer confirming a dose, or a person reading the bound they were refused by, read
a number the form did not hold. The same happens to anything that rounds the double rather than its
decimal text: `(1.005).toFixed(2)` is `1.00`, because the double nearest 1.005 lies below it, where
the person typed 1.005. The admin's summary of responses printed a number question's lowest and
highest as `String` writes a double, `1e-7`, and its mean rounded on the double, so a mean of 1.005
read 1 and one of 1e21 read 999999999999999900000. And a display property that rounds a person's
entry, or stores what it shows, changes the answer itself — as does an entry read loosely: in the
first version of the box below, `0.125` typed in a German form was read as a group and stored as
125, and `2.500` in a German field without grouping as 2500, with no error, found in review
before it was merged.

*Constraint:* a number's digits come from one function, `formatNumberForDisplay` in
`@formancy/spec`, which both renderers' boxes, the review, a submission read back, the error words
and the admin's summary of a number question call, with the one set of separators the form's words
carry, or for the summary and a read-back outside a form, the document's default language's
([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)):

1. **The digits are the double's shortest round-trip text**, `String`'s, its exponent written out,
   and rounding is done on that text, half away from zero — never on the double, through `toFixed`
   or `Intl`. 1.005 at two places is 1.01.
2. **A person's answer is never shown with a digit dropped.** `decimals` pads (12.5 is shown 12.50)
   and never cuts (12.345 stays 12.345); it does not limit what can be typed, so the box never
   stores a number other than the one typed. Refusing a third place is a `validate` rule's.
3. **Only a value a computed rule writes is rounded**, to exactly the field's places, in its
   read-only box, in the review and in a submission read back; the engine keeps, sends and computes
   with every digit, so the server, replaying the rule, judges the number the browser sent. Which
   values those are is the snapshot's `computed`, not its `readOnly`, which every field of a form
   opened read-only has: rounded by `readOnly`, such a form showed a person's stored 12.345 as
   12.35, found in review before it was merged ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

`grouping` and `decimals` are display only: the answer is the number, and an entry is read
strictly, in the form's separators — in a field that groups, groups of three after a first that is
not zero, or none; in one that does not, no group separator at all — with text that is no number
handed to the engine as typed, which refuses it as `type` rather than storing a guess: `12,5` where
the decimal separator is `.` is neither 125 nor 12.5, and `0.125` in German is not 125. A field with neither property shows no
groups to be mistaken for, and is read more widely (A10a). A sign or
a decimal separator alone, the first key of a number, is no answer. Verified by
`packages/spec/src/number-display.test.ts` — rounding on the text (1.005, 1.255, 9.995, a carry
through the groups), padding that never cuts, the exponent written out, the strict entry, a
zero-led group and a group in a field that does not group refused — each case failing against a
mutation that rounds through `toFixed`, rounds a person's entry, leaves the exponent, reads a group
anywhere, or before the fix, reads `0.125` as 125; by *a number in words* in
`packages/core/src/answers-in-words.test.ts` and *a bound is said with every digit it has* in
`error-words.test.ts`, which failed on `main` with "0", "-0", "12.346" and "Enter 0.001 or more.";
by *a number to review* in `review.test.ts`, which holds the review and the read-back to the same
words and fails against a read-back that misses a row's computed field or a list a rule writes
whole; by *says a number's range and mean as a person reads them* in `summary.test.ts` and
`apps/admin/src/responses-summary.test.tsx`, which failed on the summary as drawn, "Lowest 1e-7"
and "mean 1" for 1.005; by
`packages/renderer-suite/src/behaviours/number-field.ts`, run against each renderer, whose German `0.125` and
`2.500` cases failed against the first version of the box; by the `number-display` conformance
fixture, whose `expectShown` steps failed against React drawing the browser's number input and
against a computed value shown unrounded; and by its read-only variant, `number-display-read-only`,
with *of a form opened read-only, rounds only what a rule computes* in `review.test.ts`, which
failed under every binding and in the review while they rounded by `readOnly`.

**A number in formatted text was torn apart in Angular.** Not by a formatter: the template that draws a `richtext` answer had a
space on each side of every run of text, so `1**0** mg` was read as "1 0 mg", and "0.**5**" as "0. 5". In every release from
`0.2.0` to `0.17.0`, in the preview under the box and wherever a host shows an answer with `FormancyRichText`; the answer is stored
as it was written, and React drew it as it was. Verified by *is shown with the spaces that were written, and no others* in
`packages/renderer-suite/src/behaviours/rich-text.ts`, run against each renderer, which failed against Angular's before. The case beside it had cut the spaces off before it compared.

*Residual:*

- **A computed value is shown rounded.** A reader sees 333.33 where the form sends
  333.3333333333333, by design, in the box, the review and a submission read back; what is stored
  and sent is the whole number. A computed value nearer zero than half the last place shown is
  shown as zero, with no minus: -0.004 at two places is `0.00`, and 4e-21 at twenty is twenty
  zeros, measured 2026-12-13. A field whose reader must see every digit of a computed value
  declares no `decimals`.
- **A typed number past a double's precision is stored as the nearest double, and shown as that
  on blur**: `9007199254740993` is stored and shown `9007199254740992`, and
  `0.1234567890123456789` `0.12345678901234568`, measured 2026-12-13. The box then shows what is
  stored, which the browser's number input, showing the text typed, did not; the number typed is
  not kept, as it never was.
- **A number in words is written in groups of three with Latin digits and an ASCII minus**, for
  every language. A language a host adds keeps neither its own digits (Arabic-Indic, Devanagari)
  nor its own grouping — Spanish and Polish leave four digits ungrouped, Indian English groups in
  lakhs — nor U+2212 as its minus, all of which `Intl` gave the words before. English, German and
  French read as they did, every digit now said.
- **A submission read back outside a form** — the admin, the response summaries — is written with
  the separators of the document's default language, since no host's reach it there.
- **Text that can never be a number is stored as typed until the person corrects it.** The engine
  refuses it as `type`, with a sentence that shows how to write a number and does not say what was
  wrong with this one. Meanwhile a rule reading the field errors on the string
  and fails open ([0022](../decisions/0022-fail-open-fail-closed.md)), so a field it hides is shown, and a
  source reading the field through `optionsReads` is handed the string.

### A14. A rule rounds a value other than the one its author meant

*How it arises:* a number answer is a double, and arithmetic on doubles leaves noise: 3 × 19.90 is
59.699999999999996, and a rate meant as 1.245 arrives as 1.2449999999999999, which rounds to 1.24
where the sheet its author checks the form against, keeping fifteen significant digits, gives 1.25.
Exact money is a `decimal`, and the way from a number field to one was the checker's hint, *convert
the double or int side with dec()*: in 0.14.0 `dec(price)` type-checked, published, and failed at
every evaluation, so the computed field held nothing. A rule that must round a half to the even
neighbour, or to significant digits, could not say so.

*Constraint:* a double becomes a decimal through `dec`, and rounding says how
([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)):

1. **`dec(x)` is the decimal the double prints as**, its shortest round-trip text with the exponent
   written out, so a number typed with up to fifteen significant digits arrives as the number
   typed, `19.90` as 19.9; **`dec(x, n)` is its first `n` significant digits**, rounded on the
   double's exact value, so `dec(x, 15)` drops the noise arithmetic leaves. Either has the fewest
   places that hold its digits, so a product of two adds only those. Which one a value needs is
   the author's to say.
2. **What has no exact decimal is an evaluation error, never a nearby decimal**: `NaN`, an infinity,
   more than 20 places, digits past 20 places that are not zeros.
3. **`round` and `roundSignificant` take `"half-away-from-zero"`, the default, or `"half-even"`**,
   and any other string is an evaluation error naming both. A `computed` field holds nothing while
   its rule errs ([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)),
   a `visible` rule fails open and a `validate` rule closed ([0022](../decisions/0022-fail-open-fail-closed.md)).
4. **A document declaring version 6 or below that calls one is refused at publish**, by MCP's
   `validate_form` and in a model's run, naming the call, since 0.14.0, version 6's last reader,
   refuses or fails each; and **the engine compiles its rules without them**, so a version 6 rule
   calling `dec` of a number fails at every evaluation, as on 0.14.0 (E5).

Verified by `packages/expressions/src/decimal.test.ts` — the doubles read as they print, the
exponent written out, the noise dropped at fifteen digits, each refusal, both modes, and the
significant-digit table with its carries — and `money.test.ts`, through CEL, where `dec(x, 15)`
rounds 1.2449999999999999 to 1.25 and a misspelt mode errs naming both; by
`packages/core/src/call-versions.test.ts` and the publish, MCP and model-run cases E5 names; and by
*demonstrates money worked exactly* in `apps/playground/src/starter.test.ts`, which failed with
59.699999999999996 against the starter's line total in doubles.

*Residual:*

- **Choosing the wrong `dec` is silent.** `dec(x)` on a computed double keeps its noise, so
  1.2449999999999999 rounds to 1.24; `dec(x, 15)` on a typed number of sixteen digits cuts it,
  `1234567.891234567` becoming `1234567.89123457`. Nothing tells the author.
- **A product whose exact digits pass the twentieth place is refused**, as an evaluation error, not
  rounded: two factors of fifteen significant digits between 1 and 10 have fourteen places each,
  and `dec(4.0 / 3.0, 15) * dec(10.0 / 7.0, 15)` errs with *Decimal scale 28 exceeds the maximum
  of 20*. The author rounds a factor first; a computed rule that does not holds nothing while it
  errs.
- **A misspelt mode is found when the rule runs**, not at publish: `round(d, 2, "half-up")` errs on
  every evaluation, so a computed field holds nothing from the first answer.
- **`dec(x)` reads the runtime's text for a double.** ECMA-262 requires the fewest digits that read
  back to it, and where more than one last digit would do recommends the nearest rather than
  requiring it. V8, which Node 24.21 runs, takes the nearest; no other engine was measured, so that
  a browser on another engine and the server's replay read one double alike rests on that
  recommendation (A2). `dec(x, n)` reads `toPrecision`, which the standard fixes.
- **A version 6 `dec` of a number the check cannot type is published, and fails when it runs** —
  a row's member, `dyn()`, any field in a rule that compares a field with null — as on 0.14.0, so
  the author learns of it from a rule that does nothing, not at publish (E5).

### A15. An engine runs rules other than its document's

*How it arises:* a host building many engines over one document compiles it once with
`prepareForm` and hands the prepared form to each
([0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).
The prepared form holds the document's rules compiled. Handed with another document — the next
version of a form, an edited copy, a document read again from storage — an engine would run the
first document's rules against the second's fields: a total worked out by last version's formula,
a field shown or required by a rule since changed, and on the server a submission judged, and
stored, by rules its form no longer has (A1, A2, A3).

*Constraint:* a prepared form serves only the object it was prepared from. `createFormEngine`
refuses one whose `schema` is not the very object handed as `schema`, compared by identity, so an
edited copy and a copy equal in every property are refused; it refuses a `{ schema }` that
`prepareForm` did not make, since what an engine reads is kept beside each prepared form, not on
it, and in TypeScript such an object does not compile, the type carrying a brand no value has; and
a prepared form is frozen, so its `schema` cannot be reassigned past the check. Nothing of
an engine's is in it — answers, capabilities, locale, side, read-only — and what it shares is
frozen, each list and each entry in it, so one engine cannot write into what the next reads. An
engine handed none prepares its own, so the rules an engine runs are compiled by one path either
way. Verified by `packages/core/src/prepared-form.test.ts`: the copies and the lookalike refused,
each case failing with its check removed, and the lookalike a compile error, which `pnpm typecheck`
holds by a `@ts-expect-error` it reports unused without the brand; the `schema` not reassignable; a client and a server
engine, and a form opened read-only and one opened to edit, keeping their own answers, side and
behaviour from one prepared form; every shared list and entry frozen; and engines built from a
prepared form another engine has used showing what an engine preparing its own shows.

*Residual:*

- **A document edited in place after it was prepared is not noticed.** It is still the object the
  prepared form was made from, so it passes the check, and an engine built from the old prepared
  form runs the rules it was prepared with against whatever the document now says. Pinned by *a
  document edited in place after it was prepared runs the rules it was prepared with*, and recorded
  in arc42 §11.3. A host that edits a document in place prepares it again, and drops the old one.
- **What an entry holds is not frozen**: a rule, which is the document's own object, a node's path,
  and a compiled program. Nothing in the engine writes into them; nothing stops code that reaches
  them from doing so.

### A16. A rule about who is filling the form in is judged for a viewer nobody named

*How it arises:* a rule can ask whether the person filling the form in holds a role,
`hasRole("reviewer")`, and the host answers through `capabilities.roles`
([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)). Over a host that never
said who is viewing, the call has nothing to answer. As an error, every `visible` and `disabled`
rule calling it fails open (A5, [0022](../decisions/0022-fail-open-fail-closed.md)): `disabled`
when `!hasRole("reviewer")`, written to keep a field from everybody but a reviewer, enables it for
everybody. As `false`, every rule is decided as though nobody held a role, which is a guess, and
one keeping a field from a role fails open: `visible` when `!hasRole("guest")` shows it to
everybody, `disabled` when `hasRole("author")` unlocks it. Either way a person the rule was
written about changes, or sees, a field it was written to keep from them, and nothing on the
screen says the rule did not decide.

*Constraint:* the failure is refused before any rule runs. A document that calls `hasRole` — read
once, when it is prepared, from every compiled rule's, row rule's and skip's own calls, so a
spelling nobody thought of is found — refuses to build an engine whose capabilities have no
`roles`, in a sentence naming `capabilities.roles`; asked of each engine, so one prepared form
cannot carry one host's answer to another. That refusal is the guard. The call itself errs without
roles and never answers `false`, but the error does not reach every rule around it: CEL's `&&` and
`||` answer when one side decides, so `!hasRole("guest") && status == "x"` is false, without roles,
whenever `status` is not `"x"`. A caller evaluating a rule without an engine and without roles, as
the builders' rules overview does when handed capabilities naming none, gets such an answer. The
roles are drawn once a pass and frozen as a copy, so a pass judges one viewer. A `roles` that is
not a function, or that answers anything but a list of strings, `undefined` included, is refused
with a `RangeError` on the pass that asked — when the engine is built, for the first. On the
server the replay judges with the roles the deployment hands it, never with anything a browser
sent, and the publish gate builds its engine with the capabilities the deployment composes, so a
server whose capabilities name no roles refuses to publish such a document rather than accept one
it cannot replay. `@formancy/server` composes none unless it is given `senderRoles`
([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)): then its
publish gate judges with no role held, and about a form that asks it asks the deployment once a
request, hands the browser that list with the form and the replay the list it resolves for the
submission — and A18 says what it believes in doing so.

Verified by `packages/core/src/viewer-roles.test.ts`, whose refusals failed, five of them, against
the engine before the check and again with it removed, whose skip case failed with skips left out
of the reading and whose row rule's case with row rules left out; by
`packages/expressions/src/has-role.test.ts`, whose case *is an error, not false, when the pass
carries no roles* failed with the call answering `false`, and whose case *errs without roles, but a
rule around it answers where the other side decides* pins the absorption and failed with the CEL
library's absorption of an error on the left of `&&` and `||` taken out; by
`packages/expressions/src/capabilities.test.ts`, *the viewer's roles*, whose case for `roles()`
answering `undefined` failed with its refusal removed, whose case for a `roles` that is not a
function failed before it was refused, and whose frozen copy failed with the copy removed; by
`packages/server-core/src/use-cases.test.ts`, whose publish case failed with the engine's check
removed and whose replay case failed with the roles captured from somewhere other than the
deployment; and by `packages/server/src/viewer-roles.test.ts`, which publishes such a document to
`@formancy/server` with the memory storage and, given no `senderRoles`, is refused — a case that
failed with roles added to the capabilities the server composes — and, given them, judges a
response from a sender holding the role with it and one from a sender without it without it, cases
that failed before the option existed.

*Residual:*

- **A wrong list is believed.** The engine compares the strings it is handed, exactly, case
  included, and cannot tell a wrong role from a right one. Which roles a person holds is the
  host's to establish.
- **A rule asking for a role is not access control, for writing or for reading.** A `disabled`
  rule greys a field out and the engine keeps a value set on it (B6a), so an answer posted for a
  field locked to that viewer is kept, on the server too — pinned by *is not access control: the
  replay keeps an answer posted for the field it locks* in `viewer-roles.test.ts`. A `visible` rule
  hides a field from the view only: the browser was handed its stored answer with the record, and
  a form opened read-only still holds it in its value — pinned by *is not access control on
  reading*, beside it, as C2 says of such a form. A `visible` rule's hidden answer is stripped from what the replay stores,
  judged with the deployment's roles. Who may write a record and who may read one stay the
  server's authorisation (C2).
- **A `roles()` that stops answering abandons the pass, and the engine goes on without one.** The
  refusal on a later pass is the engine's behaviour for any capability that fails, a clock that
  throws included: the write that started the pass is stored and the pass abandoned, so every rule,
  not only those asking for a role, keeps its last decision — a field a rule should now lock stays
  enabled — and `validate()` and `submit()` throw until `roles()` answers a list again. A typed
  answer and Submit leave the renderer's handler uncaught, and the person is shown nothing: in React
  the host has no call around the engine's write or Submit to catch it from, and only a listener for
  the window's `error` event sees it; in Angular it reaches the `ErrorHandler`. A scanned code is
  the one exception: both renderers' scanner handlers catch what the write throws, so the code is
  kept, the field is not touched, and the person is told scanning did not work, with the refusal as
  the reason (`scanner.failed`). That is read from the renderers' code, and no test holds it. A host keeps `roles()` answering for the engine's life,
  closing over the list the session started with rather than reading a session that may be
  reloading, and builds a new engine when the viewer changes. Pinned by *a host whose roles() stops
  answering after the engine is built* in `viewer-roles.test.ts`, for roles and for the clock, and
  failed with a failing capture made to skip the pass quietly.
- **The server judges by the roles the deployment hands it, and the deployment must hand the
  sender's.** server-core's use cases take their dependencies on every call and ask `roles()` once
  a pass, so a deployment composing `@formancy/server-core` can give each response its sender's
  roles, composing the dependencies for the request or reading the request's context in `roles()`;
  the replay case in `use-cases.test.ts`, *never trusts the client with who it is*, shows that the
  replay judges with the roles in the dependencies it is handed, whatever the client sent.
  server-core does not supply them: what a
  submission knows of its sender is only whether they signed in, and a deployment handing one fixed
  list judges every response as the same viewer (arc42 §11.2). `@formancy/server` asks the
  deployment's `senderRoles` for them, once a request and only about a form that asks, and hands
  the browser the same list with the form; given none, it refuses to publish a document calling
  `hasRole` (0263, A18).
- **A check or a preview with nobody viewing says no role.** `engineRefusal`, `runScenarios` by
  default, both builders' translation previews and the playground judge such a rule as for
  somebody holding none, so what an author previews or an example checks is the narrowest viewer's
  form, and an example about a role passes only for a caller that hands capabilities naming one.
  `validate_form` and the authoring loop accept a document that a server passing no roles then
  refuses at publish, naming the roles.

### A17. An option a rule withdraws is relied on to keep a value out

*How it arises:* an `offered` rule keeps one of a field's own options on offer while its expression
holds and withdraws it while it does not
([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)): a
status only an administrator may set to *rejected*, `hasRole("admin")`. Three things can go wrong. An integrator reads
the withdrawal as a guarantee and stores, unchecked, a value somebody was never offered. A control
leaves out a withdrawn value the record already holds, so a reviewer opening a record an
administrator rejected sees an empty status, and saving a note stores the emptiness (B6). Or a rule
that cannot be evaluated withdraws its option, and a person entitled to it cannot choose it.

*Constraint:* the second and third are prevented; the first is not, and is stated. The engine never
clears or refuses a withdrawn value, and every shipped choice control — the select, the typeahead,
the radio group, the list of ticks and the tag picker, in React, Angular and Material — draws its
options through one function, `withoutWithdrawn`, which keeps the field's own value listed, chosen.
A rule that cannot be evaluated withdraws nothing (A5, [0022](../decisions/0022-fail-open-fail-closed.md)).
The validator refuses an `option` the field does not list itself, so a misspelt rule cannot
silently withdraw nothing, and an engine built over a document calling `hasRole` without roles is
refused (A16).

Verified by `packages/core/src/offered.test.ts` — *leaves a value already chosen as it is*, *that
cannot be evaluated withdraws nothing*, which failed with an erroring rule made to withdraw, and
*neither refuses nor clears a withdrawn value set directly, on either side*, which pins the
residual below for a client's `setValue` and a server-mode engine; by
`packages/renderer-suite/src/behaviours/offered.ts`, run against each renderer and against
Material, whose cases for a value the field holds failed with `withoutWithdrawn` made to
drop it; by the conformance case `offered option` (`offered-option.json`) in React, Angular and
Material, which ends by submitting a withdrawn value and having it accepted, and which the drivers
read by each option's accessible name, so a renderer putting one option's name on another's box
fails it; and by `packages/spec/src/offered-errors.test.ts`.

*Residual:*

- **It is presentation, not access control.** A withdrawn value set with `setValue`, handed in as a
  draft or posted to the server is stored, passes validation and is accepted by the replay. A host
  that must refuse it does so in its own authorisation, which can tell a changed value from a kept
  one; a `validate` rule saying the same as the offered one would also refuse a record holding the
  value whenever anybody else saved it.
- **The document lists every option.** Whoever reads the document, or the browser's copy of it,
  sees the withdrawn options too; a withdrawn option is not a secret.
- **Static options only.** An option a source provides cannot be withdrawn by a rule; such a list
  is narrowed by its source.
- **A rule asking for a role needs the roles everywhere.** An offered rule calling `hasRole` makes
  the document one that calls it, so every engine built over it is refused without `roles` (A16) —
  the server's replay and publish too, though the server never uses what an offered rule decides.
  `@formancy/server` given no `senderRoles` passes none and refuses to publish such a document;
  given them, it hands the replay the sender's and the publish gate none held, and the admin's fill
  pane builds its engine with the roles the server hands out with the form (0263). A deployment
  composing `@formancy/server-core` hands its own. A refusal is not a wrong answer: nothing is
  judged for a viewer nobody named. Exempting offered rules on the server was measured at +0.038 kB
  on 2026-12-14 and is not done: the publish gate builds a client engine, which would still refuse,
  and a document let through would not open in a client engine given no roles.
- **A control of a host's own decides for itself.** One drawing `def.options` as they are offers
  what the rule withdraws; one dropping the field's own value shows it emptied. The start pages say
  to draw through `withoutWithdrawn`; nothing in this repository can check a host's control.

### A18. A sender's roles are taken from what the browser sent

*How it arises:* `@formancy/server` asks the deployment's `senderRoles` for the roles of whoever
reads a form whose rules ask who is filling it in, resumes a draft of one or sends a response to
one, and the form's `hasRole` rules are judged by them
in the browser and in the replay (A16, [0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)). The function is
handed the request. One that answers from a header, a cookie, the query or the body — an `X-Roles`
the reverse proxy was meant to set, a role a page posts — answers from what the browser can write,
and any visitor gives themselves any role: a field `required` of a reviewer is no longer required of
them, a field locked for them is enabled, a computed value is worked out for the role they claimed
and stored. A server that read roles from the request itself, or replayed a response with the list
it handed the browser with the form, would believe the browser in the same way.

*Constraint:* the server never reads roles from the request. It hands the deployment `actor`, the
principal it verified — a session token it signed with `FORMANCY_AUTH_SECRET`, or an API key whose
secret it checked — or `undefined` for anything else, a token signed with another key or a key that
does not verify included, and asks once a request. It asks only about a form whose document calls
`hasRole`, which the engine decides: one it builds with no role held and not without. A response is
asked about again by its replay, once the challenge, the access policy, the token and the version
have let it through, rather than by reading back the list the form went out with, and the replay is
judged with that answer alone. A draft's resume asks before it writes the draft's rebind past a
changed form, so a resume that fails writes nothing and the next one reports the change (B2). The answer is checked to be a list of strings, copied and frozen; one
that is not, a function that throws, or one that has not answered within five seconds fails the
request with a `500` that says nothing (C3), and is never read as no role. Without `senderRoles`
nothing is asked and no reply carries roles.

What the server does **not** check is anything the function reads from `request`. A header a
reverse proxy set cannot be told from one a browser sent through a proxy that passed it on, and
`FORMANCY_TRUST_PROXY` names the peers whose `X-Forwarded-For` the rate limits believe and says
nothing of any other header. `request.ip` is the proxy's address until that setting names the
proxy, and then the address the proxy forwarded, which is as true as the proxy. Nor does the server
check whether the roles are right (A16), or what else the answer says: the list goes to the browser
whole.

Verified by `packages/server/src/viewer-roles.test.ts`: *never takes roles from what the browser
sends* — a body field, a query parameter, two headers, a computed answer claiming a reviewer and a
session token naming the reviewer signed with another key — failed with the submission route made to
read a header; *hands the deployment an API key the server verified as the actor, and nothing for
one it did not* failed with a key that does not verify handed over as one; *judges a response by the
server's view of its sender when it is sent* failed with the replay asking without the sender; both
cases of *fails the request with a 500 saying nothing* — on the read, the resume and the response —
failed with a failure read as no role, and with the resume's alone so read; the case for a function
that *does not answer within the bound* failed by waiting before there was one; *asks the
deployment once a request* failed with the submission route asking twice; *asks nothing, and
verifies nothing, about a form that does not ask* failed with the read asking about every form; and
*asks nothing about a response whose challenge is not solved* failed with the route asking before
the challenge. By `packages/server/src/sender-roles.test.ts`, whose frozen copy failed with the copy
taken out, whose refusals failed with a failure answered as no role, and whose bound failed before
it existed. By `packages/server-core/src/who-is-filling.test.ts`, whose cases for each place a call
can be failed with the answer always no, and whose replay asks nothing about a response refused
before it is judged, failed with the replay asking first.

*Residual:*

- **A function trusting a header is as good as what strips it.** A deployment reading a header its
  proxy sets relies on the proxy removing any header of that name from every request, and on nothing
  reaching the server but through the proxy. Neither is visible to the server; the documentation
  says so, and nothing enforces it.
- **The management roles answered as form roles give a form's role to whoever holds a
  permission.** A function answering `[actor.role]` makes the reviewer's form the editor's, who may
  also publish forms and export every response. A session is judged against the user record on
  each request, so a role lowered there takes effect at once; the token still lives fifteen
  minutes ([0328](../decisions/0328-an-admin-can-end-a-key-or-an-account-without-sql.md)). The
  image does not do this; it names no roles and refuses such forms (0263).
- **A sender whose identity changes between reading and sending is shown one form and judged by
  another.** The server's view when the response arrives wins, and is the one stored; the person
  learns of it from a `422` naming a field, or from a computed value stored otherwise than drawn.
- **The whole answer reaches the browser.** A function answering every group a directory holds for
  a person discloses them to whoever reads the form as that person, an API key's holder included.
  Nothing filters it; the documentation says to answer the roles forms ask about.
- **A form that asks depends on the deployment's directory.** One that is down fails each read,
  resume and response of such a form with a `500`, and one that stalls holds each for five seconds
  first. Nothing is written: no response is stored, and no draft's rebind, which waits for a resume
  that is answered. The bound is chosen, not measured, and is not a setting. Forms that do not ask
  are not touched.
- **A failure at the replay costs an anonymous sender their solved challenge.** The challenge is
  spent before the response reaches the replay, as for every refusal after it, so a retry with the
  same solution is refused `challenge_spent` and must solve another. The response's token is not
  spent, so the response is still stored once.
- **Removing `senderRoles` strands a current version that asks.** It is handed out without roles,
  every browser's engine refuses it, and every response to it fails its replay with a `500`; nothing
  is stored wrongly, and nothing can be stored until a version that does not ask is published or the
  option is restored.

## B — Correct data is lost or altered

### B1. Answers are orphaned when a field is renamed

*How it arises:* a form author changes a field's key, and every answer already
filed under the old key becomes unreachable.

*Constraint:* keys are immutable identity, separate from labels, and a rename
must be **declared** with `renamedFrom`
([0011](../decisions/0011-declared-renames.md)). A declaration whose old key
still exists elsewhere in the form is refused, because that is a copy rather
than a rename.

A draft resumed after such a rename has its answers under the new key, in a group and in each row of a list
too, and where a page that was open before the rename saved them afterwards. **In every release through `0.16.2` that
was untrue in five ways.** A column's answers stayed under its old key, and nothing said so, a declared rename being
one that loses nothing. A page left open across the rename saved answers no field read. A field renamed again in a later
version lost the answer of a draft from the version between, because a builder declares the first key a field had.
A group renamed once lost its answers at the next publish, whatever that changed. And
a rename onto the key of a question deleted in the same edit left the deleted one's answer under the renamed one, **an
answer to another question than the one beside it**. Which field is which is now decided once, by `matchFields`, for
the diff and the draft alike ([0294](../decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md)).
Verified by `packages/server-core/src/draft-migration.test.ts`, which takes each through to the response, and
failed before.

*Residual, where two versions do not say which field is which:* a field renamed back to its first key says nothing of
the one in between, and a rename declared by hand from the last key nothing of the first. A draft under the key that is
not said has its answer kept aside, and its respondent may be told of the question as gone. **A draft from before a
question was added can have its answer under it**: where a key is taken from a deleted question and given to one that
came later, the draft knows the key and not the other question. And an open page's save says nothing of its version,
so an answer it saves is found under its field's present key and the first it had, and under no other: where the key is another
question's by then, it stands under that one (arc42 §11). No screen of the
builders renames a key; a document written by hand does, or a host that calls `renameField`.

*Residual:* an author who deletes a field and creates a new one with a
different key has not renamed anything, and the software cannot tell the
difference from intent. Publishing reports this as a lossy change.

### B1a. Logic is orphaned when a field is renamed, and nothing reports it

*How it arises:* a form author renames a field, unwraps a group so the fields
inside it move up a level, or moves a field into a group or out of one. A rule's `target`, its `cel` condition and the
metadata the visual editor reopens from each name a data path, and a path left
behind names a field that no longer exists.

This is **B1 seen from the other side**, and the quieter of the two. An orphaned
*answer* is detectable — the data is there under a key nothing reads. An orphaned
*condition* in a group or a row is not: the member it reads is not there, so the
rule cannot be evaluated, and what follows depends on its kind
([0022](../decisions/0022-fail-open-fail-closed.md), A5). Measured on 2026-12-27 with
a rule reading a member its group or its row does not have: a field it was to show
only sometimes was **always shown**, one it was to require was **never required**, one it was to
work out was **empty**, and where a `validate` rule asked, **every response was refused**,
for the life of the version. The last is loud, and the others are not. (A condition that only asks whether the member is there, with
`has()`, is evaluated, to no: what it was to show is hidden then.) Until then this section said that such a field is never
shown, which was untrue. A condition that reads an unknown name at the top of the
form is refused at the publish, by the table below.

*Constraint:* a path rewrite moves all three
([0093](../decisions/0093-a-rule-follows-the-path-it-reads.md)). **In every release through `0.18.0` a move did not**: a
rule that only read the moved field was left behind, and the builder said nothing. By the table below it was refused at the publish
where the field had stood at the top of the form, and published where it had stood in a group, from `0.3.0` with a warning and before it without a word. A rule about the field
had the move refused. It is rewritten by the same function now, and a move into a list or out of one, where no rule can follow, is refused and names a rule that is about the field or reads it by its path
([0319](../decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md), `move.test.ts`).
A form that was edited so before has the warning below at its next publish. The condition is
rewritten by splicing the spans the CEL parser reports, never by matching source,
so a field whose name is a prefix of another's is untouched and a field name
inside a string literal is left as the data it is. A rewrite that cannot be made
safely — an unparseable condition, or a new name a comprehension would capture —
**refuses the whole command** and names the rule, rather than applying half of it.
The rewrite is verified by comparing what the result reads against what the input
read with the rename applied, so a splice that lost, invented or captured a
reference is refused rather than written. **From `0.3.0` through `0.19.0` it compared which paths are read and not how often**, so one of several reads could be
captured: `items.exists(goods, goods.qty > 0.0 && size(items) > 1)`, with `items` renamed to `goods`, was written as `… size(goods) > 1` and read the row. Run on 2026-12-29 on the published `0.19.0`: a `validate` rule
took a response it had refused. Each read is counted from `0.20.0` ([0322](../decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)). A form that was edited so before is not mended, and no publish warns of it.

*Constraint, for a document the builder did not write:* publishing **reports** a
rule reading a path the model does not define, as a warning on a successful
publish ([0097](../decisions/0097-a-publish-may-warn.md)). The depth matters and
was measured rather than assumed:

| What the rule reads | At publish |
| --- | --- |
| an unknown **root** — `gone == "8000"` | **refused**, `invalid_logic` |
| an unknown member of a group — `address.nope` | published, **warned** |
| an unknown member of a row — `item.nope` | published, **warned** |
| the same, of one row — `items[0].nope` | published, **warned** |
| the same, looked for in every row — `items.exists(i, i.nope > 0.0)` | published, **warned** |

The root is refused because the engine compiles each rule against declarations
for the fields that exist. The others type-check, because a member of a `map`
is `dyn`, and they are the cases a rename inside a group leaves behind — inside a
group the data path and the builder's tree path differ.

`@formancy/expressions` can check a member by its own type, and refuse one nobody declared,
when a caller declares the variable by member
([0231](../decisions/0231-a-variable-may-be-declared-by-member.md)). The engine does not declare a
group or a row that way, and that is the refusal the next paragraph says is not available.

*And a rule that reads a list's column through the list, which was not rewritten through `0.19.0`.* `items.exists(i, i.qty > 0.0)` and `items[0].qty` stayed as they were when the column
`qty` was renamed, moved out of the list, or moved out of a group inside it, and the builder said nothing. A publish warned of the second, from `0.3.0`, and of the first nothing did. Shown on 2026-12-27
with a rename and with a move of each. From `0.20.0` such a rule follows, also one that asks for the column by its name, `"qty" in i`, and a move out of the list is refused where one reads the column so. What cannot be followed is refused with the
rule's name: a member of what may be a row of this list or something else, and one whose name is worked out, `i["q" + "ty"]`
([0322](../decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)). Held by `reads-through.property.test.ts` in `@formancy/expressions`, which puts such rules together by chance and works each out before and after,
over the same rows, and by `rules-follow-paths.test.ts`.

*Residual:* a rule that compares a whole group or row with one it writes out, `address == {"city": "Bern"}`, is neither followed nor refused, and no publish names it. After a question in the group is renamed or moved it is never true.

*And a rule that asks about a group itself, in every release through `0.19.0`.* `items.all(i, !has(i.dims) || i.dims.width > 1.0)` followed the width when the group `dims` was unwrapped, and went on asking for a group that was gone: it was true
of every response, so a `validate` rule accepted each. A publish refused such a rule about a group at the top of the form, warned of one about a group in a group or, by `item`, in the rule's own row, from
`0.3.0`, and said nothing of one that goes through a list. Such a group cannot be unwrapped now, and the refusal names the rule.

**A form that was edited so before is not mended by either.** The warning above names such a rule at the next publish, where what it reads is written out, and not one that asks by a name that is worked out. **A
manufacturer whose forms had a column renamed or moved, or a group unwrapped, looks through the rules that name the list or the group** and does not wait for the warning: a version that is published is never
published again.

*Residual, and a manufacturer should read it as the main one here:* **a warning is
not a refusal.** A document with such a rule is published, and for the life of
that immutable version the rule cannot be evaluated, with what follows above, or, where it asks with `has()`, acts on an answer that is never there. Refusing is not available: it
would make documents that are valid today invalid tomorrow, and what a reader
accepts is the frozen version contract. A manufacturer whose process requires that
such a document never reach production must **treat the publish warnings as a
gate** in their own pipeline — the API returns them on the `201`, so this is
mechanisable, but nothing in formancy does it for them.

There is also no *detection* pass over documents already published this way, and
the warning is computed from the document rather than from the stored version, so
a form published before this existed is not revisited.

### B1b. A reused piece of a form arrives with logic reading the wrong fields

*How it arises:* an author saves a group as a block and inserts it into another form, or
into the same one again ([0135](../decisions/0135-a-block-is-a-field-with-its-rules.md)).
Its rules name fields by path, from where it was saved. Copied as they are, a rule reading
`address.country` reads nothing once the group is called `address2`; and a rule reading a
field **outside** the block — `region` — reads whatever the new form happens to call
`region`, which may be a different question entirely. The first is B1a; the second is worse,
because the condition still evaluates, against the wrong answer.

*Constraint:* a block carries only the rules that are about a field inside it **and** read
nothing outside it; the rest are left behind, counted, and the count is said when the block is
saved. A carried rule is re-rooted to where the block lands and renamed with any key that had
to change, through the same rewrite as B1a — so a rewrite that cannot be made safely refuses
the insert rather than applying half of it. Keys the form already uses are renamed, and so is
a word id the form already uses for other words, so a label never silently takes the form's
words. A block with rules is refused inside a repeater row, where they would apply to every
row, and the builders offer only places where the insert validates. The insert is one edit,
undone in one step. Tested in `packages/builder-core/src/blocks.test.ts`, and end to end by
`apps/playground/src/blocks.test.tsx`, which inserts the playground's address block into a
form that already has every one of its keys and checks the canton is still shown only for
Switzerland.

*Residual:* **a rule left behind is gone from the copy.** A field that was required on a
condition reading outside the block arrives never required by it; the builder says how many
rules stayed behind at save time, and nothing says it again at insert time. Carried rules are
carried as written, so a condition that failed open where it was saved fails open where it
lands (see A5). And a block is a copy: a correction made to a block reaches no form that
already used it.

### B2. A saved draft loses answers when the form changes underneath it

*How it arises:* a form is republished while somebody has a draft in progress.

*Constraint:* drafts migrate lazily on resume, driven by the severity that
`diffSchemas` reports
([0027](../decisions/0027-lazy-draft-migration.md)). Answers belonging to
removed fields move to `data.__orphaned` and are **never deleted** by the
migration. A breaking change leaves the draft read-only against its original
version rather than guessing. Since 0271 the whole draft, its orphaned answers
with it, is deleted when it expires (B16).

*Constraint, added later:* **the person is told.** The migration report the
server returns was not shown anywhere, so somebody resumed a draft, found some
answers no longer on the form, and submitted believing everything they had typed
was in it. The answers were never lost from storage — they were lost from view,
with no notice. Both renderers now ship a `resume-notice` component that names
what was set aside, says the answers are still kept, and takes focus so it is not
missed on a form somebody has scrolled.

**From `0.2.0` through `0.16.2` it named the wrong questions.** It listed every change
between the two versions as a question that had gone, by its path in the schema: a question that was
new, and one with an option less, were told to the respondent as no longer on the form, with
their answer to it kept. Its tests passed on a report made up for them, with nothing in it but
removals. The server now says which questions the person had answered that the form no longer asks, in
their words (`questionsSetAside` in `server-core`), and both renderers name those (`questionsToName` in
`core`), or say that questions may be different where none of them is gone. Verified by
`packages/server-core/src/set-aside.test.ts`, on documents the validator accepts, and by
`packages/renderer-suite/src/behaviours/resume-notice.ts`, run against each renderer, from what `diffSchemas`
reports, which failed before
([0293](../decisions/0293-the-server-says-which-answered-questions-a-form-no-longer-asks.md)).

**And through `0.16.2` an answer could be left where the form has no place for it.** Only a removed field's answer moved
aside. One whose question became a group or a list, and the rows of a list that became a group, stood under the key until
somebody typed there, and were replaced then, or as the form opened where the list starts with rows: **the response was
stored without them, and nothing said so**. Until then the form was refused, from `0.8.0`, and under a list from `0.6.0`.
From `0.8.0`, too, one whose question became text on the form was dropped when the form was sent, and one that did not
fit its question's new type had the form refused, mostly over a box that stood empty. Each now moves to
`__orphaned`, the draft's own or its row's, beside what an earlier version left there, where the second of two had
replaced the first (`migrateDraft` in `server-core`,
[0294](../decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md)). Verified by
`packages/server-core/src/draft-migration.test.ts`: each case is sent, and what the draft held has to be in the
response.

*Residual, of what is named:* the names are in the default language of the version the question was on, whatever
the person reads the form in, unless the host gives its own. An untouched default counts as an answer, also one on
a page the person's answers walked past. A question a rule may hide while keeping its answer is not named, because a
draft does not say whether the person saw it. Of a file, what is kept and sent is its name: the file itself is no
longer held (below). And a draft saved from a page still open on the old version, after the new one is published,
is bound to the new one with nothing reported. An answer under its question's first key finds its place (B1). One
that does not fit a simple type its question has now has the form refused, and a file under the old key is not held
(B10).

*Residual, of what is kept aside:* it is sent with the form. What stood on a page a `skip` rule walks past, which a
response leaves out (A4), is in it once its field is removed or no longer takes it. And an answer to an option that
was withdrawn stays with its question, which refuses it until the person chooses again.

*Constraint, added with 0263:* the report goes out with the resume that writes
the rebind, and with no other, so nothing that can fail is asked after the write:
a server naming its senders' roles asks for them before it, and a resume that
fails writes nothing. Verified by *reports what a change took from a draft on the
resume that succeeds, after one that failed* in
`packages/server/src/viewer-roles.test.ts`, which failed while the roles were
asked after the write, and *asks before the rebind is written* in
`packages/server-core/src/who-is-filling.test.ts`.

*Residual:* orphaned data persists as long as the draft does — a lifetime after
its last save, thirty days unless the deployment sets another, where until 0271 it
was indefinitely — which is a data-retention question a deployment must answer. A
file an orphaned answer names is no longer held: its field is gone, and the
collector removes it a day after the rebind. A republish that brings the field
back does not bring the answer back: it stays in `__orphaned`. A resume whose reply is lost after the rebind
is written — a connection dropped on the way back — leaves the draft current and
its report unsaid: the next resume has nothing to report. And **a library cannot make a host render the
notice**: resuming a draft is the host's call, because the host holds the
transport. The component exists and is documented, and showing it is the
deployment's responsibility. That is weaker than a guarantee, and this sentence
is the honest version of it — the earlier residual mentioned only retention,
which read as though the person being told was already handled.

### B3. A published form version changes after submissions were bound to it

*How it arises:* a maintenance script, a migration, or a console session
updates a `form_versions` row.

*Constraint:* enforced by a **database trigger**, not by application code, so
it holds on every path into the database including ones nobody anticipated
([0025](../decisions/0025-immutability-in-the-database.md)). The submission's
foreign key uses `ON DELETE RESTRICT`, so the version cannot be deleted while
submissions reference it. **A start never takes the trigger away**: every start
makes the schema again, each statement committing alone while other replicas
serve requests, and replaces the trigger in place, `CREATE OR REPLACE TRIGGER`,
one statement with no moment between; the audit log's append-only trigger is
replaced the same way. Held by `guards-through-starts.integration.test.ts`: a
probe on the database, at the start and the end of every statement of a start
that changes the schema — on a database already made, and through `openDatabase`
on one in `0.15.0`'s shape — tries an `UPDATE` of a published version and an
`UPDATE` and a `DELETE` of an audit row, and fails the statement that let one
through; and after a restart each is still refused. Before, the start failed at
the end of the `DROP TRIGGER` (`a published version could be changed`), and with
the version's trigger alone replaced in place, at the audit log's
(`an audit row could be rewritten`).

*Residual:* a superuser can drop the trigger. Database administration is
outside this software's control. **Every release through `0.15.0` dropped it on
every start and made it again**, in two statements that each committed alone —
`DROP TRIGGER IF EXISTS`, then `CREATE TRIGGER` — so for the moment between them
an `UPDATE` reaching a version row was not refused (SOUP *Known anomalies*); a
replica of one of those releases that starts during a rolling upgrade still
does.

### B4. A schema is altered without detection

*How it arises:* the stored schema and the submission that references it are
tampered with together.

*Constraint:* a submission stores both the foreign key and a sha256 over the
canonical serialisation ([0026](../decisions/0026-bind-by-fk-and-hash.md)).
Canonicalisation **throws** rather than silently dropping undefined, NaN or
Infinity, because a dropped field would let two different schemas share one
hash — defeating the purpose of having one
([0010](../decisions/0010-canonical-hash.md)).

*Residual:* the hash detects alteration; it does not prevent it, and nothing
checks it on a schedule. A manufacturer wanting continuous integrity monitoring
must add it.

### B5. Exported data is altered by the spreadsheet that opens it

*How it arises:* a value beginning with `=`, `+`, `-` or `@` is interpreted as
a formula when a CSV export is opened.

*Constraint:* such string values are prefixed with an apostrophe on export,
type-aware so that a numeric `-5` stays `-5`
([0032](../decisions/0032-csv-formula-neutralisation.md)). Found by an
adversarial review, not during implementation.

*Residual:* an exported string that legitimately begins with `=` carries a
leading apostrophe.

---

### B6. A control destroys an answer already given

*How it arises:* a control that tracks a gesture across several events holds state between
them, and an event that means "the gesture is over" can arrive when there is no gesture. The
signature surface ended a stroke on `pointerup` **and** on `pointerleave` — the second
because a pen that crosses the edge with the button down never sends `pointerup` to that
element, so without it the next press would extend a stroke from minutes earlier. With
nothing in progress the handler fell through to restoring the strokes recorded before the
last one, which with one stroke drawn is nothing. Measured in the built playground: one
stroke on screen after the button came up, none once the mouse left the box, and the stored
answer back to `null`.

*Severity:* the answer was given, was on screen, and was then removed by a movement nobody
would connect to it. Worse than a control that refuses input, which at least prompts a
second attempt: here the person signed, saw the mark, moved their hand, and the form is as
it was. On a consent or a declaration that is the answer the whole document exists to
collect. It reached both renderers identically, so a deployment on either was affected.

*Constraint:* the handler returns when no stroke is in progress, in
`packages/react/src/form.tsx` and `packages/angular/src/fields.ts`. Held by
`packages/renderer-suite/src/behaviours/signature.ts`, run against each renderer — the sequence a person performs, which is
draw, lift, and move away — with the two behaviours the fix must not take with it asserted
beside it: a pen leaving mid-stroke still ends that stroke, and a tap that never moved still
counts as not having signed. Observed failing in both renderers before the change.

*Residual, and it is the general one:* **every case that existed used the one sequence that
could not show it.** Down, move, up, assert — which is the gesture as a developer describes
it rather than as a hand performs it. Nothing gates against that: the conformance fixtures
speak filling in and clicking by accessible name and cannot say "draw", so pointer
behaviour is held by hand in each renderer, twice over, and a gesture whose tail nobody
thought of is a gesture nobody tested. This one was found by a person using the playground.

### B6a. A field a rule disabled is changed through what its control draws outside its box

*How it arises:* a `disabled` rule greys a field out, and the field keeps its answer — the
spec's own description of the rule. A renderer holds that by disabling the control's element:
the engine's `setValue` does not refuse a disabled field. A typeahead draws its list itself,
outside that element, and a row stores its value on a click. Neither renderer hid the list when
a rule disabled the field under it, and a box disabled under the person is not reliably blurred —
jsdom fires no blur — so a rule landing while the list was open, on a value the host set, say,
left the list drawn and `aria-expanded` true, and a click on a row changed the answer of a field
the form had made read-only. Measured in Angular in jsdom on 2026-10-16, with the change below
taken out: the list still drawn under the disabled field, and a click on *Zürich* stored `ZH`.
Both renderers drew the list this way on 0.5.0, read from their code.

*Constraint:* each typeahead draws its list only while the person has it open **and** its field
is not disabled — React's `open = opened && !field.disabled`, and Angular's `open` computed the
same way — so a disabled field has no row to click, `aria-expanded` is false and its status line
says nothing ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)). Held by *a
typeahead disabled while its list is open draws no list and says nothing* in
`packages/renderer-suite/src/behaviours/options-disabled.ts`, run against each renderer, which failed in Angular before the change and in React with its mask
taken out.

The tag picker draws a list too, and a remove button on each chip. Measured on 2026-10-18 in
jsdom, before the change: in React the remove buttons stayed enabled and a click took an answer
away, and a list open when the rule landed stayed drawn with rows a click added; in Angular the
text box was not disabled either, so the field was typed into and chosen from as though enabled.
Every release since `0.3.0` drew it this way. Now its text box and every remove button are
disabled with the field, and its list is drawn only while the field is not disabled, derived as
the typeahead's is. Held by *a tag picker a rule disables* in
`packages/renderer-suite/src/behaviours/tag-picker.ts`, run against each renderer, whose two cases
failed in both before the change. It presses the button through `user-event`: jsdom dispatches a
synthetic click to a disabled button's listener, which no browser does.

A radio group, React's rating and a signature took an answer under the rule too, until
2026-10-28, and each had since its control arrived. A radio group set `disabled` on none of its
radios, in either renderer; React's rating put it on its `role="radiogroup"` element, a `div`,
where it disables nothing; and a signature's typed box and Clear were not disabled, and its
drawing surface's pointer handlers never asked, so a stroke stored over a typed name and Clear
erased it — in both renderers and under Material, which draws the default signature. Measured on
2026-10-20 in jsdom: a click on a radio stored it in React and Angular, all eleven radios of a
0–10 rating were enabled and a click stored `3`, and a stroke stored
`{ "drawn": [[[1, 1], [20, 20]]] }`. Now each radio and each rating radio carries `disabled`, the
signature's box and Clear carry it, its surface says `aria-disabled`, and its handlers take no
stroke on a disabled field and no more of a stroke under way when the rule lands. Held by *a
signature a rule disables* in `packages/renderer-suite/src/behaviours/signature.ts`, run against each
renderer, whose cases failed in both before the change.

And an editor a host supplies for `richtext` was told once, when it was made, whether it could be written in. One whose field a
rule locked afterwards went on taking what was typed, and it was stored. The other way round is no change of an answer but the
want of one: a field that was locked when the form was drawn, and opened by an answer above it, could not be written in at all.
In both renderers with `@formancy/tiptap`, from `0.2.0` through `0.17.0`; the plain box, drawn where no editor is supplied, was
right. It is told whenever it changes now ([0304](../decisions/0304-a-hosts-editor-is-told-what-changes-by-one-call-it-may-leave-out.md)),
held by *is locked by a rule that comes to disable the field, and opened by one that no longer does* in
`packages/renderer-suite/src/behaviours/rich-text-editor.ts`, which failed in both before, and against a real ProseMirror in
`packages/tiptap/src/rich-text-editor.test.ts`. An editor of a host's own without `update` is still told once.

And the property is held over every control, not control by control
([0210](../decisions/0210-a-disabled-field-has-nothing-to-operate.md)): every type the spec has,
as its default control and as each widget it allows, drawn under a `disabled` rule, has no form
control inside it that is not `:disabled`, no editable region, and nothing else a keyboard reaches
without `aria-disabled` — and something to operate when the rule is false, so the check cannot
pass by finding nothing. Held by *under a rule that disables it, has nothing in it a person can
operate* in `packages/renderer-suite/src/behaviours/control-id.ts`, run against each renderer, and in
Material's `controls.test.ts`, which failed
before the change on exactly the three controls above and no other.

*Residual:*

- **Hidden, not closed.** Enabled again before anything closed it, the list the person had open
  shows again.
- **The element is the only guard.** The engine accepts a value set on a disabled field, so a
  host calling `setValue` changes one — the spec's meaning of `disabled` is greyed out, keeping its
  answer, not unwritable. A control added later is held to it by the rule over every type and
  widget as far as that rule sees: form controls, editable regions and what a keyboard reaches.
  It does not see a surface only a pointer reaches, which the signature's own cases hold, nor a list
  drawn only once opened, which the typeahead's and the tag picker's hold; a control added later
  that draws either is held by whoever writes its tests.

### B7. An attachment is recorded against the wrong row of a repeater

*How it arises:* a file field inside a repeater row, and the row moves while one of its
files is uploading. A row that moves remounts its controls in both renderers, and the field
wrote the finished file to the position it had held when the file was picked. Measured
2026-10-09 in the React binding, before the change: an expense claim with a taxi row and a
hotel row, the taxi row moved down while its receipt uploaded, and the taxi receipt was
recorded on the hotel row. The Angular binding's code captured the path the same way; that
was read, not run. The first version of the fix, which kept the uploads with the control, was
measured too: the move cancelled the upload with the control, and nothing was attached
anywhere.

*Severity:* the submission is valid and wrong. Every answer is present and every file is a
real file; one of them is evidence for a different line than the one it is attached to, and
nothing about the submission says so. Of the two first-version outcomes, the silent loss is
the less bad, and it is still a file somebody believes they attached.

*Constraint:* uploads belong to the form, not to the control, found by the row's identity
rather than its position; a finished file is written to its own row wherever that row now
is, and to none if the row was removed. A cancelled upload is not recorded even when the
uploader completes it, and its bytes are left to the collector
([0055](../decisions/0055-files-are-claimed.md),
[0130](../decisions/0130-each-file-is-its-own-upload.md)). Held by
`packages/core/src/uploads.test.ts` and by a case in
`packages/renderer-suite/src/behaviours/files.ts`, run against each renderer, that moves the
row mid-upload and asserts where the file landed, observed failing in the React binding
before the change.

*Residual:* an upload whose row was removed runs to its end; its result is dropped and its
bytes collected, but the transfer is not stopped. And an uploader that ignores the cancel
signal goes on sending: the field does not record the file, the bytes still reach storage,
and storage keeps them until the collector runs.

---

### B8. A ranking stores an order the person did not choose

*How it arises:* a `ranking` field (spec 4) stores an order of options. If it began in the
options' written order, a person who never touched it would submit the author's order as
their own preference, and the submission could not be told apart from one where they agreed
with it. A payload posted at the endpoint could also carry an order no control produces — one
option twice, an option the form does not offer
([0138](../decisions/0138-a-ranking-stores-the-order-chosen.md)).

*Constraint:* a ranking starts **empty**, and `required` is satisfied only by something
ranked. The engine refuses a repeated value (`duplicate`), a value not offered (`option`) and
a non-list (`type`) in client and server mode alike, and the document refuses two options
sharing a value. Tested in `packages/core/src/ranking.test.ts` in both modes, and in both
renderers by the conformance fixture for rankings.

A shuffled ranking shows the options to choose from in an order of the engine's choosing
([0200](../decisions/0200-options-can-be-shown-in-a-shuffled-order.md)); what is stored is still only what the person ranked, in
their order. A shuffled list of ticks stores its answers in the options' written order, never
the order shown, so two people choosing the same answers store the same list. Verified by
`packages/core/src/shuffle.test.ts` and
`packages/renderer-suite/src/behaviours/shuffle.ts`, run against each renderer.

*Residual:* **a partial ranking is an answer.** Without `minItems`, a person who ranks one of
five options has answered, and nothing distinguishes "the other four do not matter" from
"stopped halfway". A form that needs a complete order must set `minItems` to the number of
options; the builder says so in the property's description, and nothing enforces it.

### B9. A matrix is accepted with a row nobody answered

*How it arises:* a `matrix` field (spec 4) asks one question per row and stores the column
chosen under each row answered. If "required" meant "something answered", a required matrix of
ten rows with one answered would be accepted as complete, and the nine missing answers would
look like nine rows the person had no view on
([0139](../decisions/0139-a-matrix-answers-one-question-per-row.md)). A rule reading one row of
an untouched matrix would also fail to evaluate if the answer were null, and a visibility rule
that fails shows the field it was meant to hide (A5).

*Constraint:* a required matrix is answered only when **every** row is, in client and server
mode; a row the matrix does not have, a column it does not offer and anything but a map of
strings are refused. An untouched matrix is `{}` to a rule, so `has(rating.taste)` answers
false rather than erroring. Tested in `packages/core/src/matrix.test.ts`, in both renderers by
the conformance fixture for matrices, and in the playground starter's scenarios, where a row
left blank is refused.

*Residual:* **an optional matrix may be answered in part**, and its stored answer does not say
whether a missing row was skipped or overlooked. The condition editor's "is answered" means
*any* row is; a rule that needs every row is written in CEL. A radio cannot be unticked, so a
row answered by mistake stays answered unless the author offers a column for "does not apply".

### B10. An accepted submission's attachment changes or is collected

*How it could also arise — the response says of a file what is not so:* its name, its size, its kind and the key its bytes are stored under come
with the response, and a reader who fetches by the key fetches what it names. *Constraint:* each is stored from the server's record of the upload,
put in before the response is judged, so the field it is named in and the rules judge it as it was uploaded; a response that names more than 1000 is refused
([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md); `packages/server-core/src/kept-answers.test.ts`).

*How it arises:* two requests send the bytes of one offered file. The clients this repository
supplies do not: the file field's **Try again** runs the host's uploader again, and the
admin's — the only uploader here that sends to the server — offers the file anew before every
`PUT`, so a second attempt is a second file with its own id (`packages/core/src/uploads.ts`,
`apps/admin/src/api.ts`). Two `PUT`s for one file come from a proxy or HTTP library retrying
the request, which HTTP allows because it calls `PUT` idempotent; from an integrator's
uploader that sends the bytes again without offering again; or from whoever holds the file's
id, on purpose, since the `PUT` asks for the form's path and the id and nothing else. How
often any of these happens is not known. Before 0153, the request that finished last wrote
back the row it had read before its write — and, with a scanner, before its scan: `stored`,
with no submission. If the faster request's file had been claimed by a submission in between,
the slower one put the claimed row back to `stored` with no submission and wrote its bytes
over the ones the submission was accepted with, and the collector deletes an unclaimed file
after a day. Reproduced on real PostgreSQL with a scanner double holding the first request
open — the row read `stored`, its submission was null, and the store held the slower request's
bytes — and, with no scanner, with the first request's write held open instead. The releases
this affects are in [`SOUP-DECLARATION.md`](SOUP-DECLARATION.md).

A second way, in every release from `0.2.0` through `0.15.0`: **the collector deleted a file a
submission had just claimed.** A pass read the files nobody had claimed that were a day old,
removed their bytes one at a time, then deleted their rows by id; the claim asks only that a file be
`stored`, at any age. A submission naming one of them — a draft resumed the next day, a long form
finished after a night — that committed between the pass's read and its delete was answered `201`,
and then carried a file whose bytes were gone and whose row followed them. The window was the whole
pass, open on each replica every fifteen minutes. Reproduced on 2026-12-18 on real PostgreSQL
through the submission route, with the pass held at that file's bytes: `201`, the submission and its
audit row stored, the file's row and bytes gone once the pass went on.

A third way, in the same releases: **the files of a pass too large for one query could still be
claimed.** The delete named every file of the pass in one statement, a parameter each, and the driver
sends fewer than 65,534 in a query. A pass over 65,534 files or more failed there, after it had removed
their bytes: every row stayed as it was, `stored` where the file's bytes had arrived, and every later pass
took the same files and failed the same way. A submission naming one that was `stored`, at any time after,
was answered `201` without its file, whose bytes were gone. Reproduced on 2026-12-23 on real PostgreSQL with `0.15.0`'s read and delete under a later
collector and submission route, not on the release itself; the delete and the claim are the same in each
earlier release, read from its code.

**A pass that met one file the store refused did the same, at any size.** It stopped there before it had
deleted a row, so every file it had already removed stayed `stored` without its bytes, and a submission
naming one was answered `201` without its file, until a pass was refused nothing. Reproduced on 2026-12-23
on real PostgreSQL with `0.15.0`'s read, loop and delete under a later submission route, not on the release
itself: the response was stored, its file `claimed`, and the download answered `404`. The loop is the same in
each earlier release, read from its code.

*Severity:* the submission was accepted with an attachment, then carried a different one, then
none, and nothing in the submission records either change. It still names the file; the file is
gone when somebody asks for it. On evidence attached to a claim or a declaration, that is the
answer the form existed to collect.

*Constraint:* one request at a time receives a file's bytes. It takes a lease on the row with a
conditional update, a second request is refused as `busy` before its bytes are scanned, the
lease is checked again before the write, and the row is settled by a conditional update that
sets the state and clears the lease — never the submission — and only while the file is
`offered` and the lease is still that request's, so a request receiving bytes cannot write a
claimed row
([0153](../decisions/0153-a-file-is-received-by-one-request-at-a-time.md)). Each of those updates
runs at `READ COMMITTED`, which the server's connections ask for as they start, and which tests its
condition again once a request it waited on commits — provided the request reaches PostgreSQL and
nothing sets the level after it. The server's start check refuses to start where something does at
start, asking one connection, once; past it are
a connection pooler that drops the parameter in front of a default made stricter after the start,
a login trigger made after the start, and a pooler handing over a server connection another of its
clients set to another level. At
`REPEATABLE READ` or `SERIALIZABLE` the waiting one was refused `40001`, a `500`, rather than
answered `busy` (0267). Held by
`server.integration.test.ts` on real PostgreSQL — the sequence above observed failing before
the change, the same with no scanner and the write held open, two leases taken at once and
every condition of the settle — by `racing-writes.integration.test.ts`, which holds another
request's lease open while the lease, the settle and the release under test wait on it, at each
level, and by `uploads.test.ts` against the in-memory storage, one condition at a time.

*Residual:* **a lease bounds when a write may start, not how long it takes.** A request whose
scan and write together outlast its two minutes can write its bytes after the request that took
over, under the same key. Its settle is refused, so the row stays claimed by the right submission,
but the store can hold the late request's bytes — scanned, and the size offered. **The supplied
adapters do not rule this out.** The object store abandons a `PUT` after 30 seconds, as a whole,
but the clamd adapter's 30 seconds are an idle timeout, restarted by any traffic on the
connection: it abandons a clamd that has gone quiet, not a scan that is still moving, so
nothing bounds how long a scan takes (`clamd-scanner.test.ts` holds it to that, so the
statement fails if the adapter changes). A scan that ends just inside the two minutes followed
by a write that crosses them reaches this residual with the supplied clamd adapter and object
store alone; so can a deployment's own scanner or store, or a stalled disk under the directory
store. **Nothing tells it apart** from any other `409` on that route — the request log (C3)
records the status, not which refusal it was — and a test asserts the residual so that closing
it is deliberate.

*Constraint:* the collector takes a file before it removes its bytes. A pass moves the files it will
collect to `collecting` in one conditional update — every file neither claimed nor already taken
that is a day old and that no saved draft holds (below) — and only then removes their bytes, then their rows, which it deletes only while
`collecting`; a claim takes only a file that is `stored`. The take yields: a file a claim is
writing and has not committed is left, not waited for (`FOR UPDATE SKIP LOCKED`), so the claim
keeps it, or the next pass takes it if the claim rolls back. A claim that reaches a file the take
holds waits and, at `READ COMMITTED`, tests its condition again, matches nothing, and the
submission is refused `422`, `unknown_file`, with nothing of it written, as a retry of it is.
Since the take waits for nothing, the two cannot deadlock: a take that waited could, locking rows
in the order of its plan while a claim of two files locks them in its own, and PostgreSQL ending
the claim would be a respondent's `500`. A pass that dies partway leaves its files taken, never
claimable again since their bytes may be partly gone, and the next pass takes them again whatever
their age and finishes them; removing bytes that are not there is success in both stores
([0270](../decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)). Held by
`racing-writes.integration.test.ts` on real PostgreSQL at each level: a claim in flight as a pass
runs, where the pass ends without waiting and leaves the file, and the next pass collects it if the
claim rolls back; a pass's take in flight as a response claims, and rolled back; a response sent
while the pass is held at the file's bytes, answered `201` with the file gone after on `0.15.0`'s
code; a pass that died after its take; and another pass's take, not waited for. By
`server.integration.test.ts`, which also holds that a database from before the state gains it on
start, that bytes sent for a taken file are refused as for a missing one, and that `deleteFiles`
leaves a claimed row; and by `claim-race.test.ts` and `uploads.test.ts` against the in-memory
storage.

*Constraint:* a pass deletes the rows of the files it took five thousand at a time, however many it
took. In `0.16.0` and `0.16.1` they still went in one statement, which names the state as a parameter
too, so a pass that took 65,533 files or more failed after their bytes were gone, and so did every pass
after it. No response lost a file by it there, since none can claim a file a pass took; what stayed was
each row, with the name the file was offered under. One client can reach that number on a public form
that takes files: a pass takes at once every file that came of age, or that a draft let go of a day
before, since the last pass that finished; an address may offer thirty files a minute by default; and
drafts can hold the files of a little over a day and a half and let go of them together. Measured on
2026-12-23 on real PostgreSQL with 66,000 files written to the table, held by twelve drafts and let go of
through the routes: one take, as if a day later, took them all. A pass that failed so wrote
`collector.failed` to the log — save over postgres.js 3.4.9, which both images carry, where it could stop
without a line and no pass follow. There, and through `0.15.0`, it could also put another query's rows in
an answer ([SOUP-DECLARATION](SOUP-DECLARATION.md), *Known anomalies*). Each batch commits alone, so a pass
cut off between two leaves the rest `collecting`, for the next. Held by `server.integration.test.ts` on real PostgreSQL: a pass over 65,536
files, and a delete refused partway, which keeps what it had deleted and whose rest the next pass deletes;
each observed failing before the change.

*Constraint:* a pass goes past a file the store refuses. From `0.2.0` through `0.16.1` it stopped at the
first one and deleted no row, so one file always refused kept, at every pass, the rows of all the others,
with the names in them, and the bytes of those after it. What that did to a submission through `0.15.0` is
above; in `0.16.0` and `0.16.1` no response could claim any of them. Now the refused file alone keeps its
row and its bytes, and the next pass asks for it again; a pass stops once refusals have taken a minute, and
still deletes the rows of what it removed
([0287](../decisions/0287-a-pass-of-the-collector-goes-past-a-file-the-store-refuses-and-stops-once-refusals-have-taken-a-minute.md)).
Held by `file-collector.test.ts`, observed failing before the change.

*Residual:* **a file the store always refuses stays, and nothing but the log says so.** Every pass that was
refused anything writes one `collector.failed`, which names no file. Two files the store answers only with
its timeout, thirty seconds for the object store, end a pass, so where they are handed over first they hold
back the others, and can at every pass. No response can claim any of them.

*Residual:* **what a failed pass of an earlier release left is there until a pass takes it.** It goes with
the first pass, fifteen minutes after the start, but for a file the store still refuses and any that pass
does not reach. Coming
from `0.15.0` or earlier, a file such a pass left `stored` can be claimed until then, and the response is
accepted without its bytes; and one a saved draft names is held for the draft by the first start, which
does not ask the store whether its bytes are there, so the draft's response can be accepted without them
for as long as the draft is kept. Read from the code; no case here holds it.

*Constraint, added with 0271:* **a saved draft holds the files it names.** Not this hazard as its
title has it — the response was refused, never accepted without its file — but the same collector,
seen from the draft, in every release from `0.2.0` through `0.15.0`: a file was taken a day after
its offer whatever a saved draft named, so a respondent who attached a file, saved, and came back
two days later was shown the file and refused `422 unknown_file` on sending, and had to upload it
again — if they still had it. A save now writes the draft and the files it holds in one transaction,
reading the answers by the walk a response's claim reads them by, and stamps each file it takes hold
of anew or lets go of on its own row; one it already held it does not stamp again, but locks
`FOR KEY SHARE` until it commits, since the draft's response can delete the hold meanwhile without
waiting for the save, and a pass would then take the file the save answers that it holds. The take
leaves a held file, and a file locked so, and counts a file's day from the later of its offer and
its last stamp. A save that comes after a take of its file is kept, and its answer names the file
as `unknownFiles`; a take never waits for a save. The first start of this release reads every
draft's answers to hold what they already name
([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)). Held by
`drafts-hold-files.integration.test.ts` on real PostgreSQL — the file of a saved draft surviving a
pass and sent `201` with the resumed draft, which failed on `0.15.0`'s code; the release by a
re-save and by the draft's expiry, each a day from the release — the re-save's with the hold two
days old, so that the hold's stamp cannot pass for the release's — and by the draft's response,
unstamped, a day from the save that took hold of the file; a re-save keeping a file leaving its row
unwritten, and keeping it from a pass while the draft's response lets go of it — at each level,
held between its read and its commit by a second file another request has locked, which answered
`500` when the kept file was read without a lock; two drafts naming one file, a file put back within
the day, every kind of file a save cannot hold, and a rebind keeping its expiry; a database in
`0.15.0`'s shape keeping a year-old draft's two-day-old file, and read past its first page of
drafts; and the save, the pass, the sweep and the claim raced at each level — and by
`draft-files.test.ts` against the in-memory storage.

*Residual:* the hold lasts as long as the draft, so the files of an abandoned draft stay for its
lifetime and a day, where they stayed a day. **A rolling upgrade leaves the old behaviour** on each
`0.15.0` replica until it stops: its collector reads no hold. A save and a claim of the same two
files lock them each in its own order and can deadlock, one of them answered `500` — files a save
only keeps included, since a claim's write changes a column a unique index reads and so waits even
for the save's `FOR KEY SHARE` — as two claims can (0270), and not raced here. The stamp on a file a
save takes hold of is what decides a take whose statement began before the save committed and
reaches the file after it. That window can be held open — a take over enough files older than a day
lasts long enough for a save to commit inside it — and no case here holds it: what decides it is
PostgreSQL testing the file's own row again before it locks it, as its documentation describes for
`READ COMMITTED`, observed once by hand in review (2026-12-18) and not run as a case.

### B11. An answer is read from what every object has, or written where no object keeps one

*How it arises:* a key is a name the author chooses, and the format admits names every
JavaScript object already answers to — `constructor`, `toString`, `valueOf`, `hasOwnProperty`
and the rest of `Object.prototype`'s, and `__proto__`. Through 0.6.0 the engine walked a value by
`value[key]`, which reads what an object inherits as readily as what it holds, and so did the
server's export, a draft's migration, the builder's rule overview and the lookups of a
deployment's lists and checks. Measured on 2026-10-18 and 2026-10-19 against 0.6.0's code — the
published packages for the required field and `__proto__`, the release commit built from source
for the rest:

- a required field keyed `constructor` and left empty counted as answered by `function Object`,
  and an anonymous `{}` was stored with `201` where the key `contractor` was refused — A1 by
  another road;
- a rule reading such a field unanswered could not be evaluated, so a `visible` rule showed the
  field it was meant to keep hidden (A5's fail-open half), and the renderer was handed the
  function as the field's value;
- the export printed `function Object() { [native code] }` for every row that left it empty,
  and a draft's declared rename to `constructor` was never applied (B1, B2);
- a `select` sourced from `constructor` was published against a deployment that configures other
  sources, and its answers were stored unchecked (A7);
- a group, a row or a matrix answer holding an answered `constructor` could not be read by any
  expression, because the expression library tells a map by its `constructor`: a `validate` rule
  reading it refused the submission, and a `visible` rule showed what it hides (A5);
- a list holds its own `length`, so a required field keyed `length` was answered by a list sent
  where its group or the whole submission should be, and the list was stored (A1);
- a message whose id is `toString`, missing from a locale's catalogue, was handed to the renderer
  as `Function.prototype.toString` rather than the default's words;
- and `__proto__`, assigned, replaces the object's prototype: what was typed into a field so
  keyed was lost, a computed field inside a group so keyed was shown and never stored, and a
  body carrying the key — a matrix answer whose row is so valued — is refused by the server's
  parser with a `400`.

*Found:* behind CodeQL's `js/remote-property-injection` alerts 30 and 31 on `setAt`'s writes,
which are not prototype pollution — the write goes into a fresh object, the server's parser
refuses a body carrying `__proto__`, and the paths come from the published document — while the
read beside them had been wrong since the path model was written.

*Constraint:* an answer is what the value holds as its own ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). `getAt` reads a key
only out of an object and an index only out of a list, as a write puts them; `getAt`, `setAt`'s
recursion, `stripPaths`, the bag an expression reads, a matrix's rows, the export, a draft's
migration, the rule overview and the server's walks for a submission's sourced answers and files
read through `getAt` or `Object.hasOwn`; a deployment's lists and checks are looked up among their
own names, and a catalogue's messages among its own ids. `@formancy/expressions` hands the library
an object holding its own `constructor` as a `Map`, every member read out of it charged as any
read is. `validateSchema` refuses `__proto__` as a field's key and a matrix row's value with
`key.unstorable`, and `parsePath` and `formatPath` refuse it, so an engine handed a document no
validator saw refuses to open rather than lose what is typed into a field so keyed. Held by
`own-properties.test.ts` in `packages/core`, `packages/server-core` and `packages/server`,
`own-members.test.ts` in `packages/expressions`, the validator's *a key that can name no answer*,
the spec's *a message id or a locale named after what every object has* and the rule overview's
*a field keyed after a name every object has*. The cases for each defect failed against 0.6.0's
code, and those that read what a value does hold are controls, which passed before as after;
each change reverted on its own was caught by the case meant for it.

*Residual:*

- **A version stored before with a field keyed `__proto__` cannot be opened.** Its public read
  answers, and every submission is refused with a `500` until it is republished without the key;
  nothing finds such versions for an operator. Asserted by the server's `own-properties.test.ts`.
- **A version stored before with a matrix row valued `__proto__` opens**, and no submission
  answering that row passes the server's parser, which refuses it with a `400`; a required one
  takes no submission at all, refused `required` without the row. Nothing is lost unsaid, so the
  engine does not refuse it; the same test asserts it.
- **A group keyed `constructor` holding a field keyed `prototype`** — or a matrix so keyed with
  such a row — is valid, and the server's parser refuses any body that answers it with a `400`,
  measured on 2026-10-19. The format does not refuse the pair, because the limit is one parser's.
- **The renderers look up a host's option sources by name** as they did, so a field sourced from
  `constructor` in a browser whose host supplies no such source fails as a source that cannot
  answer rather than as one that is missing. The server, which is the authority, refuses it.
- **Members a form does not define are stored as they arrive**, `toString` among them, as any
  other member the form does not have is (0173 records the behaviour; no record decides it). And
  a submission sent as a list is stored as sent where no required field asks it anything:
  `[1, 2]` was stored with `201` for such a form, measured on 2026-10-19.
- **The builders' translation views read a catalogue by id as they did**, so a message whose id
  is `toString` counts as translated in a locale that lacks it — `missingMessages` leaves it out,
  measured on 2026-10-19 — while the person filling the form in that locale reads the default's
  words.
- **A map an expression builds holds no `constructor`, `prototype` or `__proto__`**: the library
  leaves those keys out of a literal, so `{"constructor": 1}` evaluates to `{}`. A `computed` field
  writing such a map out loses the member without an error.

### B12. A control drops part of a temporal answer

*How it arises:* a time or an instant arrives with more of it than its control can show — seconds
typed from a stopwatch, a fraction of a second from a device's log — and the control writes back
what it shows. Through 0.13.0 a `datetime` control showed minutes and wrote the instant back with
`00` seconds on any edit, and no field could hold a fraction at all. The browser's own controls
hold minutes, or milliseconds at best, so none of them could keep a seventh digit
([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

*Constraint:* a field that declares a `precision` is typed into a control of its own shape, in
React and Angular, on the mask core ([0125](../decisions/0125-a-mask-stores-what-was-typed.md)),
which shows and takes every declared digit; Angular Material draws it with the default control
([0132](../decisions/0132-material-draws-what-it-has-an-equivalent-for.md)). A `datetime`'s whole
seconds cross the person's zone through `Date`, and its fraction is copied digit for digit, never
through `Date`, which keeps milliseconds. The control writes only on the person's input, so a value
supplied and never touched is submitted byte for byte, a read-only one never writes, and an entry
that stops short is stored as typed for the shape check to refuse, never completed by a guess. A
paste is decided once, by `pasteOutcome` in `@formancy/spec`: a whole time or instant is the answer,
brought to the field's width only where that is exact; text that could have been typed is typing;
anything else changes nothing, so no paste stores a mix of pasted and existing digits that nobody
wrote. A drop is decided by `pasteOutcome` as a paste over the whole field, and a read-only field
takes none: read as typing, through `input`, a dropped `2026-11-15T13:03:27.415Z` lost its `Z` to
the mask and was stored in Zurich as `…T12:03:27.415Z`, complete, valid and an hour off, which *a
dropped UTC instant is stored as that instant, in Zurich* in
`packages/renderer-suite/src/behaviours/typed-temporal.ts` failed on in both renderers. The
whole field rather than a caret, because where a drop lands is a pointer position the bindings do
not read. Verified by `packages/conformance/fixtures/temporal-precision.json`, which every driver runs
— a six-digit instant and a seven-digit time submitted byte for byte, typed digits stored at the
width, an entry that stops short refused — and which failed with the typed control taken out of each
renderer; by `packages/spec/src/temporal-entry.test.ts`,
`typed-temporal.ts`, run against each renderer, and Material's `controls.test.ts`; and, key by key in Chromium, by
`scripts/temporal-entry-browser-test.mjs` in `pnpm test:browser`. Each edit is read against the text
the control shows: Angular renders the answer an edit reported on a later task, and a key that
reached the control first was read against the answer one keystroke behind, so a Backspace across a
colon did nothing, which the browser check failed on intermittently, and a paste over the hour of
`08:03:27` stored `15` and nothing after it. Verified by *a Backspace pressed before the form is
drawn again takes the digit before the colon* and *a paste before the form is drawn again keeps the
digits typed since* in the same file, which failed in Angular while the directive read
its `value`. The shape error under a typed date
and time, `error.shape.day`, gives its example as the person types it, on their own clock with a
space, "Enter it as 2026-10-08 09:30:00.000, on a day the calendar has": given in the stored form,
`…T09:30:00.000Z`, a person copying it would type a `T` and a `Z` the mask has no place for.
Verified by *an instant of the wrong shape, on a field with a precision, is asked for as it is
typed* in `packages/core/src/error-words.test.ts` and by the `error.shape.day` case of
`packages/renderer-suite/src/behaviours/words-announced.ts`, run against each renderer, which failed while it gave the stored form.

*Residual:* every digit is kept at the field's width, and not beyond it.

- **A supplied value wider than its field** shows the digits that fit and looks complete, while
  the engine refuses it as `shape`; an edit then drops the digits the control did not show. Pinned
  by *a value wider than its field shows as complete, and an edit drops the hidden digits* in
  `packages/renderer-suite/src/behaviours/typed-temporal.ts`, run against each renderer.
- **A wall clock that happens twice**, on the night the clocks go back, is read as the earlier of
  its two instants, as `Date` reads it, so a one-digit edit to an answer in the later hour moves it
  by an hour. Pinned by *an ambiguous wall clock* in `temporal-entry.test.ts`.
- **An instant whose local year leaves 0000–9999** — the last half hour of 9999 in UTC, read in
  Zurich, or the first hours of year 0 read in New York — shows an empty control, while the engine
  accepts it. Pinned in `temporal-entry.test.ts` and `packages/core/src/temporal-precision.test.ts`.
- **A `datetime` without a precision still resets supplied seconds to `00` when edited.** Its
  control is the browser's, to the minute, as in 0.13.0, and writes back the minute it shows: read
  from `temporal-fields.tsx` and `temporal-fields.ts`, and not pinned by a test. Declaring a
  precision is the remedy. A `time` without one has no seconds to lose.
- **The typed control has no clock picker**, and its shape is fixed, `YYYY-MM-DD HH:MM:SS` and the
  digits, rather than the person's locale.
- **A computed date and time above precision 3 is padded, not measured.** A rule computes through
  `Date`, which keeps milliseconds, so one second after `…:56.789012Z` is stored, on a field of
  precision 6, as `…:57.789000Z`: the `012` gone, and three zeros in their place that read like
  digits a device gave. Measured on 2026-11-16 by a probe against the built `@formancy/core`, and
  pinned by *from an answer finer than a millisecond keeps the millisecond, padded to the width* in
  `packages/core/src/temporal-precision.test.ts`.
- **A dropped fragment replaces the whole field**, wherever it was dropped: digits dropped onto
  the minutes are typed over the whole answer. Pinned by *dropped digits are typed over the whole
  field, not at the caret the drag left* in
  `packages/renderer-suite/src/behaviours/typed-temporal.ts`, run against each renderer.

### B13. A suggestion is written over an answer somebody gave

*How it arises:* a `suggest` rule fills its field and keeps it up to date with what it reads
([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)). If it went on
writing once somebody had answered, a change to what it reads would replace the answer — the date
of a visit typed in, overwritten with today's as the next question was answered; and if it wrote
into a value handed over, a resumed draft or a prefill would lose an answer each time it opened.

*Constraint:* the engine keeps, for each suggested field, whether the rule still writes it. In a new
form every one starts the rule's; in a value handed over, none does. The first value written into
the field with `setValue` — typed, chosen, set by a host, written whole with the group around it
or with the whole form, even the value the rule suggested and even an empty one — releases it, and
nothing gives it back
but a hiding that clears it: shown again, the field holds nothing to write over and is filled
again, as a default is, and not while a value handed over first settles. The validator refuses a
suggestion where the engine could not keep that state or another writer would win: on a field in
a repeater's rows, a group, a repeater or a static field, beside a `default` or a `computed` rule,
and inside a field a computed rule writes whole. Verified by *a person writing the field releases
it for good*, *a value handed over is filled by no suggestion* and *a field shown again after its
hiding cleared it* in `packages/core/src/suggest.test.ts`, and by
`packages/spec/src/suggest-errors.test.ts`. In the renderers, by the `suggested-value` conformance
fixture under React, Angular and Material, for the four controls it draws — a text box, a number
box, a select and a date: a control that writes its value back on its own answers the field for the
person, and the suggestion stops following before anybody touched it. Measured on 2026-12-12, the
fixture fails on a React text control changed to do that as it mounts or after each write the
engine makes, on a React number box, select and date changed to do it after each write, and on an
Angular text control changed to do it after each write. Material's controls were run through the fixture, not
changed to see it fail.

**Of a pair, a write to one gives the other back to its rule**
([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)), and that is the one
place a rule writes over a field somebody answered and the hiding did not clear. Two suggestions
reading each other — litres and cubic metres — are the one loop a form may have: typing the cubic
metres after the litres works the litres out again from them, over what was typed there. That is
intended: the figure typed last is the one the person means, and the other is filled with it
converted, in front of them. At most one of the two is the rule's at a time, so neither writes the
other round — in a new form only the later — and a write holding both, to the group around them or
the whole form, answers both. A value handed over owns neither, so the replay writes neither.
Verified by *two suggestions reading each other fill each other, whichever is typed (0250)* and *a
field of a pair shown again after its hiding cleared it* in `packages/core/src/suggest.test.ts`:
against an engine that owns both of a pair, a pair that can start from nothing counts up in a new
form; against one that takes nothing back, the second field typed never fills the first. In the
renderers, by the `suggested-pair` conformance fixture under React, Angular and Material, which the
engine before refused as a cycle.

*Residual:*

- **Typing the second field of a pair writes over the first**, answered or not — intended, above.
  Somebody typing both figures from two sources that disagree keeps the one typed last and its
  conversion, not both.
- **A pair handed in with both values keeps both, agreeing or not.** A resumed draft, a prefill or a
  body an integrator posts owns neither field, so two figures that disagree are stored as sent. That
  they agree is a `validate` rule for the author to write; nothing writes it for them, and the
  description of `suggest` in the schema says so.
- **Emptying one field of a pair leaves the other at its last conversion, and that is submitted as
  an answer.** Two litres worked out to eight glasses, then the litres emptied, and
  `{ "litres": null, "glasses": 8 }` is sent: a rule over an empty field cannot be evaluated, and
  writes nothing (0189). An author who wants the other emptied too writes each rule to suggest
  nothing for nothing, `litres == null ? dyn(null) : litres * 4.0`, which `logic.md` shows and the
  playground's pair uses. Pinned by *leaves the other at its last conversion, which is sent as an
  answer, pinned as it is* in `suggest.test.ts`, which fails against an engine that empties a
  suggested field whose rule cannot be evaluated; the guard is held by *but a pair whose rules
  suggest nothing for nothing, `dyn(null)`, empties the other* there, which fails against one that
  writes no `null` a rule returns.
- **A field shown again is filled again**, including for somebody who had answered it before it
  was hidden, since the hiding cleared that answer. Of a pair both shown again by two rules in one
  pass, the one shown last is the rule's, not the later — both were cleared, so it is written from
  nothing. Pinned as it is by *but shown by two rules in one pass, the one shown last is* in
  `suggest.test.ts`.
- **Only the four controls the fixture draws are driven.** Every other shipped control — a tick
  box, a radio group, a list of ticks, a time, a date and time, a long text, a rating or a slider,
  a typeahead, a tag picker, a ranking, a matrix, rich text, a file, a signature, a masked or a
  typed temporal box — is not. Their `setValue` calls were read in the source on 2026-12-12: each
  sits in a handler for something a person does, but for a rich text field's, which runs when the
  editor a host supplies reports a change, so what that editor reports decides it. None was shown
  by a test.
- **A control a host registers is not held by the fixture**, which runs the shipped renderers;
  one that writes as it mounts releases every suggestion it draws.

### B14. The engine clears an answer a person chose

*How it arises:* a list from a source may read other answers, the cantons of the country chosen
([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)), and a
person changing the country clears the canton chosen from its list, and the town chosen from the
canton's, in the same write
([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
That is the engine removing an answer somebody gave, which it does nowhere else but where a rule
hides a field, and where one of a pair of suggestions writes over the other or, suggesting
`dyn(null)` for nothing, empties it (B13). It removes the wrong one if it clears where nothing
changed, if the write that clears is one nobody made — a rule's, a draft opening, the server's
replay — or if it clears one row's answer for another row's change. And it removes a right one by
design: a canton the new country's list would offer too is cleared, since the engine does not ask
the source.

*Severity:* never on the server, and visible as it happens only where the control is in front of
the person. It is cleared wherever it sits — on another page of the wizard, hidden by a rule that
keeps what it hides (`clearOnHide: false`), or disabled by a rule — because a stale choice kept out
of sight would be submitted, or shown again, under an answer it was not chosen for. Where the
control is on screen it empties in front of the person who changed the answer it reads; elsewhere
they meet it empty when they reach it, or when it is shown again. A required one says so once the
form has been validated, as it would had they emptied it. Nothing is cleared that the browser then
sends, so the server judges and stores what the browser held. The answer is gone, not hidden:
changing the country back does not bring the canton back.

*Constraint:* only a write through `setValue` clears, in `packages/core/src/persons-write.ts`, and
only where what the list's source is told — `optionsAnswers`, the function both renderers and the
server use — differs before and after the write, by content; nothing chosen is nothing to clear; a
write that holds the choice as well supplies it, decided segment by segment of the path; a row's
list reads its own row; and the write and everything it clears are one change, so no listener sees
the new country beside the old canton. The server's replay builds its engine from the value sent and
never calls `setValue`, so it clears nothing. Lists that read one another would clear one another
and could never all be answered, so the validator refuses the loop (D1). Verified by
`packages/core/src/dependent-answers.test.ts`, whose *a write clears nothing* cases each fail
against an engine that clears where the case says it must not — answers compared by identity, a
write holding the choice ignored, a rule's write treated as a person's, the pair judged as the form
opens, every change of the store compared place by place — whose *one change* case fails against a
clearing in a second change, whose *a choice off the screen is cleared too* cases each fail against
an engine that clears only a choice shown, enabled and on the person's page, and whose case for a
list keyed `countryRegion` fails against one that decides what a write holds by the text its path
begins with; by `packages/core/src/replay.test.ts`, whose two forms with lists reading answers
agreed at 300 runs and once at 4,000, measured 2026-12-12, and fail against an engine treating a
rule's write as a person's and one judging the pair as the form opens; and in the renderers by
*empties the answer chosen when a person changes an answer its list reads,
and asks with the new one* in `packages/renderer-suite/src/behaviours/options-reads.ts`, run against
each, and `apps/playground/src/two-renderers.test.tsx`.

*Residual:*

- **A choice the new list still offers is cleared**, and has to be chosen again.
- **A host that prefills by `setValue`, a choice before the answer its list reads, loses the
  choice**, without an error: the second write clears the first. A host prefilling passes
  `initialValue`, writes the answer read first, or writes both in one write; `setValue`'s
  description and the page on lists from a source say so, and nothing enforces it.
- **An example does the same.** `runScenarios` writes an example's changes through `setValue` in
  the order written, so one writing the canton before the country ends with no canton and fails on
  what it expected of the canton. Held as the runner's contract by *the changes an example makes*
  in `packages/core/src/scenarios.test.ts`, which fails against a runner that writes them in the
  order of their keys; `Scenario.changes` and the briefing a model drafting examples reads say to
  write the answer a list reads first. The model is not shown which answers a list reads (D16), so
  it follows the order the form asks them in.
- **A choice cleared off the screen is not seen as it happens.** On another page, or hidden by a
  rule that keeps what it hides, the person learns of it when they reach the control or it is shown
  again, or from `required` when the form is validated.
- **A required list a rule disables is left empty, and nobody can answer it until the rule enables
  it.** The form fails `required` meanwhile and cannot be sent. Pinned by *disabled by a rule,
  which leaves a required one unanswered until the rule enables it* in `dependent-answers.test.ts`.
  Whether a required field should be disabled while the answers it depends on can change is the
  author's to decide; nothing here warns of it.
- **The conformance fixtures do not hold it.** A fixture cannot carry a source, and the drivers
  mount none, so a sourced control draws no control to fill; the two renderers are held by
  `options-reads.ts` above, run against each.

### B15. Viewing a record changes it, and a later save stores the change

*How it arises:* a host shows a stored record by opening the form over it. An ordinary form writes
as it opens, rightly for a person about to answer it. Handed a record, it pads a list holding fewer
rows than its minimum, gives a list a rule shows its first rows, and clears the answer of a field a
rule hides; and it works every computed value out again, with the viewer's clock and the rules as
they are now, so a day recorded as `today()` becomes the day it is viewed. Handed nothing — no
record stored yet, or a host passing `undefined` for one it could not find — it is a new form,
given the document's defaults
([0197](../decisions/0197-a-default-is-where-something-fresh-starts.md)) and its suggestions (B13),
a date suggested as today's. Over a stored record each is a change nobody made — an empty row added
to a list, a stored answer gone, a computed value replaced — and the boxes still take answers. A host that saves what the form
holds after showing it, an autosave or a close that writes back, stores a record nobody submitted,
under the name of the person who sent the original.

*Severity:* the record stored is wrong and looks right: every change is a plausible answer, and the
person it is attributed to never gave it.

*Constraint:* `FormEngineOptions.readOnly`
([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)). The
engine then writes nothing, computed rules included: it runs no computed rule and shows a computed
value as stored, and it writes no default, no suggestion, no first or minimum rows and no answer
cleared by a hiding; opened with nothing it is an empty record, not a new form. The one thing it
adds is an id for a row stored without one, a row's identity rather than an answer
([0041](../decisions/0041-repeater-row-identity.md)); a row that is not an object, or whose `_id`
is not a string, none of which a formancy engine writes, is replaced as the editable form replaces
it, by an object with a minted id. `setValue`, `touch` and the row commands do nothing, `canAddRow` and `canRemoveRow`
answer false, every snapshot is read-only, and `submit` throws. React and Angular draw no submit,
no check-answers step and no control to add, remove or move a row, and every box read-only; static
text is drawn as its words and a hidden field as nothing, as in any form (D21). Verified by
`packages/core/src/replay.test.ts`, *a record opened read-only holds what was stored*: for every
form the replay's walks cover, a body a browser hands over, with answers left out, rows with their
ids, without, or some with and some without, and a computed value its rule may not make now, is
held exactly, every id handed kept and one minted for each row without, none repeated in a list,
and nothing else; it failed on every such form with a computed rule against
an engine that worked them out again. By `packages/core/src/read-only-form.test.ts`, each of whose
parts was reverted alone and failed its cases, among them a day recorded and an age held as stored
on a later clock and no computed value written into a branch a rule hides; by the `read-only-form`
conformance fixture, whose stored total is not what its rule makes now, and its editable companion,
and the `read-only-hidden-and-static` fixture, under React, Angular and Material; and by
`packages/renderer-suite/src/behaviours/read-only.ts`, run against each renderer.

*Residual:*

- **Read-only is a view, not access control.** The flag is set in the browser, and anybody able to
  open the form can open it without the flag, or post to the server directly. A server must still
  refuse every write it did not authorise, and decide who may read the record (C2). What the flag
  prevents is a write nobody meant to make.
- **A host that opens the ordinary form to show a record is not stopped.** Nothing in formancy
  knows a value handed in is a stored record rather than a draft or a prefill.
- **A record stored without its computed values shows them empty.** The view shows what was
  stored and works nothing out; a record a formancy engine wrote holds its computed values, one
  imported may not. A host wanting what the current rules make of the answers opens the form to
  edit, or replays them on the server.
- **A rule deciding what is drawn reads the viewer's clock.** A `visible`, `disabled` or `required`
  rule, or a page's `skip`, that asks `now()` or `today()` runs in the view with the viewer's
  capabilities, so a field a date shows is shown or not by the day the record is viewed. It writes
  nothing: the record is held either way. Shown by *decides what is drawn by the viewer's clock* in
  `read-only-form.test.ts`, and recorded in arc42 §11.2.
- **A hidden answer is kept, and the rules deciding what is drawn read it.** A record a formancy
  engine wrote holds no answer a hiding cleared. One imported, or written under another version,
  can, and the view then shows or hides a field by an answer the editable form would have cleared.
  Recorded in arc42 §11.2.
- **No error is drawn**, so a record below a list's minimum, or with a required field empty, is
  shown without saying so. `validate()` answers a host that asks.

### B16. A draft somebody means to finish is deleted

*How it arises:* a draft expires a lifetime after its last save — thirty days unless the deployment
sets another — and the draft sweeper deletes it within the hour, with its answers, its orphaned
answers and the holds on its files, whose bytes the collector then removes a day later
([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)). Somebody who
began a long form, saved it, and comes back after that finds nothing: the resume is a `404`, and
what they typed is gone from the server. Until 0271 no draft was ever deleted; this hazard is the
price of bounding what an abandoned draft keeps, and of 0062's key, which opens a draft for as long
as it is kept.

*Severity:* answers a person typed and had not chosen to send are lost, and on a long form — a
history, a claim's evidence — that is real work to do again, or a file they no longer have. They
are not misled: the resume answers exactly what a missing draft does, so a page that follows the
drafts documentation starts the form again rather than showing stale answers, and nothing is
submitted that the person did not see.

*Constraint:* the lifetime counts from the **last save**, and every save renews it, so a draft
somebody is working on does not expire; a resume does not renew it, since reading is not working.
It is the deployment's to set — `FORMANCY_DRAFT_LIFETIME_DAYS`, `draftLifetimeDays` — and a value
that is not a whole number of days from 1 to 36,500 stops the server at start rather than being
read as something else: zero would expire every draft as it is saved, and a lifetime written in
seconds would keep them for millennia. An expired draft is answered as missing from the moment it
expires, not from the sweep's hour, so the lifetime a deployment states is the one a respondent
meets. A database upgraded from `0.15.0` or earlier counts every draft's lifetime from the upgrade,
so no draft goes at the first sweep after it. Held by `draft-files.test.ts` (a draft resumed a moment
before its expiry and not at it; the lifetime from the last save and from the deployment's setting;
a draft saved again after it expired kept anew; the sweep deleting only the expired), by
`draft-settings.test.ts` (each refused value, the variable named), by `draft-sweeper.test.ts` and
`background-work.test.ts` (the sweep hourly, a failed one logged and come back, started for every
deployment), and on real PostgreSQL by `drafts-hold-files.integration.test.ts` (an expired draft a
`404` before and after the sweep; a draft last saved a year before the upgrade kept thirty days from
it, which failed with the column's default at the upgrade's moment, the first sweep deleting it).

*Residual:* **nothing tells the respondent before it goes.** The resume does not say when the draft
expires, so a page cannot warn that it will, and a person who saved once and was interrupted learns
of it only by its absence. The sweep deletes the rows; nothing keeps a copy, and an operator cannot
bring one back but from a backup. Whether thirty days is right for a deployment's forms is the
deployment's question, and the default is a product choice rather than a measured one. During a
rolling upgrade, a draft a `0.15.0` replica saves for the first time is given thirty days from that
save by the column's default, but one it saves again keeps the expiry it had, since its write sets
the answers and not the expiry: a draft saved only by `0.15.0` replicas goes thirty days after the
upgrade however often it is saved — which matters only to an upgrade that takes that long.

### B17. Responses that are stored are reported as none

*How it arises:* the admin asks the server for a form's responses, and the answer does not come: the server fails, the
connection is lost, or a proxy answers in its place. A page that draws an empty list for want of an answer says that nobody
has answered.

*Severity:* nothing stored is changed. Whoever reads the page is told something false, and acts on it: asks people to
answer again, or takes a report as not made.

*Constraint:* the admin holds an answer that did not come apart from an empty one. Responses and History say that they are
loading, that they could not be loaded, or that there are none, and only the server's own answer brings the last. The counts
over the responses and each further page say for themselves that they did not come
([0301](../decisions/0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md)). Verified by
*Responses that did not load are not called none* and *and responses that could not be counted, or continued, say so beside those
that are there* in `apps/admin/src/workspace.test.tsx`; both failed before. The admin of `0.17.0`
drew the empty list.

*Residual:* this is the admin's page. A host that reads responses over HTTP decides for itself what it shows when the server does
not answer. And responses whose version could not be fetched are shown as they are stored, which is not said to be for that reason.

### B18. A form is sent, or not sent, by the Enter key against what the person expects

*How it arises:* a browser presses the first submit button of a `<form>` for somebody who presses Enter in a box. Through `0.20.0` the renderers' own buttons were none, so Enter pressed one of the host's, on whichever page somebody was, or did nothing. In one with a single
box, which a browser sends without a button, the browser sent it itself: the page was left, the host was handed nothing, and the answer stood in the new page's address, so in the browser's history and in the log of whatever served it (run in Chromium on 2026-12-29). The person had seen the page do something and could take the answer as sent.

*Constraint:* the buttons that go on, open the check and send are submit buttons, and each stops the browser's own sending, so that Enter does once what the button does, a key held down included: what has to be answered is asked for, the check is not passed over, and a button that adds or removes
a row is never the one that is pressed. **Nor is an answer sent that the box does not show.** A press on the button leaves the box first, which puts a typeahead back to the answer it holds, and Enter does not: over text that is no answer yet, in a typeahead or a tag picker, it shows the list and
sends nothing; found in review before it was merged. A page turned by Enter puts the person in its first question, and never on a button, which the next Enter would press: it was "Remove" over an answer that was
given already, or "Bold" over a text, found in the same review ([0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)). Verified by `packages/renderer-suite/src/behaviours/enter-key.ts`, run against each renderer, which
failed before and fails where the browser's sending is not stopped, and by `checkEnterSends` in `scripts/number-entry-browser-test.mjs`.

*Residual:* **a code scanner that types what it reads ends with Enter as a rule**, and in a `<form>` it sends the form or goes to the next page after the first code, with what is optional left unanswered. The browser cannot tell it from a person. A host whose forms are filled in with one
leaves out the `<form>`, where Enter does nothing, or asks for the answers to be checked first (`review`).
**A form without a button of ours**, one opened read-only or with `hideSubmit`, is still the browser's to send where it has a single box and the host has put no button in the `<form>`. The guides stop that on the `<form>` itself, and nothing here can.

---

### C1. An account's existence is disclosed by a failed login

*Constraint:* `authenticateLocal` verifies against a decoy hash when no user
exists, so both paths do the same work and return the same error
([0031](../decisions/0031-enumeration-resistant-login.md)).

Login is limited to 10 attempts per IP per minute and submission to 30, both
counting attempts rather than successes, and every limit is counted in the
database the replicas share, so it is the limit it says however many replicas
answer. While that count cannot be had within a second, a login is **refused**
with a `503` rather than counted in the process: guessing is what this limit is for
([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
A public limit in the same situation is counted in the process
([0330](../decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md)).
`shared-rate-limits.integration.test.ts` holds the login limit shared by two
replicas on real PostgreSQL, and `rate-limit-store.test.ts` the refusal.

*Residual:* a distributed attacker with many addresses is not meaningfully
slowed by either limit. An embedding that calls `createApp` without the shared
store counts per process, as every deployment did before 0170, so behind N
replicas it permits N times what it says. While the shared counter cannot
answer, a public limit is counted in that app too, so N replicas then permit N
times what they say until it answers again, and a client that spent the shared
budget just before the counter failed can spend it again in the fresh local
window (0330). The refusal that keeps guessing
limited while the count cannot be had also keeps everybody else out: nobody can
sign in then, and anonymous load that slows the database is enough (D19).
The address counted is the socket's unless `FORMANCY_TRUST_PROXY` names a proxy
(D14), and anything at a trusted address can write whichever client address it
likes — so trusting an address the operator does not control hands that
attacker as many addresses as they care to type. A compose network's range is
such an address: it holds the gateway Docker forwards published-port
connections from.

### C2. A submission is read by someone not entitled to it

*Constraint:* one table-driven `can(actor, action, resource)` function; the
management plane requires authentication and the public plane is separate.
A session token is verified and then judged against the user record: the role
is the account's now, a disabled or missing account is nobody, and a password
change or a disable ends the sessions issued before it. An admin revokes an
API key, disables an account and changes a password through the product, each
audited; a revoked key fails on the next request
([0328](../decisions/0328-an-admin-can-end-a-key-or-an-account-without-sql.md)).
Held by `identity-lifecycle.test.ts` and `auth.test.ts`. A
form is **private until opened**, and an origin allowlist — when set — is
matched exactly, with a missing `Origin` header refused
([0044](../decisions/0044-access-outside-the-document.md)). The server reads
any access but `public` as `authenticated`, and **the database refuses any
other than those two**, by a check, so that a row written around the server —
by hand, a migration, a fixture — is refused rather than kept: a new database
has it from its `CREATE`, and every start gives one first made by `0.1.0` the
same check, validated, in one statement — or is refused while a row holds a
value it refuses, correcting none (D23)
([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).
Held by `form-access-check.integration.test.ts`, on real PostgreSQL: `forms` in
the shape `0.1.0` made and in the one every start through `0.15.0` left after
it, then started by this release, refuses `'Public'` written by an `INSERT` and
an `UPDATE` (`23514`) and has a new database's check, validated; a second start
leaves it as it is, and so does a start on a database made by `0.2.0` through
`0.15.0`, whose inline check is the one the step looks for. Before, on both
earlier shapes the `INSERT` of `'Public'` was accepted.

A change of who may submit is recorded in the audit log as `form.access.changed`,
in the same commit as the change, with the access the change left — `submit`, and
the allowlist in words that keep no allowlist, `no allowlist: any origin, or none
sent`, apart from an empty one, `empty allowlist: every anonymous response
refused` — and the access it found, which the storage's write answers from the
row it locked, so that a review of the log sees a form opened to every site as
the widening it was, and a change whose entry cannot be written is not made
([0279](../decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).
Held by `access-route.test.ts`, through `GET /audit`, for a list left out of the
request, a list and an empty one, the empty one held as well to the form then
refusing the origin it had listed, and by its case of a storage that cannot keep
the entry, which answers `500` and leaves the access as it was; by
`access.test.ts` in `server-core`, which holds the words to what `maySubmit`
does under either `submit`; and on PostgreSQL, in CI, by
`server.integration.test.ts`, which reads two entries from `audit_log` and holds
a row the database refuses to taking the change with it, and
`racing-writes.integration.test.ts`, where the entry names, as the access
replaced, the one a change committed while the write waited for it. Before, a list left out was
recorded as `unchanged` while the route cleared it, and the three route cases
failed on that; a change whose entry could not be kept was made, and answered
`204`. The PostgreSQL cases were seen to fail on 2026-12-21, by hand, on
PostgreSQL 17 under Docker Desktop on Windows: the refused row with the entry
inserted after the change committed, which left the change made; the race at all
three isolation levels with the subquery's lock taken out, with the new row
returned for the old, and with the entry built from the use-case's own lookup of
the form. A storage written in TypeScript whose method answers nothing, the shape
of every one through `0.15.0`, fails to compile, held by a `@ts-expect-error`
case in `access.test.ts`.

*Residual:* **no release has multi-tenancy**. Authorisation is per-user and
per-form, and there is no tenant boundary. A deployment serving more than one
organisation must provide that boundary itself. **Every release from `0.2.0`
through `0.15.0` left a database first made by `0.1.0` without the check**, so a
value written there around the server was kept — read as private, so it opened
no form (SOUP *Known anomalies*). A role that owns the table can drop the
check, as it can any constraint. **Every release from `0.2.0` through `0.15.0`
recorded a cleared allowlist as `unchanged`**, and wrote the entry after the
change, so one whose entry could not be written stood; the log keeps those
entries as written, and `MIGRATIONS.md` says how to read them. A `Storage`
implemented outside formancy that never calls the entry's builder keeps no entry
for any change of access, and nothing in the server notices.

A form opened read-only to show a record
([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)) decides
neither who may read it nor who may write it: the flag is the browser's, and refusing a reader or
a write is for the server's authorisation (B15).

### C3. Submission content is written to logs

*How it arises:* a request log is where a body, a query string, a header or an error's
message lands by default, and each of those can carry an answer, a credential or a file's
name. A database error's message is the failing query followed by its parameters.

*Constraint:* **the server keeps a log, and a line is built from a list of fields**
([0168](../decisions/0168-the-log-is-built-from-a-list-of-fields.md)). `@formancy/server`'s
process writes a JSON line to standard output for every request — its method, its route as the
route table writes it (`/f/:path/drafts/:draftId`, never the path that was asked for), its
status, how long it took and its request id, at `error` when the status is a 5xx — and one for
every error that answered a request, naming what was thrown by its class and its code, never by
its message or its stack. Every request includes the ones Fastify answers past its own request
line: a URL it cannot decode and an over-long path parameter, refused before routing; a request
arriving while the server closes, refused with a `503` and written with only its id and status;
and a request whose client left before its answer was sent, written as `request.abandoned` with
no status. Every audit row a request writes carries its request id, the rows a publish, a
change of examples and a submission write inside their own transaction included. Anything else
a route, a background worker or the rate limits' counter writes is an event from a fixed list. A line is made from the
listed fields only, each kept only when its value is of that field's kind, and the words of a
call are never written; so a body, a query string, a header (`Authorization`, a cookie, the API
key, the challenge, a draft's key, a response's token), a file's name, an answer, a password or
an email has no field to go in. The three background workers' failures go through the same rule, and so do the
database's notices and what the rate limits' counter says when it stops answering, answers again
or fails a sweep (D19). On by default at `info`; `FORMANCY_LOG_LEVEL` takes pino's level names or
`off`, and anything else stops the server at startup. `createApp` given no log keeps none, so a
host embedding it decides, and the libraries still write nothing
([0115](../decisions/0115-a-library-writes-nothing-to-its-hosts-console.md)).

Held by `packages/server/src/server.integration.test.ts`, *what reaches the log*, on real
PostgreSQL: every route family is driven — a login that fails and one that works, a user, an
API key used to publish, a draft written and read, an upload, a challenge, a submission sent
with its draft's token, its listing, export and file, a form's examples, a model that answers `401` — with values planted
in what each request sends, and a body that does not parse, a path no route has, a URL the
router cannot decode, a parameter too long for it and a database error whose message quotes a
planted id. What must not be logged is derived from what the requests carried and what the
server handed back, and none of it is in the log, which has a line for every request; and every
audit row of the swept form names a request with a line, the three written inside a
transaction on the routes that wrote them. The sweep was watched failing three ways: a body on
the request line, an error's message written, and the raw path written for the route — and
then twice more, with the refusals before routing left to Fastify, and with the routes not
passing the request's id to the use-cases. `server-log.test.ts` holds the line and each part of
the rule, a route's own 5xx at `error`, the `503` while closing and a client that left, the
last two over a real socket; `server-core`'s `audit.test.ts` holds the three use-cases to the
request id they are given; the three workers' tests plant a parameter in a failed pass and find
a line without it; the scanned-upload cases find no scanner address in the log, and
`rate-limit-store.test.ts` no database address in the counter's;
`log-settings.test.ts` holds the setting's refusals.

*Corrected 2026-10-10.* This entry said **there is no request log**, which held until this
change: the integration test that asserted the logger was off is replaced by the sweep above.
The correction below listed six places the process wrote to its standard streams and missed a
seventh — postgres.js printing each notice the database sent, as a whole object, to standard
output, several on every start — found by running the server for this change; notices now go to
the log by their code. What the process still writes outside the rule: a few fixed sentences at
startup — that it is listening, which model it asks, that it generated an ephemeral
`FORMANCY_AUTH_SECRET` or `FORMANCY_CHALLENGE_SECRET` — and an error that stops it, which Node prints as it prints any: a
setting refused at startup, `DATABASE_URL` missing, a database it cannot reach at start. Those
carry configuration rather than anything a request sent.

*Corrected 2026-10-09.* This entry said the server emitted "no output of any kind". The process
wrote to its own standard streams in six places: refusing to start without `DATABASE_URL`,
warning that it generated an ephemeral `FORMANCY_AUTH_SECRET`, the line saying it is listening,
and an error from each of three background workers — the outbox, the file collector and the
challenge sweeper — when a pass failed. **Those three printed whatever was thrown, unredacted**,
and a Drizzle query error carries the failing query's text and its parameters in its message.

*Corrected 2026-09-28.* This entry previously said "structured logging with configurable
PII redaction; submission `data` is not logged by default". **Neither half was true:**
`logger: false` has been there since the server was written, and nothing in this repository
redacts anything — the word `redact` appears in no source file. The characterisation
described a design that was planned and never built, which is the failure this document's
own preamble warns about, found by review rather than by a gate. The guard above is the
gate it lacked.

*Residual:* **an error says what was thrown, not where or why.** A fault in a route is a line
naming its class on its route with a `500`; finding the line of code means reproducing it. A
database error keeps its SQLSTATE. A model provider's and a scanner's own words go nowhere, so
the log says the provider answered `401` or that clamd could not be asked, and not why. **The
log cannot say which form**: the route is the pattern, so every form's submissions are one
route; the audit log, which records a subject, is where a form is named. An error's class and
code are what the thrown error calls itself, kept only in an identifier's shape: a dependency
that put an answer in its error's code, in capitals and digits, would have it written, and the
sweep catches that on the routes it drives and no further. **A `5xx` tells its client nothing of
what was thrown, since 2026-10-11.** Until then Fastify's default error reply carried the error's
message — for a database error the query and its parameters, the request's values and those the
server added beside them — to whoever made the request, on the public plane anybody who could
make one happen, and `server.integration.test.ts` asserted a disk's `ENOSPC` reaching the client.
A 5xx now answers its status's name, and a code only for an error made to be answered, such as
`RATE_LIMIT_UNAVAILABLE`, while Fastify's default handler still writes its `request.failed` line
([0172](../decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)); `error-replies.test.ts`
holds the reply and the line, each case watched failing, and the `ENOSPC` case asserts the
opposite of what it did. **A 4xx from an error that names its status still carries its
message**: right for the refusals Fastify and the server write, wrong for a library's error that
names a 4xx of its own — a model provider's SDK does — should one escape a route; the model's
adapters catch theirs. A fault answered under a 4xx its reply already had says only that status.
**An error thrown while a reply's headers were written said Node's words, until 2026-10-11.** A
file whose name was outside Latin-1 or held a control character — anybody who may submit to a
form can name one so — could not be read back through the server, and a form at a path with a
line break could not be exported: Node refused `content-disposition` after the route had
answered, the error's own reply carried the same header and failed the same way, and Fastify's
last resort wrote it past the hook, a `500` saying `ERR_INVALID_CHAR` and `Invalid character in
header content ["content-disposition"]`. Any header Node refuses did the same under a route's own
`401` or `404`. A name is now encoded into the header, and an error's reply drops a header Node
would refuse ([0175](../decisions/0175-a-name-goes-into-a-header-encoded.md));
`attachment-names.integration.test.ts` holds both routes on real PostgreSQL, and
`error-replies.test.ts` puts such a header on a request to every route in the route table, each
watched failing. An error thrown by a hook while an error's reply is being sent is still answered
by Fastify's fallback; no `onSend` hook runs after the one that withholds but Fastify's own on a
`HEAD` route. **A NUL character in a request's address or body is not a line at
`error`, since 2026-10-11.** Until then one in a form's path, on the read no limit counts, was a
`500` and two lines at `error`, so anybody could write them at will — and so was one in a
sign-in's email, an answer, a draft and most else a request sends to be kept. One in an address now names nothing,
and one in a body is refused with a `400` before any route runs, both written at `info`
([0173](../decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md));
`nul-character.integration.test.ts` finds no line at `error` for either on any route in the
route table, on real PostgreSQL. A `500` anybody can cause is still a line at `error` they can
write as often as they like.
**Two kinds of line say less than the rest:** a request refused while the server closes is
refused before it is routed, and its line has no method and no route; one whose client left has
no status, because its answer was never sent. At `warn` and above neither a 4xx nor a client that left is written.
An exception nothing catches is printed by Node, message and stack, outside the rule. And a deployment that
forwards standard output somewhere sends it every line above: at `info`, one per request, a
draft's every save included.

### C4. Arbitrary script executes in the page

*How it arises:* the usual route in this product category is a library that
evaluates user-authored logic with `new Function`, which forces a relaxed
Content-Security-Policy on every page that embeds it.

*Constraint:* no `eval` and no dynamic function construction anywhere
([0040](../decisions/0040-no-eval.md)). CEL is interpreted over its own AST and
the schema validator is generated ahead of time as a committed artefact, asserted in
`packages/spec/src/csp.test.ts`. The result is that formancy runs under a strict CSP with
no configuration.

**"No configuration" covers `style-src` too, and it did not until 2026-09-28.**
`@formancy/angular` carried one component style — `:host { display: contents }` — which
Angular emits as a `<style>` element injected at runtime and `style-src 'self'` blocks
without a nonce. A nonce is configuration, and what the blocked declaration undid was the
grid layout of a whole renderer, silently
([0079](../decisions/0079-a-host-is-undone-without-a-stylesheet.md)). It is now set through
CSSOM, which no directive governs, and two guards hold it: the Angular layout test asserts
that no injected `<style>` says so while the host still computes `display: contents`, and
`apps/docs/src/themes.test.ts` asserts that no package below the component kit ships CSS in
a file **or in a decorator** — the wording the rule lacked, which is why the exception went
unnoticed.

Nothing else needs a directive: the renderers set styles through framework bindings, which
are CSSOM; a `qrcode` node is inline SVG built element by element rather than a `data:` URL,
so `img-src 'self'` suffices; a file's thumbnail is drawn on a canvas from its bytes rather
than loaded from a `blob:` URL, so it needs no `img-src` at all
([0130](../decisions/0130-each-file-is-its-own-upload.md)); and there is no worker, no font and
no outbound request the library makes on its own.

**Two styles were not bindings until 2026-11-05**, both found the first time a browser here
was served such a policy and watched
([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)). The Angular
signature surface wrote `touch-action: none` as a `style` in its template, which Angular sets as
an attribute and a `style-src` with no `'unsafe-inline'` refuses. The surface is then
`touch-action: auto`, and only the fallback
[0101](../decisions/0101-a-control-is-operable-without-a-theme.md) kept for a browser that ignores
the property, which cancels each touch from a listener, stops the page panning.
And `@formancy/tiptap` let TipTap write ProseMirror's base rules into a `<style>` through
`innerHTML`, which the same policy refuses, and Trusted Types refuse first: the editing surface
then collapses runs of spaces as they are typed. Both now go through the CSSOM.
`packages/renderer-suite/src/behaviours/signature.ts` holds for each renderer that the surface's style is not written as an
attribute, and `packages/tiptap/src/rich-text-editor.test.ts` that the editor writes no
`<style>` and keeps its white space; each failed on the code before.

*Residual:* renderers emit the application's own markup. A consuming
application that injects unsanitised HTML into a form is outside this boundary. Since
2026-11-05 `pnpm test:browser` serves formancy.ai under its own policies and fails on any
refusal. Neither renderer, builder nor editor in the playground writes an inline style: a
second, report-only policy that admits none hears only Monaco. No section's policy has
`'unsafe-eval'`. The React renderer runs under Trusted Types on the site's pages, and the
Angular one under them in the starter. What that observes is Chromium, on the pages the gate
opens, in the states it drives them to. The playground's own policy admits Monaco's inline
styles, and neither it nor the documentation requires Trusted Types
([§11](../architecture/11-risks-and-debt.md)). A manufacturer shipping under a policy should
verify it against their own page.

*How it could also arise — the admin beside the public plane:* the server serves the admin on the origin
respondents send their answers to, and the admin holds a session that can publish a form and read every
answer. A script that ran there would hold it too, and what the admin draws, a form's words and the
answers to it, was written by other people.

*Constraint:* the page is served under a policy that admits its own scripts and no inline one, no
`eval`, connections to its own server alone, and no frame. The server answers no other page: a file a
respondent uploaded is an attachment under a policy that runs nothing
([0055](../decisions/0055-files-are-claimed.md)), and its answers say `nosniff`, so none is taken for a
script for what is in it. The refusals Fastify makes before the server sees a request, of an address it cannot decode
or a request it cannot parse, do not say it; they are its own JSON. `admin-files.test.ts` holds the whole policy, and
`scripts/admin-browser-test.mjs` uses the admin in Chromium under it, and requires that a script written
into the page does not run ([0291](../decisions/0291-the-server-serves-the-admin.md)).

*Residual:* the session is in `sessionStorage`, in reach of any script on the origin, so a deployment
that serves pages of its own from the server's address gives them the session. The policy admits inline
styles, which Monaco writes, and pictures from any `https:` address, which a form's choices may name:
opening such a form in the builder tells that host the author's address, as opening it tells it the
respondent's (C6).

### C5. A part-filled form is read or altered by a stranger

*How it arises:* the public plane is anonymous, so a draft has no account behind
it. It was addressed by an id the **caller** supplied, on two routes with no
ownership check, no rate limit and no origin check — so knowing or guessing an
id was enough to read a stranger's part-filled answers, and to overwrite them.
Guessing was not hard, because a client that numbered its ids made every other
draft on that deployment readable.

The altering half is the worse one. The person resumes what they believe is their
own form, does not re-read the fields they had already filled in, and submits the
substituted content **under their own name**. Nothing in the submission, the
audit log or the draft records that the content was not theirs.

*Constraint:* the server picks the draft id and signs it, and both routes require
the signature ([0062](../decisions/0062-a-draft-carries-its-own-key.md)). HMAC
over form and id, verified before the write and before the lookup, compared in
constant time. A wrong token is answered exactly like a draft that is not there,
so the reply cannot be used to discover which ids exist.

*Constraint, from `0.18.0`:* a draft is begun only by whoever may send the form, by the same rule
([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md); `packages/server/src/draft-access.test.ts`).

*Constraint, unreleased:* when the challenge is on, an anonymous start of a draft spends a solved challenge; a later save or read stays bound to the draft's key
([0329](../decisions/0329-the-challenge-is-on-for-a-public-form.md); `packages/server/src/public-challenge.test.ts`). Through 0.21.0 a draft could be begun without one, and the puzzle priced only the submission.

*Residual:* **the token does not expire, and the draft's lifetime does not bound
it.** A save is accepted under any key the server signed, whether or not a draft is
kept under it, so a leaked token can write at any time: over the draft while it is
kept, and after it has expired as a new draft under the same id, which the person's
page, still holding the key, resumes as their own. That is the altering half above,
with no bound in time. What the lifetime bounds is reading: a token first used more
than a lifetime after the draft's last save finds nothing of the person's answers
([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)) —
but a holder who reads within it and saves keeps the draft, and the answers in it,
for as long as they go on saving. Until 0271 this sentence said "until the draft is
swept" of a sweep that did not exist: in every release through `0.15.0` nothing
deleted a draft, and a leaked token read and wrote for ever. And this hazard was absent from
this document until the code was fixed — C2 covers a *submission* read by
somebody not entitled to it, and a draft is not a submission and took a different
route. An analysis that misses a live hole is a worse artefact than the code was,
and the omission is recorded here rather than quietly filled in.

Both draft routes are rate-limited on the same terms as the submission route,
keyed by IP. That was a second residual when this hazard was first written up and
is no longer one: a draft write is a database row per request and reachable
without an account, and the limiter was only ever pointed at submissions because
they used to be the only unauthenticated write. Like every limit on the public
plane they are counted in the database the replicas share, and **counted in
the process** while that count cannot be had within a second — so while the counter
fails, guessing at a draft's token is limited in that app, the local window
starts empty, and the HMAC is what
holds across replicas ([0330](../decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md);
`rate-limit-store.test.ts` holds every public limit to it).

### C6. Opening a form tells a third party who opened it

*How it arises:* an option may carry a picture
([0126](../decisions/0126-an-option-may-carry-a-picture.md)), and a picture at an
address on another site is fetched when the form renders — before the person has
answered anything, and whether or not they go on. The fetch carries their network
address and browser to whoever serves the picture. A form about a health condition
with a picture hosted elsewhere tells that host that this address opened it.

*Severity:* a disclosure of the fact of opening, not of any answer. Small for most
forms and not small for some, and invisible to the person filling it in.

*Constraint:* the format allows the two kinds of address that tell nobody — a path on
the site that shows the form, and the picture carried in the document as a
`data:image/` address — beside `https://` ones, and the schema's own description of
the field says what an address on another site does, which is where the builder's
property panel and the reference documentation both read it. Plain `http://` is
refused. Held by `option-image.test.ts`; the playground's own pictures are carried in
the document.

The playground on formancy.ai is the one page this project serves that renders documents
somebody else wrote — a visitor's, or a model's — so since 2026-10-09 it sets for itself a
policy of the kind recommended below: `img-src 'self' data: blob:; connect-src 'self'`. A document
naming a picture on another host shows a broken picture there instead of telling that host
who opened it. And formancy.ai's pages take their faces and the playground's editor from the
site itself, not from a font service or a CDN. Both are held by `pnpm test:browser`, which
opens one of each kind of page the site serves with every request to another origin aborted
and named, and asks Chromium, from inside the playground, to fetch a picture and open a
connection on another host: watched failing on `main` against Google Fonts and jsDelivr, and
with the playground's policy taken out of the built page
([0154](../decisions/0154-the-website-makes-no-request-to-any-other-site.md)). Since
2026-11-05 formancy.ai also serves the playground a full policy by header, which admits
pictures from the playground's own directory, `data:` and `blob:`, and refuses every
connection; the gate fails on any refusal but those two
([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)).

*Residual:* nothing stops an author choosing a third-party address, and nothing tells
the person filling the form in that one was chosen. A deployment that must not disclose
it should refuse such documents at publish, which formancy does not do for it, or set
an `img-src` policy that names only itself. The playground's policy is the playground's:
the renderers ship none, and a form on a host's page is held to whatever policy the host
sets. The gate sees the pages it opens in the states it drives them to, and no others.

### C7. A file carrying malware is stored, and handed to whoever opens it

*How it arises:* an attachment is accepted on its declared type and size, stored, and later
downloaded by somebody reading the submissions — the person the file was always aimed at.

*Constraint:* files are served only to an authenticated reader, as attachments, with
`nosniff` and a sandboxing policy, so a file cannot act on the page that serves it
([0055](../decisions/0055-files-are-claimed.md)). Since 2026-10-09 a deployment may also have
every upload scanned before its bytes are kept, refused on a finding **and when the scanner
cannot be asked** — a refused file is never stored and cannot be claimed
([0131](../decisions/0131-an-upload-is-scanned-before-it-is-kept.md)). Held by
`packages/server-core/src/uploads.test.ts` (fail closed), the clamd adapter's tests against
a protocol stand-in, and `server.integration.test.ts` on real PostgreSQL; removing the scan
from the route fails all four integration cases.

*Residual:* **without a configured scanner nothing is scanned**, and that is the default. With
ClamAV, detection is only as good as its signatures and their freshness, which are the
operator's; files stored before scanning was configured are not rescanned; and ClamAV's own
configuration says content past its `MaxFileSize` or `MaxScanSize` is answered clean unless
`AlertExceedsMax` is set, which this product documents and cannot enforce. The adapter was run
against a real clamd once, by hand, on 2026-10-09; no gate does.

### C8. A form leaves for a model provider

*How it arises:* a deployment configures a model for its builders
([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)), and every
request a builder makes of it is sent on by the server to the provider the operator named:
Anthropic, OpenAI or xAI. Writing or changing a form sends the whole document, its rules
included. Translating sends the messages a language is missing, where the form uses each and
the translations into that language it already has. Drafting examples sends the form's title,
its fields with their labels and options, the error codes the engine reports and those the
form's rules name, the answers examples start from, the names of the examples already kept
and what the author said. Neither of the last two sends a rule. A form's own content can say
a good deal — the conditions a clinical intake form asks about, its options, a sample answer
somebody typed — and it leaves the deployment.

*Severity:* a disclosure of the form, to a company the operator chose, under that company's
terms. Not of a submission through the server's route: no request is built from one. Through an
agent, submissions can leave too (the residual's last sentences).

*Constraint:* **off unless the operator sets all three variables**, and refused at startup
when only part of it is set, so no deployment sends a form anywhere by default or by half a
configuration (`model-settings.test.ts`; `compose.test.ts` holds both compose files to no
model without the `.env.example` block, and to the model it names with it). The server sends
to exactly one host per provider, named in the adapter, and not to wherever an ambient
`ANTHROPIC_BASE_URL` or `OPENAI_BASE_URL` points; nor does it send an organisation or project
from the environment to xAI, or `ANTHROPIC_AUTH_TOKEN` beside the key, and an SDK's log level
set to `debug` in the environment does not write the form to the console
(`anthropic-completer.test.ts`, `openai-completer.test.ts`, `completers.test.ts`). Anthropic's SDK
can record each call with a tracer registered in the process, the form with it, and is told not
to, whatever the environment says (`anthropic-completer.test.ts`). Headers
the provider's SDK would add from `ANTHROPIC_CUSTOM_HEADERS` or `OPENAI_CUSTOM_HEADERS`
stop the server at startup (`model-settings.test.ts`). OpenAI and xAI are asked with `store: false`. The browser sends the
request only to its own server, never to a provider: the key is not in the page
(`apps/admin`'s `server-model.test.tsx`, *sends a turn to this server alone*). The admin says
which provider and model a request goes to, above the prompt pane, the scenario pane and the
translations, before anybody asks (*is drawn when the server has one, and says where a
request goes*; for drafting, `examples.test.tsx`, *asks the server's model for the scenarios
kind*, which also holds that every request the page makes goes to its own server). The sample a
deployment keeps for a form's examples (0166) goes with every drafting request; it is meant to
be fictional, and nothing checks that it is. The
requests are built from the document alone — what each carries is held by `translate.test.ts`
and `scenario-prompt.test.ts` (D15, D16), and by `relay.test.ts`, which runs all three
([0167](../decisions/0167-the-relay-says-what-each-request-carries.md)). Every request is
audited, without its text (C9).

*Residual:* **what the provider does with the form is the provider's.** `store: false` is a
request to OpenAI and xAI; Anthropic's retention, and anything any provider keeps for abuse
monitoring, is under its own terms and invisible from here. The instruction is free text,
and a person can paste anything into it, a submission included; nothing reads it for that.
The admin's line naming the provider is English, as the admin is. A deployment that must not
let forms leave should not configure a model — or should wait for a base URL of its own
choosing, which 0165 defers. A host that writes its own `AskModel` sends what it decides; this
entry covers the admin and the server's route. And an agent using `@formancy/mcp` runs on a model
provider of its own: `list_submissions` hands the agent a form's submissions, a page at a time, which then sit in
that model's context, under that provider's terms and not the deployment's. What a respondent wrote stands there beside what the agent was
asked to do; each page says that it is data and no instruction, which holds no agent to it, and the documentation gives an agent that reads
responses a `viewer`'s key ([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)). It needs `submission.read`,
which a `viewer`'s key holds as well as an `editor`'s (`packages/mcp/src/real-server.test.ts`, *a
viewer's key lists submissions and does not publish*). Through `0.14.0` only a session token could
do it, since MCP's key was refused (0264). Which key an agent is given, and so whether it can
read submissions, is the deployment's choice, and formancy does not prevent it.

### C9. A cost is run up on the operator's key by somebody allowed to ask

*How it arises:* every request to the configured model is paid for by the operator, and
every editor's and admin's session — and every API key with one of those roles — may make one.
A person holding one can ask again and again, send the largest body the route takes, or use
the route for something other than a form: the briefing is pinned, the user part is theirs.

*Severity:* money, and the provider's rate limit for everybody else on the same key. No form
or submission is affected.

*Constraint:* the route takes `form.publish`, so a viewer is refused (403) and nobody without
a session reaches it (401); **the briefing is the server's**, so the endpoint answers the
three requests formancy makes and never a system part from the request, and an unknown kind is
refused before anything is asked; a body cap of its own, before the body is parsed, sized to
the requests about the largest form the server publishes and no more; ten requests a minute
per session, counted once the session is known, so one editor cannot spend another's budget,
and counted in the database the replicas share — refused with a `503`, and nothing asked, while
that count cannot be had, because the route needs no database and admitting it then would make an
outage an unlimited spend ([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md));
an answer of at most 64,000 tokens; and a browser that goes away stops the provider writing —
the route tells the adapter when the response closes before it was written, and the adapter
aborts the call; one that went while its session or API key was being checked is told at
once, and nothing is sent. Every request asked is recorded as
`model.asked` in the audit log, with who, the kind, the provider and model, the length of what
was sent, how it ended and the provider's status when it failed — never the text.
`model-route.test.ts` holds each of these through `createApp`, both disconnects over a real
socket; `model.test.ts` holds the pinning in the use-case; `shared-rate-limits.integration.test.ts`
holds the limit shared by two replicas on real PostgreSQL, and `rate-limit-store.test.ts` the
refusal while it cannot be counted.

*Residual:* **within those bounds a session can still spend**, and an API key can spend around
the clock. Under formancy's briefing, a person can still ask the model for something else and
read the answer; the endpoint is narrowed, not closed. There is no spending cap: the provider's own is the
backstop, and the audit log is how an operator finds out who used it. A host whose own
`AskModel` calls its own endpoint carries none of this.

---

## D — The form cannot be completed

### D1. Logic loops and the form never settles

*Constraint:* dependencies are extracted statically from each expression's AST
and the graph is cycle-checked **at save time**
([0018](../decisions/0018-static-dependencies.md)). A form that can loop is
never persisted. This is only possible because CEL's AST yields exact
references ([0016](../decisions/0016-cel.md)), and it converts a runtime hazard
into an authoring-time message.

A dependency is a field: a computed rule's node is the field it writes, and a read waits for every
computed rule that writes what it reads, by field path — one the read names, contains or lies
inside ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)). Until
2026-11-22 the graph was keyed on top-level names: a read of anything inside a group was a read
of the group, which no row rule of a repeater inside it was reached from, and a row's read of a
group in its row was a node of its own. Loops those names hid went unseen, and every release
through `0.14.0` accepted them. Each is refused now, as the same loop between top-level names was
on `main`, at the top level as well as inside groups. Examples measured on `main`, where each was
accepted, rather than a list:

- a total over the list read back in its rows, `count` computed as `double(size(order.lines))`
  and `order.lines[].share` as `item.qty / count`: it computed right, and reading
  `size(order.lines)` in the row itself is the rewrite, which is accepted;
- `first` computed as `order.lines[0].x`, read back by `order.lines[].x`: with a row there, neither
  was computed;
- a row reading another row's member by position, `order.lines[0].x + 1.0`: the browser showed
  values the server's replay did not store;
- at the top level, `lines[].sub.z` computed as `double(size(item.sub))`, and `lines[].x` reading
  `size(item.sub)` beside `lines[].sub.z = item.x * 2.0`: the sub-group holds the member;
- loops that reach into a row, or read a list or a group across levels whole: two lists of one
  group by position; a top-level row and a row in a group by position; a row in a group reading a
  top-level list whole that its row reads back; a top-level row reading a group whole whose list
  reads the top-level list back. A top-level row is outside a group's rows, and waits for them as
  a field outside them does.

From the upgrade the engine no longer opens a form version published with one: its public read
answers, and every submission is a `500` storing nothing, with a line at `error`, until a version
without the loop is published. Building each stored version with the new engine finds every one;
`MIGRATIONS.md` gives the steps.

**Two suggestions reading each other, with nothing else in a loop with them, are not refused**: a
pair, the one loop a form may have
([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)). The earlier field's
edge to the later is dropped before the graph is built, so the pass writes the earlier and then the
later once each, and at most one of the two is written at all — the one somebody did not type — so
neither is written from what it wrote itself. Whether a pair is alone is asked of the whole graph
before its edge is dropped: a ring of three suggestions, a suggestion and a computed rule reading it
back, a pair with a longer loop through it and two pairs sharing a field are refused, as before. Held
by *two suggestions reading each other, alone in their loop*, *every other loop through a suggestion
is refused* and the property *a form with no pair is ordered and refused as it was before pairs* in
`packages/core/src/computed-order.test.ts`; dropping the edge before asking accepts the pair with a
longer loop through it and the two pairs sharing a field.

**Lists from a source that read one another are refused too**, for another reason: they settle, but
a person's change of an answer a list reads clears the choice made from that list (B14), so in a
loop a choice in one empties the next, and through their controls the lists can never all be
answered. The validator refuses each entry of `optionsReads` that closes such a loop, directly or
through other lists and inside a row as at the top, as `optionsReads.cycle`, naming the loop
([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
Held by *sourced lists that read one another* in `packages/spec/src/options-reads-errors.test.ts`:
two lists, a ring of three and two in one row are refused, each failing against the validator
before, and a chain that reaches one list twice is accepted. It is the validator's, at publish: the
engine does not refuse a document handed to it unvalidated, and there the lists clear one another.

What is not refused, on purpose: a row rule in a repeater inside a group reading a list inside a
group, or a group, whole — `size(order.lines)`, `order.lines[index - 1].qty`, `size(order.other)`,
`size(other.lines)`, `size(order)` — waits for no row rule of a list inside a group, and is
placed after the rules on every top-level field, then in the document's order, as on `main`, the
order keeping `main`'s place for these rules where it can. A row count, the row before, the last
row and another list's count compute right that way, and two such lists that each read the other
whole open, in one group or in two. What such a read takes from members row rules compute is as the
order leaves them when it runs, which gives `main`'s values on the cases A5 names but one and is
not shown to be `main`'s order in general, and depends on that order: a running total down the rows
is a loop, accepted, and always a pass behind; a count of another list's computed members, or of the
row's own list's, is right or a pass behind by which rule the document lists first (A5). A list at
the top level is waited for, as on `main`, and at the top level the same reads of a row's own list
are refused, as on `main`. A top-level row reading another row of its list by position,
`lines[0].qty`, is accepted now, where `main` read it as the whole list and refused it: it waits for
the member it reads, which is no loop.

Held by *what is still refused as a cycle, named by the fields in it*, *a row rule in a repeater
inside a group reading a list or a group inside a group, whole* and *a top-level row reading another
row of its list by position* in `packages/core/src/computed-order.test.ts`; in the engine and on
the replay by the block *a row rule in a repeater inside a group reading a list inside a group
whole, and the loops it is not* in `engine-logic.test.ts`; and at the server by
`packages/server/src/refused-version.test.ts`, which stores such a version as an earlier release
did and measures the `500` and the republish. Against `main`'s order — its graph moved unchanged
for the computed rules alone, where `main` also gave `visible`, `required` and `disabled` rules
nodes, whose mention could move its ties — the refusals of the loops failed, because it accepted
them, and the cases that accept a group's whole reads, and pin their debt, passed at its figures.

*Residual:* loops through a row's whole read of a list or a group inside a group are accepted on
purpose: the running total above, and lists inside groups each reading the other's computed
members. Neither can hang, since a pass runs each computed rule once, but each reads values as the
order leaves them, and the replay can store less than the browser shows (A5). A path computed at
run time can be written — `lines[int(n)]`, `addr[k]` — and is read as the whole collection and
the variable, which over-reports: at the top level a row rule reading its own list that way is
refused as a cycle whichever row the index would reach. Measured on 2026-11-22 for those two
spellings, and `computed-order.test.ts` holds the order each gives. This entry said until
2026-11-22 that expressions cannot reference runtime-computed paths at all, which was not so:
measured that day, both spellings compile and evaluate.

### D2. An expression consumes unbounded time or memory

*Constraint:* CEL is non-Turing-complete, so termination is guaranteed by
construction. The facade adds structural limits on AST size and depth, bounds on
the values entering an expression (`limits.ts`), and a step budget for each
evaluation, 20,000 by default, a step being a read of the values or a call into
formancy's own functions, counted rather than timed so that a submission the
browser accepted cannot fail its replay on a slower server (`budget.ts`,
[0017](../decisions/0017-expression-facade.md)). `budget.ts` also takes a
wall-clock ceiling, for a caller that hands it a clock; nothing in this repository
does, and until 2026-12-13 this entry named per-expression and per-submission
wall-clock budgets. An adversarial review of this package found an unmetered
`split()` — a small expression that could allocate without bound — and it was
fixed.

**A call into formancy's own functions is one step, and more only where a text is read or written.** What
CEL's own calls read or produce is charged by its size — `size`, `split`, `join`
and the calls that walk their receiver, `contains` to `trim` (`instrumentForMetering`
in `metering.ts`), and so are the digits `dec` reads and `string` writes — but `round`, `roundSignificant` and `divide` one step each,
so each checks a count it is handed before it does any work. An automated
security review of `roundSignificant` found it building a power of ten as long as
the digits it was asked for before the ceiling of 20 places refused them:
`roundSignificant(dec(1.5), 1000000000)` took 19.9 s on Node 24.21, and ten million
digits 0.54 s, in the browser and in the server's replay of every response to a
published form. The places a count of significant digits asks for are now checked
against the ceiling before any work, and `rescale`, which builds the power of ten
for a target scale, checks the scale itself
([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).
`round`, `divide` and `dec(x, n)` checked their counts before any work already.
Verified by *a count past the ceiling is refused before any work* in
`packages/expressions/src/decimal.test.ts` and *is an evaluation error, refused
before any work* in `money.test.ts`: each refusal within 100 ms, for ten million, a
billion and minus a billion. Six failed against the code before, and each of the
two checks alone holds them.

**A pass over a form has a budget, and a list at most 1000 rows, from `0.18.0`.** Through `0.17.0` the work grew with the rows and with everything else in the response
together, a list had no bound of its own, and a rule could be made to work for minutes by what somebody wrote into the form (*Known anomalies* in the SOUP
declaration). The step budget above holds for one evaluation,
and a rule for a row is evaluated for each. So the server refuses a list of more than 1000 rows before it builds the engine, shown or not,
whatever the form says of it, and the engine holds a list without a `maxItems` to the same number in a browser
([0313](../decisions/0313-a-list-holds-at-most-a-thousand-rows.md)). All the evaluations of a pass share a budget of a million steps, from which each takes
20 to begin with. What takes longer than a step stands for is charged for it: the digits of a decimal, a text looked for in
another, a pattern, the keys of a map that is compared, a duration, the calendar. A duration is written in 32 characters at most, and a time zone
in the rule ([0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)). An expression is handed the answers it reads and no
others; what several expressions of a pass read is checked against the value limits once, whatever comes of it; and which fields a write reaches
is looked up instead of compared with each field. A `required`, `computed`, `visible`, `validate` or `skip` rule that is over a budget or reads an answer over a
value limit refuses the answer it is about, or the first there is to see, with `too_much`, in a browser as on the server: how much there is to look at is up to whoever writes the
answers, and is not to decide which rules hold. Through `0.17.0` it did: a `required` rule that failed for it asked for nothing. Verified by `packages/server-core/src/repeater-bounds.test.ts`, which counts what the rules ask for
when a list is too long, on a page, in a group and out of sight; by `packages/expressions/src/metering.test.ts`; by `packages/core/src/too-much.test.ts`; and by
`packages/core/src/row-cost.test.ts`, which holds the growth between 100 and 1000 rows on one machine and not a time, for four kinds of rules, and for a rule that looks
through its own list that 1000 rows, with the budget spent, take at most some four times as long as 300.

*Residual:* a pathological form can still be slow within its budgets. How many rules and lists a form has, and how many passes its rules take to
settle, is its author's. A rule that looks through its own list for each row spends the budget of a pass at some three hundred rows, and refuses the
rows after that; the documentation says so. A `disabled` rule that has too much to look at leaves its field open. The bound on what a call costs is each function's own: a function added later whose work
grows with an argument is bounded only if it checks that argument or is charged for it, and no gate finds one that is not. A failure that `exists` or `all` passes over is charged as
the steps before it: a rule that fails for each element of a list took three to four seconds a pass for a thousand rows, where the other cases found
took one to two, on a busy machine. And what is not charged is arithmetic on long decimals, whose digits a product adds up. Measured on Node 26.15.1 on 2026-12-25, median of nine, on a machine busy with
other work: for one answer of 16,000 digits, near the most a value may hold (`limits.ts`), `round` to 2 places took 0.6 ms and `roundSignificant` to 2 digits
3.3 ms; for nineteen factors of it, the most one evaluation's budget reads, 95 ms and 247 ms, and an expression a reviewer wrote for it, rounding the same number once for each of a thousand rows, 2.6 s. A respondent sets only the values, each within
16,384 characters and all within the server's 256 KB body; the expression is the author's.

### D3. A form author's regular expression hangs the server

*Constraint:* every `pattern` is analysed with `recheck` at publish time and a
vulnerable one is refused, naming the field, the pattern and the complexity
([0045](../decisions/0045-reject-backtracking-patterns.md)). It has to be
caught there: a JavaScript regular expression cannot be timed out once it has
started matching. The check found a polynomial case in formancy's own built-in
email format on its first run, which is now fixed and pinned by a timing test.
What is analysed is the expression the engine runs, anchored and with the `u`
flag, read by the validator, the engine and the analysis from one definition in
`@formancy/spec` ([0226](../decisions/0226-a-pattern-is-analysed-as-it-runs.md)).
Every release from `0.2.0` through `0.11.0` analysed without `u`, where `\p{L}`
is a p and a brace, and published `(\p{L}+)+`, which the engine runs
exponentially. `use-cases.test.ts` refuses that pattern, and refuses it again
when an unchanged document holding it is republished.

*Constraint, for the patterns of rules, from `0.18.0`:* what a rule hands `matches()` is text written in the rule, or the expression does not compile, and the
publish analyses it with the fields' patterns, as it runs: anywhere in the text and without flags
([0312](../decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md)). Verified by `literal-patterns.test.ts` in expressions and by
*a pattern a rule matches with is analysed as a field’s is* in `use-cases.test.ts`, for three kinds of rule, one of them in a row.

*How it could also arise — a form that takes too long to check:* a form is checked before it is published, in
the thread that answers everybody else. Through `0.16.2` that took time out of proportion to
the form. ajv tried every kind of layout node on what each one held, three times the work with each level: a
valid form of 792 bytes, 17 levels deep, took 68 seconds, and one of 426 bytes with a mistake 8 levels deep 66
seconds, nine times as long as with 7. And the time grew with the square of what was wrong, in the code that puts ajv's
reports into words and in the code ajv generates: 256 KB of empty fields, as much as a request may have,
took 24 seconds. Measured on Node 26.15.1 on 2026-12-24. Publishing needs a role that may publish, so no
respondent could send one.

*Constraint:* the validator is compiled from a copy of the schema in which a layout node is checked as the
kind it says it is, and `packages/spec/scripts/generate-validator.mjs` stops when the schema or ajv no longer
has the shape it rewrites
([0290](../decisions/0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md)). Both
nested forms take under 20 ms there, and 256 KB of empty fields or empty rules about a second. `packages/spec/src/structural-errors.test.ts` holds a form against eight of an
eighth of its size: it may not take three times as long and a tenth of a second more, on the best of three
tries, where by the square it takes eight times. It holds the growth and not a time, which is the machine's.

*Constraint, for how deep a form is nested:* one of more than 100 levels, counting each list and each object, is refused with a reason before
anything follows it down ([0311](../decisions/0311-a-document-is-nested-a-hundred-levels-at-most.md)). Deep enough, it exceeded the stack, and the check threw
where it would have refused. Verified by `packages/spec/src/nested-too-deep.test.ts`.

*Residual, of that check:* it is bounded for these causes and not in general. Measured there at 256 KB:

- A valid form of 2,477 choices, each reading the answers of the eight before it, takes four to six seconds, and
  2,476 that read one another in circles fourteen to eighteen.
- Every mistake is said in full, whatever that adds up to. 4,687 pages and skip rules aimed at none of them make
  281 MB of errors. 124,000 nodes that are no nodes, inside 500 rows, ended a process with 1 GB of heap, and with
  4 GB putting the answer into JSON took over a minute and failed.

All of it needs the role that may publish.

*Residual:* a pattern recheck runs out of time over is accepted, a field's or a rule's, deliberately —
refusing one would make publishing depend on an analysis timeout. One it cannot read is refused. Patterns stored before this gate existed were never analysed, and those
`0.2.0` to `0.11.0` stored were analysed without `u`, so a deployment carrying
older forms should republish them: the analysis runs before an unchanged
document is answered as current, and refuses one that backtracks.

### D4. A control cannot be reached by assistive technology

*Constraint:* the engine owns element ids and ARIA composition, so wiring is a
property of the architecture rather than of each renderer
([0021](../decisions/0021-engine-owns-aria.md)); and the conformance drivers may
resolve elements **only** by role and accessible name, so a renderer whose
markup is not navigable fails the test suite
([0034](../decisions/0034-accessible-name-only.md)).

*Residual:* automated checking is a floor. **No manual screen-reader audit has
been performed.** See [`SOUP-DECLARATION.md`](SOUP-DECLARATION.md).

*And a design system's controls are held to the same evidence.* The Angular Material adapter
runs the shared conformance fixtures through the same driver, axe included, with its registry
provided ([0132](../decisions/0132-material-draws-what-it-has-an-equivalent-for.md)). Writing it
found two ways a design system's control loses what the engine owns: Material's input never
showed an error without Angular forms, and an error summary's link did nothing when the
engine's id was on a component's host — both fixed, both held by tests. One divergence is kept
and said: Material does not mark an empty required field `aria-invalid`.

*And a question on another page.* A failed send on a paged form lists every page's problems
while showing the first page with one, and a summary link to a question on a page not drawn found
no element and did nothing — focus stayed on the link. Measured on `0.7.0`, in both renderers. The
link now moves the wizard to the question's page and focuses the question once it is drawn
([0205](../decisions/0205-a-summary-link-goes-to-its-questions-page.md)), held by `packages/renderer-suite/src/behaviours/summary-across-pages.ts`, run against each renderer.

*And three fields drew no element with their id.* A radio group and a set of tick boxes, in
both renderers and in Material, and a signature drew nothing that carried the engine's control
id, so the error summary's link to one did nothing — focus stayed on the link — and a failed
submit whose first invalid field was one left focus on Submit: a person told that the form had a
problem and not taken to it. Measured on `0.6.0`. Their groups and the signature's typed box
carry the id now, and focus moves to the first option or to the box
([0186](../decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)), held by
`packages/renderer-suite/src/behaviours/control-id.ts`, run against each renderer, and Material's
`controls.test.ts` — the three fields by cases of
their own, and the rule they were missed by over every type the spec has and every widget it
allows each, so a type or a widget added later that draws no element with the id fails without
a case of its own. The typed box was not described by the field's error, so a screen reader
landing on it heard the box and not the problem, and it was named *Type your name* under a visible
label *Signature* that its name did not contain, a WCAG 2.5.3 (Label in Name) failure no axe rule
reports. It carries all of the field's control props now, and is named *Signature: type your name*
([0212](../decisions/0212-a-signatures-box-says-what-its-field-says.md)), held by each renderer's
signature cases, which failed before the change. A field drawn with no control — a file field with
no upload route, a choice whose source the deployment lacks — carried no element with the id,
measured on 2026-10-20, so its summary link did nothing. The sentence drawn in its place now takes
the id, or, in a list of ticks, the focus moved by its fieldset's
([0221](../decisions/0221-a-field-with-no-control-is-reached-at-its-sentence.md)), held by
*every field drawn with no control* in `control-id.ts`, run against each renderer, and Material's
`controls.test.ts`. A host taking a person to a question calls `useGoToField` or `injectGoToField`, the
function the summary's links and the review's Change call
([0213](../decisions/0213-a-host-can-take-a-person-to-a-question.md)), where it had to do by hand
what `focusControl` does, which is not exported.

*And a required tag picker said nowhere that it was required.* The engine counted a `selectboxes`
as a group, which says it is required in its description rather than with `aria-required`, and a
tag picker is a `selectboxes` drawn as one text box: that box was described by a hint whose id no
element carried, and had no `aria-required`, so neither a screen reader nor the page said the
field was required. Measured on 2026-10-20 in jsdom, in both renderers; every release from `0.3.0`
to `0.8.0` drew it so. Now a tag picker is one control to the engine, so a required one carries
`aria-required` on its box and names no hint
([0211](../decisions/0211-every-id-a-field-names-is-drawn.md)), held by *a list of ticks drawn as a
tag picker* in `packages/core/src/props.test.ts` and *a required tag picker* in each renderer, each
of which failed before the change.

*And Material drew no description for eight controls.* Its text, paragraph, number, date, time,
select, checkbox and toggle pointed `aria-describedby` at the field's description and drew no
element carrying its id, so the help text spec 5 added was not on the page and a screen reader was
pointed at nothing; its radio group and its list of ticks drew it. `0.8.0`'s changelog said
Material drew it. Found on 2026-10-28, after `0.8.0` was published, by the rule below. Now each draws
it under its box, at the engine's id.

*And every id a field names is drawn, over every type and widget.* Made required, given a
description and sent empty, no element inside a field names an id — by `aria-describedby`,
`aria-labelledby`, `aria-controls`, `aria-errormessage`, `aria-activedescendant`, `aria-owns` or
`for` — that no element carries: every type the spec has, as its default control and as each widget
it allows, in both renderers and under Material (0211). Held by *required, described and sent empty,
names no id that is not drawn* in `control-id.ts`, run against each renderer, and Material's
`controls.test.ts`, which failed before the change on the tag picker and the eight Material controls
and on nothing else. It checks that a named id exists, not that it is the right one.

*And a control says all that the engine composed for it.* React's renderer spreads the engine's control props onto the element and
Angular's binds each by hand, and what was not bound was said nowhere. No control of Angular's, nor of Material's, said that a
`check` of its answer was still out (`aria-busy`), from `0.3.0`, which brought checks, to `0.17.0`: a screen reader read a finished
field. A form can be sent meanwhile unless the host waits for `settle()`, and where the check runs on the server too, that has
the last word. Angular's file picker said neither that it was required nor
that it was refused, from `0.2.0` on; both were drawn beside it, and the error described it. React's tag picker did not say a
check either. Held by *says all that the engine composed for its control: required, refused, and being checked* in
`packages/renderer-suite/src/behaviours/control-id.ts`, run against each renderer, over every type and widget drawn as one control, which failed on sixteen of Angular's and one of React's, and
by *a … whose answer is being checked says that it is busy* in Material's `controls.test.ts`. An editor a host
supplies for `richtext` said no more than it did when it was made: from `0.2.0` neither a refusal nor what describes it, and from
`0.3.0` no check. In Angular leaving it did not count as having been in the field, so that what a `check` found was shown once the form
was sent or its page left with Next. It is told now, and leaving it is heard: *hears that its answer was refused, and what describes it
then, as any control does*, *hears that its answer is being checked* and *left by somebody, leaves the field touched* in the shared
`behaviours/rich-text-editor.ts`. Left: Material's checkbox takes no
`aria-busy` for the box inside it, and an editor of a host's own that has no `update` is told nothing. A group of radios or
ticks says nothing of its check on purpose, since a group that is busy may not be read out at all until it is not; the rating,
which React marked, no longer is, held by *says nothing of a check that is under way, being a group* there too.

*And what a control says of a check ends with the check.* From `0.3.0` to `0.17.0` a field went on being `checking` where the
answer about the value it holds came before an older one, or while another field was still being checked: the engine cleared the
mark only when nothing in the whole form was out. It stood until the answer changed again, and a screen reader that leaves out
what is busy left out a field with an answer in it. With two checks on one field, the first of them not supplied by the host,
the mark was gone while the second was still out. The verdicts, the errors and `settle()` were right throughout. Counted for each
field now, and held by three cases in `packages/core/src/checks.test.ts`.

### D4a. A form is laid out differently by the two renderers, and nothing reports it

*How it arises:* the renderers emit their own markup on purpose, and a consumer's
stylesheet acts on it. A difference that changes no role, no accessible name and no
value therefore changes no test result — while changing what a person can see. Two
have occurred and both were found by somebody opening a page rather than by a gate.
A two-column table layout produced **one** column in Angular from the day it
shipped, because the layout component recurses and its host element was the grid's
only item ([0073](../decisions/0073-a-host-element-is-not-a-layout.md)); and the
typeahead popup opened over its own label and box, because an absolutely positioned
child of a grid container takes the container's origin and not its place in the flow
([0072](../decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md)).

A third has occurred since, in an application rather than a renderer, and it is
recorded here because it is the same mechanism: the playground set the pane row's
`grid-template-columns` from the component, an inline declaration outranks every
rule in a stylesheet, and the narrow-screen rule asking for a single column was
silently losing. Every viewport below the breakpoint kept the desktop template, so
the page scrolled sideways by **187px** at 820px wide — measured in Chromium — with
the one visible pane 304px wide inside an 820px screen, and 602px of overflow at
390px. It shipped, passed every gate, and was reported by somebody using an iPad
([0100](../decisions/0100-a-pane-boundary-is-dragged.md)). Unlike the two above it
now has a structural contract rather than a proxy: the row may set only custom
properties inline, so no component can shadow a media query, asserted in
`apps/playground/src/panes.test.ts` and watched to fail.

A fourth was a difference of **which questions are on the screen**, which the conformance
suite can see and did not, because no fixture ever mounted a layout. A form with pages and a
layout was drawn whole on every step by React — a later page's questions answerable on the
first, and not checked by Next — and in model order by Angular, which dropped the layout and
showed a field it leaves out. Both now draw the layout a page at a time, asking one function
in `@formancy/spec` which nodes the page leaves empty, and a fixture naming a layout holds both
drivers to it ([0137](../decisions/0137-a-paged-forms-layout-is-drawn-a-page-at-a-time.md)).
It was found by reading the code, not by a person filling a form in.

A fifth was in the builder, and it is 0073's mechanism exactly. Angular draws each of the
builder's components in an element of its own, and none of those elements had been taken out
of layout. The translations pane is a two-column grid, and the element for a model's review,
empty on the default language, took its first cell, so in the Angular builder alone the table a
translator works in was in the narrow column. In the playground the panes also lost the gap
between them. It changed no role and no name, so every gate passed it, and a person switching
builders in the playground found it
([0174](../decisions/0174-the-builders-hosts-take-no-part-in-layout.md)). It belongs here
rather than under the builder's own entries because the hazard is the same one: what an author
sees while writing a form is not what the other builder shows them, and nothing reports it.

*Severity:* a control that is covered or missing is a control that cannot be
operated, so this reaches the same outcome as D4 by a route D4's constraint does not
watch.

*Constraint:* each cause is replaced by a **structural** contract a test can hold
rather than by a promise: every element between a grid and the cells inside it takes
no part in layout, asserted in `packages/angular/src/layout.test.ts`, and so does every
element the Angular builder draws a component in, asserted in
`packages/builder-angular/src/host.test.ts`; the typeahead
popup is positioned against an anchor that wraps the control and nothing else,
asserted in both renderers' widget tests; and every theme positions that anchor,
gives the popup an explicit offset, and lets the narrow-screen reflow beat a column
span, asserted in `apps/docs/src/themes.test.ts`. Each was reverted and watched to
fail.

*Residual, and it is the honest centre of this entry:* **those are proxies, and
appearance is largely reviewed rather than verified.** jsdom implements no layout
and resolves no media queries, so almost no test in this repository can ask where
a box is; the measurements quoted in the records above were taken by hand in a
browser.

**A narrow part of it is now verified rather than reviewed.** `pnpm test:browser`
loads the composed site in Chromium at viewports from the narrowest phone, 320 pixels
wide, through a phone, a tablet in both orientations and a laptop, and asserts that
nothing scrolls sideways, with any of the playground's panes on screen, how many
columns the pane row computes, and the computed `touch-action` of **both**
renderers' signature surfaces with and without a theme
([0102](../decisions/0102-what-jsdom-cannot-see-is-checked-in-a-browser.md)).
Reverting either defect named above reddens it, which was checked by doing so.
That also corrects a claim this paragraph carried for longer than it was true:
the playground renders the Angular bindings in a browser, and the gate loads it,
so that renderer is no longer seen by review alone. Since
[0174](../decisions/0174-the-builders-hosts-take-no-part-in-layout.md) the gate also opens five
views of the starter in both builders and finds every builder part in the same place in each,
and it was watched failing against the builders as deployed before that change. The narrowest
width came later, when the playground scrolled sideways again where the gate did not look: at 320
pixels the two renderers' columns kept a minimum of 22rem, wider than the pane, so the page was
61px too wide, and the builder's tabs, which did not wrap, held the Editor pane 23px past the
window, while 390 pixels, then the narrowest the gate loaded, passed (375 was measured by hand and
is in no gate); at 1,025 pixels, just past the breakpoint, the panes' minimums and the gaps between
them were 15px wider than the window; and at 1280 with the text at twice its size, the minimums
being in the page's rem and the breakpoint in the browser's, 800px. Each fails the gate on
`0.16.0`'s build, measured in Chromium, and passes after the fix.

What stays reviewed is everything else: there are **no pixel baselines**, by
choice — the renderers ship no styling, so a baseline would be testing demo CSS,
and a baseline is a file somebody updates when it goes red. One engine, Chromium,
and not Safari; the defect behind D4c was reported on an iPad, which nothing here
can drive. And a handful of viewports of one demo schema is not the conformance suite. A
manufacturer relying on visual correctness must still verify it in the browsers it
ships to. Listed as debt in [§11](../architecture/11-risks-and-debt.md).

### D4b. A control keeps its accessible name and loses its visible label

*How it arises:* a datagrid clips a cell's `<label>` rather than removing it, deliberately
— measured, `display: none` and `visibility: hidden` both compute the control's accessible
name to `""`, while clipping keeps the name and takes only the box
([0075](../decisions/0075-a-datagrid-is-drawn-not-tabulated.md)). The heading strip above
the column supplies the visible text instead. That trade is sound for a column holding one
answer and **false for a column holding several**: a `group` as a column was flattened into
its leaves by both renderers, so one heading named two controls and the clip took both of
their labels. Two date controls side by side with nothing to tell them apart.

*Severity:* a control nobody can identify is filled in wrongly rather than not at all,
which is worse than D4's outcome — the form is submitted and the answer is in the wrong
field. It is also invisible to every gate here: the accessible name is intact, so the
conformance drivers, the axe runs and the name-comparison test all pass. Sighted use is
what breaks, and WCAG 3.3.2 is what it fails.

*Constraint:* the arrangement is refused when the document is saved. `validateSchema`
rejects a grid whose child holds fields of its own, so a heading always names exactly one
answer and the clip's premise holds by construction
([0078](../decisions/0078-a-grid-row-is-flat.md)). Asserted in
`packages/spec/src/datagrid.test.ts`, including over every container type rather than the
one type it has to catch today. The first fix attempted was a CSS rule restoring a nested
label, guarded per theme and observed failing on all four themes before it — and it was
still wrong, because the markup it selected does not exist. That is recorded here because
it is the shape of mistake this section is for: a guard can fail for the right reason and
still assert nothing.

*Residual:* the clipping technique remains, and so does the reasoning it rests on — that a
heading names a column and a label names a control. Nothing checks that a theme's clip is
applied only where a heading exists; four themes each carry the rule and a fifth could get
it wrong. Appearance is reviewed rather than verified, as D4a's residual says at length.

### D4c. A control cannot be operated without a stylesheet

*How it arises:* the renderers ship **zero CSS** on purpose, so that a consumer's design
system owns the markup ([§8.7](../architecture/08-crosscutting-concepts.md)). That
boundary is about appearance, and a property can cross it without anybody noticing: the
signature surface needs `touch-action: none` or the browser resolves a touch drag as a
pan, in the compositor, before any handler runs. It was declared only in the four shipped
themes. So drawing worked in every context the demo was looked at, and failed for anybody
using the renderer with their own stylesheet — reported from an iPad as "unusable, it
scrolls while you sign". Measured in Chromium with the theme attribute removed: `auto` on
the surface, inside a container whose own `overflow` is `auto`.

*Severity:* the same outcome as D4. A signature that cannot be drawn is a field that
cannot be completed, and the keyboard route — typing a name — is the only one left, which
is a narrower product than the one documented.

*Constraint:* a control declares what it needs in order to *work*; a theme declares how it
looks ([0101](../decisions/0101-a-control-is-operable-without-a-theme.md)). Both renderers
now set `touch-action` on the element, each asserts it in its own suite, and
`apps/docs/src/themes.test.ts` asserts no theme declares it — an inline style outranks
every author rule, so a theme's copy would be dead and would read as load-bearing. Seven
mutations were observed failing, including the inert version of the fix: React's listeners
made `passive`, where `preventDefault` is ignored.

*Residual:* **the class is not closed, only this instance of it.** Nothing enumerates
which properties are operability rather than appearance, so the next control to need one
can repeat the mistake; a slider and a cropper both would. And the report came from a
device no test here can drive — what is verified is that the mechanism is present without
a theme and that the fallback fires, not that iOS Safari behaves as expected with it.
Listed as debt in [§11](../architecture/11-risks-and-debt.md).

### D4d. A form read right to left is laid out left to right

*How it arises:* this product ships no layout of its own, so a theme’s stylesheet is
the whole of the answer. A stylesheet that names a side — `padding-left` rather than
`padding-inline-start` — keeps that side whatever direction the document is read in,
so an Arabic or Hebrew form has its labels, its error marks and its repeater controls
on the wrong side of the control they belong to.

*Severity:* a form that is readable and wrong rather than broken. Nothing fails, no
answer is lost, and a reader who does not know what it should look like will complete
it — which is why it is an entry here rather than a styling preference. The specific
case measured was narrower and worse: four themes positioned a date icon at a fixed
side while the padding that made room for it moved with the reading order, so the icon
lands **on top of** the text.

*Constraint:* every shipped theme is written in reading order, and
`apps/docs/src/themes.test.ts` refuses one that is not — the physical properties by
name, plus a side named as a *value* that has no counterpart for the other direction
([0113](../decisions/0113-a-theme-is-written-in-reading-order.md)). Proved against
four physical properties and against removing a theme’s flip. The browser gate adds
that the rendered form responds to `dir` and does not overflow when mirrored.

**The builder is held to the same, and was not until 2026-10-09.** The source check
read only the stylesheets that style a form, so `workbench.css` — both builders' — was
never read; a bar drawn down one side by an inset shadow is a side named as a value and
was not looked for; and the drag surface measured a pointer from the left, so a field
aimed at the right of another in a right-to-left form landed on its left — the builder
doing something other than what its author pointed at (D11). Now the drag surface asks
the browser which way the form reads, every bar has a `:dir(rtl)` pair the source check
holds per rule, and the browser gate flips the builder and watches the
bar of a drop mark drawn for the check move ([0123](../decisions/0123-the-builder-reads-right-to-left.md)).

**And the bundler can undo all of it.** A build targeting browsers older than `:dir()`
rewrites `:dir(rtl)` as a list of right-to-left *languages*; Vite's default did, in this
repository's own site, so a page with `dir="rtl"` and any other `lang` got none of the
mirrored rules. The site and playground now build for the browsers the stylesheets are
written for, and the browser gate fails on the rewrite in what they serve.

**And a side has more than one spelling.** The source check knew `padding-left` and not
`padding: 0.25rem 0.375rem 0.25rem 0.625rem`, whose fourth value is the left whatever the
reading order, nor `float: left`. Ten such shorthands and two floats had shipped in the four form
themes — an error message, a file row, a drop cap, the chips of a tag picker — and the browser
gate found the first when the ranking control (spec 4) borrowed a chip's padding and was on
screen when the form was mirrored, where no chip ever had been. The source check now refuses an
asymmetric `padding`, `margin` or `inset` shorthand and a physical `float`, and the themes use
the block and inline longhands and `float: inline-start`.

*Residual:* the icon rules live inside `@supports (-webkit-touch-callout: none)` — iOS
WebKit alone — so **no gate here can execute them**; they are held by a source check
and nothing else. The browser gate holds the renderer rather than the themes: pinning
a side in all four themes left it green. And nothing checks a right-to-left
*language*: mirroring a layout is not translating a form. **A host's own build is
outside every gate here**: one that bundles the stylesheets with an older CSS target
gets the rewrite, and the themes README naming the target is the whole of the
mitigation. The browser gate runs Chromium alone.

### D5. A repeater shows the wrong number of rows

*How it arises:* `minItems` was originally seeded by each renderer in a mount
effect, and React's StrictMode double-invoked it, producing two rows where one
was declared.

*Constraint:* `minItems` is a model property, so the **engine** honours it and
neither renderer seeds rows
([0023](../decisions/0023-model-properties-in-engine.md)). Found by
screenshotting the playground, not by a test — recorded because it illustrates
the general rule that a property enforced in two renderers will eventually be
enforced differently in two renderers.

That sentence was not true until 2026-10-18. The Angular renderer still topped the
rows up in an effect, and nothing stopped a removal below the minimum, so the last
row of a `minItems: 1` repeater went and stayed gone under React and came back
empty under Angular. The engine now refuses the removal, says so through
`canRemoveRow`, and opens a repeater a rule hid and cleared with its minimum again;
the effect is gone, and neither renderer offers a remove button at the minimum or
an add button at `maxItems`, or at 1000 rows without one
([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md), [0313](../decisions/0313-a-list-holds-at-most-a-thousand-rows.md)). Verified by
`packages/core/src/repeater-bounds.test.ts` and by
`packages/renderer-suite/src/behaviours/repeater-bounds.ts`, run against each renderer.

### D6. A device failure is presented as a wrong answer

*How it arises:* a field offers a camera route to its answer
([0071](../decisions/0071-a-scanner-is-supplied-not-built.md)) and the camera does not
work — permission refused, no camera, a stream that dies. The naive rendering puts that
message where the field's validation errors go, so somebody reads "camera permission was
refused" as a verdict on what they entered, and an error summary built from the engine's
errors sends them to a field whose value is fine.

*Constraint:* the message is rendered in the field's own `role="status"` region and never
in its error region, which is the control's `aria-describedby` target and carries the
engine's verdict only. A renderer has no way to write into it: the text comes from the
snapshot. The message names the recovery — type the value — and typing is always
available, because the scanner widget adds a button beside the default control rather than
replacing it. Verified by a case in each renderer's scanner test asserting the message in
the status region **and** the absence of an error region.

*Residual:* the two regions are distinguished by their content and their ARIA roles, not
by anything that stops a *theme* styling them identically. A consumer whose stylesheet
draws the status line like an error has reintroduced the confusion, and nothing here
detects that.

### D7. A control shows a state other than the one it is in

*How it arises:* an appearance dresses every control through one group —
`:is(input, select, textarea, [data-formancy-part='richtext-surface'])` — and the rule for
the pointer carries `:not(:disabled, :focus-visible)`. Both `:is()` and `:not()` take the
specificity of their most specific branch, so that rule reaches one step above
`input:is([type='checkbox'], [type='radio']):checked` and repaints it. Measured in the
Dusk appearance: a chosen radio sat at `rgb(124, 107, 245)` and turned `rgb(21, 26, 38)`,
the page's own dark, while the pointer rested on it. The value is set and the control says
it is not.

*Severity:* worse than a control that does not respond, because nothing prompts a second
look — the person sees an unchosen radio and chooses again, or leaves believing they
answered something else. It is invisible to every gate here: the element carries
`checked`, so the conformance drivers, the accessible-name comparison and the axe runs all
pass. The accessibility tree is correct and only the pixels disagree, which means sighted
use is the only use that breaks. The same rule left the two controls with no pointer
feedback of their own: a fill change measured at about 1.03:1 across an 18px circle.

*Constraint:* the shared rule excludes `[type='checkbox']` and `[type='radio']` by name,
and each appearance states those two controls' hover and press itself, with an edge and a
ring rather than a fill ([0080](../decisions/0080-a-choice-control-dresses-its-own-states.md)).
`apps/docs/src/themes.test.ts` derives both halves from the stylesheets: it fails when an
appearance has no hover or press of its own for the two, and when a rule that reaches them
through the shared group declares a property the chosen state also declares. Both were
observed failing before the change — the first on all four appearances, the second on two.

*Residual:* the guard compares property families, so a shared rule could still repaint a
chosen control with a property `:checked` does not use. And the numbers above were
measured in a browser by hand: no gate renders a stylesheet, so nothing will measure them
again. This is D4a's residual — appearance is reviewed, not verified — reaching a
different kind of defect than layout.

**The same defect, reached by the engine rather than a stylesheet: until 2026-12-12 a write to the
whole form left every control showing the answer before it.** `setValue([], …)` — a host restoring
a draft or resetting the form — told no field and no listener that anything had changed, and a
field's snapshot read before the write was served again after it. Each control went on showing what
the form no longer held, while what a submission sends is what it holds. The wires a write reaches
were matched against the root's, which is empty, and matched none. Measured on `main`; `0.14.0`'s
engine matches them the same way, read from its source. A write to the root now reaches every field.
Verified by *a write to the whole form wakes every field and the form, and no snapshot is stale* in
`packages/core/src/engine.test.ts` and *a write to the whole form, whose wire is empty, is related
to every field* in `packages/core/src/related-wires.test.ts`, both observed failing before the
change.

### D7a. A control that offers choices looks like one that takes typing

*How it arises:* D7's mechanism, reaching a select. Each appearance takes the platform's arrow
off a select (`appearance: none`) and draws its own as a background, with room kept for it at
the end of the line. But the shared group `:is(input, select, textarea, [data-formancy-part='richtext-surface'])`
weighs one attribute more than `select`, so wherever both rules set a property the group's wins.
In the Blueprint appearance its `background` took the drawn arrow away, so a select was a box
with a value in it and nothing to say it opens. In every appearance its `padding` gave back the
room kept for the arrow, so a long choice ran under it. Right to left, the arrow stayed at the
right, because a background is placed at a named side, while the room for it moved to the left.
Measured in Chromium on `0.13.0`: `background-image: none` and 10px of padding at each end in
Blueprint, and equal padding at both ends in all four appearances.

*Severity:* lower than D7's, because the control is the one it looks like in every way but
its look. It opens on a click and from the keyboard, and the accessibility tree names it a
combobox, so assistive technology is unaffected and the axe runs pass. What breaks is sighted
use. A person who takes the box for a text field may read the value shown as fixed. Or they
may type into it, and a select answers typing by choosing the first option that starts with
the letters typed, so the value can change to one they did not mean. Right to left, the arrow
covered the first letters of the choice shown.

*Constraint:* the select's own rule weighs `select:not([multiple])`, one step above the group.
Neither renderer draws a select that takes several, so this leaves out none drawn today. Each
appearance names the arrow's side again for `:dir(rtl)`. `scripts/select-arrow-browser-test.mjs`,
in `pnpm test:browser`, puts each appearance in turn on the playground's form in both renderers,
left to right and then right to left. It fails unless every enabled single select has a
background image and each of its layers lies inside the padding at the select's end, with both
positions resolved by the browser. It was observed failing before the change in all four
appearances: left to right first, and right to left once the room was restored. Unlike D7's
numbers, these are measured again on every run.

A typeahead is a text box that opens a list, and says so with the same drawn arrow, by a rule that
named its part alone, (0,2,0). The group outweighed it as it had the select: in Blueprint its
`background` took the arrow away, enabled or disabled, so the typeahead looked like a box that takes
typing; in Pop and Dusk its `padding` gave back the room kept for the arrow, so the arrow lay 13 to
24 pixels from the end of a box that kept 13 or 14 for it and a long choice ran under it; and in
none was the arrow's side named again right to left. Measured in Chromium on the stylesheets of
every release from `0.2.0`, the first with a typeahead, through `0.15.0`, on the markup the
renderers draw today. Its rule now names the field and the input, (0,3,1), as the select's names
`select:not([multiple])`, and names the side again for `:dir(rtl)`. The same check reads every
enabled typeahead as it reads a select, and holds Paper's, which draws no arrow on purpose, to
drawing none, so a theme that starts to draw one there is taken off that list and held to the room.
Observed failing before the change in Blueprint, with no arrow, and in Pop and Dusk, with the arrow
outside the room, in both renderers and both reading orders; and again with the old weight put back
in the three, and with the right-to-left rules taken out. It also fails unless each renderer's sheet
holds an enabled select and a typeahead of its own: counting the sheets that hold either passed a
page whose selects were all disabled, asking a select nothing, and the per-sheet question failed it.

*Residual:* a disabled select lost its arrow in the Blueprint and Dusk appearances, through
their disabled rule's `background`, and that was left as it was, since a disabled select cannot
open. The rule now says `background-color`, because the same shorthand took a disabled switch's
knob (D7b), so a disabled select there keeps its arrow, as in Pop and Paper, and a disabled
typeahead in Dusk keeps its own; both measured once in Chromium, and the check reads only enabled
selects. Read from each release's stylesheets, Dusk's disabled select and typeahead have lacked
their arrows since `0.2.0`, the first release to draw them, and Blueprint's disabled select since
its select first drew one, in `0.14.0`. By reading the stylesheets and not measured, since Chromium
never applies the rule, a disabled date or time input on iOS in those two keeps its calendar or
clock icon too. A disabled typeahead keeps its arrow in Pop, Blueprint and Dusk, measured once in
Chromium; the check reads only enabled ones. The check reads the selects and typeaheads on one demo
schema in Chromium. A host's own stylesheet can still outweigh an appearance's rule, and nothing
here can see that.

### D7b. A switch is drawn as a checkbox, or as on while it is off

*How it arises:* D7's mechanism, reaching `widget: "toggle"`. The toggle is a checkbox marked
`data-formancy-part="toggle"`, and both renderers draw it inside its field, so every rule an
appearance writes for a field's checkbox reaches it, as does the shared group, and those weigh
(0,3,1) and (0,3,0). Each appearance's switch rule weighed (0,2,0) and lost every property the
two also set: the switch was a square with the checkbox's tick. Where the checkbox's rules say
`background`, the shorthand also cleared the knob, which is drawn in `background-image`. Measured in
Chromium on the stylesheets of `0.2.0`, the first release with the widget, and of `0.15.0`: a
square 28px in Pop, 20 in Blueprint and Paper and 22 in Dusk, with a tick in each. In Blueprint,
Dusk and Paper no knob was drawn, so the toggle was an ordinary checkbox. In Pop the knob was a dot
filling the box while the toggle was off, and moved almost wholly out of the box when it was
turned on.

*Severity:* in Blueprint, Dusk and Paper, low: the control is a checkbox, looks like one and
behaves as one, so nothing is misread; the author's choice of a switch is simply not shown. In Pop,
D7's: a filled dot in a box reads as chosen, so a toggle that was off looked on and one that was on
looked empty but yellow. Where the toggle is a consent, as the playground's is, a person could
leave believing they had agreed, or not, to the opposite of what is sent. As in D7, the element
carries the right `checked` and the accessibility tree is correct, so the conformance drivers and
the axe runs pass and only sighted use breaks.

*Constraint:* each appearance names the toggle as the checkbox rules name it, a field and an input
with one attribute, so it weighs what they weigh and wins by coming after them. At that weight a
toggle that is on, (0,4,1), outweighs a field's disabled and invalid rules, (0,4,0), and would hide
what they say wherever it sets the same property, so each such rule names an on toggle as well, at
(0,5,1), and paints it as it paints an off one; the knob, which those rules leave alone, still says
on. In Dusk a disabled switch that is on also loses the glow the checkbox's `:checked` rule gives
it, as a chosen box does (D7c), so it does not look live, and in Blueprint and Pop its edge is the
one a chosen checkbox has disabled, the faded ink and the ink, rather than the signal and the yellow
that say on. Dusk's switch keeps the edge it has off in every state. Each of those rules comes
before the theme's invalid rule, which weighs what it does, so a switch that is disabled and invalid
at once keeps what invalid paints. In Paper and Dusk an on switch keeps the edge it has off, drawn
over the page rather than under the fill, because the edge is what their disabled and invalid rules
redraw, and on their fills the change was not seen: Paper's dotted edge in its accent on the accent,
its vermilion edge on the accent at 1.308:1, and Dusk's invalid edge on its signal at 1.576:1. In
Blueprint and Dusk the keyboard on a switch draws an outline in the signal, since their field's
focus, an edge and a faint ring, changed it by less than 3:1, and Dusk's on switch, whose checkbox
glow outweighs the ring, not at all. Blueprint's knob is its ink taken halfway to black, since the
ink stood out from the on fill by 2.715:1. Where a rule that reaches the toggle said `background`
and meant a colour it says `background-color`: the checked checkbox in Blueprint and Dusk, the
checkbox with the keyboard on it in Paper and the disabled control in Blueprint and Dusk, each of
which, once the toggle's own rules won, still cleared its knob. Under forced colours, which take a
gradient out of `background-image` as the colour-adjust specification says for any image but a
`url()`, the knob is an `::after` box in ButtonText, in HighlightText when on, placed by a logical
margin; and on is the system's Highlight, named at the weight of the invalid rule where it gives
a fill, since that colour, which the system replaces with Canvas, would otherwise leave a
HighlightText knob on it. Disabled, the switch is the system's GrayText, as a disabled checkbox or
radio is (D7d): its edge and its knob off, and on its fill, with the knob in Canvas; Highlight on a
disabled switch said it was on and live. Read right to left the knob's place is named again
for `:dir(rtl)`, so the switch is mirrored, as a platform's is.

`scripts/toggle-browser-test.mjs`, in `pnpm test:browser`, puts each appearance in turn on the
playground's toggle in both renderers, and fails if the playground offers an appearance it did not
measure. At rest, disabled, invalid and with the keyboard on it, off and on, in both reading orders,
in an appearance's colours and again under forced colours, it fails unless the toggle is wider than
it is tall with its ends rounded through half its height, its `::before` draws nothing, and its
knob, found from the computed gradient and position or, under forced colours, the `::after` box, is
at least half as wide as the pill is high inside its edges and lies inside it, at the start of the
line when off and at the end when on; and unless only the keyboard state has the keyboard on it. In
an appearance's colours it also fails unless the fill changes at rest and with the keyboard on it,
and unless disabled and invalid are each painted otherwise than at rest, off against off and on
against on, and paint on whatever they paint off, and unless an on toggle casts the shadow an off
one casts in those states; unless a disabled on toggle's edges are those of a chosen checkbox
disabled, read from the same page as the toggle with its part name off, Dusk named with its reason
as keeping its own; and unless a toggle disabled and invalid at once, off and on, keeps every part
invalid paints on it; under forced colours, unless on is the system's Highlight, or its GrayText
disabled, and off is not. In
an appearance's colours, at rest, it fails unless a transition with a duration moves the knob.
Computed values that differ are not a difference anybody sees, so
`scripts/toggle-seen-browser-test.mjs` then draws each toggle alone in its field, left to right, in
every appearance, state and value, in an appearance's colours and under forced colours, and compares
the pictures with numbers and with each other, never with a kept baseline
([0277](../decisions/0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md)).
It fails unless four in five of the pixels inside the knob's circle, its rim left out, stand out
from the fill by 3:1, WCAG 1.4.11's figure for a part that says a state. It fails unless the
keyboard on it changes, by 3:1, at least as many pixels on each side of the pill, the top, the
bottom and either end, as a line a pixel wide along that side has: WCAG 2.4.13's contrast for a
focus indicator, over half the area it asks for. And disabled and invalid must be seen: an off
toggle changes at least as many pixels of its box by 2:1 as its straight edge is long, and an on one
at least half as many as the off one; and the pixel each count turns on, the edge's-th strongest
off and the half's-th on, changes by 1.05 × 2:1 at the least, as D7c's checks ask, so a cell a hair
over 2:1 fails rather than passing on its count. That half was asked of an on switch's count alone
at first; with its pixels taken 15% weaker, Dusk's and Paper's invalid on failed once the pixel was
asked as well, in both renderers, on 2026-12-22. The 2:1 is measured, not taken from a standard: the on toggles
that hid their state changed no pixel by more than 1.42:1 in Paper and 1.58:1 in Dusk, and the
faintest change an appearance draws on purpose that it counts, Paper's invalid line from ink to
vermilion, is 2.404:1. Where an appearance draws a state fainter than that on purpose, the check
names the cell and fails if it is ever drawn plainly: Blueprint's disabled and invalid and Dusk's
disabled in an appearance's colours, and under forced colours every appearance's invalid and the
disabled of every appearance but Paper. It prints the smallest margin each question passed by.
Contrasts from the stylesheets' hex values are given to three places and those read from pixels to
two. Observed failing before the change in every appearance, renderer and state; and failing again
with each part of the change taken back in turn: the forced-colours rules left at their old weight;
the toggle made heavier than the field's rules; the three `background` rules; the on toggle taken
out of the disabled and invalid rules, and out of the forced-colours on rule; the `::after` knob
taken out, or left unmoved when on; the `:dir(rtl)` rules taken out; Paper's knob left out of its
transition, with its colours still eased; Pop's on knob moved past the end of the pill; an
appearance the pattern that finds them missed; Paper's and Dusk's on edge given back to the fill's
colour, and Paper's drawn under the fill; the outline taken out; Blueprint's knob in its ink; the
forced-colours on knob drawn in Highlight; Pop's on fill drawn in its knob's ink; a knob 3px across,
a ring, or one a third hidden in the fill's colour; the keyboard drawn as a bar under the pill, as a
crescent at one end, or as an outline one pixel wide in an appearance's colours; Paper's disabled
edge drawn solid under forced colours; a cell named as faint drawn plainly; a toggle left with the
keyboard on it into the next state; Dusk's disabled switch left with its glow; Blueprint's and Pop's
disabled on switch with the edge that says on; and Dusk's rule taking the glow away after its
invalid rule, where it took the invalid ring off a switch disabled and invalid at once.

*Residual:* the forced-colours knob is generated content on a form control with no native
appearance, as the checkbox's tick is, and like the tick it is checked in Chromium alone. Under
forced colours an invalid toggle is drawn as a valid one in every appearance, since the system
replaces the colours that say invalid; its field's message says it in words, and in Blueprint the
bar on the field's leading edge as well (D7d). A disabled toggle is drawn in GrayText in every
appearance, as a disabled checkbox or radio is (D7d), which the palette Chromium emulates sets
about 1.50:1 from its text colour, so in Pop, Blueprint and Dusk it is seen only as far as a
reader's own palette sets the two apart, and the computed comparison holds it in GrayText. Paper's
dotted edge is a style rather than a colour, so forced colours keep it, and a disabled toggle there
is seen as one whatever the palette. In their own
colours Blueprint draws disabled and invalid, and Dusk disabled, fainter than 2:1, by design, so
the drawn check reads nothing there and the computed comparison alone holds that an on toggle keeps
them. The figures the drawn check holds are met with little to spare in places: the knob of an on
switch stands out from its fill by 3.15:1 in Paper, 3.20:1 in Blueprint and 3.30:1 in Dusk, and
Dusk's outline, drawn over the glow of an on switch, changes 207 of its pixels by 3:1, three fewer
than the line two pixels wide that 2.4.13, a criterion at AAA, asks for; measured on 2026-12-21.
An outline one pixel wide, antialiased round the ends, falls short of the check in an appearance's
colours and meets it under forced colours.
In Pop a toggle that is invalid and has the keyboard on it is drawn with the focus shadow when off
and the invalid shadow when on, since the invalid rule names an on toggle above the focus rule; the
outline is drawn either way, so the focus is seen, and the combination is not checked. Reduced
motion is not checked here: every appearance stops every transition under it with a rule of its
own, and the playground's stylesheet does too, so a toggle rule that lost there cannot be seen on
that page. A checked checkbox outweighed the disabled and invalid rules as the toggle did, and hid
the focus in Dusk; that is D7c. In Blueprint and Dusk the outline is now drawn by one rule for every
checkbox and radio, the switch among them. The check reads one demo schema in Chromium, sets the
disabled and invalid states, the value and the reading order itself, the way an appearance reads
them, and does not look at a toggle under the pointer. A switch both disabled and invalid is held,
in computed values alone, to every part invalid paints on it; nothing asks whether it shows
disabled, and in places it does not. In every release from `0.2.0` through `0.15.0` it was drawn
pixel for pixel as one only invalid in Pop and Blueprint, on or off, and in Dusk when on; Dusk's
when off differed from one only invalid by its darker well alone, 1.15:1, as disabled alone does,
and Paper's by its dotted edge, 9 pixels by 2:1. In `0.16.0`, with this hazard's change, Pop's
and Dusk's show disabled when on, by 262 and 499 pixels by 2:1, and Blueprint's, on or off, and
Pop's when off are still drawn as one only invalid. Measured in Chromium on the playground's switch
against each release's stylesheets and against those of the change that made a checkbox or radio
both show both (D7c), on 2026-12-21. A disabled switch still cannot be changed, and its field says
what is wrong in words.

### D7c. A chosen checkbox or radio hides that it is disabled, invalid or has the keyboard on it, and a rating step shows neither state

*How it arises:* D7's mechanism, reaching the chosen state. Pop, Blueprint and Dusk draw a checkbox
and a radio themselves and say chosen on the box with a rule of their own, `[field]
input:is([type='checkbox'], [type='radio']):checked`, which weighs (0,4,1). A field's disabled,
invalid and focus rules reach every control in it through the shared group and weigh (0,4,0), so
wherever both set a property the chosen state won. Paper draws its tick and dot in `::before`, which
no field rule reaches, and sets nothing on the chosen box itself. Measured in Chromium on the
stylesheets of every release from `0.2.0`, the first to draw the two, through `0.15.0`, on the
markup the renderers draw today: in Blueprint and Dusk a chosen checkbox or radio that was disabled
or invalid was painted exactly as an enabled, valid one, its fill, edges and shadow the same; in Pop
it took the state's shadow and kept the chosen yellow where the state has a fill of its own; and in
Dusk the glow of the chosen state, a box-shadow, took the place of the focus ring, and the outline
is none, so the keyboard on a chosen one changed nothing that is computed. Paper's showed each
state.

*Severity:* a disabled control still cannot be changed, and an invalid field still says what is
wrong in words under it, so nothing is sent that was not chosen; what is lost is seeing that an
answer is locked, or that it is the one at fault. The focus in Dusk is worse: a keyboard user who
moved onto a chosen checkbox or radio saw nothing move, which WCAG 2.4.7, at AA, does not allow, and
a radio set is entered at its chosen radio. As in D7, the element carries the right state and the
accessibility tree is correct, so the conformance drivers and the axe runs pass.

*Constraint:* each appearance paints the state on a chosen control in its own terms, and the tick,
the dot or the knob still says chosen. Pop names a chosen checkbox or radio in its disabled and
invalid rules, as it named the on toggle (D7b), so the box takes the state's fill. Disabled,
Blueprint fills and edges a chosen box with the muted ink taken 40% of the way to the chrome, its
tick still the paper, and draws a chosen circle's dot and edge in it with a ring of the chrome
between; Dusk fills them with the muted ink taken 55% of the way to the inset and edges them with the
muted ink itself, without the glow, the box's tick its own dark and the circle's ring the darker
well. The muted ink
alone would differ from the signal it replaces by 1.03:1 in Blueprint and 1.33:1 in Dusk, computed
from the hex values: a change of hue that a person who does not see hue does not see, and that the
computed comparison passes. The faded and the dim ink differ from the signal by 2.2:1, computed
from the hex values and read again, 2.20:1 and 2.18:1, as the strongest change of a radio's dot's
pixels; and from the chrome and the darker well a disabled control not chosen lies on by 2.39:1 and
2.09:1. Dusk's 2.09:1 is a hair over the 2:1 a pixel is counted at, so its edge says chosen: the
muted ink, 2.65:1 from the edge of a box not chosen, the text at 28% over the well. Its fill cannot
go further from the well, since a chosen box both disabled and invalid differs from a chosen one
only invalid by its fill alone, 2.18:1 from the signal, and the well and the signal are 4.55:1
apart. So a disabled box is seen to be chosen. At first a chosen box lay on the chrome or the well
as one not chosen does, its tick faded, which no release drew, and said chosen by that tick alone, a
stroke two pixels wide that changed 13 pixels by 2:1 in Blueprint and 9 in Dusk where a line along
a side is 17; then in Dusk, filled and edged dim, by pixels 2.09:1; measured on 2026-12-21. Invalid, Blueprint draws its red where the signal was, 1.24:1 against the signal, and rings
a box or circle, chosen or not, in the red a pixel outside its edge, 7.35:1 from the white around
it: the red edge of one not chosen is 1.95:1 from the edge at rest, and the red fill of a chosen one
a change of hue, so each was held as faint on purpose until the ring, the field saying invalid by its
bar and in words beneath it, and the edge's strongest pixel lay within 3% of the 2:1 that would have
counted it whole; contrasts from the colours Chromium computes, on 2026-12-21. Dusk draws a ring in the invalid colour, at 60%, round the signal, since the red edge
that says invalid at rest differs from the signal by 1.58:1. Blueprint's and Dusk's rules leave the
toggle out by name, since its own rules paint it. In Blueprint and Dusk the keyboard on any checkbox
or radio draws an outline in the signal, the property no rule for the chosen state sets: their
field's focus, an edge in the signal and a faint ring, changed no pixel of a box by 3:1, chosen or
not. That outline was the switch's, and is now one rule for all three.

`scripts/checked-browser-test.mjs`, in `pnpm test:browser`, puts each appearance the themes package
ships in turn on a checkbox option, a radio option and a checkbox field on the playground, in both
renderers, and fails unless both draw all three. The checkbox field is the playground's toggle with
its part name taken off, which is the markup both renderers draw for `type: "checkbox"`. At rest,
disabled, invalid and with the keyboard on it, chosen and not, it fails unless each state is painted
otherwise than at rest, in the computed fill, edges, shadow or outline, off against off and on
against on; and unless whatever part of the control disabled or invalid changes when it is not
chosen, it changes when it is, though not necessarily to the same colour. It then draws each control
alone, left to right, and compares each picture with the same control at rest in the same value,
never with a kept baseline
([0277](../decisions/0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md))
by the thresholds `scripts/seen-in-pixels.mjs` holds for every check that reads a control's pixels,
the switch's among them: it fails unless the keyboard on it changes, by 3:1, at least as many pixels
on each side of the control as a line a pixel wide along that side has, chosen or not, D7b's reading
of WCAG 2.4.13; unless disabled and invalid change, by 2:1, at least as many pixels as a line along
one side has, off and on, which a state drawn on one edge reaches; and unless on changes at least
half as many as off. The pixel such a count turns on, the line's-th strongest of those that change
by 2:1, must change by 1.05 × 2:1 at the least, so a cell a hair over the threshold fails rather
than passing on rounding; the same function holds the rating step's, the forced-colours and the
switch's cells to it, a switch that is on at the half of what it changes off that it must reach,
and the least any passes by is printed, 1.07 × on Pop's rating step disabled
and not chosen, on 2026-12-21. A cell an appearance draws fainter than that on purpose is named in the check
with its reason, printed on every run as not read in pixels with the strongest change it drew, and
fails once it is drawn plainly: Blueprint's disabled on a box not chosen, its chrome fill, 1.12:1,
and Dusk's, its darker well, 1.14:1, and 1.01:1 inside a list, whose fieldset fills a box nearly as
darkly; and Paper's disabled, chosen or not, which dots the lower edge of its hairline and changes a few pixels of a box
or circle by 2:1, fewer than a line along a side. Each contrast is computed from the colours
Chromium computes, on 2026-12-21, and how far each such cell lies below its line is printed with
the other margins, and its strongest change as a share of the 2:1 a pixel is counted at, so a faint
cell a little more contrast would count whole is seen before it fails.
Where a picture's premises were lost while it was taken, the value, the state, the keyboard, its
place or what the window draws at its middle, it is taken again, a few times at most: the renderer
puts a controlled input's `checked` back whenever the form draws itself again, which an answer from
a source or a check makes it do at a moment the page does not choose, and without that the check
failed now and then for the page's reason, not a theme's. Observed failing before the change in Pop,
Blueprint and Dusk, in both renderers and on every control, and in none of Paper's; and again with
each part of the change taken back in turn: Pop's disabled or invalid rule naming the toggle alone;
Blueprint's disabled or invalid rule for a chosen control taken out, or its outline left to the
switch; Dusk's disabled or invalid rules taken out, its invalid ring at the 14% of its unchosen one,
or its outline left to the switch; and Blueprint's and Dusk's chosen disabled box drawn in the muted
ink, which the computed comparison passes. The drawn half's own rules were each watched failing:
Pop's disabled drawn as a fill one shade from white with the shadow at rest kept, which the computed
comparison passes and which, before the line along a side was asked for, went unread; and a cell
drawn plainly named as faint, which Blueprint's ring did to the two cells that named its invalid,
failing until they were taken off the list.

*The rating step:* a rating step is a label holding a radio nobody sees, laid over it at no
opacity, and the number. A field's disabled and invalid rules reach every input in it, the step's
radio among them, which is never seen, and no appearance had a rule of its own for either on the
step. Measured in Chromium on the stylesheets of every release from `0.4.0`, the first to draw a
rating, through `0.15.0`, on the markup the renderers draw today: a disabled or invalid step was
painted exactly as an enabled, valid one, its fill, edges, shadow and number the same, chosen or
not, in every appearance and both renderers; found while fixing D7d, and recorded then as its
residual. The severity is this hazard's: a disabled rating still cannot be changed, and an invalid
one says what is wrong in words beneath it. Each appearance now draws both on the step, found by
its radio's `:has(input:disabled)` and by the field's `data-state`, each rule weighing more than the
chosen step's: Pop flat on its disabled fill with its edge and number in the muted ink, and invalid
in the wash with a pink shadow; Blueprint on its chrome, and invalid with its red edge over the
wash; Dusk in its darker well, and invalid with a ring in the red, two pixels deep where a box's is
four, so that the keyboard's outline, two pixels out, lies clear of it; and Paper with its foot
dotted and its number faded, and invalid in vermilion. Where a state takes the colour that said
chosen, the chosen step says it otherwise, since a state that hid which step is chosen would hide
the answer: Pop's with a ring of ink inside its edge when disabled, and its yellow lifted in pink
when invalid; Blueprint's with its edge two pixels deep, faded when disabled and red when invalid;
Dusk's as a grey slab when disabled, its number in the text colour; and Paper's with its foot and
number in ink when disabled and its foot drawn twice as deep when invalid, since the vermilion is 1.31:1 from
its accent, too near to be seen replacing it.

A step both disabled and invalid shows both: invalid takes the edge, Pop's
shadow or Paper's foot, and disabled the fill or the number. In the first version of this change
it did not: in Blueprint and Dusk the rule for a chosen step disabled outweighed invalid's and drew
the edge, and a step not chosen in Blueprint, and a chosen one in Pop, both disabled and invalid,
were painted exactly as invalid alone, the rule for invalid outweighing disabled's. The rules for
both now weigh more than either. Not under forced colours, `@media (forced-colors: none)`: in Pop,
Blueprint and Dusk a fill there would outweigh the Highlight that says chosen (D7d); and Paper,
which paints no fill, says both in colours the system replaces, the chosen number's ink in place of
the HighlightText it is drawn in there. Measured with Paper's rules ungated, on 2026-12-21: invalid
changed nothing under forced colours, 1.00:1, and its dotted foot, the one thing a style keeps,
changed a chosen step not at all, its gaps showing the Highlight, 1.39:1 from the text colour, and a
step not chosen by 28 pixels, fewer than the 32 of a line along a side; so it stays gated.

`scripts/rating-browser-test.mjs`, in `pnpm test:browser`, puts each appearance on the fourth step
of the playground's rating, in both renderers. Disabled, invalid and the two together, chosen and
not, it fails unless the step is painted otherwise than at rest, in its computed fill, edges,
shadow, outline or number's colour; unless the two together are painted otherwise than invalid
alone and than disabled alone; unless, where invalid changes an edge from rest, the two together
draw that edge in invalid's colour, and keep each part either alone paints where the other leaves it
as at rest; and unless, under the pointer, moved away and back for each
reading and read where the easing it starts settles, an invalid step is painted otherwise than a
valid one. It then draws each step alone, the
steps beside it hidden, and compares pictures of the same run (0277) by the thresholds of
`scripts/seen-in-pixels.mjs`, which holds the decisions it shares with the checkbox and radio's
check and the forced-colours check, so that they cannot come to read a state differently: it fails unless each state changes,
by 2:1, at least as many pixels as a line a pixel wide along one side of the step has, off and on,
and on at least half as many as off; unless the two together are told by the same measure from
invalid alone, where what changes says disabled, and from disabled alone, where it says invalid;
unless in each state the step chosen differs from it not chosen by the same measure; and unless the
keyboard on it, valid and invalid, changes each side by 3:1 over a line along it. Named as drawn
fainter on purpose, printed on every run with the strongest change each drew, and failing once
drawn plainly: disabled on a step not chosen in Blueprint, its chrome, 1.12:1 from the paper and
1.03:1 from the wash, and in Dusk, its darker well, 1.14:1, invalid as well or not; and in Paper,
its foot dotted in a hair 1.37:1 from the paper and its number faded, 2.81:1, invalid as well or
not, computed from the colours Chromium computes, on 2026-12-21. Every margin is printed, how far a
faint cell lies below its line among them, and each mark is drawn to stand clear of its threshold:
in the first version of this change Dusk's chosen step said disabled by its number alone, its muted
edge 1.3:1 from the signal it replaced and its dim fill 1.25:1 from the chosen one, and Chromium on
Linux counted 35 pixels of it where the line was 36, though on Windows it passed. Observed failing on
`main` in every appearance and both renderers; on the first version of this change for a step both
disabled and invalid in Blueprint and Pop, painted as invalid alone; and again with each
appearance's rules taken out in turn, and with each mark taken back that keeps a state or the chosen
step seen: Blueprint's, Dusk's and Pop's rules for both, and Paper's whole foot on a step not chosen
both; Pop's muted edge; Paper's numbers; Blueprint's second pixel of edge; and Paper's deeper foot.
The reading under the pointer was taken, until 2026-12-21, while the easing the pointer starts was
on its way, and Dusk's, over 120 ms, had barely begun: with every step painted alike under the
pointer, invalid or not, the check failed in Pop, Blueprint and Paper and passed in Dusk, whose step
was read as it was before the pointer came; read where the easing settles, it fails in all four.
Dusk's ring drawn three pixels deep passed, with the keyboard's outline lying over it, by 1.01 of a
line, measured on 2026-12-21.

*Pop's chip:* in Pop a set of choices is a row of chips, the chosen one yellow, and the box inside a
chip was to be drawn smaller, without its own shadow, and filled with paper when chosen, as one not
chosen is. Both rules named the option and an input, (0,2,1) and (0,3,1), and lost to the field's
rule for every box, (0,3,1), and to the chosen box's, (0,4,1): from `0.2.0`, the first to draw Pop,
through `0.15.0`, a chosen option's box was filled in its chip's own yellow, its tick or dot still
drawn, and outlined by its ink edge, 13.08:1 from the yellow; paper is 1.44:1 from the yellow, so
what this restores is the fill the box was meant to have, not whether it is seen. The chosen rule
now names the field, (0,4,1), as much as the rule it lost to and after it; the rules for a chosen box
disabled and invalid weigh more and still draw it. `scripts/checked-browser-test.mjs` fails an
appearance whose options are chips with a fill of their own where a chosen box's computed fill is
the chip's, for a checkbox, a radio and a matrix option, and fails a run in which no appearance
draws such a chip or the playground draws no matrix to ask; observed failing on `main` for Pop's
checkbox, radio and matrix options in both renderers, and again with the field taken out of the
rule. The rule for the box at rest is left losing: in a chip, a box says disabled by losing its own
shadow, and with that rule weighed to win, a disabled box changed its fill alone, 1.17:1, which the
same check failed as not seen in both renderers.

*Paper's box:* from `0.2.0`, the first to draw a checkbox or radio, through `0.15.0`, Paper's invalid
drew the lower edge of a box's or circle's hairline alone in vermilion, 2.40:1 from the ink, on a
hairline the browser blends with the paper, measured in Chromium on each release's stylesheet on the
markup the renderers draw today; so it changed a box by 16 pixels where the line along a side is 18,
and a circle by fewer, measured on 2026-12-21, and the check named both as drawn fainter on purpose,
a box on the edge of that answer. Its whole hairline is drawn in vermilion now,
with a pixel more round it, outside forced colours, where a box disabled as well keeps its GrayText;
read as seen in every cell, and observed failing with that rule taken out.

*Both at once, on a checkbox or radio:* a checkbox or radio both disabled and invalid was painted
pixel for pixel as one only invalid in Pop, chosen or not, and in Blueprint where it was not chosen:
the field's rules for disabled and for invalid weigh the same, and invalid's comes later. Measured in
Chromium on the stylesheets of every release from `0.2.0`, the first to draw a checkbox or radio,
through `0.15.0`, on 2026-12-21. Blueprint's chosen circle both, as the constraint above first drew
it, its dot in the red, differed from one only invalid by its inner ring alone, 1.13:1. The severity
is this hazard's: a disabled box still cannot be changed, and the field says what is wrong in words.
Each appearance now draws both as a rating step does: invalid takes the edge, the ring or the
shadow, and disabled the fill. Pop lays a box both flat on its disabled fill and draws the pink as
its edge, 6.43:1 from the ink edge either state alone keeps, since a flat box casts no shadow to draw
invalid in and the wash is 1.02:1 from the disabled fill; only in Pop's own colours, since under
forced colours that edge would outweigh the GrayText that says disabled there, where a box both is
drawn in GrayText as one only disabled is, in every appearance, which
`scripts/forced-chosen-browser-test.mjs` holds (D7d). Blueprint keeps the red edge and
ring and fills the box with the chrome, or with the faded ink where it is chosen, 2.73:1 from the
red. Dusk and Paper drew both already: Dusk its red edge and ring on the darker well, Paper its
vermilion hairline with the foot dotted. Contrasts from the colours Chromium computes, on
2026-12-21.

`scripts/checked-browser-test.mjs` reads a control both against one at rest, against one only
invalid, which it must differ from as disabled, and against one only disabled, which it must differ
from as invalid, in computed values and then drawn, chosen and not, at the thresholds above; it
fails unless the two together draw an edge invalid changes in invalid's colour, and keep each part
either alone paints where the other leaves it as at rest, the two questions
`scripts/disabled-and-invalid.mjs` asks of a rating step as well; and it fails unless, disabled,
invalid or both, a control chosen changes from it not chosen by 2:1 over as many pixels as a line
along a side has, by the function `scripts/seen-in-pixels.mjs` holds for it, the rating step's and
the forced-colours checks. Named as drawn fainter on purpose, as disabled alone is there, and
failing once drawn plainly: both against invalid alone on a box not chosen in Blueprint, its chrome
1.03:1 from the wash, and in Dusk, its well 1.01:1 inside a list; and in Paper, chosen or not, its
foot dotted. A question with nothing in it to ask, as Pop's for the edge invalid draws, where it
draws none, is printed as not asked rather than passed. That last question found a disabled chosen
checkbox in Blueprint and Dusk, as the constraint above first drew it, told from one not chosen by
its faded tick alone, 13 and 9 pixels where a line along a side is 17, which is why it is filled
now; and the pixel a count turns on found Dusk's, filled and edged dim, box and circle, told from
one not chosen by pixels 2.09:1, which is why it is edged in the muted ink. Observed failing on
`main`, 38 checks in both renderers: in Pop, chosen and not; in Blueprint, its box not chosen
painted as one only invalid and its chosen circle told from one only invalid by no pixel at 2:1;
and on the disabled chosen checkbox of Blueprint and Dusk and Dusk's circle. And again with each
rule taken out in turn: Pop's for both; Blueprint's chrome for a box both; Blueprint's faded ink for
a chosen one both, which the comparisons with each state alone passed, the chrome then filling the
box and the dot alike, and the chosen comparison failed; in Blueprint and Dusk a disabled chosen box
put back on the chrome or the well with its tick faded; and Dusk's muted edge, 6 checks. Pop's media
query taken out failed the forced-colours check, 8 checks, its pink edge in place of the GrayText.

*Residual:* this check runs in an appearance's colours; under forced colours a chosen radio was
drawn as one not chosen, which is D7d. Paper's disabled is drawn on a hairline, faintly on a box or circle whether
chosen or not, and on a rating step not chosen; that is its design, and recorded in risks and debt.
Disabled on a rating step not chosen is faint in Blueprint and Dusk as on their boxes, and a step
or a box both disabled and invalid shows disabled there as faintly; chosen, each shows it plainly. Under the pointer
a chosen control that is invalid keeps its invalid edge in Blueprint, its ring in Dusk and its
shadow in Pop, and the pointer is shown by the halo outline and by the lift; read once in Chromium
for a radio in each appearance, and not checked. The check reads one demo schema in Chromium, left
to right, and sets the states and the value itself, the way an appearance reads them. A rating step
draws neither state under forced colours, as D7d's residual says. Pop's box in a chip keeps the
field's size and its own shadow, as above, and nothing checks that size. Some cells are seen by pixels
under 10% over the 2:1 a pixel is counted at, and pass the 5% the check asks: Pop's rating step
disabled and not chosen, 2.13:1; Dusk's disabled chosen box and circle against one at rest, and
both against one only invalid, chosen, by their fill, 2.18:1; and Blueprint's disabled chosen box
and circle against one at rest, 2.20:1; read on 2026-12-21. A switch both disabled and invalid, which is
still drawn as one only invalid in Blueprint, on or off, and in Pop when off, is D7b's residual.

### D7d. Under forced colours a chosen radio or rating step is drawn as one not chosen, a disabled checkbox or radio as an enabled one, and a typeahead's active row cannot be read

*How it arises:* forced colours draw a page in a palette its reader chose. The browser replaces
every colour an author gives a fill, an edge, an outline or a text with one of the system's, unless
the author named a system colour, and takes away every shadow and every background image (CSS Color
Adjustment 1). What an appearance draws with a fill or a shadow is gone; what it draws with an
edge, an outline, text or a system colour stays. Every appearance drew a radio's dot with a fill:
Pop and Paper in `::before`, Blueprint and Dusk as the radio's own fill inside an inset shadow of
the ground. A rating step said chosen with a fill and a coloured edge, and Blueprint's with a
bolder number too. A disabled checkbox or radio said so with a fill and a muted text colour, and
Paper's with its hairline's foot dotted. Each appearance handed a typeahead's active row to the
system's own pair, Highlight behind HighlightText; but the browser draws a plate of Canvas behind
every text it adjusts, so the row's text was white on white. Measured in Chromium under emulated
forced colours on each release's stylesheets, on the markup the renderers draw today, the same
control each time: a chosen radio changed no pixel by 2:1 against one not chosen in every
appearance, from `0.2.0`, the first to draw one, through `0.15.0`, and the radio of a matrix
likewise from `0.4.0`, the first to draw one; a chosen rating step changed none in Pop, Dusk and
Paper, and in Blueprint only the strokes of its number, from `0.4.0`, the first to draw one,
through `0.15.0`; disabled changed no pixel of a checkbox or a radio by 2:1 in Pop, Blueprint and
Dusk, and 8 to 11 in Paper, fewer than a line along a side, from `0.2.0` through `0.15.0`; and no
pixel of the box of a typeahead's active row's text stood out by 3:1 from its ground in any
appearance, from `0.2.0`, the first to draw one, through `0.15.0`. The markup is today's: until `0.9.0` a radio group set `disabled` on no radio (B6a,
record 0210), so the radios of a disabled group were drawn enabled because they were. A checkbox's
tick is an edge, and the switch says on in the system's Highlight (D7b), so both were seen.

*Severity:* the element is checked and the accessibility tree says so, so a screen reader, the
conformance drivers and the axe runs pass. A person who reads the screen in forced colours could
not see which radio of a set, which cell of a matrix's row or which step of a rating was chosen,
and was in D7's position: they choose again, or leave believing they answered otherwise. Arrowing
through a typeahead's list, they saw a block of colour where the row they were about to choose was,
and could not read which it was. A disabled control still cannot be changed; what was lost is
seeing that it is locked.

*Constraint:* under `@media (forced-colors: active)` each appearance draws the dot as an edge in
the control's text colour, a circle in `::before` whose edge is half its width, which the system
keeps as it keeps the tick; fills a chosen rating step with the system's Highlight and writes its
number in HighlightText, the pair the system gives a chosen item, as each draws a typeahead's
active row; takes the number, and the active row, out of the adjustment with
`forced-color-adjust: none`, so no plate is drawn behind the text, naming off what else the row
paints in the appearance's colours, since nothing replaces it then; and paints a disabled checkbox
or radio, its edge and its mark, in GrayText, the system's colour for disabled, and by D7b's rules
a disabled switch too. Paper's whole edge is dotted there as well, its own sign for disabled, which
a style carries without the palette's GrayText. In Blueprint and Dusk the rule names a chosen
control too, at the weight of the rule that paints a chosen checkbox disabled, (0,6,1), and comes
after it.
`scripts/forced-chosen-browser-test.mjs`, in `pnpm test:browser`, emulates forced colours with
Playwright, puts each appearance in turn on a radio option, a checkbox option, a checkbox field, a
matrix option, a rating step and the toggle on the playground, in both renderers, and fails unless
both draw all six. Computed, it fails unless chosen paints a part, the control's fill, edges and
outline, its `::before` and `::after` where they are drawn, or a rating step's number, in a colour
other than the ground's, Canvas or Field as the browser resolves them, otherwise than not chosen
does. A colour or an edge, and not a weight: Blueprint's bolder number changed about a line's worth
of pixels, at the edge of what the drawn half counts. And not what a rating step's input paints,
which lies unseen over its label: the dot is drawn there too, and a first draft of the check read
it as chosen and passed every appearance's step with the fill taken back. For a checkbox, a radio
and the switch it fails unless disabled paints every part it paints in GrayText, chosen and not, and
an edge among them, and invalid as well the same, since a rule an appearance writes for the two
together in its own colours would outweigh the GrayText if it reached forced colours: Pop's pink
edge for a box both did, with the media query that keeps it to Pop's colours taken out, failing its
checkbox, options and matrix in both renderers, 8 checks, on 2026-12-21. It fails unless a chosen rating step's fill is the system's Highlight and its
number's colour HighlightText, as Chromium resolves them, which `scripts/typeahead-browser-test.mjs`
asks of the active row too: another pair drawn legibly passes everything else here. And it fails
unless the field of a radio option paints an edge invalid that it does not valid in Blueprint, and
in no other appearance. Then it draws each
control alone and compares the pictures with numbers and with each other, never with a kept
baseline
([0277](../decisions/0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md)),
at the thresholds `scripts/seen-in-pixels.mjs` holds: it fails unless chosen changes, by 2:1, at
least as many pixels as a line a pixel wide along one side has, against the same control not
chosen; unless the keyboard on a chosen one changes each side by 3:1 over such a line; and unless
disabled changes a chosen one by 2:1 over a line along a side, and at least half as many pixels as
one not chosen. A chosen rating step's number was white on white once its step was Highlight, its
computed colour not the ground's and its step changing thousands of pixels; so the check fails
unless the number has, chosen, at least half the ink it has not chosen and at least as many pixels
of it as its box is tall, counting the pixels of the number's own box that stand out by 3:1 from
the box's commonest colour, in the same run; a ratio alone would pass a few pixels anywhere in the
box. A number the check no longer finds has no reading, and fails rather than leaving the step to
pass on its fill. `scripts/typeahead-browser-test.mjs` asks the same of a typeahead's second row,
arrowed to against the same row before it is, so that both readings are of one label, in every
appearance and both renderers. Comparing the text shown with the text hidden does not ask this:
hiding it takes the plate away too, and the white block counted as a change, several times what was
asked of Pop's chosen step, measured on 2026-12-21. Observed failing on `main` before the change: a radio and a matrix option neither
painted nor seen chosen in every appearance and both renderers, a rating step not painted chosen in
all four and not seen chosen in Pop, Dusk and Paper, no disabled checkbox or radio painted in
GrayText, and Paper's disabled not seen. And again with each part taken back in turn: the dot,
failing the radio and the matrix in every appearance; the rating step's Highlight, failing all
four, and Blueprint's alone, failing Blueprint's; GrayText, failing every appearance; Blueprint's
and Dusk's rule for a chosen disabled control, failing their checkboxes; and Paper's dotted edge,
failing its disabled checkboxes and, in React, its radio, which in Angular reached the line by one
pixel. The number's ink failed every appearance in both renderers while the number was HighlightText
within the adjustment, with no pixel of it standing out, and again with `forced-color-adjust` taken
back; so did the active row with it taken back; each did again with the ratio taken out of the
check, on the floor alone; each failed with the text not found, the number's selector renamed or
the row's text box empty, where before the number's check went unasked and passed; a disabled switch failed every appearance's GrayText before its rules, its edge and knob in
black and on in Highlight; and Blueprint taken off the list of appearances whose field says invalid
with an edge failed Blueprint's field. Pop's chosen step, and its active row, given ButtonText behind
ButtonFace, drawn legibly and seen chosen, failed on the pair alone; with only the text given
CanvasText, on the text's colour too.

*Residual:* invalid has no system colour, so under forced colours it is said by the field's message
in words, and in Blueprint by the bar on the field's leading edge as well, which forced colours
keep; the bar lies outside a control's picture, so the computed half holds it, and the check names
each appearance's invalid on a control as drawn fainter than it asks, and fails once one is drawn
plainly. The ink a text is asked for says it is drawn in something other than its ground, not that
it meets a contrast a reader needs: the palette chooses both colours. GrayText is the palette's to choose: the one Chromium
emulates sets it a dark red, about 1.5:1 from its black text, computed from the colours Chromium
reports, so a disabled checkbox or radio in Pop, Blueprint and Dusk changes no pixel by 2:1 there
and is told from an enabled one by hue; the check holds it by its computed colour and names those
cells too. A rating step draws neither disabled nor invalid on itself under forced colours: its
rules for both (D7c) apply only in an appearance's own colours, since in Pop, Blueprint and Dusk a
fill there would outweigh the Highlight that says chosen, and Paper's, ungated, said invalid not at
all there and disabled by its dotted foot on no chosen step and on the others by fewer pixels than a
line along a side, as D7c records; named in the check, and recorded in risks and debt. A disabled switch is GrayText as well, fainter than 2:1 in
Pop, Blueprint and Dusk by the same palette (D7b). Read in Chromium's emulation of one palette, a light one, and in no other browser.

### D8. A field renders on a different step from the one it was authored on

*How it arises:* a page is a wizard step and pages are transparent for data, so a form
renders the same submission whether or not it is paged. The consequence is that a
top-level field which is not inside a page has no step of its own, and the engine gives
it the first. Measured against the built engine with `bare1`, `page one`, `bare2`,
`page two`: `pageOf` reports 0, 0, 0, 1 — `bare2` sits between the two pages in the
document and renders on the first. `validateSchema` permits the shape, so nothing refuses
it and nothing reports it.

*Severity:* the answer is collected and stored correctly, so no data is lost or altered.
What is wrong is that the form asks the question somewhere other than where its author
put it — a consent or a declaration authored on the final step appearing on the first,
before the context that was meant to precede it. It is a failure of the authoring tool
rather than of the engine, which is why it had no entry here until a builder could make
a wizard at all.

*Constraint:* the builder cannot produce the shape, in either direction. `addPage` takes
the top-level fields into the first page, so a form is either unpaged or fully paged, and
`validTargets` stops offering the bare top level once a form has pages — a field may go
inside a page and not beside one
([0081](../decisions/0081-a-page-absorbs-the-form-it-joins.md)). Taking a page away holds
the same invariant from the other side: `unwrapField` merges a page's questions into the
neighbouring page and only un-pages the form when the last page goes, so an unwrap in the
middle of a wizard cannot leave a question beside a page
([0089](../decisions/0089-a-page-is-unwrapped-into-its-neighbour.md)). Asserted in
`packages/builder-core/src/session.test.ts` and in `builder.test.tsx`, and the change
required correcting a test that asserted the opposite. The unwrap's own case — *'never
leaves a question beside a page instead of inside one'* — derives the invariant from the
document after each edit rather than naming the expected shape, because the shape differs
per case and the invariant does not; it was observed failing against the implementation
that spliced the questions onto the top level, which is the one that reads correct.

*Residual, and it is the substantial one:* **the format still permits it.** A document
written by hand, by an agent through `@formancy/mcp`, or by an older version of the
builder can place a field beside a page, and it validates. Refusing it is a spec change,
and versions `"1"` to `"7"` are frozen — so it would belong to **version `"8"`**, which is
not open ([0269](../decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)), where it
would be a migration with a report rather than a silent breakage. Version 7 was opened for the
`suggest` rule kind ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)) and
version 6 for a time's and an instant's `precision`
([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)), neither for this, and each froze
without it. Opening one for it would not make it decided either: a version that only ever adds cannot refuse something an older one
allowed without breaking a document that validates today, so the honest form of this is a
warning on publish rather than a refusal
([0097](../decisions/0097-a-publish-may-warn.md)). Until then the constraint covers the
builder and not the format.

### D9. A form asks its questions in a language the reader did not choose

*How it arises:* text may be a reference into the message catalogue
(`label: { "$t": "section.1" }`), and `resolveText` resolves it in a locale the caller
supplies, falling back to the document's `defaultLocale` for anything a catalogue does
not carry. The fallback is correct. What was wrong is that both renderers handed
`resolveText` the document's default locale instead of the engine's at every call site
belonging to the **arrangement** rather than to a field: a section's heading, a group's
label, a tab strip's name, a code block's label. Field labels come through the engine
and were right. Observed in the templates gallery with the HR onboarding form chosen in
German: German fields under the English headings *Employee* and *Work setup*, with the
German strings present in the document and simply not read. Three call sites in
`@formancy/angular`, one in `@formancy/react`.

*Severity:* a heading is what scopes the questions under it, so a heading in another
language changes what those questions are understood to ask — *Employee* above fields
that a German reader will complete for themselves reads differently from
*Mitarbeitende Person*. It is worse than an untranslated form, because a form entirely
in one language announces itself: a reader who cannot read it stops. A form that is
translated everywhere except its headings looks finished, so the reader proceeds and
supplies the wrong thing. And it is invisible from inside: the document is correct, the
catalogue is complete, and a reviewer reading the JSON sees nothing wrong.

*Constraint:* every renderer resolves layout text in `engine.locale()`, which is fixed
for an engine's lifetime. `packages/renderer-suite/src/behaviours/layout.ts`, run against
each renderer, mounts a document whose headings are
references, in a locale that is not the default, and requires the translated heading by
role and accessible name **and the absence of the source-language one** — both were
observed failing before the change, in both renderers. A second case requires
the fallback to still produce the source language, not a message id, where a catalogue
has a gap.

Underneath that, the suite could not have found it: `MountOptions.locale` existed and
**neither conformance driver passed it on**, so no fixture could run in another
language and the one i18n fixture mounted in the default locale, where a form in which
nothing is translated looks exactly like one in which everything is. Both drivers now
honour it and resolve accessible names in the locale they mounted with, a `locale` field
on a fixture reaches them, and `translated-mounted-locale.json` runs a conditional form
in German under every driver. `validateFixture` refuses a `locale` the document has no
catalogue for, because the fallback would make such a case pass against the source
language ([0107](../decisions/0107-layout-text-is-read-in-the-engines-locale.md)).

*Residual:* the conformance fixture holds **field** labels, options and messages, because
every lookup in that suite is by accessible name. It does not reach a section heading:
the driver interface exposes layout text only through `ariaSnapshot()`, and there is no
fixture step that asserts against it. The headings are therefore held by the case
named above, which this repository's renderers run
([0303](../decisions/0303-what-a-form-does-with-somebody-at-it-is-held-by-one-set-of-cases.md)) and which
is not published, so a renderer elsewhere would not inherit it. A fixture step for the accessibility tree was rejected rather than
forgotten: a snapshot is a file somebody updates when it goes red, which is why pixel
baselines were refused for the same reason
([0102](../decisions/0102-what-jsdom-cannot-see-is-checked-in-a-browser.md)).

*How it also arose — the renderers' own words:* everything a renderer says that the author
did not write — Next, Back, Submit, a repeater's Add and Remove and where a row is, a
ranking's buttons, a file's Cancel uploading and Try again, the required hint, the error
summary's heading, and every live region's announcement while a file is sent, a list is
searched or a code is scanned — was an English literal in each of React, Angular and Material.
A form whose reader chose German asked its questions in German around English controls, and
announced its progress in English to somebody using a screen reader in German. The first
version of the fix brought it back the other way round: it read the words in the engine's
locale as asked, so a reader who chose French on a form written in English and German got English
questions over French buttons.

*Constraint:* the renderers' words are one catalogue, `@formancy/core/words`, read in the
locale the document is read in — the engine's, the one the reader chose, where the document has
a catalogue for it, and the document's default where it has not; never the browser's — with
German and French shipped complete and a host's language or change, English included, taking
precedence a message at a time over English
([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)). `resolvedLocale` in
`@formancy/spec` decides that locale once and `resolveText` reads through it, so the questions
and the words cannot be chosen by two rules;
`packages/renderer-suite/src/behaviours/words.ts`, run against each renderer, mounts a document with
English and German for a French and a Swiss reader and requires English around English
questions. A count and a list follow the language of the message they are put into, not the
reader's. `apps/docs/src/renderer-words.test.ts` reads every renderer source and template and
fails on a literal word on screen; it failed with 154 the first time.
`words.ts` and `words-announced.ts` ask for every word in the catalogue on a German form, by its German
wherever German says it differently — all but *Link*, the same in both and pressed by its place — and
the same guard fails when a word is asked for in neither. The conformance
fixture `renderer-words-mounted-locale.json` drives a German form through German Next, Back,
Submit and row buttons under the React, Angular and Material drivers, failing in each with the
words reverted.

*Residual:* three things on a German form are not the renderer's to translate. A field's error
is the engine's code — `required` — shown as a code; the error summary's sentence around it is
translated and the code is not. A repeater's `addLabel` and `removeLabel` are plain strings in
every spec version, so a form that sets them says them in the author's one language. And what a
host's uploader or scanner says went wrong is set into the renderer's sentence in whatever
language the host wrote it. The resume notice speaks the form's language only under the form's
provider, and English drawn outside it; a host drawing it apart from a German form shows an
English notice above German questions. A reader of a region the document lacks — `de-CH`
against a `de` catalogue — reads the document's default, questions and words alike, because a
document's text does not fall back from a region to its language. A host's own words around
the form are the host's: a `submitLabel` is one string, and this repository's admin and
template gallery dropped theirs, or gave it per language, because each had put an English word
under a German form.

*And a form that says no language.* The admin's empty form had none through `0.18.0`: one question in English and a German author's questions
after it, with the words round them, an error among them, in English. From `0.19.0` a new form asks for its language first and has it, an empty one too. Verified by
`apps/admin/src/new-form.test.tsx`
([0317](../decisions/0317-a-new-form-asks-for-its-language-first-and-what-is-to-do-stands-apart-from-what-is-good-to-know.md)).

*How it also arose — an author's correction in one language:* the builders' property panels showed
an empty box for a text held as a reference, and wrote what was typed there over the reference. One
word typed into *Label* became the label in every language of the form, and the reader of each other
one was asked that question in the language the author typed. The edit was accepted, nothing named
the languages it had cost, and the box had looked like one nobody had filled in. The form published
that way is valid.

*Constraint:* a panel is handed what a reference says in the form's default locale, and words that
come back change that message and leave the reference, for a field's label, description and
placeholder, a choice, a matrix's row, a picture's description, a column's heading and an
arrangement node's. It is decided once, in `packages/builder-core/src/words-in-place.ts`, whose test
requires for each of them that the reference and the German words are unchanged. An item of a list
carries what it was made of, so that adding, removing or moving another, or two with one stored
value, gives none of them another's words; words and structure are one edit, so one the validator
refuses changes no words; and a text referred to from two places is given a message of its own where
it is edited, because a panel shows one place. The first version of the change failed each of those
three, by handing a choice its neighbour's translations, by keeping the words of a refused edit, and
by rewording the original of a duplicated field, and each has its case. Both builders' panel tests
type over a label, a choice, a picture's description, a column's heading and a section's, require the
same, and failed on the old panels
([0288](../decisions/0288-a-translated-text-is-reworded-in-place.md)).

*Residual:* the other languages then say what the text said before. The panel says that they keep
their words, and a translation exported before the change is named on its return as made from words
that have since changed; the Translations tab does not mark one as out of date, and nothing at
publish does. That a box is not left when its window loses the focus is held by a simulated event,
not in a browser. A form that was edited in the panel before this change, and published, asks the
question in one language until its author puts the reference back by hand in the schema.

### D10. A form is changed by a model and nobody reads what it changed

*How it arises:* a person describes a change in words and a model answers with a whole
new document. Everything checkable is checked — parsed, validated against the spec's own
JSON Schema, compiled by the engine, every expression type-checked, and the model told
what was wrong and asked again ([0056](../decisions/0056-agents-get-the-checks.md)).
**Valid is not the same as wanted.** A document passes all of it with the condition
inverted that somebody asked to loosen, a field renamed whose answers are already in a
database, an option withdrawn that submissions already carry, or a bound the model
rounded while doing something else.

*Severity:* a form that is wrong in a way its author believes is right, which is worse
than one that is visibly broken. The edits above are all **lossy** rather than
breaking, so nothing downstream refuses them: drafts rebind, publishing succeeds, and
the first signal is a submission that went somewhere unexpected or an answer that no
longer has a field. The author's own instruction is what they will check it against,
and the instruction was satisfied.

*Constraint:* the answer is **shown rather than applied**. Both builder panes hold it
as a proposal and list what it would do — the list `diffSchemas` gives, marked where it
costs the answers already collected — and apply nothing until somebody presses the
button ([0109](../decisions/0109-an-ai-edit-is-reviewed-before-it-lands.md)). The list
is complete rather than a summary, which it was not until
[0108](../decisions/0108-the-diff-reports-everything-that-changed.md): before that, an
option withdrawn and three rules rewritten produced an empty change list, and a review
screen built on it would have shown nothing while being read as proof. For an agent the
same shape is `propose_form_edit`, which answers with the change list and publishes
nothing.

A run can be stopped ([0157](../decisions/0157-a-models-turn-can-be-stopped.md)), and that
makes a variant of this failure possible. Somebody stops a run and asks for something else.
If the first model's answer arrived late, it would sit on screen as the proposal for the
second instruction and be reviewed against the wrong one. So each turn is raced against
the stop. A stopped run ends at once, and whatever its model answers afterwards is
discarded rather than proposed, whether or not the host abandons its request. The same
holds when a pane holding its own run is unmounted or destroyed. `authoring.test.ts` (*stopping a run*)
holds it in `@formancy/builder-core`. In each builder, `prompt-pane.test` (*can be
stopped*) releases a working document after the stop and asserts that no review appears.
That alone is released while the pane is idle, so it cannot tell the constraint from a pane
that ignores answers only when idle. *An answer to a stopped run, arriving while the next one
waits* is the hazard as described: it stops a run, asks again, releases the first answer
during the second run and asserts that nothing is proposed until the second answers, and
then that the review lists the second answer's change. It fails, where *can be stopped*
does not, for a pane that keeps one stop for its whole life.

A host can hold the run instead of the pane
([0163](../decisions/0163-a-models-run-belongs-to-the-host.md)), and formancy.ai does, so
that a turn being carried survives the visitor looking at another tab, the other builder or
the JSON. Then a pane that goes stops nothing: the run waits for its answer, and the
proposal is shown in whichever pane is drawn next, which may not be the one where the
instruction was typed. That is not the variant above, because nothing else can be asked
meanwhile: the holder carries one run at a time, and the instruction cannot change while it
waits (`prompt-run.test.ts`, *keeps the instruction it was asked with while it waits*, which
also presses Write again and sees nothing asked). Each run has a stop of its own, so a late
answer to a stopped run is never held as the next one's (*an answer to a stopped run,
arriving while the next one waits*, now that the holder makes the stops). Since
[0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md) the translations pane's run and the drafting part's can be held the same way, and
the stops are written once for all three, in `run-holder.ts`: a run's ending lands only while
it is still the run in flight. The same case in `translation-run.test.ts` and
`draft-run.test.ts` holds it for the other two; with one stop for the holder's life the prompt
run's and the translation's fail, and with any run's ending allowed to land, *is discarded
whole* fails in all three.

Once a run has answered, though, the box is the person's again while the proposal is still
held. What they type next — the following instruction, or the same box in the other builder
minutes later — stands beside a review that does not answer it. So the run keeps the words
it was asked with, and the review names them under its heading, *In answer to “…”*, whatever
the box says by then. `prompt-run.test.ts` (*keeps the words it was asked with beside its
proposal, whatever is typed after*) failed without them; each builder's `prompt-pane.test`
(*a review names the words it answers, whatever the box says since*) failed with the review
drawn without them; and `two-builders.test.tsx` (*a proposal held for review in one builder
is the same proposal in the other*) types new words into the React box and reads the review
in Angular, and failed the same way. A run the host forgets is stopped and nothing it
answers later is held (*is discarded whole*); the playground forgets its run when another
demo is chosen, and `two-builders.test.tsx` (*choosing another form ends a turn about the
last one*) failed before that with the starter's turn waiting above the wizard. A proposal
held while the form was edited elsewhere — under *Schema*, say — is still held against the
document the run was asked over, and Apply refuses it (*is kept, with the refusal, when the
form moved while it waited*). What this does not cover is a person who reads the box rather
than the review: the words a proposal answers are drawn in the review, above its changes,
and reading them, and the changes, is theirs.

A request the format cannot express is this failure's sharpest case. Asked to email every
submission, a model had no answer but a document, and a document that does part of the
request — a field that mentions email, say — can pass every check while the instruction
looks satisfied. The briefing now tells the model not to write one, and offers it a decline,
`{"declined": "<why>"}`, which ends the run with nothing proposed and the model's reason shown
([0158](../decisions/0158-a-model-may-decline.md)). That is an instruction to a model, not a
control: nothing makes a model take it, no test here runs a real model, and a document that
does part of the request still reaches the review like any other. What is held is narrower.
`authoring.test.ts` (*a model that declines*) holds that a decline ends the run on its turn
with no document, and that a document is never taken for one — titled "declined", or with a
`declined` key beside its own, which the closed schema then refuses. It also holds that a
decline with no reason is answered with the briefing's example of one and none of the
schema's complaints. Checked as a form, it would be told to remove the key and supply the
four required properties: a push from declining towards exactly the partial document this
paragraph is about. Both builders' `prompt-pane.test` (*when the model declines*) hold that
nothing is applied.

On formancy.ai the model is a person carrying each turn
([0160](../decisions/0160-a-person-carries-the-models-turn.md)): the page shows the request,
the visitor copies it into a chat of their own and pastes the answer back. That puts a hand
between the prompt and the answer, and the hand can carry the wrong thing. What is held is
that the relay changes nothing about the run except who answers. `relay.test.ts` holds that
the turn shown is exactly the prompt a host's model would have been sent; that a stop clears
the turn, so an answer pasted after it is refused rather than proposed for whatever is asked
next — the variant above, through a person; that a second request while one waits is refused
rather than queued, so a paste meant for one cannot be taken as the other's; and that a paste
with no JSON object in it is held back without spending an attempt. The refusal ends the
second run as `busy` — another request is waiting — rather than as a model that could not
be reached, which sent a person to check a model nothing was wrong with
([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)). The playground
asks one relay from its prompt pane and its scenario pane, so either can be refused while the
other's turn waits: `relay.test.ts` (*one turn at a time*) holds both directions, and
`two-builders.test.tsx` (*one relay, two panes*) holds that each pane says so from its
catalogue in either builder. Both fail with the refusal ended as unreachable. A translation
asked of a model (D15) runs on the same loop and the same relay, from the translations pane
under its own tab, and is refused the same way wherever it meets another pane's turn:
`relay.test.ts` (*a translation asked while a model's edit waits*) holds both directions, and
both builders' `translations-pane.test` that the part says so; each failed with the
translation's status saying nothing. The pane outlives the turn, so the same variant is held
one layer up, in both builders' `relay-pane.test`: an
answer pasted and held back, then a stop, leaves nothing in the next request's answer box
(*leaves nothing of its answer box to the next request*), and an answer edited after it was
held back is no longer offered "Use it anyway", which would send the new text unchecked
(*edited after it was held back*). Whatever is accepted is checked like any model's answer
and reaches the review like any other.

One thing does reach further than a review: an example with its answer written down.
`runScenarios` executes a form against saved examples and reports which stopped holding,
which is the only check in this product that can tell a condition that compiles from the
condition that was asked for — both spellings of an inverted rule are valid CEL
([0110](../decisions/0110-a-form-is-checked-against-examples.md)). Both builders carry a
panel that reruns them after every edit and **names** what broke, and `check_scenarios`
is the same check for an agent
([0111](../decisions/0111-a-scenario-panel-names-what-stopped-holding.md)). What broke is
measured against the last run over the same document only. Until `0.5.0`, a
panel kept on screen while its host opened another document compared runs across the two
by name. It could name examples as broken, or repaired, that had never run against the
document open. `scenario-runs.test.ts` and each builder's `scenario-pane.test` hold the
fix. An example's `absent` on a field inside a group or a repeater's row was looked up as a
key at the top of the submission, where no such key is, so it held whatever the form did: an
example that read as a check and checked nothing. Since 0162 the runner looks it up through
the path; `scenarios.test.ts` (*is looked for where the field is*) fails with the key lookup
put back, and also holds that a field hidden and cleared there passes. An example naming a
list, a group, one row or a page was told the form had no field by that name and that it was
probably renamed, from `0.4.0` to this change: a failure in the right place with the wrong
reason, which sends somebody to delete an example as stale or to look for a rename, rather
than to name the list's rows. Since 0182 it says what the path names and offers a path the
engine takes; *a path that names something other than one answer* fails with the old sentence
put back, and holds that a field that is not there still gets it. And an example's `visible`
on a field in a row the list does not have held, because the engine answers for a row's field
whatever the number of rows — an expectation that read as a check and checked nothing. It
fails now; *a field in a row the list does not have is neither shown nor hidden* fails with
that check taken out.

The examples also run **before Apply**. Given the form's examples, each prompt pane runs
them against the document as it is and as the proposal would leave it, through
`runScenarios` and `comparedToLastRun`, the scenario panel's own two functions. The
review's heading names each example that would stop holding, and the status names those
and any that would hold again ([0159](../decisions/0159-a-proposal-is-checked-against-the-forms-examples.md)).
Apply is not disabled by a regression: a rule changed on purpose stops its old example, and
the person decides. What the tests show is this. `proposal.test.ts` (*what the form's
examples make of a proposal*) holds that a rule turned round names the examples it breaks,
that one put right names those that would hold again, and that an example already failing
is not put down to the edit. It holds that no examples, whether none are passed or the
list is empty, give no verdict rather than an empty one, and that the examples run from
the sample and in the mode given. Each builder's `prompt-pane.test` (*with the form's
examples*) holds that the review region is named by the example while the document is
unchanged and Apply is enabled. `two-builders.test.tsx`
holds the same through the playground in both builders, with the starter's canton rule
turned round and the answer pasted into the page's relay, as a visitor's is. No test runs a real model. The verdict uses the examples as they were when
Write was pressed, so one added while the review is open is not in it.

On a deployment the examples also run **at publish**, the last moment before a version is
frozen ([0166](../decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
The server keeps each form's examples and the sample they start from, beside the form, and
`publishForm` runs them against the version the form has and the one being published, in
`server` mode and from the sample, through `runScenarios` and `comparedToLastRun` again. Each
example that stops holding is a sentence in the `201`'s `warnings`, naming it, both versions,
and what was expected and what happened; the version is published all the same. What the tests
show is this. `examples.test.ts` in `@formancy/server-core` holds that a rule turned round names
each example it breaks and the version is there afterwards; that an example failing against
both versions, and one that holds again, are not named; that the examples run from the kept
sample and in server mode — a rule moved to the browser is named, and is not when they run as a
browser would; that a stored row that is not an example is left out and named, when they are
read back and at publish, and the others still run, rather than the publish failing; and that a
viewer may neither read nor change them. `examples-route.test.ts` holds the warning on the `201`
through `createApp`, and `server.integration.test.ts` across real HTTP and real PostgreSQL,
including that a change whose audit row cannot be written is not kept either. In the admin, the
scenario pane runs the kept examples in server mode and saves a removal back; a save that fails
is said and puts the server's list back, and no change made on the list it replaced is sent, so
the screen and the publish do not come apart over it. The prompt pane's review runs them as the
publish will, and the publish note draws the warning (`examples.test.tsx`). Each of these failed with the code it guards changed;
the publish note's case alone passed before, since the note already drew every warning, and
fails with the note dropping them.

*Residual:* the review shows what changed, not whether it is what was asked for — that
judgement is the person's and cannot be delegated to the thing being judged. Scenarios
narrow it rather than close it: they check the rules somebody thought to write an
example for, and a form has no way to know which rules those are not. It is a
change list rather than a side-by-side of the two documents, so an edit's *shape* is
visible and its wording is not. And pressing the button is one click: nothing here
distinguishes a reviewer who read the list from one who did not, which is the limit of
what software can assert about attention. That holds when the heading names an example
the edit breaks, too.

The check at publish is a report, not a gate: nothing in formancy fails a deployment over it,
and a person who reads the warning can publish anyway, which is the point of a rule changed on
purpose. It compares with the version the form has, so an example failing against both is not
named, and a form published before it had examples, or after the one that would have warned was
removed, is published with nothing said. The examples are kept with the last save winning: two
people changing one form's examples at once replace each other's list whole, and a removal can
come back or a kept example go, with nothing saying so. A change made while a save was failing
is lost, said only as the failure. And the examples run with no answer from
the deployment's `check` validators, in the panes as at publish, so an example cannot pin what a
check answers.

Through the relay a pasted answer is **not bound to the prompt it answers**. The page cannot
tell whether the text came from the request it showed, from an earlier turn, from a chat
about another form, or from a person's own hand; any object that passes the checks is taken
as the answer. The defence is the diff against the pinned basis — the document the run was
asked against, held by `proposeEdit` — read by the person before Apply. A paste written for
another form reads as an edit removing this form's fields, and is listed and marked as
costing answers; a paste that differs only subtly from what was asked reads as a subtle
edit, which is the residual above, unchanged by who carried it.

### D11. The builder tells its author it did something other than what it did

*How it arises:* every command on the structure tree is announced through one live region,
and for somebody building a form by keyboard with a screen reader that sentence is the
only evidence of what happened. Both builders worded those sentences by hand, from the
same copied logic, and two of them were false: a drag announced the row the field was
dropped on as the field that moved ("Moved City." when Customer moved), and unwrapping a
group in a form with pages announced "Removed the page …" for a group.

*Severity:* an author acts on a false account of their own edit — moves the field the
announcement named back to where it was, or believes a step of the form is gone when it
is not. The form that results differs from the one its author believes they built, which
is the consequence class of D10 reached without any model involved.

*Constraint:* the structure tree's sentences are decided once, in
`packages/builder-core/src/spoken.ts`, from the document before and after the command,
and `spoken.test.ts` holds each against the document. Each builder's own tests assert
that a drop names the field that moved, and both failed on the old code with "Moved
City." ([0116](../decisions/0116-what-a-builder-says-is-decided-once.md)).

The arrangement pane's sentences are decided the same way, in
`packages/builder-core/src/arrangement.ts`, and a drop there now names what moved — it
said only "Moved." ([0117](../decisions/0117-the-arrangement-pane-offers-the-same-in-both-builders.md)).

So are the drop surface over the rendered form, the prompt pane's status and the scenario
panel's (`arrangeDropAndSay`, `proposalStatus`, `scenarioStatus`), which both builders had
also written by hand.

A refusal is the other thing a builder tells its author about an edit, and the commonest
came from the validator in English inside a German builder — an author who does not read
English is told no without being told why. Every validator error now carries a code and
the values its sentence names, and a session refuses through `text.error`, from German and
French sentences typed as every code the validator has. `schema-errors.test.ts` holds both
translations to the English's placeholders and to the format's own words, and a German
session's duplicate-key refusal to its German sentence; the compiler holds every validator
call to the values its sentence names
([0122](../decisions/0122-a-validator-error-has-a-code.md)).

Typing could be taken for commands. From `0.2.0` through `0.16.2` React's structure tree and its arrangement took the focus
back from the property panel after the first letter, for somebody who had left them by Tab, and read the next keys as
their own: Backspace, meant for a typing mistake, removed the question. A tree now keeps a focus only while it has it. Verified by *a change made elsewhere
leaves the focus where the person went* in `packages/builder-react/src/tree-commands.test.tsx`
([0289](../decisions/0289-every-command-of-a-tree-has-a-button.md)).

A question can name one item and act on another, too. Up to `0.16.2` the arrangement pane of both builders
kept the item it asked about by its place: with "Move one" open, taking that item out by its key and
choosing a place moved the item that had slid into it. What was announced afterwards was true, and named
the other one. The question where an item goes, or what goes beside it, now closes when the form changes.
`tree-commands.test` in both builders holds it, for both questions, and the cases failed on the old panes
([0289](../decisions/0289-every-command-of-a-tree-has-a-button.md)).

*Residual:* every sentence a builder announces after a command is decided in one place
now. What a sentence can still get wrong is the same in both builders at once — the cost
of one answer is that its mistakes are shared. A true sentence can still go unheard — a live region's
timing belongs to the browser and the screen reader — and no manual screen-reader audit
has been performed (D4). A translated refusal is checked for its shape and not its meaning:
that a German or French sentence gives the reason the English gives rests on its having
been written carefully, and no native speaker has reviewed either translation.

### D12. A valid arrangement that places a group cannot be drawn

*How it arises:* a layout node names a group's path, which the validator accepts and the
builder's arrangement pane offers. A renderer with no drawing for a group placed whole asks the
engine for a field at that path and throws `Unknown field`, and on a paged form throws earlier,
asking which page the group is on. Both renderers did, until 2026-10-09; found by the guard
that requires every placed field to name itself
([0150](../decisions/0150-every-field-an-arrangement-places-names-itself.md)).

*Severity:* the form does not render — in the builder's preview and in production alike — so
nothing can be filled in. Loud rather than silent: nothing is shown wrongly or collected
wrongly, and no answer is lost.

*Constraint:* both renderers draw a group placed whole as its fields, on the page its fields
are on, from one answer in `@formancy/core` (`placedGroup`, `placedPage`)
([0151](../decisions/0151-a-group-placed-whole-is-drawn-as-its-fields.md)). The conformance
fixture *a group a layout places whole is drawn as its fields, on the page it belongs to* holds
both renderers to it through their drivers, and failed each of them as they were. A group placed
beside one of its own fields is refused as `layout.placedInGroup`, so a field cannot be drawn
twice through its group.

*Residual:* a renderer outside this repository has the same obligation, and is held to it only
if it runs the conformance suite. Inside a placed group the order is the model's; an arrangement
that needs another order places the fields one by one.

### D13. A file of a text type cannot be attached

*How it arises:* a file's bytes are sent as the body of a request, under the file's own type.
Fastify parses `text/plain` and `application/json` bodies itself, and the server's catch-all
byte parser only ever saw the types with no parser of their own — so a `.txt` or `.json` file
reached the upload route as a string or an object and was refused as `no_body`, and a `.json`
file that was not valid JSON was refused as malformed before the route ran. The form's `accept`
list allowed both, and the offer said so. Every release with uploads, 0.2.0 to 0.4.0, does
this; fixed on 2026-10-09, in 0.5.0.

*Severity:* the field says the upload failed, so nobody believes the file was attached; but a
person with that file has no way to attach it, and a form that requires it cannot be
completed. Loud rather than silent: nothing is stored, and no answer is lost.

*Constraint:* the upload route has a Fastify context of its own, with every body parser
removed and one put back that hands over any body as bytes (`routes/files.ts`). Every other
route keeps Fastify's own parsers and is never handed raw bytes. `server.integration.test.ts`
uploads and reads back, on real PostgreSQL, a `.txt` file with and without a charset, a
`.json` file valid and not, and an empty one, and requires each to come back byte for byte;
the first four failed on the old code with `no_body` or Fastify's JSON error, and with the
parsers left in place beside the catch-all they fail the same way.

*Residual:* tested through Fastify's request injection rather than from a browser. A client
that sends an empty file with no `Content-Type` at all is still answered `no_body` — Fastify
reads a body with neither a type nor a length as absent — which the supplied uploader never
does, since it always names a type.

### D14. A respondent is refused for submissions that were not theirs

*How it arises:* every limit on the public plane — a submission, a draft's write and read, a
challenge, a file offer and its bytes — counts the client's network address, and the deployment
view puts a reverse proxy in front of the server. Behind one, every request arrives from the proxy's
address, so a server that believes only the socket gives everybody one budget: thirty
submissions a minute between all respondents, and the next one is answered `429` for traffic
that was not theirs. It shipped that way until 2026-10-09: the server constructed Fastify
trusting no proxy, and had no setting to change that.

*Severity:* the form cannot be submitted, by anyone behind that proxy, until the minute is
out. Loud to the person refused. Until 2026-10-10 silent to the operator, because the server
wrote no request log; now each refusal is a `429` line in it (C3), which names the route and
not the address that was counted. Nothing is stored wrongly.

*Constraint:* `FORMANCY_TRUST_PROXY` names the proxies, as addresses and CIDR ranges, whose
`X-Forwarded-For` the server then believes, so each respondent is counted by the address the
proxy saw. `packages/server/src/trust-proxy.ts` reads it at startup and refuses anything that
is not addresses and ranges — a hop count too, which Fastify ignores; `true`, which believes
anybody; and names such as `uniquelocal` and netmasks, which spell a range nobody reading
the setting can see — so a value the server cannot read stops it, rather than starting one
that counts the wrong client ([0156](../decisions/0156-a-proxy-is-trusted-by-its-address.md)).
`trust-proxy.test.ts` holds those refusals and checks that Fastify still ignores a hop count.
`rate-limit-client.test.ts` drives the submission route through `createApp`: two
respondents behind a named proxy are counted apart and each still meets the limit, with
nothing named they share one budget, and a client that connects directly or writes its own
entries before the proxy's is counted by an address it did not choose.

The self-hosting guide tells an operator to name the proxy's own address, pinned, and to
stop publishing the server's port behind it, and **not** to name the compose network's
range. The range holds the network's gateway, and
Docker hands connections to a published port over from the gateway: measured on 2026-10-09
with Docker 29.8 on Linux, from the machine itself and from containers on other networks,
and with the range named, 31 submissions from the machine writing different addresses were
all admitted. `rate-limit-client.test.ts` holds the half that is Fastify's — a client at the
gateway is believed when a named range holds it and counted by the gateway when only the
proxy is named. The half that is Docker's is a measurement, not a gate: it needs Docker's
networking, and Docker Desktop and rootless Docker, which were not measured, may answer
differently.

*Residual:* **unset is still the default**, because trusting nothing is the only safe default,
so a deployment behind a proxy that does not set it has this failure and nothing detects it.
Set too wide — the network's range is the easy way to do it — it turns into C1's residual for
anything that arrives from the gateway. A proxy on the host itself arrives from the gateway,
so naming it leaves every process on that machine able to choose its address; the guide says
so. Respondents who really share one address — an
office, a school, a phone network behind carrier-grade NAT — still share one budget, which a
key made of an address cannot separate. And a trusted proxy is believed about
`X-Forwarded-Host` and `X-Forwarded-Proto` too; no route reads either (checked 2026-10-09),
and the first that does would take a client's word wherever the proxy passes those headers
on unset, as nginx 1.27 did when measured — `trust-proxy.test.ts` checks that Fastify still believes them.

### D15. A model's translation changes what a question asks

*How it arises:* a model asked for the messages a language is missing writes a target that
reads well and asks something else. A negation is lost (*Do not call me* becomes *Call me*),
a time frame or a unit moves, an answer's meaning shifts (*Rarely* becomes *Never*), an
option becomes a question, or the right words arrive in another language than the one
asked. Every check passes. The answer is a catalogue file for the language its tag names,
the document validates and compiles, no answer moves, and `diffSchemas` calls the change
compatible, because a catalogue says how a question reads and never what it stores.

*Severity:* D9's. A question in the reader's language that asks something other than its
source is answered as it was read, and the answer is stored as if it meant what the source
asked. That is worse than a message nobody translated, which falls back to the default
language and announces itself; a wrong one looks finished. And it is invisible from inside:
the document is valid, the catalogue is complete, and a reviewer reading the JSON sees French
where English was.

*Constraint:* the translation is **shown rather than applied**, message by message
([0161](../decisions/0161-a-model-translates-only-what-is-missing.md)). Both builders' review
lists every message it would write, with the source beside what was there and what is
proposed. It marks a target translated from a source that has changed since the model was
asked — the import's own stale rule, handed the source the request sent rather than the one
the model wrote back, which a model can translate or leave out — and one that is the same as
its source. It shows the form as the proposal would leave it, rendered at that locale. Apply
is `applyProposal`: refused when the form has moved since, one undo step otherwise
([0109](../decisions/0109-an-ai-edit-is-reviewed-before-it-lands.md)). The model is asked
only for messages nobody has written in that language, and only those still missing when the
answer lands are written, so a person's translation is never replaced. A target of nothing
but spaces is taken as one left empty and not written, because written, the question would
read blank where the default language's words fall back. The request carries the form's
words and where each is used, not its rules.
`translate.test.ts` holds the request (exactly the live, untranslated messages, each with a
context, and none of the rules' expressions, codes or checks, looked for as written and as the
request's JSON writes them), the checks (a catalogue for another language is asked for
again), and the proposal: an id not asked for is never written, a message a person translated
meanwhile is never overwritten, only the catalogue of the language asked changes, both marks
(the stale one judged by the source asked, in both directions), a blank target is not
written, and a stale proposal is refused. Each builder's `translations-pane.test` holds that
nothing is applied before Apply, that the review shows the source, what was there, what is
proposed and the marks, with the proposed form rendered in that language, that a refused
Apply keeps the review on screen, and that an answer that writes nothing says why and offers
Ask again. `two-builders.test.tsx` holds, through the playground's relay in both builders,
that the request names the language and carries none of the starter's rule expressions or
codes in either spelling, that every missing message is a row, and that nothing is applied
before Apply.

A host can hold the translation's run ([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)), and the playground does, so a proposal can
outlive the pane that asked and be drawn after the visitor has chosen another language. That
makes a variant of this failure possible: a French proposal reviewed under German — the
preview in German, the rows read as German — and applied from there, landing French. So a run
is held for its language, and `translationOn` gives a part drawn on any other only that the
run waits and for which language: no review, no preview, no Stop and no Apply, and the part
says where it is. `translation-run.test.ts` (*says where it waits, and holds nothing out to
review or apply there*) fails with the run handed to every language, and both builders'
`held-runs.test` (*on another language it says where the run is*) fail with the part drawing
it so; in the playground, `two-builders.test.tsx` finds the sentence and no Stop under
English while French waits. A held
proposal is still refused at Apply when the form has moved since it was asked, in whichever
session Apply is pressed (*is kept, with the refusal, when the form moved while it waited*),
and an answer to a stopped translation is never held as the next one's (D10).

Two more ways a held run could reach the wrong language, or no language. **Its language can
leave the form** while it waits or holds a proposal — the person undoes adding it — and a pane
offers only the form's languages, so no part is ever drawn under it. Drawn like any run under
another language, every language would say *choose it* and none would offer Stop or Discard, and
the model's turn would wait with nothing able to end it. `translationOn` is given the form and says when the run's language
has left it; a part on any language then says so beside the run's Stop, or its Discard, and still
draws nothing of the proposal. `translation-run.test.ts` (*whose language has left the form is
said so on every language, and found again when it is added*) fails with a view that never says
so. Both builders' `held-runs.test` (*whose language has left the form can be stopped, or
discarded, from every language*) fail with the part drawing neither button there, and *on
another language it says where the run is* fails in each with Stop drawn wherever a run waits.
**Apply does nothing while *Translate the rest* waits.** Landed then, the first half would take
the language with it, and the rest, answering afterwards, would be held for no language and
handed to every one as its review. The panes disable Apply while a run waits; the holder does not
rely on that. `translation-run.test.ts` (*applies nothing while the rest waits*) fails without it.

*Residual:* **the review is only as good as its reader's command of that language.** A
mistranslation that reads fluently passes every check here, and nothing in software can tell
it from a right one. Both marks are hints. *The same as the source* flags words that are
the same in both languages and right (the starter's *Canton*), and says nothing about a target
that differs from its source and is wrong. Nothing checks that a target is written in the
language its file names. **Provenance is not recorded**: once applied, a model's message is
indistinguishable from a person's in the catalogue, the exported file, the diff and the next
review. A manufacturer who needs a qualified translator's sign-off per message, as a clinical
form in a regulated language may, keeps that record outside formancy. Pressing Apply is one
click, as in D10. No test runs a real model, and no native speaker has reviewed the German
or French words of the review itself (D11).

### D16. An example a model wrote agrees with the rule it was meant to check

*How it arises:* a model is asked for a form's examples (D10's last constraint is that they
exist). Shown the document, it reads the rule — `country != "CH"` where `country == "CH"` was
meant — and writes the example that rule passes. The example holds, the panel says it holds,
and every later check against it, the review of a model's edit included, agrees with the
inverted rule. The one check that tells a rule that compiles from the rule that was asked for
has been written from the rule.

*Severity:* the same as D10's, and harder to see. A form with no examples is a form nobody
claims to have checked; a form whose examples were copied from its rules is reported as
checked and is not.

*Constraint:* **the rules are withheld.** `scenarioPrompt` in `@formancy/builder-core` is the
whole request a drafting model is sent: the form's title; the fields an example can name, by
data path, with their types, labels and options; the error codes the engine reports, and those
the form's rules name, by name alone; where examples start; the names already taken; and what
the author said the form should do. No rule's CEL, no
check's name, no pattern, mask or bound, and not which fields are required; of the existing
examples, only their names ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).
`scenario-prompt.test.ts` (*never carries a rule*) walks a form's rules and the properties
its `BOUNDS` list names, and finds none of their text in the prompt, written out or escaped
inside JSON. It fails with the document put into the request as `authorForm` sends one.
*Reads nothing about a field but what an example has to name* compares the prompt with the
one for the same form stripped to its fields' shape, and fails when the request says which
fields are required. `two-builders.test.tsx` (*examples drafted from what the visitor says*)
reads what the playground's Copy puts on the clipboard in either builder — the briefing and
the request together — and finds none of the starter's rules in it; with the document put
into the briefing it fails in both. It read the request box at first, which shows the second
half alone, and stayed green with that leak. The request does not claim more about codes than
the document says: a `validate` rule whose condition evaluates to a string reports that string
as its code, which is in the withheld condition, so the request says such a code may exist
rather than that the rules name none (*never says the rules name no codes*, which asks the
engine for the code).

Every draft is then judged by the engine: `draftVerdict` is `runScenarios` with the scenario
pane's own sample and mode, recomputed whenever it is drawn, so a draft shows the verdict the
panel will give it (`scenario-drafts.test.ts`, *a draft's verdict is the one the scenario
pane gives after Keep*). Nothing reaches the host's list until a person presses Keep, and a
draft that fails can be kept, because that failure is where the person decides whether the
example or the rule is wrong (both builders' `scenario-drafts.test`). Each builder's *is the
verdict the list gives it once kept* runs one draft that fails only from the sample and one
that fails only on the server, and fails with either dropped from the part or, in Angular,
from the pane's binding. A draft naming a field the form does not have cannot be kept, since
it would check nothing; one whose `absent` names a field inside a group or a row is checked
there, as D10 describes (`scenario-drafts.test.ts`, *a drafted `absent` … is checked where
the field is*).

A host can hold the drafting ([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)), and the playground does, so drafts outlive the part
and the session they were drafted in. They are held for the form, by its id: a part over any
session of that form shows them, judged against that session's document as it is, and a part
over another form shows none, and Keep there is refused — another form's list is not where
they belong (`draft-run.test.ts`, *another form shows none of them, and they cannot be kept
into its list*, which fails with `draftsOn` ignoring the form and with Keep not asking).

*Residual:* **the examples are only as good as the intent described.** A model writes from
the author's words, and wrong words make wrong examples; right words can be misread. Told to
leave out what the words do not say, a model may guess anyway, and nothing checks that it did
not. No test here runs a real model. A person decides what is kept, and nothing distinguishes
one who read what a draft sets and expects from one who pressed Keep on every draft — D10's
limit on attention, again. Withholding the rules is a property of the request this package
builds: a person who pastes the form itself into the same chat has shown the model the rules,
and nothing here can see that. The drafting part says it as that — what the request carries —
and tells the person to start a new chat for it; the playground's prompt pane carries the
whole document through the same relay, so the case is one tab away. Both builders'
`language.test` require that advice to be drawn. The relay pane drawn above it said, until
[0167](../decisions/0167-the-relay-says-what-each-request-carries.md), that the request
included the form; it now says what a request for examples carries and that the rules are not
in it. `relay.test.ts` checks those claims against the request `draftScenarios` sends, and
pins the sentence beside them in each language, so it cannot be reworded without that case
failing; whether the new words still say what the claims say is read, not tested. Whether a
person follows the advice is theirs. Held
drafts take the form's id for the form: two documents with one id — a form replaced wholesale
under *Schema* with its id kept — are one form to them, and a draft naming fields both have can
be kept into a form it was not drafted for. The engine's verdict is computed against the form
on screen, and reading the draft is what shows the rest.

### D17. The deployment's model cannot be asked, or does not answer

*How it arises:* the provider is down or unreachable, refuses the key, limits the server, no
longer serves the model the operator named, declines the request, or writes until the output
limit cuts it off. Or the server was started with part of a configuration and has no model
while the operator believes it has one. Or the database cannot count the request against the
model's limit within a second, and the server refuses it rather than ask uncounted (0170).

*Severity:* the author cannot use the model, which is an inconvenience — the form can still be
edited by hand. Two variants are worse than that: an answer cut off at the limit handed over as
if it were the answer, and a failure that reads as the author's own mistake, which sends them
to reword an instruction that never reached a model ([0157](../decisions/0157-a-models-turn-can-be-stopped.md)).

*Constraint:* **half a configuration is refused at startup** — a key or a model without a
provider, an unknown provider, a provider without its key or its model — and there is no
default model to go stale (`model-settings.test.ts`). Each adapter reads how a response ended
before reading its text: a refusal becomes the route's `{ declined }`, which the admin hands
back as a decline, so the run ends on that turn with the provider's reason
([0158](../decisions/0158-a-model-may-decline.md)); an answer stopped at the output limit or
the context window is `truncated` and never handed over (`anthropic-completer.test.ts`,
`openai-completer.test.ts`). Every other failure is a 502 with a sentence chosen by the
provider's status — the key refused, the server limited, the model refused, or unreachable —
which the run ends on as *could not be reached*, with that sentence as the reason
(`model-route.test.ts`; the admin's `server-model.test.tsx`, *rejects with the server's
sentence*). A request the server could not count is a `503` whose sentence says so and asks for
another try, read the same way (`rate-limit-store.test.ts`, *the model is refused, and not
asked*); nothing is sent to the provider. With no model configured, the admin draws no prompt pane at all (*is not drawn
when the server has no model*). A stop aborts the browser's request and the server's call to
the provider (C9).

*Residual:* **no test reaches a provider.** The adapters are held against fake transports in
the shapes the SDKs parse; a provider that changes its responses changes what they read. xAI's
compatibility with OpenAI's client is xAI's documented claim. A retired or misspelt model is
found at the first request rather than at startup. The SDKs retry what they call temporary
failures twice, so a failing turn takes longer to say so. The provider's own words for a
failure are dropped, from the log as well (C3), and its status — audited, and in the log's
`model.unreachable` line — is what an operator has; a provider whose status means something other than the route assumes gets the
wrong sentence. With Anthropic, a model without adaptive thinking answers every request with a
400. **A translation can be too large to ask**: it repeats each question for every one of its
answers, so a form at the server's limit with long questions and many answers makes one past
the route's cap, refused with a 413 before it is read. The cap is shown to hold every request
about the largest form the server publishes when its questions are about a sentence long
(`model-route.test.ts`, *is taken for every kind*), and no further. **A browser and a server of different versions disagree silently**: the
browser names the kind from its own briefing, the model is briefed by the server's, and the
answer is checked as the browser's version expects. Nothing checks that the two match, so
answers can fail their checks, or pass them under rules the browser did not write, with
nothing to say why (0165).

### D18. A respondent's response is refused for the token their form was handed

*How it arises:* the deployment's signing key changed between the form being read and the
response being sent — `FORMANCY_AUTH_SECRET` rotated, or never set, so that every start
generates a new one and a restart does this to everybody filling in a form. Or a cache in
front of the server kept the form's reply and handed one token to everybody behind it, so every
response after the first is refused as already sent. Or a host does not send the token at all.
Introduced by A8's constraint, which is why it is written down with it
([0169](../decisions/0169-a-response-is-stored-once.md)).

*Constraint:* each is refused with its own `error` and a sentence a host can show as it
stands — `submission_token_invalid` saying to read the form again for a new token,
`submission_token_spent` saying the response is stored, `submission_token_required` naming
the header — and none clears anything: the answers are still on the page, and a refused attempt
spends no token. A new token is one read of the form away. The form's reply says
`Cache-Control: no-store`, asserted in *a response is stored once*. The server warns at startup
when it generates its key, and that warning now names drafts and forms being filled in, not
only sessions.

*Residual:* **the recovery is the host's.** A host that does not read the form again on
`submission_token_invalid` leaves the respondent with the refusal until they reload — and a
reload with no draft behind it loses the answers. **A cache that ignores `no-store` cannot be
worked around from the page**: reading the form again reads the same cache, and every response
after the first is refused until the cache is fixed. Nothing records either case beyond the
refusals themselves, and the request log (C3) has those, at `info`, only as statuses: a line
for each send names its route, `/f/:path/submissions`, and its `400` or `409`, but not which
refusal it was — the route answers a stale version `409` too, and a missing schema hash or an
unsolved challenge `400` — nor which form, since a line has no field for either.

### D19. The server stops answering because its rate limits cannot be counted

*How it arises:* every rate limit counts in a table in the database the replicas share
([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
When a count cannot be had quickly — somebody holds a lock on that table, or the database is slow
under load, which an anonymous flood on the public plane can bring about — every limited request
waits for one. Counting on the connections everything else uses, those waits take them: a count
waiting for a lock holds its connection, and the queries sent after it on that connection wait for
the lock too. Found in review, before release, in the counter's first version, which counted on
storage's connections: with the table locked, twelve submissions and a form's read after them had
no answer within five seconds.

*Severity:* nobody can open or submit any form, and nothing else that queries the database
answers, until the lock goes — an outage of everything, caused by a fault in a defence. Loud to
everybody; to the operator, one line in the request log.

*Constraint:* **the counter has connections of its own**, four a replica, which
`createPostgresRateLimitStore` opens from the database's address so that it cannot be handed
storage's pool. At most thirty-two counts are sent at once; one still waiting to be sent at the
bound is dropped unsent, and one sent is ended by the database at the bound, through those
connections' `statement_timeout`. A count not had within a second is decided by the route's own
declaration: submissions, drafts, challenges, file offers and a file's bytes are counted
in the process, so forms go on being opened and submitted and the budget is not dropped; a sign-in and a request to the model are
refused with a `503`
([0330](../decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md)).
`shared-rate-limits.integration.test.ts` locks the table and holds that more submissions than
storage has connections are each admitted within the bound and that a form's read still answers —
red against the first version — that a count abandoned under the lock is ended by the database,
and that no more counts land once the lock goes than had been sent; `rate-limit-store.test.ts`
holds every registered limit to what it declares. **The counter's connections ask for
`READ COMMITTED` as they connect**, so two counts of one key at once are both counted whatever the
server's, the database's or the role's default: at `REPEATABLE READ` or `SERIALIZABLE` the count that
waited on the other's row was refused `40001`, and decided as one the counter could not have, through
`0.14.0` (0267). `racing-writes.integration.test.ts` connects the counter as a role at each level,
and holds that both counts land and that a sweep meeting a count does not fail — each red at the two
stricter levels before. **An address giving either parameter another value is refused at start**:
postgres.js lays the parameters of an address's own query string over the ones the counter names, so
a `statement_timeout` in `DATABASE_URL` undid the bound above and a `default_transaction_isolation`
there the level, silently, from `0.5.0` through `0.14.0`, read from the code. The counter now reads
the driver's own merge as it is made, before the server connects, and refuses an address giving
either another value, in any case, with a line naming the parameter and not the address; one giving
the same value, written the same way, starts — `1s` for the counter's `1000` is refused, though
PostgreSQL reads them as one. `rate-limit-store.test.ts` holds each spelling and that an address
naming neither, or the same values, starts, and failed before; `open-database.test.ts` holds that the
server's start refuses it before anything connects, and failed with the counter made after the
schema. An address's `options` is not refused: PostgreSQL applies it before the parameters, which
outrank it, measured in `isolation.integration.test.ts`. What it does not reach: both parameters
are startup parameters. The counter's level holds where its request reaches PostgreSQL and nothing
sets the level after it; the server's start check, which asks one of the storage's connections,
once — not the counter's, which go to the same address as the same role asking for the same level —
refuses to start where something does at start, and past it are
a connection pooler that drops the parameter in front of a default made stricter after the start,
a login trigger made after the start, and a pooler handing over a server connection another of its
clients set to another level. A pooler that drops startup parameters leaves the counter without its bound as well,
and the counter's `statement_timeout` is checked nowhere
([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)). **The operator is told in the request log**
— the image's, and a deployment composing `createApp` itself gives `openDatabase` the same log
settings as the app; given none, the counter says nothing
([0268](../decisions/0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md))
(C3): `ratelimit.unanswered` at `error`, once when counting stops, naming what failed by its code —
`RATE_LIMIT_TIMEOUT` when no answer came within the bound, `ECONNREFUSED`, PostgreSQL's SQLSTATE —
and never by the driver's message, which names the database's address; `ratelimit.answering` once
when it resumes; and each refused sign-in or model request on its route with its `503` and
`RATE_LIMIT_UNAVAILABLE`. `rate-limit-store.test.ts` holds the line, its code and the refusal's;
`shared-rate-limits.integration.test.ts` the two events around a lock, and `42501` for a role
without the table's grants.

*Residual:* **while the counter cannot answer, nobody can sign in.** A login is refused with a
`503` whatever the password, so a form that needs a session cannot be completed by anybody not
already signed in, and an operator cannot sign in to the admin; sessions already issued keep
working. Anonymous load is enough to cause it: a flood on the public plane that slows the database
past the bound refuses every sign-in for as long as it lasts, where before 0170 a slow database
made a sign-in slow (`rate-limit-store.test.ts`, *a login is refused, and the answer says nothing
about the database*). Meanwhile the public plane is counted in that app (C1, C5): N replicas
allow N times the budget, a client that spent the shared budget just before the counter failed
can spend it again in the fresh local window, and a client refused by the fallback may be
admitted again when the shared counter answers, because those counts were not written to the
table. Each limited request
waits up to a second first. The counter's four connections count against the database's own limit
on connections; where `max_connections` leaves no room for them, the counter cannot connect and
every limit behaves as though it could not answer — a refused connection is what
`rate-limit-store.test.ts` counts over. **The log does not count fallback requests**: a request
counted in the process has an ordinary request line, and the one event says when that began, not
how many followed. With `FORMANCY_LOG_LEVEL` at `off` or `fatal`, nothing says it at all.

---

### D20. A person is told the wrong reason an answer is refused, or none they can read

*How it arises:* a field's error is shown as a code — a `validate` rule's own word, `notPositive`,
which no catalogue knows — or as words that do not describe what the rule checks, so the person
cannot tell what would be accepted and abandons the form or changes the wrong answer.

*Constraint:* the engine's own codes are said from the renderers' catalogue in the form's language
([0191](../decisions/0191-an-error-is-said-not-coded.md)); a rule's code is said by the rule's own
`message`, resolved by the engine in the same language and said by the same function under the
field, in the error summary and for a verdict from the server
([0198](../decisions/0198-a-rule-says-its-own-message.md)). The document is refused when two rules on one field share
a code and either has a message, so one code has one sentence. The builder will not add a rule that
rejects an answer without its message, where the document can hold one. Verified by
`packages/core/src/rule-message.test.ts`,
`packages/renderer-suite/src/behaviours/rule-message.ts`, run against each renderer, and both builders'
`logic-panel.test`.

*And a refusal on another page.* In a form with several pages the answer that is refused can stand on a page that is not
drawn. The submit button of the renderers went there. One of the host's own, by `useSubmit` or `injectSubmit`, did not in any release through
`0.18.0`: on a page with nothing wrong, and without an error summary, the form was not sent and nothing said so. And in React and Angular the focus was left on a button that had gone with
its page, so that a screen reader had nothing to say either. From `0.19.0` both go to the page of the first problem and put the
focus into its control, or on the error summary where the form has one. Verified in each renderer by its case about a button of the host's own, in `packages/react/src/hooks.test.tsx`,
`packages/angular/src/submit.test.ts` and `packages/vue/src/composables.test.ts`.

*Residual:*

- **The message is the author's, and nothing checks it against the rule.** A sentence that
  misdescribes its condition is said exactly as written.
- **A message is said for its code on its field, whoever raised it**, so a rule whose code is one the
  engine reports itself — `min` — words the engine's error too.
- **A document before spec 5 has no messages**, and a hand-written rule with none: its code is said
  as written. A rule the builder writes in such a document carries no code, and is said as the
  engine's `invalid` — that the answer is not valid, and not why.

### D21. A field the document keeps out of sight is drawn, with its value

*How it arises:* a renderer picks a field's component by more than its type, and a rule about
read-only fields outranked what the type draws. A computed field whose own control has no
read-only state is drawn as its answer in words, in a read-only box named by its label
([0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)), and from `0.10.0` a `hidden`
field a rule computes was taken for one: React and Angular showed a person, in a box that looks
like a question, a value the document keeps out of sight. In a form opened read-only, where every
field is read-only, the same order drew every hidden field with its value, and static text as an
empty box named by its words.

*Severity:* a value kept for the record — a reference, a key, something worked out from the
answers — is shown to the person as though it were one of their answers, and may be read as
something they are asked to check. It discloses no secret: a hidden field's value is in the
browser, where anybody with the developer tools reads it, so a document must never put in one
what the person may not see (C2).

*Constraint:* `hasReadOnlyControl` in `@formancy/core`, which both renderers ask where they pick a
field's component, answers that static text and a hidden field are drawn by their own type when
read-only: neither has an answer a person operates, so read-only changes nothing about how either
is drawn. Decided once, for both renderers ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)). Verified by the `computed-hidden` and
`read-only-hidden-and-static` conformance fixtures under React, Angular and Material, which find
no control by either field's label; by *draws static text as its words and a hidden field as
nothing* in `packages/renderer-suite/src/behaviours/read-only.ts`, run against each renderer, which finds the hidden value nowhere in the page;
and by `packages/core/src/computed-answer.test.ts`. Each failed before the fix.

*Residual:*

- **A control a host registers for a hidden field is drawn.** One registered for the field's path
  or for the `hidden` type is the host's, and shows what the host has it show.
- **The fixtures find a field by its label**, so they cannot see a hidden field drawn without one;
  the bindings' tests, which look for the value itself, hold one document, not every shape of one.

### D22. A replica does not start because another was starting at once

*How it arises:* every start makes the schema, by statements written to be run again on a database
that has what they make — `CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, and through
`0.15.0` a trigger dropped and made again (B3) — and never safe beside themselves. Two replicas
starting at once both find a table missing and both make it, or both replace one function, and one
can be refused — a race, whose loser fails at whichever statement the two met on: for example
`duplicate key value violates unique constraint "pg_type_typname_nsp_index"` on a new database,
`trigger "form_versions_immutable" for relation "form_versions" already exists` or
`tuple concurrently updated` on one already made, `"pg_class_relname_nsp_index"` on one being
upgraded. That start fails, and its replica serves nobody. In every release from `0.1.0`, whose
start already had those statements — read from each tag, not run against it — and this release's own
upgrade notes advised exactly that case, every replica upgraded together
([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).

*Severity:* with every replica started at once — a first deployment, an upgrade of all of them — one
of two can be down until something starts it again. No data is lost or altered: each statement commits
alone or not at all, and what a failed start left unmade the next start makes. An orchestrator that
restarts a failed replica hides it; one that does not leaves the deployment on fewer replicas than it
asked for.

*Constraint:* a start takes a lock every start waits on — an advisory lock of the session, on a
connection it reserves for the whole schema — and lets it go when the schema is made, so starts take
turns; each statement still commits on its own, so a start holds no table's lock past its statement
(0272). Held by `concurrent-starts.integration.test.ts`: two starts at once on a new database, on one
already made and, through `openDatabase`, on one in `0.15.0`'s shape, three rounds each, each case
failing before the lock with an error above; and no advisory lock left once both have started —
with the release taken out, the second start waited until the case timed out.

*Residual:* a start waits for the whole of another's: on the first start of 0271, for as long as the
reading of every draft takes, measured at 7.0–8.4 s for 100,000 drafts. A `statement_timeout` set on
the server's role ends a start that waits longer than it. **Behind a connection pooler that hands out
a server connection per transaction**, the lock and its release can land on different server
connections: the lock then stays with the one it was taken on until the pooler closes it, and every
later start waits for it — not run. A replica of `0.15.0` or earlier takes no lock, so during a
rolling upgrade an old replica restarting as a new one starts can still meet it. **A start cut off
from the database** — its host gone, the network split — leaves its session, and the lock, on the
server until TCP keepalive finds the client gone: about two hours by the operating system's default,
since `tcp_keepalives_idle` is 0 unless a deployment sets it, and every start waits that long. A
connection closed takes its lock with it at once. Read from PostgreSQL's documentation, not run.

### D23. An upgrade does not start because a form's access holds a value the database refuses

*How it arises:* a database first made by `0.1.0` has `forms.access_submit` with no check, and every
release from `0.2.0` through `0.15.0` kept whatever was written there around the server — by hand, by
a migration, by a fixture — such as `'Public'` (C2). The first start of `0.16.0` or later
gives the column the check a newer database has, which refuses that row, and the start is refused:
its replica serves nobody.

*Severity:* with one replica, the deployment does not come up on the new release until somebody
corrects the value or starts the release before again; with replicas of the release before still
running, they go on serving, as before. No data is lost or altered, and going back is unaffected:
the check is added, and validated, by one statement, which PostgreSQL refuses whole, so the refused
start leaves the database exactly as it found it — no check left behind to refuse the release
before's writes to that row, and the value unchanged, read as private as before. An orchestrator
restarting the replica meets the same refusal each time until the value is corrected.

*Constraint:* the refusal names the forms, by path, in `UnknownFormAccessError` — every one in
`paths`, the first few and a count of the rest in the message — with PostgreSQL's refusal as its
`cause` and the address of the section of `MIGRATIONS.md` to read, which gives the query that finds
such a value before an upgrade and two ways to correct one — the access route on a replica of the
release before, sending the form's allowlist again, or an `UPDATE`
([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)). Held by
`form-access-check.integration.test.ts`, on real PostgreSQL: on a database holding `'Public'` and
`'everyone'` beside a form open to the public, the start is refused naming the two, in `paths` and
in the message, and not the open one; it leaves no check and every value, and an `UPDATE` of the
row's `current_version_id`, the write a publish of the release before makes, goes through; after one
is corrected by the write `PUT /f/:path/access` makes and the other by hand, the start makes the
check, validated, and the allowlist sent again is kept. Before, the start added the check `NOT
VALID` and validated it after, and a refused start left it behind: the refused start's case failed
on it. By `form-access-upgrade.test.ts`, with no database: a failure of that statement that is not
this check's refusal — a connection lost, a lock not had in time, another check — is passed on as it
came, not named as a stray access; a failure reading the forms after the refusal leaves the refusal
the cause, with `paths` `undefined`, the failure kept as `unread` and named in the message by its
code, never its words, which name the database's address; the message names the forms, cut short
with a count, names none where none is left, and its address's anchor stands above this section's
heading in `MIGRATIONS.md`, with no other target of that name. By `access-route.test.ts`, that this
release's route clears an allowlist it is not sent, which a public form then shows by taking a
response from any site, and keeps and enforces one sent again. The advice to send it again is for
the route of the release being upgraded from, which is the same in every release from `0.2.0`
through `0.15.0` — read from each tag's `setFormAccess`, which writes `allowedOrigins ?? null`, and
its route, which passes the list only when sent — not run against them. What that route writes to
the audit log for a cleared list says `unchanged` on each of those releases, a known anomaly in the
SOUP declaration; this release's says what the access became and was, and commits with the change
(C2).

*Residual:* the upgrade of such a deployment needs a person, and one upgraded unattended stays on
the release before, or down, until somebody acts. The error is thrown from `openDatabase`, which the
image's process awaits at the top of `main.ts`, so the process stops on it — read from the code,
not run. While the first start adds the check it holds back every read and every write of `forms` —
every request that opens, submits to or publishes a form — measured at 14–24 ms for 100,000 forms on
PostgreSQL 17.11. The message's address is to `main` in the repository, by an anchor
`MIGRATIONS.md` sets: a test holds the anchor to the section in the file, and GitHub's rendering of
it was seen through GitHub's own Markdown API, not by opening the page.

### D24. A question somebody added to a form is not on it

*How it arises:* a form with an arrangement draws what the arrangement places and nothing else. A
question that was added in the builder's list, a copy or a block, went into the model alone. One that was moved out of a
group the arrangement draws whole, and those of such a group when it was taken apart, had been drawn by the group and by nothing
else. From `0.2.0` through `0.18.0` the builder said "Added", "Moved" or "kept", showed the question in its list, and named it as
left out only in the arrangement's pane. The form was published without it.

*Severity:* the answer is never asked for, and nobody who fills the form in can tell. Where the
question has to be answered, no response is accepted at all, which is loud. Where it has not, the
responses lack it silently, and what was not asked cannot be recovered.

*Constraint:* what is added to the model is placed in every arrangement the form has, and what is moved or unwrapped in
every one that drew it, in the same edit ([0319](../decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)),
held by `placement.test.ts` and `move.test.ts` in `packages/builder-core/src`, which failed on the builder as it was. The
arrangement's pane goes on naming what the arrangement leaves out.

*Residual:* a list draws its own questions, so one that is added to a list the arrangement leaves out, or
moved into it, is not on the form, as the list is not. The arrangement's pane names the list. And a document that is written by hand, by a model or by a host through
`session.replaceDocument` may still leave a question out, and so may an author who takes it out of the arrangement. A layout is
allowed to, a print layout for one, so neither the validator nor the publish says anything about it. One that places nothing draws nothing, and its
pane in the builders says the opposite, that the form then follows the order of the model.

### D25. A command in the builder is done to another question than the one that was moved

*How it arises:* the builder marks the item a key is about. In the arrangement an item was known by
its place, and in the list a question by its path. After a move, the place or the path was another
item's, or nobody's, and the mark stood on a neighbour. From `0.2.0` through `0.18.0`, pressing Delete after a
move then took that neighbour out: out of the arrangement there, and out of the form in the list
where the question had gone into another group or page.

*Severity:* the wrong question leaves the form. The builder says by name what it removed, the row is gone from the list, and
one undo brings it back. Who does not look publishes a form that lacks it, with the consequences of D24.

*Constraint:* what was moved is what is marked and has the focus, by the pointer and by the keyboard
alike, and after an undo of the move ([0319](../decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)).
Both builders' tests drag an item, press Delete and compare what is left; they failed on the builder as it was.

*Residual:* two items of an arrangement that are the same in everything, two codes of one answer for one, are not
told apart. Where one is moved past the other the mark stands on the other, and Delete takes that one out.

## E — Provenance is lost

### E1. A submission cannot be joined to the schema that produced it

*Constraint:* a real foreign key with `ON DELETE RESTRICT`
([0024](../decisions/0024-postgres-over-mongodb.md)), so orphaning is
structurally impossible rather than discouraged. Verified against a real
PostgreSQL instance rather than a mock.

*Residual:* none known at the database level.

### E2. A submission is silently migrated to a newer schema

*Constraint:* **submissions never migrate.** They stay bound to the exact
version that produced them, which is the property that makes an old submission
auditable at all. Only *drafts* migrate, and only on resume
([0027](../decisions/0027-lazy-draft-migration.md)).

*Residual:* none known.

### E3. A change that breaks stored data is classified as harmless

*How it arises:* `diffSchemas` reports a severity, and the draft-migration path
trusts it. A wrong answer here corrupts data quietly. **And there is a worse answer
than a wrong severity, which this entry did not describe until it was found: no
answer at all.** The function compared a field's identity, its type and its
`required` flag and nothing else, so an option withdrawn from a radio, a bound
halved, a rule added, a catalogue rewritten and a layout rearranged each produced
an EMPTY list — two materially different documents diffing to "nothing changed".
The option case is the one that loses data outright: a submission holding `"post"`
against a radio that no longer offers it carries a value outside the document's own
vocabulary.

*Constraint:* the diff walks **data paths** rather than the document tree
([0015](../decisions/0015-diff-before-server.md)). An adversarial review found
the critical defect in the first implementation — blindness to changes inside
nested containers, which would have classified a breaking change as compatible.
It was fixed and is covered by tests.

Every area of the document now has a comparator — options, bounds and patterns,
rules, catalogues, layouts, the form's own name and id — and **anything without one
is still reported**: a field property nobody compared as `field.changed`, a top-level
section nobody compared as `document.changed`, both `lossy`, because a change nobody
examined must not be called harmless
([0108](../decisions/0108-the-diff-reports-everything-that-changed.md)).
`packages/spec/src/diff.test.ts` holds fourteen edits against the kind and severity
each must be answered with, **and a case that none of them reaches either backstop** —
without which one catch-all would satisfy the whole table while classifying nothing.
Thirteen mutations were observed reddening their own cases; a fourteenth reddened
nothing and found dead code, which was removed.

*Residual:* this function is load-bearing for data integrity and is the place
where a future defect would be most costly. A manufacturer should treat it as a
focus area for their own verification. Three limits are known and deliberate.
**Every rule change is reported `lossy`, including ones that cost nothing**: deciding
otherwise means evaluating the rule against the data, which is the engine's work and
would make a pure comparison depend on a submission. **A rule has no id**, so identity
is its target, kind and code, and a rule moved between two targets reads as one removed
and one added. **The rename translation is textual**, because `@formancy/spec` is below
`@formancy/expressions` in the layering and carries no CEL parser; it is written to fail
towards "changed", so a substitution that is wrong reports a change rather than hiding
one.

**The admin says each reported change in a sentence before a publish**, and how many of the newest 200 responses the new version would
no longer accept ([0306](../decisions/0306-publishing-says-first-what-it-comes-to.md)). A kind of change without a sentence is said in the
diff's own words, and `apps/admin/src/change-words.test.ts` reads the kinds out of the diff's source and fails for one that has none.
*Residual:* the responses are an estimate. Older ones are not tried, nor all of the newest 200 where a second is not enough; a `check` is
taken as passed, and a list from a source is not asked. And **the diff reports neither another order of the questions or of an
option's list nor what page a question stands on, nor a page's own name**, which it holds to cost no answer
([0015](../decisions/0015-diff-before-server.md)): the admin says those itself, and another reader of the diff is told nothing.

### E4. One author's published form is replaced by another's without either being told

*How it arises:* two people open the same form in a builder. Both publish. The
second publish wins and nothing says the first ever happened. Because a
published version is immutable, the first author's document is **not destroyed**
— it is still a version, still readable, and every submission bound to it still
resolves ([0025](../decisions/0025-immutability-in-the-database.md)). What is
lost is that anybody noticed: `forms.current_version_id` moved past it, and the
first author's next page load shows a form they did not write, with nothing
saying why.

That the data survives is what makes this worth an entry. Nothing surfaces to
prompt the question, so the only signal is an author's memory of what they
wrote.

*Constraint:* a publish may **declare the version it opened**, and one declaring
a version that has since been replaced is refused with the current schema
attached, so the author sees what changed rather than being told no
([0092](../decisions/0092-publishing-declares-what-it-opened.md)). Declaring is
optional by design — a script composes a document rather than opening one — so
the guarantee is available to any client that opens a version, and the builder
does.

**The admin could lose what it declares.** In `0.17.0`, whose image is the first to carry it, a form that did not
load opened as a new one, with the template in it and "never published" over it: after a fault of the server's, a lost
connection, or a "not found" from a proxy whose server was starting again. Publishing that declared no version, since none
had been opened, and the server put it in the place of the form people were filling in. The admin of `0.18.0`
says that the form could not be loaded and offers nothing to publish. It also asks for a form once, however often somebody goes away and comes back before the answer is
there, since a second answer would replace what they had typed since the first and the version it declares. Verified by
*a form that does not load is no new form* and *is loaded once, whatever is pressed meanwhile* in
`apps/admin/src/workspace.test.tsx`; the first failed before.

**A form that is begun has opened no version, and says that.** Two people who begin a form at one path are the same hazard:
in `0.17.0` the second to publish declared nothing, and their form became the next version of the first one's. A publish can
declare that there is no form yet, and is refused once there is one
([0298](../decisions/0298-a-new-form-in-the-admin-is-named-and-starts-from-a-template.md)); the admin of `0.18.0`
declares that or a version at every publish. A script that declares neither still publishes over what is there. Verified by
*a form that is begun says that there is none, and is refused once there is* in
`packages/server-core/src/use-cases.test.ts` and *nor does it replace one that came there first, and it can go elsewhere* in
`apps/admin/src/new-form.test.tsx`; both failed before.

**Refused, the author had no way on in the admin** but to load the page again and lose what they had written, which is this hazard
turned round. Since 2026-12-25 it shows what the other author changed and what publishing one's own would change against that, and
one publishes over it, goes on with the other's, or neither
([0306](../decisions/0306-publishing-says-first-what-it-comes-to.md)). One's own is set aside then and can be had back. Publishing over it declares the version that was shown, so a
third publish in between is refused as well, and shown. So the other's work can still be undone here, by somebody who has read that
it would be. Verified by *a form that somebody else has published meanwhile* in `apps/admin/src/publish-preview.test.tsx`.

Two more clients declare now, and both are ones where the author is not
watching. `@formancy/mcp`'s `publish_form` takes a `basedOn` hash and sends it
with the publish, as the builder does, so the server refuses the publish when the
form has moved past it, and `propose_form_edit` is what hands an agent that hash
along with what its edit would cost. Inside a builder the same rule holds against
the session rather than the server: an edit proposed by a model is refused if the
document changed while it sat on screen
([0109](../decisions/0109-an-ai-edit-is-reviewed-before-it-lands.md)).

**Through `0.14.0` the MCP half of that paragraph was not true.** From `0.4.0`,
`publish_form` compared the hash itself, with a version it read first, and then
published without declaring it, so another author's publish landing between that
read and the write was replaced with `ok: true` and nothing said — this hazard,
through the client the paragraph named as a defence against it. It was reachable
only where MCP could publish at all: with a session token in `FORMANCY_API_KEY`,
for the fifteen minutes it lives, since MCP sent a key where the server does not
read one (SOUP-DECLARATION, *Known anomalies*). `packages/mcp/src/real-server.test.ts`
now runs `publish_form` against a real server: with another author's publish landing
after MCP's last request and before the server starts on the agent's, with one
landing between the agent's proposal and its publish, and with an empty `basedOn`, each is refused and
the other author's version stays current; with nothing published at the path, it is
refused and nothing is created. The race case failed on the code before the fix, the
agent's document published over theirs with `ok: true`, and so did the empty
`basedOn` on the fix's first version, which sent it as a header the server reads as
none ([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

*Residual:* **a client that does not declare still overwrites silently**, and
that is deliberate: a non-interactive publisher has no version to declare — and
`basedOn` is optional for the same reason, since a form created for the first
time has nothing to be based on. An agent can therefore still lose an update by
omitting it, and what is done about that is the tool's description, which is
the only lever the protocol gives. A manufacturer whose process requires that
no published form can be replaced unnoticed must either restrict publishing to
clients that declare, or restrict `form.publish` to one role. There is also
**no merge** — the refusal shows the difference and a person decides. Nothing
detects two authors editing concurrently *before* one of them publishes.

**The server's comparison is made good by its write**
([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).
From `0.3.0` through `0.14.0` it was not: a publish read the current version,
compared, did more work — the form's versions listed, the next number taken, the
form's examples run — and then wrote, moving the current version unconditionally,
so a publish landing in that span was replaced although the replacing one declared
its base, and answered `201`; on PostgreSQL, one landing after the number was taken
was a `500` from the unique version index instead (SOUP-DECLARATION, *Known
anomalies*). Now the storage writes the version only while the form still points at
the version the publish read — on PostgreSQL a conditional `UPDATE` of the form's
row, before the version is inserted — and says whether it wrote; a publish overtaken
in between starts again from a fresh read and meets the constraint above, refused
with the version that is current. A publish declaring nothing lands as the next
version, as the residual above says it may, and is refused `409` only when another
publish of the form lands on every one of the server's attempts, which are bounded.
`packages/server-core/src/publish-race.test.ts` places another publish just after each
read in the span, on the memory storage, and
`packages/server/src/publish-race.integration.test.ts` does the same through
`POST /forms` against real PostgreSQL, and holds another publish's transaction open on
the form's row while the write waits on it; both failed on the code before the fix,
with the overwrite and with the `500`s. The write is made at `READ COMMITTED` rather
than at the session's default level, and the waiting cases run again with the
deployment's sessions at `REPEATABLE READ` and at `SERIALIZABLE`, where without it
both writes that waited on a commit failed with `40001`, a `500`. 0266 named the level
on the publish's transaction; every connection the server writes on now asks for it as
it starts instead, which PostgreSQL ranks above every default a deployment can set, and
the server asks one connection, once, at start, whether it got it, and refuses to start
if not ([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)).
What it does not reach: that is a trade. The publish is now right at a stricter default
only because the connection asked for the level, where 0266's level, named on the
transaction, held whatever the session said — behind a connection pooler that drops
the parameter in front of a default made stricter after the start check, on a
connection a login trigger made after start sets, or one another of a pooler's clients
set. With the parameter taken off the pool and the storage's refusal with it,
`publish-race.integration.test.ts` failed its two cases waiting on a commit at both
stricter levels, four in all. The storage's port
also offers `setCurrentVersion` and `insertVersion`, which move a form or add a version
without the condition. Nothing in the server calls them; a revert, an import or an
unpublish written over them would open the same span for itself, and a manufacturer
adding one should treat it as a change to this constraint. A deployment implementing
`Storage` itself carries the condition only if its `publishVersion` does
(`MIGRATIONS.md`).

**An MCP older than the server's spec can publish over a newer form unseen.** Given
a `basedOn` from `get_form` for a form in a spec version it cannot read, it
publishes a document in its own older version, and the server takes it if nothing
moved; `propose_form_edit` refuses to compare against a document it cannot read,
so the person was shown no change list, and what the newer version said that the
older cannot is gone from the current version, though still stored in the
version before it. Through `0.14.0` MCP refused this, because it could not hash the
document; nothing refuses it now (0264).

---

### E5. A document declares a spec version its readers cannot read

*How it arises:* the spec version is a reader contract — a reader pinned to a version refuses
a document using a construct from a later one ([0051](../decisions/0051-spec-2-adds-types.md)).
The validator enforces the other side, refusing a construct newer than the version a document
declares. If it attributes a construct to the wrong version, it accepts a document that says
version N and that no version N reader can read: published, characterised as version N, and
refused by the reader a manufacturer pinned.

This happened in the code, and was found before it shipped: the version a **field type**
arrived in was computed as "1, else 2, else 3", which answered 3 for every type newer than
version 2. A version 3 document carrying a version 4 `ranking` was accepted
([0138](../decisions/0138-a-ranking-stores-the-order-chosen.md)). The widget check had had the
same shape and been fixed for widgets alone.

*Constraint:* each kind of construct is now attributed from each version's own list —
`SPEC_1_FIELD_TYPES`, `SPEC_2_FIELD_TYPES`, `SPEC_3_FIELD_TYPES`, and the widget and
property checks beside them. Asserted per construct: a version 3 document carrying a ranking
is refused and told version 4 (`packages/spec/src/ranking.test.ts`), and the migration guide's
section for each version is checked to name exactly that version's additions
(`apps/docs/src/claims.test.ts`).

*Residual:* **the newest version is the fallback in the check itself.** A construct in no
version's list would be attributed to version 4. Since version 4 froze, that is guarded from
outside: `packages/spec/src/spec-version.test.ts` fails when a field type or widget is in no
version's list, so a new one cannot be added without opening the next version and its list
([0140](../decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)); version 5 added
no type or widget, and froze with none ([0201](../decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)).

Properties, rule kinds and layout kinds had no such check until 2026-10-09: each was gated
by a line somebody remembered, a rule kind outside version 2's list was taken to be version
3's and a layout kind outside version 1's to be version 2's, and two version 2 properties —
`columns` on a repeater and `span` on a layout node — were never gated by name: a version 1
document carrying one was refused only through what carries it, the `datagrid` widget or the
`table`, or by a structural rule that said nothing about versions. Every one
of them now has its version in one ledger, keyed by the TypeScript type that lists them, so a
property added to `FieldDef` without a version is a compile error; `packages/spec/src/
version-ledger.test.ts` derives what a document may say from the document schema, requires
each to have a version, and requires the check to refuse it one version earlier
([0145](../decisions/0145-a-version-for-everything-a-document-can-say.md)). Watched failing
with the property gate removed, with a property added to the type alone, and with one added
to the schema alone. What it does not reach are the keys *inside* a property's value — a
datagrid column's, an option image's — which arrived with the property that holds them and
are compared with nothing.

**What a rule calls is a version too, and the validator cannot read it.** A rule's expression
is one string to `@formancy/spec`, which parses no CEL, so a version 6 document calling what
version 7 added validated: `roundSignificant`, `round` with a mode and `dec` with digits, which
0.14.0 refuses when the engine is built, and `dec` of a number, which 0.14.0 accepts and fails
at every evaluation. `callVersionErrors` in `@formancy/core/authoring` names each such call as
the validator names a later property, `version.call`, and the publish refuses it as
`invalid_schema`, MCP's `validate_form` reports it and a model's run sends it back
([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).
`hasRole`, which version 7 added and 0.14.0 refuses when the engine is built, is named the same
way, whatever it is handed, since no version 6 overload exists
([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)).
Verified by `packages/core/src/call-versions.test.ts`, which failed against a check reading
only the engine's declarations, only the strict ones, ignoring the version, or without
`dec(double)`, and fails when a kind's allow-list gains a name the check does not know the
version of — as it did when `hasRole` joined the allow-list, and with `hasRole(string)` left out
of `ADDED_CALLS`; and by `packages/server-core/src/use-cases.test.ts`,
`packages/mcp/src/tools.test.ts` and `packages/builder-core/src/authoring.test.ts`, each of
which failed before its gate called the check.

The engine compiles a document's rules for the version it declares, without what a later one
added, and the check refuses a call that does not compile alone for that version, both reading
one table, `ADDED_CALLS` in `@formancy/expressions`. So a version 6 document a version 6 reader
cannot read is refused at publish, and one already stored — not checked again
([0025](../decisions/0025-immutability-in-the-database.md)) — is worked out as 0.14.0 worked it
out: its `dec` of a number fails at every evaluation, a `visible` or `disabled` rule failing
open, a `validate` rule refusing every response, a `required` or `skip` rule not applying and a
computed field holding nothing, where reading the call would have hidden a field and cleared
its answer, or accepted a response that version refused. Verified by
`packages/core/src/added-calls.test.ts`, each kind in version 6 and in version 7, in the
browser and in the replay, every case failing with the engine ignoring the version, and by
`packages/expressions/src/added-calls.test.ts`, each signature in the table absent below its
version. *Residual:* a call is told by the types the checker gave its arguments, read with the
fields declared as the model says, and `dec` of a value typed `dyn` compiles for version 6, so
`dec` of a value nothing types — a row's member, a group's, `dyn()`, any field in a rule that
compares a field with null — is published, and fails at every evaluation as on 0.14.0: the
author is told by a rule that does nothing, not by the publish. A new overload is gated only if
it is registered from its version through the table; one registered for every version is a call
no version 6 reader has, and nothing here would see it.

## What a manufacturer must do with this

1. Map each entry onto a hazardous situation in the device, or record that it
   cannot produce one.
2. Pay particular attention to **A5** (visibility rules fail open), **C2** (no
   tenant boundary), **D3** (patterns stored before the publish-time check were never analysed) and the
   pre-release package versions. These are the entries where the residual risk
   is real rather than theoretical. Note which *spec* version you are
   characterising: `"1"` ([0042](../decisions/0042-freeze-the-spec.md)), `"2"`
   ([0051](../decisions/0051-spec-2-adds-types.md)) and `"3"`
   ([0088](../decisions/0088-spec-3-freezes-with-four-constructs.md)) are all
   frozen, so stored data written against any of them has a settled shape — and so is
   `"4"` ([0140](../decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)), which 0.4.0 first releases. Version `"5"` is frozen too, and first
   released with 0.8.0 ([0201](../decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)), and `"6"` frozen and first
   released with 0.14.0 ([0239](../decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)), and `"7"` frozen and first
   released with 0.15.0, which writes it ([0269](../decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)). Otherwise it is the software that is still moving.
3. Decide whether automated accessibility checking is sufficient evidence for
   the device's intended users, and plan a manual audit if it is not.
4. Treat the 118 known CEL corpus failures as a functional limitation to be
   assessed against the expressions the device's forms actually use.

## Starter-template suitability

Gallery language input is mapped to the three supported locale literals before
translation lookup, and editor-link parameters are URI-encoded. An unexpected DOM
value must not crash the gallery or change another query parameter. The site test
injects such a value and checks both card and preview editor links; it failed with
an undefined translation lookup before the runtime validation was added.

*How it arises:* a general-purpose template is treated as an approved clinical,
legal or organisation-specific form because it can be imported and passes validation.

*Constraint:* catalogue adaptation notes identify decisions the host must make;
healthcare entries are administrative and include no clinical scores or triage rules.
Samples remain separate from form documents and the gallery and playground start
blank. `apps/docs/src/templates.test.ts` checks samples and scenarios against the
engine; the UI tests check that fictional sample names do not appear as defaults.

*Residual:* those tests establish the specified software behaviour, not the
appropriateness, completeness or translation accuracy of a real deployment's
questions. The adopting organisation must review the chosen content and workflow.
