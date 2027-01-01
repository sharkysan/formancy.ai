# Versioning and migration policy

## Two version lines, on purpose

**Package versions** (`@formancy/*`) move together as one number. Before 1.0,
breaking changes may land in minor releases; every one is documented here with
what changed, why, and how to move.

**The spec version** (`specVersion` inside every form document) is independent
of package versions, because it is the artifact with real switching costs:
your forms and your submissions are written against it. Packages 0.9 and 1.4
can both speak spec `"1"`.

## Spec version 7 is FROZEN

Spec `"7"` is frozen as of 2026-12-18, with the `suggest` rule kind it was opened for and what
joined it while it was open, and is the version this package writes: a new document declares it,
and `upgradeSpecVersion` moves an older one to it unchanged but for the version line. It is first
released with `0.15.0`. No version is open: version 8 opens when a construct needs one
([0269](docs/decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md), [0249](docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).

It is a superset of version 6 and removes nothing, and adds rule kinds, properties and calls in a
rule — no field type, widget or layout kind. A reader pinned to spec 6, which 0.14.0 is,
**refuses** a version 7 document rather than ignoring the part it does not know, as at every
version before it ([0051](docs/decisions/0051-spec-2-adds-types.md)): upgrade the readers before
the documents.

### What version 7 added

- The `suggest` rule kind: its expression's result fills the field in a new form, and follows what
  it reads, until somebody answers the field — from the first value written there, even the one
  suggested and even an empty one, the rule leaves it alone. A form opened from a value handed in
  — a draft, a prefill, the server's replay of a submission — is not filled, so a suggested value
  the person kept reaches the server as an answer they gave. A field shown again after its hiding
  cleared it is filled again. It is refused on a field in a repeater's rows, on a group or a
  repeater, on a static field, on one with a `default` or a `computed` rule or inside one a
  computed rule writes whole, and in a document declaring a version below 7
  ([0249](docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
- Two `suggest` rules that read each other's field, with nothing else in a loop with them, are a
  pair, the one loop a form may have: whichever of the two is typed fills the other, every time,
  and only one of them is filled at a time. Every other loop through a suggestion is refused, as
  before. A pair handed in with both values keeps both, agreeing or not; that they agree is a
  `validate` rule for the author to write
  ([0250](docs/decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)). An engine
  before it refuses such a document as a cycle.
- `optionsReads` on a `select` or `selectboxes` with an `optionsSource`: the data paths of other
  answers its source is told, written as a rule's target is. Every request to the source carries
  them as `answers`, keyed as written, from the field's own row, and the server's `members` is asked
  with the same answers. A source that reads nothing from `answers` offers what it offered before,
  and an adapter's `members` that ignores its second argument checks what it checked before
  ([0252](docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
  When a person changes one of those answers, the choice already made from the list is cleared in
  the same change, and a list reading another that reads it, directly or through other lists, is
  refused
  ([0253](docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
- `grouping` and `decimals` on a `number` field: how its answer is shown and typed — `1'234.50` —
  and never what is stored. A person's answer is shown with every digit, padded to the places; only
  a value a computed rule writes is rounded, where it is shown. Either is refused beside a widget,
  and in a document declaring a version below 7
  ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
- In a rule, `dec` of a number — `dec(price)`, the decimal it prints as, and `dec(price, 15)`, its
  first fifteen significant digits — `round` with a rounding mode, `"half-away-from-zero"` or
  `"half-even"`, and `roundSignificant`. A call to one in a document declaring a version below 7 is
  refused at publish, naming the call: 0.14.0 refuses the last two and `dec` with digits when the
  engine is built, and fails `dec(price)` at every evaluation
  ([0255](docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).
- In a rule, `hasRole("reviewer")`: whether whoever is filling the form in holds a role, as the
  host says through `capabilities.roles`. A document calling it is refused by an engine whose host
  passes no `roles`, so a server that passes none refuses to publish it: `@formancy/server` among
  them unless `createApp` is given `senderRoles`, which its image is not
  ([0263](docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)). A call to
  it in a document declaring a version below 7 is refused at publish, naming the
  call, and does not compile for that version: 0.14.0 refuses it when the engine is built
  ([0261](docs/decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)).
- The `offered` rule kind and its `option`: one of the options a dropdown, a radio group or a list
  of ticks lists itself, on offer while the expression holds and withdrawn from what can be newly
  chosen while it does not. A value already chosen stays, and is stored, submitted and accepted
  whether it is on offer or not. `option` is required on an offered rule and refused on any other;
  a value the field does not list itself, a field with a source, a ranking, a matrix and a field in
  a repeater's rows are refused at publish, and a field carries one offered rule per option. One
  calling `hasRole` needs `roles` wherever the document is built, as any rule calling it does, so a
  server passing none — `@formancy/server` given no `senderRoles` — refuses to publish it
  ([0262](docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

### What upgrading to version 7 costs you

As for version 6: **every reader of your forms has to speak version 7** before your documents
do. A deployment pinning `@formancy/*` at `0.14.0` or earlier anywhere — a server, a mobile build,
a partner's embedded renderer — refuses a version 7 document, loudly, whether or not it uses
anything version 7 added, and the builder writes 7 for every new form. Upgrade the readers first.

**Moving a document to version 7 is one line, and for one rule it changes what the rule does.**
The engine compiles a document's rules for the version it declares, so a version 6 rule calling
`dec` of a number fails at every evaluation, on this release as on `0.14.0`; moved to 7, the same
rule works and does what it says. *A version 6 rule calling `dec` of a number is refused at
publish*, below, says how to find one and what changes once it works.

**A document calling `hasRole`**, in any rule, an `offered` rule's among them, needs the viewer's
roles wherever it is built, so upgrading the readers is not enough for it: every host building it
passes `roles`, and `@formancy/server` is given `senderRoles`, without which it refuses to publish
it.

Nothing stored converts: a version 6 document means what it meant, and a submission stores the
answers it was given, whether a person typed them or kept what a rule suggested, and whether an
`offered` rule withdraws one of them now or not. A `number` answer
is the number it always was, whatever its field shows. A submission stays bound to the version it
was collected under.

## Spec version 6 is FROZEN

Spec `"6"` is frozen as of 2026-11-16, with the property it was opened for. It is first released
with `0.14.0`, which writes it. Version 7, opened by the next construct that needed one, is frozen
above ([0239](docs/decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md), [0238](docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

It is a superset of version 5 and removes nothing, and adds one property only — no field type,
widget, rule kind or layout kind. A reader pinned to spec 5, which every release up to 0.13.0 is,
**refuses** a version 6 document rather than ignoring the part it does not know, as at every
version before it ([0051](docs/decisions/0051-spec-2-adds-types.md)): upgrade the readers before
the documents.

### What version 6 added

- `precision` on a `time` or `datetime` field — how many digits follow the seconds in the
  answer, 0 to 9, counted as a database counts them in `timestamp(p)`, so that a form can say
  what its storage keeps. Absent, the shape is version 5's; `0` and up give a typed control. A
  version 5 document carrying one is refused, naming the property. Changing or removing it on a
  published form is a lossy change in the diff, because every answer's width changes with it;
  submissions already stored are never converted
  ([0238](docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

**Giving an existing field a precision** means writing what compares with it at the new width:
its `earliest`, `latest` and `default`, and the literals in rules that compare it, as
`opens > "09:00:00.000"` rather than `"09:00"`, and every field it is compared with at the same
precision. The validator refuses a bound at another width and the engine a default, each naming
how an answer at the width is written. A publish refuses a rule: one comparing text not at the
width is told how the text is written there, and on a date and time, where the text is an instant,
that both sides can go through `timestamp()`; one comparing two fields of different widths is told
both widths and what to write for those two kinds — one precision for two fields of one type, and
`timestamp()` too for two dates and times; nothing for a date against a date and time, since which
day an instant falls on depends on a zone, nor for a time against either, since a time of day
names no day; and `timestamp()` nowhere else. One comparing `""` is told the test that asks
whether the field was answered, or for `==`, whether it was not. A rule comparing through a list
rule's own variable, `steps.all(s, s.at >= startedAt)`, is the one it does not see. On a date and
time, the field then also refuses an answer on a day the calendar does not have, which it
accepted before.

### What upgrading to version 6 costs you

As for version 5: **every reader of your forms has to speak version 6** before your documents
do. A deployment pinning `@formancy/*` at `0.13.0` or earlier anywhere — a server, a mobile build,
a partner's embedded renderer — refuses a version 6 document, loudly, whether or not it uses
`precision`, and the builder writes 6 for every new form. Upgrade the readers first.

A field without a `precision` is version 5's in its answers, its control and its checks. Nothing
migrates submissions; a submission stays bound to the version it was collected under, and changing
a field's precision leaves the answers already stored at the width they were written in, so an
export or a sort across that change mixes two widths.

## Spec version 5 is FROZEN

Spec `"5"` is frozen as of 2026-10-27, with the batch it was opened for. It is first released with
`0.8.0`. Version 6, opened by the next construct that needed one as this record said it would be,
is frozen above
([0201](docs/decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md), [0194](docs/decisions/0194-spec-5-opens-with-a-fields-description.md)).

It is a superset of version 4 and removes nothing, and adds properties only — no field type,
widget, rule kind or layout kind. A reader pinned to spec 4, which every release up to 0.7.0 is,
**refuses** a version 5 document rather than ignoring the part it does not know, as at every
version before it ([0051](docs/decisions/0051-spec-2-adds-types.md)): upgrade the readers before
the documents.

### What version 5 added

- `description` on a field — help text under its question, read out with the control rather
  than as part of its name. Text, or a reference into the catalogue; on a group, a page or a
  repeater it describes the whole set. A version 4 document carrying one is refused, naming the
  property ([0194](docs/decisions/0194-spec-5-opens-with-a-fields-description.md)).
- `autocomplete` on a text, long text, number, date or choice field — the input purpose
  WCAG 1.3.5 asks a field about the person to say (`email`, `given-name`, `postal-code`), set on
  the control for a browser to fill. A closed list: the standard's purposes without the password
  and payment-card ones. A version 4 document carrying one is refused, naming the property
  ([0195](docs/decisions/0195-a-field-says-what-its-answer-is-for-autofill.md)).
- `placeholder` on a text, long text or number field — an example of the answer in the empty box,
  never instead of the label. Text, or a reference into the catalogue; on a masked field it
  replaces the drawn shape. A version 4 document carrying one is refused, naming the property
  ([0196](docs/decisions/0196-a-placeholder-is-an-example-never-the-label.md)).
- `default` on a text, long text, hidden, number, tick box, date, time, date and time or choice
  field — the answer a new form, a new row, or a field shown again after its hiding cleared it
  starts with, of the answer's own JSON type. Never applied to what is handed in. A document
  whose default its field would refuse is refused by the engine; a version 4 document carrying
  one is refused, naming the property ([0197](docs/decisions/0197-a-default-is-where-something-fresh-starts.md)).
- `message` on a `validate` rule — what the person reads while it fails, text or a reference into
  the catalogue, said for the rule's `code` in the form's language. Needs a `code`, which no other
  rule on the field may share when either has a message (`rule.codeShared`). A version 4 document
  carrying one is refused, naming the property ([0198](docs/decisions/0198-a-rule-says-its-own-message.md)).
- `exclusive` on an option of a `selectboxes` field — chosen alone or not at all. A list holding it
  with anything else is refused with the new code `exclusive`. On any other kind of field it is
  refused (`option.exclusiveNotAList`); a version 4 document carrying one is refused, naming the
  property ([0199](docs/decisions/0199-an-option-can-be-chosen-only-on-its-own.md)).
- `shuffle` on a `radio`, `selectboxes` or `ranking` field, and `keepPlace` on an option — shown in an
  order the engine chooses once from the injected `random()`, the anchored options where they are
  written. Presentation only; answers are stored in the written order. A shuffled form needs a
  capabilities source. A version 4 document carrying either is refused, naming the property
  ([0200](docs/decisions/0200-options-can-be-shown-in-a-shuffled-order.md)).

### What upgrading to version 5 costs you

As for version 4: **every reader of your forms has to speak version 5** before your documents
do. A deployment pinning `@formancy/*` at `0.7.0` or earlier anywhere — a server, a mobile build,
a partner's embedded renderer — refuses a version 5 document, loudly, and the builder writes 5.
Upgrade the readers first.

Two of its constructs ask something of a host as well as of a reader: a form with `shuffle` needs
a capabilities source even with no rules, since the order comes from the injected `random()`, and
the engine refuses to open a form whose `default` its own field would refuse. Nothing migrates
submissions; a submission stays bound to the version it was collected under.

## Spec version 4 is FROZEN

Spec `"4"` is frozen as of 2026-10-09, and first released with `0.4.0`. A document that
validates today will validate against every future release that speaks spec 4, save one that
keys a field or a matrix row `__proto__`, which no release could store an answer under
([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). Version 5,
opened by the next construct that needed one as 0140 said it would be, is frozen above
([0140](docs/decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)).

It is a superset of version 3 and removes nothing, so upgrading is the same single line
and `upgradeSpecVersion` still does nothing else. The direction that costs something is
the other one, exactly as before: a reader pinned to spec 3 **refuses** a version 4
document rather than ignoring the part it does not know
([0051](docs/decisions/0051-spec-2-adds-types.md)).

### What version 4 added

Two field types:

- `ranking` — options put in order. The answer is the chosen values in the order chosen,
  most preferred first, and an option nobody ranked is not in it; it starts empty rather
  than in the options' written order. `minItems` and `maxItems` bound how many are ranked,
  at least two options are required and no two may share a value. A version 3 reader refuses
  a document carrying one, and is told it needs version 4
  ([0138](docs/decisions/0138-a-ranking-stores-the-order-chosen.md)).
- `matrix` — one question asked of several `rows`, with the field's `options` as the columns
  every row shares. The answer is an object from row value to column value, holding the rows
  answered — `{}` untouched — and a required matrix needs every row. At least one row and two
  columns, no two sharing a value, and no pictures
  ([0139](docs/decisions/0139-a-matrix-answers-one-question-per-row.md)).

A picture on an option is refused on both, as it is in a dropdown: a ranking draws its options
as buttons and a matrix as columns of radios, and the ranking accepted a picture it never drew
when it first appeared in this source.

Two widgets, both on `number`:

- `rating` — stars, or a scale of numbers, between the field's `min` and `max`. An NPS
  question is this with `min: 0` and `max: 10`; it needs no name of its own.
- `slider` — a track to drag between the same two bounds.

And three properties:

- `step` — the granularity of a numeric answer, and the distance a slider moves. Counted
  from `min` when there is one and from zero when there is not, so `min: 2, step: 5`
  accepts 2, 7 and 12. A **field** property rather than widget configuration, because it
  says which values are valid and the server has to agree
  ([0104](docs/decisions/0104-spec-4-opens-with-a-widget-not-a-type.md)).
- `image` — on an option of a `radio` or `selectboxes` field, a picture shown with it:
  `{ "src": "…", "alt": "…" }`. Presentation: the answer is still the option's `value`. Not on a
  `select` or a tag picker, which cannot show one, so the document is refused if it asks
  ([0126](docs/decisions/0126-an-option-may-carry-a-picture.md)).
- `mask` — on a `text` field, the shape the answer is typed into: `9` a digit, `a` a
  letter, `*` either, and any other character written by the control. **The answer holds
  only what was typed**, so `(999) 999-9999` stores `5551234567`, and one that leaves a
  position empty is refused with the code `mask` — by the engine, so the server agrees
  ([0125](docs/decisions/0125-a-mask-stores-what-was-typed.md)). A property and not a widget
  for the reason `step` is one: it says which answers are valid.

**Both are widgets rather than types, and that is the design.** Each stores exactly what a
`number` field already stores, so the control differs and the answer does not. A construct
that changes the answer is a type, which is why `ranking` and `matrix` are: no other type
stores an order somebody chose, or an answer per row.

It is still a version, for the reason every widget is: the format is closed, so a version 3
reader does not shrug at `widget: "rating"` — it refuses the document. A version that
rendered the default control instead would collect the same answers and look entirely
correct, which is the silent failure the version line exists to prevent.

### What upgrading to version 4 costs you

As for version 3, and for the same reason: **every reader of your forms has to speak version
4** before your documents do. A deployment pinning `@formancy/*` at `0.3.0` anywhere — a
server, a mobile build, a partner's embedded renderer — refuses a version 4 document, loudly.
Upgrade the readers first.

Nothing migrates submissions. A submission stays bound to the version it was collected under.

## Spec version 3 is FROZEN

Spec `"3"` is frozen as of 2026-09-29, with the `0.3.0` release. A document that validates
today will validate against every future release that speaks spec 3, save one that keys a field
`__proto__`
([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

**Version 3 is a superset of version 2 and removes nothing.** Upgrading is the same one
line, and `upgradeSpecVersion` still does nothing else.

The direction that costs something is the other one. A reader pinned to spec 2 — `0.2.0`,
or anything built against it — **refuses** a version 3 document rather than ignoring the
part it does not know. That is deliberate and it is the whole point of the version line: a
reader that shrugged would render a form with a missing question and collect a submission
with a missing answer, which looks exactly like somebody leaving a field blank
([0051](docs/decisions/0051-spec-2-adds-types.md)).

### What version 3 added

One field type:

| Type | What it collects |
|---|---|
| `signature` | A mark somebody drew, as points, or their name as they typed it |

Two rule kinds:

| Kind | What it does |
|---|---|
| `check` | Asks the deployment about an answer — whether this email is registered, whether this reference exists. It names a check rather than carrying an expression, and the deployment answers it |
| `skip` | Walks past a page while its expression is true. Its target is the PAGE's key rather than a data path, because a page carries no answer of its own — and the fields on a skipped page are hidden, which is what keeps them out of validation ([0087](docs/decisions/0087-a-page-can-be-walked-past.md)) |

A check carries `check` (the name) and no `cel`, and may carry `code` and `runsOn` like a
`validate` rule. **A name and never an address**: a URL in a document is a deployment
detail frozen into a published version, and a way to make a server inside a private network
fetch something ([0086](docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)).

One widget:

| Widget | On | What it does |
|---|---|---|
| `tagpicker` | `selectboxes` | Several answers narrowed by typing and shown as chips. The answer is unchanged — an array of offered option values in the options' own order — which is why it is a widget and not a type |

`optionsSource` also widens to `selectboxes`, so a tag picker can be fed by the
deployment rather than by the document. That widening is itself a version: a
version 2 reader refuses the combination, so a document using it is not a version 2
document however version 2 the property looks on its own.

And two properties, both on `signature` alone:

| Property | What it does |
|---|---|
| `box` | The `[width, height]` the points are recorded in — a coordinate space, not pixels. It belongs to the field so that a stored answer can be redrawn at any size |
| `maxPoints` | How many points one answer may carry across all its strokes |

**A signature answer is points or a name, never both and never a picture**
([0083](docs/decisions/0083-a-signature-is-points-or-a-name.md)):

```jsonc
{ "drawn": [[[12, 40], [13, 41], [20, 55]]] }   // a mark
{ "typed": "Mara Lindqvist" }                   // a name
```

Points are whole numbers, because a submission is bound to a canonical hash and that hash
must not depend on how one browser rounded a pointer event. There is deliberately **no
stroke timing**: velocity is what makes a signature biometric, and biometric data is a
category nothing in this product is equipped to hold.

### What upgrading to version 3 costs you

Nothing inside the document, and one thing outside it: **every reader of your forms has to
speak version 3.** If a deployment pins `@formancy/*` at `0.2.0` anywhere — a server, a
mobile build, a partner's embedded renderer — upgrade those before the documents, not
after. The refusal is loud rather than silent, so you will know; the question is whether
you find out in a test or in production.

Nothing migrates submissions, as ever. A submission stays bound to the version it was
collected under.

## Spec version 2 is FROZEN

Spec `"2"` is frozen as of 2026-09-28, with the `0.2.0` beta. A document that validates
today will validate against every future release that speaks spec 2, save one that keys a field
`__proto__`
([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

**Version 2 is a superset of version 1 and removes nothing.** Upgrading a document is one
line — `specVersion: "1"` becomes `"2"` — and nothing rebinds: no key changes, no answer
moves, no submission is touched ([0051](docs/decisions/0051-spec-2-adds-types.md)).
`upgradeSpecVersion` does exactly that one line and is tested to change nothing else.

### What version 2 added

Five field types:

| Type | What it collects |
|---|---|
| `selectboxes` | Several answers from one list, in the options' own order |
| `time` | A wall clock with no zone, `HH:MM`, with `earliest`/`latest` bounds ([0067](docs/decisions/0067-a-temporal-answer-is-one-fixed-width-string.md)) |
| `datetime` | An instant in UTC, with the same bounds |
| `file` | Uploads, claimed inside the submission's transaction ([0055](docs/decisions/0055-files-are-claimed.md)) |
| `richtext` | A structured document, never HTML ([0052](docs/decisions/0052-richtext-is-not-html.md)) |

Three layout kinds — `table`, whose columns line up across every row and collapse to one
below 40rem; `tabs`; and `qrcode`, which shows a value and collects nothing
([0070](docs/decisions/0070-a-code-is-an-arrangement-not-a-field.md)).

Four widgets, under the `widget` property — the author says how a field should look and
nothing else, so each sits on a type whose stored value it leaves exactly alone
([0065](docs/decisions/0065-a-widget-is-authored-not-registered.md)): `toggle` on a
checkbox, `typeahead` on a select, `scanner` on a text field, and `datagrid` on a repeater,
configured by `columns` ([0066](docs/decisions/0066-a-widget-may-be-configured.md)).

And four properties: `earliest` and `latest` on the temporal types, `optionsSource` for a
list the deployment resolves rather than the document carrying it
([0077](docs/decisions/0077-options-may-come-from-a-named-source.md)), `span` on a node
inside a `table` ([0074](docs/decisions/0074-a-table-child-may-span.md)), and `columns`
beside a `datagrid`.

### A property is as much a version as a type

This is the part that catches people, and it caught us. `formancy.schema.json` is closed at
every level — `additionalProperties: false` at the root, `unevaluatedProperties: false` on
a field — so a reader that has never heard of `widget` does **not** ignore it. It answers
`Unknown property "widget"` and refuses the whole document: no field renders and nothing is
collected.

So a version 1 document may not carry `widget`, `optionsSource`, `earliest`, `latest`,
`span` or `columns`, even though every one of them is optional and adding one takes nothing
away. `validateSchema` says so by name, with the fix in the message, because the author
cannot see the reader that would refuse it. For `span` and `columns` it did not name the
property until 2026-10-09 — a version 1 document carrying one was refused through the `table`
or the `datagrid` widget that carries it. Every construct's version is now read from one
ledger that a test holds to this format, so the next property cannot be forgotten the way
those two were
([0145](docs/decisions/0145-a-version-for-everything-a-document-can-say.md)).

The consolation is that the failure is **loud**. A reader on the older version refuses the
document rather than rendering a field it does not understand and dropping the answer, which
is what would look like a field somebody left blank.

### What freezing 2 costs

**An async validator is now a spec 3 feature.** `runsOn` is in the format and enforced, so
*where* a check runs is answered; `async` is not, and `logicRule` is
`additionalProperties: false`, so a document carrying it is refused. It was deliberately not
reserved ahead of use: a property nothing reads validates and does nothing, and reserving it
would not have saved the bump anyway, for the reason in the section above.

**`signature` and a many-answer tag picker are spec 3 too**, along with any other field
type. Types should arrive in batches for that reason — each bump is an event for every
consumer, and shipping two types a fortnight apart spends two of them where one would do.

**A grid's rows are flat**, and that restriction landed *before* the freeze on purpose: a
`datagrid` column may not name a group ([0078](docs/decisions/0078-a-grid-row-is-flat.md)).
Refusing something costs nobody anything while a version is unreleased and is a breaking
change afterwards. Relaxing it later is allowed and would be spec 3.

## Spec version 1 is FROZEN

Spec `"1"` is frozen as of 2026-09-20. A document that validates today will
validate against every future release that speaks spec 1, save one that keys a field
`__proto__`
([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

It shipped as `"0"` and unstable first, on purpose. Three things about the
model turned out to be undiscoverable without a renderer and a server actually
using it, and each of them is a decision that cannot be taken back once there
is data:

| Question | How it was answered |
|---|---|
| What happens to a hidden field's answer? | `clearOnHide`, defaulting to true, and the server applies the same reading so a client cannot smuggle data into a hidden branch |
| How does a repeating-group row keep an identity that is not its position? | Each row carries `_id`, minted by the engine, in the data — so a submission read years later can still say which row an answer belonged to. `_id` is reserved and no field may use it |
| Where does a validation check run? | `runsOn: 'both' \| 'client' \| 'server'` on a validate rule. Metadata rules may not set it, because a visibility rule that differed between the two sides would stop the server being able to check the client |

Nothing was ever published under spec `"0"`, so there are no version-0
documents in the world and no migration from 0 to 1 exists. If you have a
document from a pre-freeze checkout, change its `specVersion` to `"1"`, give
every repeater row an `_id`, and validate it.

From spec `"1"` on:

- a spec version bump is always a MAJOR event, announced ahead of time,
- `upgradeSpecVersion` from `@formancy/spec` moves a document from version N to
  a later one. Schemas are data, so the migrator is cheap to provide — so far it
  is one line, because each version has been a superset of the one before. It is
  a function, not the command-line migrator this line used to promise, which was
  never built,
- submissions never migrate: they stay bound to the exact form version that
  produced them, forever. That binding is what makes an old submission
  auditable, and no upgrade may touch it.

## If you ran `docker compose up` before 2026-09-20

An earlier compose file supplied default values for the auth secret and the
first admin's password. Both were in the repository, so both were public.

Fixing the compose file does not fix an installation that already booted with
them: the admin row is in the volume and still works. Verified rather than
assumed — the old password authenticated against a running container after the
defaults were removed.

If you have such an installation, change that account's password, and rotate
`FORMANCY_AUTH_SECRET`, which invalidates every session signed with the old
one. Or, if it holds nothing you need, `docker compose down -v` and start
again.

## Known pre-1.0 caveats

- Every spec version is frozen; the PACKAGES are not. Their APIs will still change
  before 1.0, and those changes are documented here.
- An asynchronous validator is not a property on a rule. It is `kind: "check"`, a rule kind
  in spec 3 that names a check the deployment answers
  ([0086](docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)), because a CEL
  expression is synchronous by construction.

## A public rate limit falls back to the process when the shared counter cannot answer (unreleased)

Nothing stored converts. While the PostgreSQL counter does not answer within a second, submissions, drafts, challenges, file offers and a file's bytes are counted in the process that answered, against the same budget, and the request over it is `429`. Through 0.21.0 those requests went through uncounted. Login and the model route still answer `503` `RATE_LIMIT_UNAVAILABLE`. The fallback is per app instance: the image runs one app in a process, so several replicas each have their own budget until the shared counter answers. The local window starts empty, so a client that already spent the shared budget may spend it again until that window ends. `ratelimit.unanswered` still says once that the shared count is gone.

## The challenge is on for a start of the image, and prices a draft and a file offer (unreleased)

**Compose.** Both compose files refuse to start without `FORMANCY_CHALLENGE_SECRET`. Put a secret of at least 32 characters in `.env`, as you put `FORMANCY_AUTH_SECRET`. Through 0.21.0 the variable was optional and Compose passed it through only when set.

**The image without Compose.** A start with the variable unset generates an ephemeral secret, warns, and the challenge is on. A restart asks everybody filling in a form to solve a new puzzle. Set the variable if that should not happen. Through 0.21.0 an unset variable left the challenge off.

**A client of the public plane.** When the challenge is on, an anonymous `POST /f/:path/drafts` and an anonymous `POST /f/:path/files` need a solved challenge in `x-formancy-challenge`, as an anonymous submission does. Ask `GET /f/:path/challenge`, solve it, and send it. Each solution is good for one anonymous write. A later `PUT` or `GET` of the draft stays bound to the draft's key; the `PUT` of a file's bytes, to the offer. Somebody signed in skips the challenge. A host that embeds `createApp` without `challengeSecret` leaves the challenge off, as before.

**The admin.** `GET /challenge` answers `{ "enabled": true }` or `{ "enabled": false }` to somebody who may read forms. The admin says which.

## Users can be disabled, and a session is judged against the account (unreleased)

**The database.** `users` gains a nullable `disabled_at timestamptz` and a `credentials_version integer NOT NULL DEFAULT 0`, which the server adds on start with `ADD COLUMN IF NOT EXISTS`. There is nothing to run and nothing to backfill: every existing account stays enabled, at version 0. A session token issued before this change carries no version and is read as 0, so it keeps working until it expires, unless the account is disabled or its password is changed.

**If you implement `Storage` yourself**, `UserRecord` has `disabledAt` and `credentialsVersion`. Add `getUserById`, `listUsers`, `setUserDisabled`, `setUserPassword` and `getApiKey`. `setUserDisabled` with a time bumps `credentialsVersion`; with `null` it only clears `disabled_at`. `setUserPassword` writes the hash and bumps the version. `createMemoryStorage` is a second implementation to read beside yours.

**A client may see new routes.** `GET /users`, `POST /users/:id/disable`, `POST /users/:id/enable`, `PUT /users/:id/password`, `GET /api-keys` and `DELETE /api-keys/:id`, each needing an admin. A session whose account was disabled, deleted, or whose credentials version moved, is `401` on the next request.

## A number field is a text box, and Enter sends a form (0.21.0)

Nothing stored converts and no document changes ([0325](docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)).

- **If people who write a decimal comma have filled in your forms, look at the amounts.** Through `0.20.0` some browsers dropped the comma of `500,50`, and 50050 was stored: a Chrome set to English; on Windows a Chrome whose language is that of the region
  set there, where that region writes a point, **so a German one in Switzerland**; and WebKit, which Safari is built on. In a number field without `grouping` or `decimals`, a rating or a slider that lacks a bound among them. Nothing in the
  response says that it happened: compare with what the amount can be. A `max` refuses what is above it, and no more: `5,00` stored as 500 passes one of 1000.
- **If you read or save the answers while somebody types**, a number field can hold a text now, `"12abc"` or `"1,234"`, until it is corrected, where it held a number or nothing. The form is not valid with it, and the server refuses it, as before.
- **If your tests look for a number field by its role**, ask for `textbox` where you asked for `spinbutton`. A selector `input[type="number"]`, in a test or a stylesheet, no longer finds one.
- **If a number may not be negative, say so with `min: 0`.** A phone offers its digits then, and its full keyboard otherwise, since the one with digits is described as having no minus.
- **If you have put our form in a `<form>`, Enter in a box now does what our button does**: the next page, the check, or sending. A code scanner that ends with Enter does it too, and the
  next code then goes into the first question of the next page. Take the `<form>` away where that is not wanted.
- **If that `<form>` holds a submit button of your own**, look at which stands first, since that is the one Enter presses. Yours before ours: it is still yours, on every page. Yours after ours: it was yours, and is ours now. `hideSubmit` leaves out the button that
  sends, and not **Next**, nor **Check your answers** where `review` asks for it.
- **If a control of your own does something with Enter**, call `preventDefault()` on the key, as you would in any form, or it sends the form as well.
- **If you have words of your own**, add `error.type.number`, with `{number}` for one written as this form writes it. Until you do, a number field says it in English, and your sentence for `error.type` is not shown there any more.
- **If you have a control of your own for a number** on an `<input type="number">`, in whichever renderer, it has the fault above. Take a text box, read it with `parseNumberEntry` and show the answer with `formatNumberForDisplay`, both of `@formancy/spec`, with the
  form's separators; text it cannot read goes to the field as it is, for the engine to refuse. In Angular `[formancyNumberEntry]` does all of that:
  `<input type="text" #entry="formancyNumberEntry" [formancyNumberEntry]="field" [value]="entry.shown()" />`, in this order. `[formancyBoxValue]` is for a date or a time.
- **If your tests type into a typeahead or a tag picker over a source and press Enter**, wait for the rows first
  ([0327](docs/decisions/0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md)). In a tag picker a name typed in full is taken before the first row.
- **If your separators for numbers have a Latin letter in them**, they are refused with a `RangeError`.

## The builder's boxes for a number are text boxes (0.21.0)

Nothing stored converts ([0326](docs/decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md)).

- **If forms were built by people who write a decimal comma, look at their numbers**: bounds, widths of columns, and the values that rules compare with. `0,5` is a 5 in the form in the browsers named above, so it is the whole ones that may be wrong.
- **If your tests look for one of these boxes by its role**, ask for `textbox` where you asked for `spinbutton`. A stylesheet of your own for `input[type="number"]` in the builder has nothing left to match, and two new parts to style, the
  sentence under a box: `property-problem` and `logic-problem`. `workbench.css` has both.
- **If the builder speaks words of your own**, add `property.notANumber`, `property.refusedNumber`, `property.needsNumber` and `logic.notANumber`, or it says them in English.
- **If you draw the logic panel yourself**, hand the condition's `fields` to `draftIsComplete`, so that a comparison with a number is not complete without one, and read the number with `numberTyped`. If you draw the property panel yourself, `numberOffered` says what a text typed over a number puts into the document.

## A rule about a whole group is asked (0.20.0)

**If a published form has a `validate` rule whose target is a group, read it again before you upgrade.** A form version is immutable and the engine that reads it is not, so the rule is
enforced on the next response, without a republish, in the browser and on the server
([0323](docs/decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)). **It has never run before**, so nothing has ever shown it to be right: one written wrong refuses
every response, and one that does not allow for a group nobody has touched refuses each in which nobody did. Run it against the form's examples, or a response you know is good.

- **If you keep examples for such a form**, the error is expected at each question of the group that is shown, with the rule's `code`, or `invalid` where it has none. A rule that works out
  a text gives that text as the code.
- `"required": true` on a group or a page, and a `required` rule about a group, still ask for nothing. A publish names them in a warning now, and the builders do not offer them.
  Mark the questions that have to be answered.
- **If you draw the property panel yourself**, take `propertiesOffered(def, text)` for `editablePropertiesFor(def.type, def.widget, text)`, and `kindBeingWritten(offered, picked)` for the kind of a rule that is
  being written.

## A rename, a move and an unwrapping can be refused where they were not (0.20.0)

**If your code changes a form through a builder's session, look at what the command returns.** Each of these was done, and left a rule that read what was no longer there, or something else. Now nothing changes, and the refusal names the rule
([0322](docs/decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)):

- `session.moveField`, out of a list or into another one, where a rule reads the column through the list, `items.exists(i, i.qty > 0.0)`.
- `session.unwrapField`, where a rule asks about the group itself, `has(address)` or `address == null`.
- Either of them, `session.renameField`, and `insertBlock` where the block's keys have to change, where a rule may read the question and it cannot be told, in a group as in a list: by a name that is worked out,
  `address["ci" + "ty"]` or `i[note]`, or of a row that may be of this list or of another.
- `session.renameField` and `session.unwrapField`, where the new name is taken in one place of a rule that reads the old one in several, `items.exists(goods, … size(items) …)` with `items` renamed to `goods`.

A form that is built already is not changed. **Look through the rules of one whose columns, lists or questions were renamed or moved, or that had a group unwrapped, in an earlier release.** What was left behind then stays so, and the
next publish warns of it where the name is written out. It does not warn of a rule that a rename made read something else, the last of the points above.

A catalogue of your own words for the builder reads English for `refuse.readsTheGroup` and `refuse.unwrapReads` until you add them.

## A question that is added in a builder is on the form already (0.19.0)

**If your code adds a question to a builder's session and then places it, leave out the second step.** `session.insertField` puts it into every arrangement the form
has, beside its neighbour in the list, in the same edit. `session.insertLayoutNode` for the same question is refused now, since a question has one place in
an arrangement, and nothing changes. A block and a copy are placed as well. What you do instead:

- To have the question elsewhere, move it with `session.moveLayoutNode`. That is for one that has a place of its own. One in a group or a list the arrangement places whole is drawn with that, in the order of the model.
- If you add a group and place its questions one by one, take the group's own place out first, with `session.removeLayoutNode`.
- "Every arrangement" includes one that is for print. Take the question out of it with `session.removeLayoutNode` where it is not to stand there.
- A question that is added to a list goes with the list. Where an arrangement leaves the list out, the question is not on the form either: place the list.

**`session.moveField` can be refused where it was not.** It takes along the rules that read the question by its path. Into a list or out of one no rule can follow, and there the move is refused with the rule's name, where a rule that only read
the question was left behind before. Look at what the command returns if you did not. A rule that reads a list's column through the list, `items.exists(i, i.qty > 0.0)`
or `items[0].qty`, is still left behind, by a move as by a rename: look through those by hand. From 0.20.0 it goes along or the command is refused, above.

**A form you built before is not changed.** Where its arrangement leaves a question out, the arrangement's pane names it
([0319](docs/decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)).

## The builder's markup has new parts (0.19.0)

Nothing to do with `@formancy/themes/workbench.css`: take its new version. If you dress the builder yourself:

- `tree-guide` stands over the list and over the arrangement, with `tree-hint` and the status, `builder-status` or `layout-status`,
  which stood under them. Over the list it has the button `tree-arrange` too, where you hand over `onArrange` and the form has an arrangement. `arrange-hint` stands over a form that is arranged.
- That the whole of a question can be taken hold of, and that the mark is over its box and not under it, is `workbench.css` alone. It takes the pointer from the boxes, buttons and links of a form that is arranged,
  so that a click there puts no cursor into them, and draws the mark as an element of its own beside the question.
- What is dragged carries `data-dragging`. While somebody drags over a question that stands in a row, the mark `data-drop` can be on the row.
- A dialog has its question in `aria-label` alone, as before, and `workbench.css` shows it. Yours has to as well.
- The arrange surface takes Ctrl+Z and Ctrl+Y where it has the focus, and calls `preventDefault`. A handler of your own round it looks at `event.defaultPrevented`, or one key takes back two steps.
- The boxes of the translations are `textarea` and were `input`. The form's own language has one column.

A catalogue of your own words for the builder reads English for `tree.hint`, `tree.arrange`, `layout.hint`, `layout.surfaceHint`, `said.formKeepsOrder`,
`refuse.moveFollows` and `refuse.answersOfAList` until you add them.

## A button of your own goes to the page of the first problem (0.19.0)

`useSubmit` and `injectSubmit` change the page of a form with several pages when it is refused, and put the focus into the first
problem, or on the error summary where the form has one. If you did that yourself after they returned, you can take it out; it does no harm. A page that is meant to stay where it is calls `engine.submit()`.

## A challenge is asked for and solved for one form (0.18.0)

Nothing to do for a page that asks `GET /f/:path/challenge` and sends the solution with its response to the same path. One that asked at
another form's path is refused with `challenge_forged`. A challenge given out before the upgrade is refused after it, for the ten minutes one is
good for: ask for another.

If you call `@formancy/challenge` yourself, or the same functions from `@formancy/server-core`: `mintChallenge` takes `form`, any name for what is solved for, and `verifySolution` takes the same
name as its fourth argument ([0310](docs/decisions/0310-a-challenge-is-signed-whole-for-one-form.md)).

## A form is nested 100 levels at most (0.18.0)

`validateSchema` refuses a form that is nested deeper, counting each list and each object, with the code `document.tooDeep`. That is more than 48
groups inside one another. If you caught a `RangeError` there, you need not any more. What is published stays published
([0311](docs/decisions/0311-a-document-is-nested-a-hundred-levels-at-most.md)).

## A picture's address does not begin with `/\` (0.18.0)

`/\example.org/cat.png` was taken for a path on your own site, and a browser reads it as an address on `example.org`. A form with one is refused at
publish now, and the renderers draw the option without the picture. Write `https://example.org/cat.png` if you meant that, or `/cat.png`
([0126](docs/decisions/0126-an-option-may-carry-a-picture.md)).

## A list holds at most 1000 rows, a rule writes its pattern out, and rules share a budget (0.18.0)

**A list without `maxItems` holds 1000 rows**, where it held any number. `maxItems` cannot say more. A response with a longer list is refused with
`maxItems` at the list, in a browser and on the server. What is stored stays as it is. If one of your forms takes more, take them as a file
([0313](docs/decisions/0313-a-list-holds-at-most-a-thousand-rows.md)).

**`matches()` takes a pattern in quotes.** `code.matches("^[A-Z]{2}$")` is as it was. `code.matches(other)`, or a pattern joined from two
texts, does not compile any more: the engine refuses the form, with the code `pattern_not_literal`. Write the pattern out, or use `contains()` if you look for one answer in another. **Do it before the upgrade**: a form that is published with such a rule can
still be read afterwards, and every response to it is answered `500` until a version without the rule is published. The same goes for a time zone, below.
In the server's database, the forms whose rules call either, to look at:

```sql
SELECT f.path FROM forms f JOIN form_versions v ON v.id = f.current_version_id
WHERE (v.schema -> 'logic' -> 'rules')::text ~ 'matches\(|\.get[A-Z]';
```

The pattern is analysed at publish, so one that can be made to backtrack is refused there with `unsafe_pattern`, as in a field. So is
one the analysis cannot read, in either: `(?i:[a-z]+)` is, `[A-Za-z]+` is not
([0312](docs/decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md)).

**A time zone is written in the rule as well**: `at.getHours("Europe/Zurich")` is as it was, `at.getHours(zone)` is refused with
`time_zone_not_literal`. And `duration()` takes 32 characters at most, room for a number of each unit
([0314](docs/decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)).

**All rules of a form have a million steps together, each time they are worked out.** Look for a rule for a row that looks through its own list,
"no two rows may be the same": from some three hundred rows on it has too much to look at, and three such rules from 175. Set `maxItems` on such a
list ([0314](docs/decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)).

**There is one more error code, `too_much`.** A `required`, `computed`, `visible`, `validate` or `skip` rule that spends its budget, or reads a text of more than 16,384
characters, refuses the answer it is about. The renderers have the sentence, in English, German and French. If you word the codes yourself, add
it. If a rule reads a field for long texts, a `maxLength` of 16,384 or less on the field says so while it is written
([0314](docs/decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)).

## A response is stored as the answers to its form (0.18.0)

**What no field asks for is not stored**, nor sent to a webhook, nor in the reply of `POST /f/:path/submissions`. If your page adds something of its own,
a campaign or a customer number, add a field for it. The layout need not show it. The reply names the first twenty of what was left out, in `leftOut`: look at it once if you send responses from a program
of your own, since an answer under a wrong key is among it. What is stored already stays as it is.

**Beginning a draft asks who may send the form.** `POST /f/:path/drafts` answers `403 forbidden` where a response would be. If your form takes
responses from people who are signed in, send the session with it. Saving and resuming take the draft's key, as before.

**The MCP tool `list_submissions` answers twenty responses at a time**, and says how to ask for the next ones
([0315](docs/decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)).

## A check decides whether a form is sent (0.18.0)

A rule of the kind `check` names a validator the deployment answers. Through `0.17.0` its answer was shown and decided nothing, in
the browser and on the server. From `0.18.0`, it does what
[0086](docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md) says. Published forms are not converted: the same document is
enforced from now on.

- **A server answers the checks its forms name, or refuses.** A check is the server's to ask unless the rule says
  `"runsOn": "client"`. Hand them to `createApp` as `checks`, by name, which it had no way to take until now. Without one, every response with an answer in that field is
  refused with `check_unavailable`, and a publish says so among its warnings. Not one of a hidden field that keeps its answer
  (`clearOnHide: false`): that is stored whatever a check says of it, as with every other rule. The published image has none to give, so on it such a
  form takes no answer there: compose the server from the packages, or take the rule out in a new version.
- **Look for the forms that have one before you upgrade.** They are published already, so no warning is read, and they begin to
  refuse responses. In the server's database, those the server is to ask about:

  ```sql
  SELECT f.path FROM forms f JOIN form_versions v ON v.id = f.current_version_id
  WHERE v.schema @? '$.logic.rules[*] ? (@.kind == "check" && !(@.runsOn == "client"))';
  ```

  After it, each refusal for a check the server does not have is a line `check.failed` in the log, with its name.
- **A list may be longer than the server asks about.** It asks about 500 answers of one response at the most and refuses one that
  has more with 413; `checksPerResponse` sets another number. Those of a hidden list that keeps its answers count as well.
- **A client that is to ask as well** (`"runsOn": "both"`, or `"client"`) hands them to `createFormEngine`. Without one, the field
  is refused there. `submit()` still does not wait for an answer that is out: `await engine.settle()` first where it matters. The
  server waits.
- **An engine built over answers asks about them at once**, a resumed draft's too: expect a request for each field with a check. One
  that is opened read-only asks nobody, and a new form about nothing it starts with, a default, a first row or what a rule works out.
- **A check is asked once the rules are through** with what was written, and about answers that have changed. It is asked about a
  `group` as well, which is handed over whole.
- **A page that sends answers and has none of the checks** is held by a rule that says `"runsOn": "both"`. Where the server asks
  them, hand it `checksThatPass(schema)` from `@formancy/core/authoring`, as the admin's Try it does.
- **An error summary of your own** takes the focus by `engine.refusals()`, where it did by its list becoming one that is not empty.
- **A `FormEngine` you have written by hand**, for a test, needs `refusals()`. And `arrayInsert`, `arrayRemove`, `arrayMove`,
  `dirtyClosure` of `buildGraph`'s graph and `reset` of `createInteractionState` are gone from `@formancy/core`; for a row there are
  `engine.addRow`, `removeRow` and `moveRow`.
- **What was stored before was not checked by the server.** To find what your check would refuse, ask it about the stored answers.

## The room is light, and the workbench's colours are the room's (0.17.0)

`@formancy/themes/room.css` keeps every name and changes every value, `color-scheme` from `dark` to `light` among
them ([0292](docs/decisions/0292-the-room-is-light-and-has-one-accent.md)). It is a change to look at, page by page,
if you import the file. Nothing refuses to build.

- **Light text of your own** on `--ground` or `--glass` cannot be read any more. Use `--text` and `--muted`.
- **Dark text of your own on `--client` or `--server`** cannot either: both are dark now. Use `--on-client`, which is
  new.
- **A shade drawn as white with an alpha**, for a hover or a line, is white on white. Use `--chosen`, `--edge` or
  `--edge-strong`.
- **`--glass` and `--edge` are opaque.** What shone through a panel no longer does.
- **Pictures, logos and an embedded editor** made for a dark ground need their light one.
- **`<meta name="theme-color">` in your own `index.html`** still names the old ground, `#080a12`, if you took it from the
  admin. A phone paints its bar with it, and no stylesheet reaches it. The new ground is `#e9e8f1`.

To stay dark, keep a copy of the file as it was in `0.16.2` and import that instead. It sets every name but the new
ones, so add `--wb-on-signal: #06050d` and `--wb-field-edge: #6d7890`, and `--on-client` where you use it.

**If you mount a builder and import only `workbench.css`**, the signal is violet where it was blue, and what the
builder worked out, a type or a path, teal where it was violet. The tokens you set yourself stay yours. Set
`--wb-on-signal` if your `--wb-signal` is light, since the builders' primary buttons write in it now, and
`--wb-field-edge` if your ground is dark. No text is smaller than 13 pixels, so a pane of fixed height scrolls sooner.

## What a resumed draft says, and where it keeps an answer (0.17.0)

**The database.** Nothing to run. A draft is moved when it is resumed, as before.

**If you pass `labels` to `ResumeNotice` or `formancy-resume-notice`**, key them by the question's data path. Through
`0.16.2` they were looked up by the change's path, so only the prefixed spelling was found:

```diff
- labels={{ 'model.fields.fax': 'Your fax number' }}
+ labels={{ fax: 'Your fax number', 'home.street': 'Your street', 'guests[].name': "A guest's name" }}
```

With a server of `0.17.0` you may not need them: `migration.setAside` brings each question's words, in the form's default
language ([0293](docs/decisions/0293-the-server-says-which-answered-questions-a-form-no-longer-asks.md)).

**If you read the answers in a list by key**, from responses, webhooks or an export of your own: when a draft is resumed
after a column was removed, that column's answer now moves to `__orphaned` within its row, where it stayed under its old
key. A response stored before keeps it where it is, so a reader of both looks in both places
([0294](docs/decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md)).

```diff
- { "_id": "r1", "name": "Bo", "seat": "A1" }
+ { "_id": "r1", "name": "Bo", "__orphaned": { "seat": "A1" } }
```

## A mistake in an arrangement has another code and path (0.17.0)

**If you match on the `code` or the `path` of an error under `/layouts`**, from `validateSchema` or a refused
publish. Every mistake in an arrangement was `shape.notOneOf` at the node, and again at each node around
it. It has the code of what is wrong now, at the place it is wrong
([0290](docs/decisions/0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md)):

| The mistake, in the first item of a section | Through `0.16.2` | From `0.17.0` |
|---|---|---|
| a misspelled `widht` | `shape.notOneOf` at `/layouts/0/nodes/0/children/0`, and at `/layouts/0/nodes/0` | `shape.unknownProperty` at `/layouts/0/nodes/0/children/0/widht` |
| a field without its `path` | the same two | `shape.required` at `/layouts/0/nodes/0/children/0/path` |
| a `kind` there is none of | the same two | `shape.notOneOf` at `/layouts/0/nodes/0/children/0/kind` |

What is refused and what is accepted has not changed.

## The audit log says what a change of a form's access left and what it found (0.16.0)

**The database.** Nothing to run, and nothing already in `audit_log` changes: the table is
append-only, so a `form.access.changed` entry written by `0.2.0` through `0.15.0` keeps the detail
that release wrote — `submit`, and `allowedOrigins` as the request's list joined with spaces, `''`
for an empty list, or `unchanged` for a request that sent none. An entry written by this release has
`submitBefore` beside them, which is how to tell the two apart.

**Reading an entry those releases wrote.** `allowedOrigins: 'unchanged'` never meant the list was
kept. Those releases set a form to no allowlist whenever the request left the field out, so the
entry says the form was left with **no allowlist**: where `submit` is `public`, it took an anonymous
response from any site from then on, and from a caller that sends no `Origin`. Whether that widened
it is in the form's entry before, by `at`: an `allowedOrigins` there other than `unchanged` was a
list, which this change turned off. A form with no earlier entry had no allowlist, since a form is
made without one and no release before `0.2.0` had one to give. `''` is an empty list, which takes
an anonymous response from no site at all — the opposite of no allowlist.

Neither reading is certain from the detail alone. Those releases took any string as an origin and
joined the list with spaces, so a request that sent the list `["unchanged"]` was written exactly as
one that sent none, and cleared nothing; and `''` is also what a list of one empty string wrote.
And they appended the entry once the change had committed, so two changes of one form made close
together can hold their entries in the opposite order from their writes: `at` orders the entries,
not the changes, and between two such entries the history is undecided even where none is missing.
Where the detail cannot settle it, the form's later state and the server's request log can.

```sql
SELECT at, actor_kind, actor_id, detail->>'submit' AS submit, detail->>'allowedOrigins' AS allowed_origins
FROM audit_log WHERE action = 'form.access.changed' AND subject = 'contact-us' ORDER BY at;
```

The chain has a gap wherever nothing was recorded: a change whose entry could not be written, which
those releases made and appended the entry after — from `0.5.0` the server's log names it
`audit.unwritten`, with the action — and a write to `forms` made around the server. This release
makes no change whose entry cannot be written. What a form's access is now is in the table itself:
`SELECT path, access_submit, allowed_origins FROM forms;`. During a rolling upgrade, a replica of
`0.15.0` or earlier still writes the old detail for a change it serves, after the change.

**If you read the detail yourself**, from `GET /audit` or the table: `allowedOrigins`, and
`allowedOriginsBefore` beside it, are `no allowlist: any origin, or none sent`,
`empty allowlist: every anonymous response refused`, or `allowlist: ` followed by the list as JSON — `allowlist: ["https://example.ch"]` — and no longer the
list joined with spaces. Parse the JSON after the prefix rather than splitting on spaces, which read
a stored item holding a space as two.

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one,
`updateFormAccess(formId, access, audit?)` has two things to do that it did not:

- **Answer the access the form had before the write** — `{ accessSubmit, allowedOrigins }` — or
  `null`, writing nothing, when no form has the id. Read it in the write itself, under the
  row's lock: a `SELECT` before the `UPDATE` answers the access from before a change that lands
  between them, and the log then records this change from an access the form no longer had.
- **When `audit` is given, call it with that access, once, and insert the entry it answers in the
  same transaction as the change**, as `publishVersion` inserts its row. Without it, make the change
  alone: `setFormAccess` always gives one, and a caller of the port may not. If the insert fails, or `audit` throws, roll
  the change back and reject. Call it only for a form you found: for an unknown id, answer `null`
  without calling it.

`@formancy/server`'s is one transaction: `UPDATE forms … FROM (SELECT … FOR NO KEY UPDATE) was …
RETURNING was.*`, which answers the old row on PostgreSQL 17, then the `INSERT` into `audit_log`. On
PostgreSQL 18 alone, `RETURNING old.*` does what the subquery does. Written in TypeScript, a method
that still answers nothing fails to compile, an object literal's included. Written in JavaScript, it
makes the change and keeps no entry, and the request answers `500`, whose line in the server's log
names `StorageLostFormError`. One that never calls `audit` keeps no entry for any change, and nothing
notices. `createMemoryStorage` in `@formancy/server-core` is a second implementation to
read beside your own.

**If you call `setFormAccess` yourself**, it now writes the `form.access.changed` entry, inside the
change's commit: give it `actor` and `requestId`, which the entry names, and stop writing an entry
of your own after it, or there will be two. It answers `{ ok: true }` and `{ ok: false }` as before;
it rejects with an error named `StorageLostFormError` where the storage finds no form it had just
found, rather than answering `{ ok: false }`.

<a name="form-access-on-start"></a>

## A database first made by 0.1.0 checks a form's access on start (0.16.0)

**The database.** Nothing to run, unless a form's access was ever written other than through the
server. A database first made by `0.1.0` has `forms.access_submit` without the check a newer one has,
since the column came to it by an `ADD COLUMN` that carries none. The first start of this release
adds the check, `forms_access_submit_check`, in one statement that reads every row of `forms` to
validate it, under a lock that holds back every read and every write of `forms` meanwhile — every
request that opens, submits to or publishes a form waits — measured at 14–24 ms for 100,000 forms on
PostgreSQL 17.11, on 2026-12-20. A database made by `0.2.0` or later has the check already, and the
start changes nothing there
([0274](docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).

**If a form's access was ever written by hand**, by a migration or by a fixture, look for a value
the check refuses before you upgrade:

```sql
SELECT id, path, access_submit, allowed_origins FROM forms WHERE access_submit NOT IN ('authenticated', 'public');
```

Every release from `0.2.0` has read such a value as `authenticated`, so correcting it to
`authenticated` keeps the form as it has been served; `public` opens it. Either way, correct it
before the upgrade, or after a start refused by it:

- **Through the server, with no database console:** `PUT /f/:path/access` on a replica of the release
  you are upgrading from, as somebody allowed to publish, with `{ "submit": "authenticated" }` or
  `"public"`. **Send the form's `allowedOrigins` again** if it has any: the route sets what it is not
  sent to none, which turns the form's origin allowlist off. The change is written to the audit log
  as `form.access.changed`, as any change of access is; on the release you upgrade from, its detail
  records the allowlist as `unchanged` even when it was cleared, a defect of every release from
  `0.2.0` through `0.15.0` that the section above says how to read.
- **In the database:** `UPDATE forms SET access_submit = 'authenticated' WHERE access_submit NOT IN
  ('authenticated', 'public');`, or one form at a time by `id`.

**A start that meets such a value is refused**, and the server does not start: it throws
`UnknownFormAccessError`, with PostgreSQL's `check constraint "forms_access_submit_check" of
relation "forms" is violated by some row`, SQLSTATE `23514`, as its `cause`. Its `paths` holds every
form with such a value, by path; its message names them, or where there are many the first of them
and how many more, and gives the address of this section. The forms are read after the refusal, so
the message can read two other ways. If none holds such a value any longer — corrected or removed in
between, by a replica of the release before or by you — `paths` is empty, and the message names no
form and says to start again. If reading them fails as well, `paths` is `undefined`, the message
names what failed by its code alone, such as `ECONNREFUSED`, since a driver's words name the
database's address, `unread` holds it as it was thrown, and the `cause` is still PostgreSQL's
refusal; the query above finds the forms. The start leaves the database as it found it — no check
added, no value changed — so replicas of the release before go on serving, and going back to it is
unaffected. **With one replica, the upgrade does not come up** until the value is corrected: correct
it in the database, or start the release before again and use the route, then start this one. Not
`0.15.0`'s or `0.16.0`'s published image where strangers reach it: a request without a login can crash
a server on their Node, and may run code in it (CVE-2026-143945, under `0.16.1` in the changelog).

**If you call `bootstrapSchema` yourself**, you call it as before; on such a database it now throws
that error, which `@formancy/server` exports for catching, so that a host can tell it from a database
that cannot be reached and print its `paths`. Only the start makes one: its constructor is not part
of the API.

## Replicas starting at once take turns (0.16.0)

**The database.** Nothing to run. Every start of this release takes an advisory lock for as long as
it makes the schema, on a connection it reserves from its pool, and every other start of this
release waits for it. Two replicas started at once — a first deployment, every replica upgraded
together, two restarts — both start, where in every release through `0.15.0` one of them could
fail ([0272](docs/decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).

**A start can now wait.** A replica started while another makes the schema waits for it — on the
first start of this release, for as long as the reading of every draft takes (the entry below) —
and serves nobody meanwhile. A `statement_timeout` set on the server's role ends a start that waits
longer than it.

**Behind a connection pooler**, the start needs a session: a pooler that hands out a server
connection per transaction can take the lock on one server connection and its release on another,
and the lock then stays held until the pooler closes the first, every later start waiting for it.
Not run. **A replica of `0.15.0` or earlier takes no lock**, so during a rolling upgrade an old
replica restarting as a new one starts can still fail as before; it starts when started again.
**A start cut off from the database** — its host gone, the network split — leaves the lock held on
the server until TCP keepalive finds the client gone, about two hours by the operating system's
default, and every start waits that long. Setting `tcp_keepalives_idle` on the server, or on the
server's role, shortens it. Read from PostgreSQL's documentation, not run.

**If you call `bootstrapSchema` yourself**, you call it as before. It reserves one connection of the
pool you pass for as long as it runs, and runs every statement on it, so a pool of one is enough.

## A saved draft holds the files it names, and a draft expires (0.16.0)

**The database.** Nothing to run. The server's first start of this release makes four changes,
each once:

- `drafts.expires_at` is added, `NOT NULL`, with the default `now()` plus thirty days. PostgreSQL
  evaluates that default once, at the `ALTER`, for every draft already there, so **every existing
  draft's lifetime counts from the upgrade, not from its last save**: a draft last saved a year ago
  is kept thirty days from the start, and none goes at the first sweep. It is thirty whatever
  `FORMANCY_DRAFT_LIFETIME_DAYS` says; the setting applies from each draft's next save. To give the
  drafts already there another lifetime from now, once the server has started:
  `UPDATE drafts SET expires_at = now() + make_interval(days => 90) WHERE expires_at > now();`
  — or measure it from their last save, `updated_at + make_interval(days => 90)`, which expires at
  once every draft older than that. The default stays on the column, for a replica of the release
  before that saves a draft during a rolling upgrade.
- `drafts_expiry` is built, an index on `drafts.expires_at` that the sweep finds expired drafts by.
  The bootstrap builds it with a plain `CREATE INDEX`, which holds back writes to `drafts` while it
  builds, for a time that grows with the drafts there are: a draft saved meanwhile waits for it.
  It cannot be made beforehand, since the column it reads comes with the same start. Upgrade when
  few drafts are being saved.
- `files.last_held_at` is added, null for every file there: a file's day counts from its offer
  until a draft takes hold of it or lets go of it.
- `draft_files` is made and filled from every saved draft's answers, read as a save reads them,
  against the version each draft is bound to: a draft holds each stored file of its own form that
  its answers name. One transaction, so a start that fails half-way leaves no table and the next makes
  it again; replicas making their first start at once take turns (the entry above), and the one that
  waited finds it made. The reading holds back no write: its foreign keys are added `NOT VALID` after
  it, with `draft_files_by_file`, the index the collector reads.
  It takes time in proportion to the drafts there are — measured 2026-12-18 at 7.0–8.4 s for
  100,000 drafts each naming one file, with writes to `files` answered meanwhile in 13–50 ms
  ([0271](docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).

**A rolling upgrade leaves the defect open until the last `0.15.0` replica stops.** Its collector
reads no hold, so it still takes a held file a day after its offer; and a draft it saves holds
nothing until a replica of this release saves it again. A draft a `0.15.0` replica saves again keeps
the expiry it had, since its write sets the answers and not the expiry; one it saves for the first
time is given thirty days from then by the column's default. To close it at once, upgrade every
replica together, which from this release both start (the entry above), or keep the old replicas
from collecting as the 0270 entry below describes. Rolled back to `0.15.0`, the server ignores
`draft_files`, `drafts.expires_at` and `files.last_held_at`, and deletes no draft; its collector
takes held files as before. **Upgraded again after a rollback**, the server finds `draft_files`
there and does not read the drafts again: a draft `0.15.0` saved in between holds nothing until
this release saves it again, and a file only it names is collected a day after its offer meanwhile.
To hold what those drafts name at once, drop the table before the second upgrade —
`DROP TABLE draft_files;` — and the first start makes it again from every draft, as the upgrade's
case in `drafts-hold-files.integration.test.ts` has it start on a database without the table.

**A respondent's draft can now go.** A draft not saved for its lifetime is answered
`404 unknown_draft` on resume and deleted within the hour. A page that already forgets the draft's
key on a `404`, as the drafts documentation has said since 0062, needs nothing new; one that keeps
the key and saves again gets a new draft under it, holding what it sends.

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one,
one method is replaced, one is new, two change what they do, and a draft has a field.

| Method | Was | Is |
|---|---|---|
| `keepDraft(record, files)` | `upsertDraft(record)`, the draft alone | **one atomic write**: the draft, and its holds made exactly those of `files` that are `stored` files of `record.formId`, answering `{ held }`. Every file it takes hold of anew, and every file it held before and does not now, is stamped with `record.updatedAt`, from which the collector counts its day; a file it held already and still holds is not stamped again, but is kept from a take until the save commits — the draft's response can delete the hold meanwhile, without waiting for the save. The PostgreSQL storage locks it `FOR KEY SHARE`, which the take's `FOR UPDATE SKIP LOCKED` skips |
| `deleteExpiredDrafts(nowIso)` | — | deletes every draft whose `expiresAt` is at or before `nowIso`, releases its files, stamping them with `nowIso`, and answers how many went. **Waits for nothing**: a draft or a file another transaction is writing is left, as the take leaves one; a file so left is released unstamped |
| `takeAbandonedFiles(beforeIso)` | every file neither `claimed` nor `collecting` created before `beforeIso` | the same, less every file a draft holds and every file stamped at or after `beforeIso` |
| `insertSubmission(…)` | as 0270 left it | once stored, also releases the holds of the draft whose id is `record.id`, without stamping |

`DraftRecord.expiresAt` is required: the save sets it, and `getDraft` returns it whether or not it has
passed — the use-case answers an expired draft as missing. On PostgreSQL the stamp belongs on the
file's own row, written in the save's transaction: a take that waits on a save tests the file's row
again when the save commits, and not a row in another table. A storage keeping `upsertDraft` fails to
compile. `createMemoryStorage` in `@formancy/server-core` models the same holds, and the repository's
`packages/server-core/src/draft-files.test.ts` says what each prevents.

**A client may see one new field.** `PUT /f/:path/drafts/:draftId` adds `unknownFiles` to its answer
when the draft names a file it could not hold; a page reading only `version` is unaffected.

## The collector takes a file before it removes its bytes, and a claim that finds it taken is refused (0.16.0)

**The database.** Nothing to run. A file has a fourth state, `collecting`, and the server's first
start of this release replaces the check on `files.state` with one that admits it, once: it drops
the check every release through `0.15.0` made, `files_state_check`, and adds `files_state_known`
`NOT VALID`, so it reads no row — every row satisfies the narrower check it replaces. Both take a
lock on `files` for as long as the statements run, which holds back uploads and claims meanwhile.
Replicas making their first start at once all start, since starts take turns (the 0272 entry
above): the one that waited finds the
check already there, and goes on. A database whose `files` table carries a check of your own on
`state`, under another name, keeps it, and refuses the new state until you drop it.

**A rolling upgrade keeps the old window open until the last `0.15.0` replica stops.** Its
collector still reads the files and deletes them by id, so a response it races can still be
answered `201` and lose its file, as before; and it collects a file a new replica's pass has
taken and not finished, which is only doing that pass's work. To close the window at once,
upgrade every replica together. The image has no switch for its collector alone: it starts one
wherever it has a file store. A host that calls `startBackgroundWork` itself can leave `fileStore`
out of it on the old replicas, which then start no collector, until they are replaced. Rolled back to `0.15.0`, the server keeps the
wider check and has its window again; a file a pass took and did not finish is one that release's
collector deletes, being unclaimed and a day old, and its claim does not take, not being `stored` —
read from its code
([0270](docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one,
three methods change and a file's state has a fourth value. Each refusal below writes nothing.

| Method | Was | Is |
|---|---|---|
| `takeAbandonedFiles(beforeIso)` | `abandonedFiles(beforeIso)`, a read | **one atomic conditional write that waits for nothing**: every file that is neither `claimed` nor `collecting` and was created before `beforeIso` becomes `collecting`; it returns those and every file already `collecting`, whatever its age. A file another transaction is writing is left out |
| `deleteFiles(ids)` | deleted the named rows | deletes only those still `collecting` |
| `insertSubmission(…)` | returned `false` for a taken id, and threw when it claimed fewer files than it named | returns `{ stored: true }`, `{ stored: false, reason: 'id_taken' }` — decided first — or `{ stored: false, reason: 'files_taken', files }`, naming the files it named that are not `stored`. A file named twice is claimed once |

`takeAbandonedFiles` must be one statement, like `publishVersion` and the claim: a read of the files
followed by a write on the strength of it is the window this closes. On PostgreSQL, a conditional
`UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED) RETURNING`; a claim waiting on it, at
`READ COMMITTED`, then finds the file no longer `stored`. **It must not wait on a claim**: it locks
rows in the order of its plan, and a claim of two files in the order of its own, so a take that
waited could deadlock with one, and PostgreSQL ending the claim is a respondent's `500`. A file taken must never become claimable again, since some of its bytes may be gone, and
a taken file whatever its age is returned again, so a pass that died is finished by the next.

A storage keeping the old names fails to compile. **A caller that tested the boolean
`insertSubmission` returned**, as `if (!stored)`, still compiles, and is never told it was refused:
an object is never false. Read `stored`. A `switch` over `FileRecord.state` stops compiling until it
names `collecting` only where it is checked to be exhaustive — a `never` in its `default`, or a
return type every branch must meet; any other goes on compiling and treats a taken file as its
`default` does. `createMemoryStorage` in `@formancy/server-core` is a
second implementation to read beside your own, and the repository's
`packages/server-core/src/claim-race.test.ts` and `uploads.test.ts` say what each condition prevents.

**A client may see one new answer.** A response naming a file that another response claimed, or
the collector took, after the server checked it is refused `422` with `unknown_file:<id>` — where it
was a `500`, or a `201` whose file was then collected. A response naming one file twice is stored.

## A publish moves a form only from the version it read (0.15.0)

**The database.** Nothing to run: the condition reads `forms.current_version_id` and the unique
index on `forms.path`, which every database has, and no version row is updated
([0266](docs/decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one,
`publishVersion` takes a `Publication` and returns a boolean. It must be **one atomic conditional
write** that returns whether it wrote, and writes nothing — no form, no version, no audit row —
when it returns false: the shape of `insertSubmission` and `spendChallenge`, and for their reason.
Two publishes of one form both pass every check made before it, and only the storage can decide.

| `Publication` | Writes | Only when |
|---|---|---|
| `{ form, version, audit? }` | the form, pointing at `version` (`form` has no `currentVersionId` to give); the version; the audit row | no form holds `form.path` |
| `{ replacing, version, audit? }` | the form's `currentVersionId = version.id`; the version; the audit row | the form is there and its `currentVersionId` equals `replacing`, `null` included |

Check the condition before writing the version, so a publish that loses never meets the other's
version number or hash: on PostgreSQL, the conditional `UPDATE` of the form's row first, whose row
count is the answer, then the version. A `SELECT` of the pointer followed by an `UPDATE` is not the
condition: under `READ COMMITTED` it reads past the other publish's uncommitted write. A storage that
keeps returning nothing compiles no longer, and one that answers `true` without the condition leaves
the window open — the use-case starts a publish again only when told it was not written.
`createMemoryStorage` in `@formancy/server-core` is a second implementation to read beside your own,
and it now hands out a copy from `getFormByPath`, as a table does; the repository's
`packages/server-core/src/publish-race.test.ts` says what each condition prevents.

On PostgreSQL, run the transaction at `READ COMMITTED` rather than inherit the session's level: there,
a write waiting on another publish's tests its condition again against the row that publish
committed. At `REPEATABLE READ` or `SERIALIZABLE`, which a database, a role or a connection string
can make the default, PostgreSQL refuses that write with `40001` instead, and the client gets a
`500`. `@formancy/server`'s storage runs on connections that ask for the level as they start, which
the entry below describes.

**A client may see one new answer.** A publish declaring nothing could not be refused for a
conflict; one overtaken on every one of the server's attempts — another publish of the same form
landing each time it tries — is now `409 FORM_VERSION_CHANGED`, with the version that is current,
the body a declared one gets.

## The server's connections ask for their isolation level, and the server refuses to start if the one it asks at start did not get it (0.15.0)

**The database.** Nothing to run: every connection the server writes on asks for `READ COMMITTED` as
it starts, which PostgreSQL ranks above a default set on the server, the database or the role, so
sessions defaulting to `REPEATABLE READ` or `SERIALIZABLE` change no answer
([0267](docs/decisions/0267-the-servers-connections-start-at-read-committed.md)).

**`DATABASE_URL`.** The server now refuses to start, before it connects, when the address's own
query string gives `default_transaction_isolation` or `statement_timeout` a value other than the one
the server's connections ask for, in any case: postgres.js lays those over the server's, so either
undid them silently. The refusal names the parameter. Take it out of the address, and set it on the
database or the role if the rest of the server needs it. An address giving the same value, written
the same way, starts — `statement_timeout=1s` is refused although the server's is `1000` — and an
`options` parameter in the address is left alone; PostgreSQL ranks the server's over it.

**Behind a connection pooler.** The level is a startup parameter, and no pooler was run for this
release. A pooler that drops a startup parameter it does not know leaves the connections at the
database's default; the server asks one connection at start what it started at, and refuses to
start when that is not `READ COMMITTED`. A pooler that refuses one refuses the connection: the
server cannot connect, and says what the pooler said. The storage's connections send the parameter
from this release, so a pooler told to let through only `statement_timeout`, which the rate limits'
connections have sent since `0.5.0`, is now sent one it does not know. What holds whatever the
pooler does with it is the database's or the role's own default kept at `READ COMMITTED`,
PostgreSQL's own: with a pooler that drops the parameter, the start check then confirms it, once, at
start, and the server is right until somebody changes that default. No way through a pooler that
refuses the parameter was tried.

**If you compose `createApp` yourself**, open the database with `openDatabase(url, { log })`, which
opens it as the server's start does: the storage and the rate limits' counter, each refused before
anything connects if the address would change what its connections ask for, then the level
confirmed on one connection, then the schema; `log` is the settings you give `createApp`, so the
database's notices and the counter's lines go where the app's do. Then start what the server runs
beside its routes with `startBackgroundWork(storage, { log: app.log, fileStore })`, which
`createApp` does not: without it no webhook is delivered and no spent challenge is swept. On
shutdown, stop the work, close the app, then end the database. The self-hosting page has the
snippet. **If you hand
`createPostgresStorage` a pool of your own**, it must ask for the level — merge
`SESSIONS_AT_READ_COMMITTED`, exported beside the storage, into its connection parameters,
`postgres(url, { connection: { ...yours, ...SESSIONS_AT_READ_COMMITTED } })` — and the storage throws
as it is made on one that does not, or asks for another. `confirmReadCommitted(pool)` is the start
check, for you to run where you start, before anything is written.

**If you implement `Storage` yourself** over PostgreSQL, do as 0266 asked of `publishVersion` for
every method that writes: run it at `READ COMMITTED` rather than at the session's default — on
connections that ask for it as they start, as `@formancy/server`'s do, or on a transaction that
names it, with drizzle `db.transaction(fn, { isolationLevel: 'read committed' })`, at three round
trips a write (measured in 0267). Those whose answer otherwise depends on the level are
`insertSubmission`, `spendChallenge`, `forgetExpiredChallenges`, `leaseFile`, `settleFile`,
`releaseFile`, `deleteFiles`, `updateFormAccess`, `setCurrentVersion`, `updateWebhook`,
`updateDelivery`, `upsertDraft`, `keepExamples` and `revokeApiKey`: each answers from what
PostgreSQL does at that level once the request it waited on commits, and at the stricter ones it
refuses the waiting write with `40001`, which your client sees as a `500`.
`packages/server/src/racing-writes.integration.test.ts` races each, and its harness,
`packages/server/src/testing/in-flight.ts`, runs against any `postgres.js` address whose role may
make roles.

## A rule can withdraw an option (0.15.0)

**If you build a `FieldSnapshot` yourself** — a fake in a test of a control of your own, or React's
`FieldBinding`, which extends it — it does not compile until it gives `withdrawn`: `withdrawn: []`
for a field no `offered` rule withdraws an option from. One from the engine has it. **If you draw a
choice of your own**, draw its options through `withoutWithdrawn(options, field)` from
`@formancy/core` rather than `def.options` as they are: a control that lists every option lets
anybody choose one a rule withdraws, and one that leaves out the field's own value shows an empty
choice over a stored answer ([0262](docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

**If you run a conformance driver of your own**, the shipped `offered option` case
(`offered-option.json`) asks it, through the optional `optionsOf(path)`, which option values a
select, a radio group or a list of ticks draws, in order. A case asking a driver without it fails,
saying so, as one without `shownOf` fails the `number display` case. A driver for a renderer reads
them from the page by role inside the control the field's accessible name finds, each option by its
own accessible name, said as the value the document gives that label — not by the value the element
stores, which a renderer could put on another option's box — with a select's empty option left out,
and throws for a field it finds no such list on: the fixture validator refuses `expectOptions` on a
choice drawn as a typeahead or a tag picker, or listed by a source. Tick a list of ticks the same
way, by each option's name, and refuse to tick one that is not drawn. One with no page skips the
case through `describeConformance`'s `skip`, which takes the case's name: *an option a rule
withdraws is not offered, and an answer that holds it keeps it*.

Nothing stored converts, and a document with no `offered` rule draws what it drew.

## A form can be opened read-only (0.15.0)

**If you build a `FieldSnapshot` yourself** — a fake in a test of a control of your own, or React's
`FieldBinding`, which extends it — it does not compile until it gives `computed`: `computed: false`
for a field no rule computes. One from the engine has it. Read it, not `readOnly`, to decide whether
a number is rounded to its places where you show it: every field of a form opened read-only is
read-only, and a control of yours that rounds for `readOnly` shows a person's stored 12.345 there
as 12.35 ([0258](docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

**If you run a conformance driver of your own**, the shipped `read only form` case and its
`read only form editable` companion ask it two new things, through optional methods:
`offers(command)`, whether the control a command path names is there to press, and
`readOnlyOf(path)`, whether a field's control takes no answer. A case asking a driver without the
method fails, saying so, as one without `shownOf` fails the `number display` case. Its `mount` is
handed `readOnly: true` in `MountOptions` for a fixture that says `"readOnly": true` — those two
cases' first, `read only hidden and static` and `number display read only` — and must open the
engine with it, as it may not ignore `locale`: a driver that drops it mounts an editable form, and
`read only form` fails on the submit it finds. A driver for a renderer reads both answers from the
page, by role and accessible name as it finds everything else; one with no page skips the cases by
name, with its reason, through `describeConformance`'s `skip`.

Nothing stored converts, and a form not opened read-only draws what it drew.

## A request to a source, and `members`, carry the answers (0.15.0)

**If you implement an options source or a `members` function, nothing has to change.** A `resolve`
that reads nothing from the request's `answers` offers what it offered before, and a `members` that
takes the values alone still fits `ServerOptionsSource` and checks what it checked before
([0252](docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)). To
narrow by another answer, the field names it in `optionsReads` and the source reads it:

```ts
members: (values, answers) => yourRoomsNotIn(values, { building: answers['sites[].building'] })
```

**If you build an `OptionsRequest` yourself** — a test that calls your source with a request
literal, or a source that wraps another — it does not compile until it gives `answers`, required in
`@formancy/react` and `@formancy/angular` alike. Give `answers: {}` for a field that reads nothing,
which is what both renderers send for one.

**If you call `members` yourself**, in a test of your adapter, through the `ServerOptionsSource`
type: pass a second argument, `{}` for a field that reads nothing, or the answers keyed as the
document writes them, `{ 'sites[].building': 'B1' }`.

**If a test of yours compares what `sourcedAnswers` returns**, each entry now carries `answers`,
`{}` for a field that reads nothing.

**If your source writes into what it is told**: `answers` and every value in it are frozen copies,
so a `resolve` or a `members` that sorts a list it was told in place now throws; on the server the
submission it was asked about is refused as the source unavailable, `503`. Copy it first,
`[...(answers['tags'] as string[])].sort()`.

Nothing stored converts, and a document without `optionsReads` means what it meant.

## The form's words carry the separators it writes numbers with (0.15.0)

**If you build a `FormText` yourself** — a fake in a test, standing in for `createFormText` — it
does not compile until it gives `separators`, the two characters the form writes a number with:
`separators: { group: ',', decimal: '.' }` for English. One from `createFormText` has them, the
host's when it gives `separators` and the locale's otherwise ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).

**If you build a summary of responses yourself** — a `QuestionSummary` of kind `number` in a test —
it does not compile until it gives `said`, the range and mean as the form says them:
`said: { min: '2', max: '5', mean: '3.00' }`. One from `summariseAnswers` or `createSummary` has it.

**If you run a conformance driver of your own**, the shipped `number display` case asks it for the
text a control shows, through a new optional `shownOf(path)`, and fails, saying so, where it has
none. A driver for a renderer reads the control's text; one with no DOM skips the case by name,
with its reason, through `describeConformance`'s `skip`.

Nothing stored converts, and a number field that says neither `grouping` nor `decimals` is the
browser's number input it was.

## A version 6 rule calling `dec` of a number is refused at publish (0.15.0)

**If you run a server that has published a version 6 form whose rules call `dec` of a number
field**, publishing it again is refused as `invalid_schema` with a `version.call` error naming
`dec(double)`, until the document says version 7. `0.14.0` published such a rule, and it failed at
every evaluation there, so a computed field it writes held nothing
([0255](docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).

What a stored version with one does after the upgrade: it is not checked again, and its rules do
what they did on `0.14.0`. The engine compiles a version 6 document's rules without what version 7
added, so `dec` of a number fails at every evaluation there as it did: a computed field it writes
holds nothing, a `visible` or a `disabled` rule fails open, a `validate` rule refuses every
response, and a `required` or a `skip` rule does not apply. The rule comes to work only in a new
version declaring 7, and then does what it says: a field a `visible` rule hides has its answer
cleared, and a response its `validate` rule refused is accepted.

**Finding one.** Pass the document of each stored version to `callVersionErrors` from the new
release's `@formancy/core/authoring`; it answers the errors publishing would refuse it with. It
reads a rule with the fields declared as the model says, so `dec` of a value it cannot type — a
row's member, a group's, `dyn()`, or any field in a rule that compares a field with null — is not
found, and publishes and fails at every evaluation as on `0.14.0`: search the rules for `dec(` as
well.

**What to write instead.** Where every reader of the form runs `0.15.0` or later, declare
`specVersion: "7"`. Where one still runs `0.14.0`, write `dec(string(price))`, which `0.14.0`
reads too, for a number `String` writes without an exponent: `1e-7` and `1e+21` fail there as
*Not a decimal number*.

## A loop between computed fields that only field paths show is refused (0.15.0)

**If you run a server that has published a form with computed rules**, one of its versions may hold
a loop the engine did not see before, which every release through `0.14.0` published
([0240](docs/decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)). The order of the
computed rules was worked out on top-level names: a read of anything inside a group was a read of
the group, and a row's read of a group in its row was a node of its own. Now a read waits for every
computed rule that writes what it reads, by field path, so a loop at field granularity is refused,
at the top level as well as inside groups. The one exception is a row rule in a repeater inside a
group reading a list inside a group, or a group, whole: it waits for no row rule of a list inside a
group, only for the other rules writing into what it reads.

What a stored version with such a loop does after the upgrade, measured: its public read answers
`200`, but the engine refuses to open it in the browser; every submission to it is a `500` with a
line at `error`, and nothing is stored; publishing it again is a `422` `invalid_logic` naming the
cycle, and the version stays. Responses stored before keep what they were stored with.

**Finding one.** Build every stored version with the new release's engine. The refusal is the
engine's own, so this finds every one:

1. Take the document of each stored version — at the least each form's current version, which is
   the one that takes submissions.
2. Before upgrading, pass each to `engineRefusal` from the new release's `@formancy/core`. It builds
   the engine, whose cycle check the browser, the server's replay and its publish all run, and
   answers `undefined`, or the reason it refuses. Or, after
   upgrading, publish each form again: the publish builds the same engine before it compares the
   document with the one it holds.
3. A refusal beginning `Dependency cycle:` names the loop field by field, as
   `Dependency cycle: first -> order.lines[].x -> first`. That version does not open from the
   upgrade.
4. Publish a version without the loop. A row that needs a count of its own list reads it itself,
   `item.qty / double(size(order.lines))`; anything else the rows need, compute from what they are
   given rather than from what they compute.

Loops measured on `main`, where each was accepted, as illustrations rather than a list:

- **a total over the list read back in its rows**: `count` computed as
  `double(size(order.lines))`, with `order.lines[].share` computed as `item.qty / count`. It
  computed right. It is refused now as `count -> order.lines[].share -> count`; the row's own read
  above is the rewrite. The same total kept inside the group, `order.count`, was refused already, as
  `order -> order`;
- **a field outside the rows computed from them and read back into them**: `first` computed as
  `order.lines[0].x`, with `order.lines[].x` reading `first`. Once a row was there, neither was
  computed;
- **a row reading another row's member by position**: `order.lines[].x` computed as
  `index == 0 ? 1.0 : order.lines[0].x + 1.0`. The browser showed values the replay did not store;
- **at the top level, a row reading the group in its own row whole**: `lines[].sub.z` computed as
  `double(size(item.sub))`, or `lines[].x` reading `size(item.sub)` beside `lines[].sub.z` computed
  as `item.x * 2.0`;
- **loops that reach into a row, or read a list or a group across levels whole**: two lists of one
  group by position; a top-level row and a row in a group by position; a row in a group reading a
  top-level list whole that its row reads back; a top-level row reading a group whole whose list
  reads the top-level list back.

**Not affected**: a row rule in a repeater inside a group reading a list inside a group, or a
group, whole — a row count `size(order.lines)`, the row before `order.lines[index - 1].qty`, the
last row `index == size(order.lines) - 1`, another list's count `size(order.other)` or
`size(other.lines)`. Those open and compute as before, and two such lists that each read the other
whole open too, in one group or in two. Such a read takes the rows as the order leaves them when it
runs. The new order keeps every release's place for these rules where it can, and gave the old
values on every case measured but one, which it computes this pass where the old order was a pass
behind; it is not shown to equal the old order in general. A member another row rule computes is
this pass's value if that rule runs first and the pass before's otherwise, and the rule's own member
always the pass before's, so a value can be a pass behind where it was fresh, or fresh where it was
a pass behind. A running
total down the rows, `order.lines[index - 1].x + item.qty`, a count of another list's computed
members, or of the row's own list's, is therefore wrong in some document orders and on the replay;
do not write a new one.

## A condition on a date and time written by the editor before 0.14.0 (0.14.0)

**If a form has a rule the builder's condition editor wrote on a `datetime` field**, the rule
compares the author's wall clock as though it were UTC: its literal has no seconds and no `Z`,
`departs > "2026-10-08T10:30"`. It holds at the wrong moment, off by the author's offset from UTC
on the day they wrote it, and one using *is* never holds
([0235](docs/decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md)).
Nothing converts such a rule, because the author's time zone was never recorded. Publishing finds
one: after upgrading, publish each form again, and every such rule is a sentence in the `201`'s
`warnings` naming the rule, the field and the literal
([0236](docs/decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)).
An unchanged document is published as the version it already is, and its warnings are said all
the same. Remove each rule named and add it again in the editor, which now writes
`departs > "2026-10-08T08:30:00Z"`, then publish. The versions already published keep the rule they
were published with, as every published version does. The same warning names a rule written by
hand that compares a date, a time or a date and time with text in another shape.

## A pattern that backtracks with Unicode semantics is refused at publish (0.12.0)

**If you run a server that has published forms with a `pattern`**, one of them may be a pattern
that every release from `0.2.0` through `0.11.0` analysed without the `u` flag the engine runs it
with, and published although it can be made to backtrack
([0226](docs/decisions/0226-a-pattern-is-analysed-as-it-runs.md)). Nothing finds such a version
for you. Republish each form after upgrading: an unchanged document is analysed again before the
server compares it with the one it holds, so a pattern that backtracks is refused with its field
and complexity, and the form keeps its current version until you publish one with the pattern
rewritten. A pattern using `\p{…}`, `\P{…}` or `\u{…}` reads differently without `u` and is the
likeliest, but it is not the only kind, so republish every form with a pattern rather than only
those.

## A host's interfaces declare `this: void` (0.12.0)

**If you implement `FieldBinding` or `UploadOptions` (React or Angular), core's `UploadQueue`,
server-core's `ServerDeps` or `AuthDeps`, or the builder's `PromptRun`, `DraftRun`,
`TranslationRun` or `Relay` with an object literal written in place whose function reads
`this`**, it no longer compiles: each of their functions now declares `this: void` (TS2339 on
the `this`), which says it may be passed on detached, as a host does when it destructures
`useField`'s answer
([0225](docs/decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)).
Such a function would have lost its `this` the first time it was passed on. Read what it needs
from a variable the literal closes over instead. A class or an object built elsewhere and then
assigned compiles as before, and a parameter is checked as it was.

## A server's first start of 0.11.0 builds an index (0.11.0)

**If you run the server against a database with many submissions**, its first start of `0.11.0`
creates `submissions_by_form`, an index on `(form_id, submitted_at DESC, id DESC)` that the listing
pages by ([0222](docs/decisions/0222-submissions-are-listed-a-page-at-a-time.md)). The bootstrap
creates it with a plain `CREATE INDEX`, which holds back writes to `submissions` while it builds: a
response sent in that time waits for it. Upgrade when few responses are arriving, or create the
index yourself beforehand, `CREATE INDEX CONCURRENTLY submissions_by_form ON submissions (form_id,
submitted_at DESC, id DESC)`, and the bootstrap leaves it be. Nothing else changes: the listing
without `limit` or `after` answers as it did.

## A full repeater's status, and a field drawn with no control (0.11.0)

**If your own theme styles the shipped parts**, a repeater with a `maxItems` now draws
`repeater-status`, a polite status region, empty while the repeater has room, that says it is full
where its Add button was ([0220](docs/decisions/0220-a-full-repeater-says-so.md)). Style its empty
state with `margin: 0`, never `display: none`, which takes a live region out of the accessibility
tree.

**If a test of yours counts status regions**, it finds that one more on a repeater with a
`maxItems`.

**If a test of yours looks up a field drawn with no control by its control id** (a file field in a
deployment with no uploader, a choice whose source the deployment lacks), it now finds the
sentence drawn in the control's place, with `tabindex="-1"`. In a list of ticks, the fieldset
keeps the id, and focus moved by it lands on the sentence
([0221](docs/decisions/0221-a-field-with-no-control-is-reached-at-its-sentence.md)).

## A repeater a computed rule writes is the rule's, row by row (0.11.0)

**If you read a computed repeater's rows from stored submissions**, the ones stored from now on
carry an `_id` in each row, as every other repeater's rows do, and the ones stored before do not.
Nothing converts them; a reader that keys rows by `_id` has to allow for both
([0218](docs/decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md)).

**If you draw your own repeater from `useRepeater` or `injectRepeater`**, `canAdd` and `canRemove`
are `false` for a repeater a computed rule writes, and adding, removing or moving a row does
nothing. There is no `canMove`: read the repeater's own snapshot and leave out your move buttons
while it says `readOnly`, as the shipped renderers do:

```ts
const canMove = !useField('doses').readOnly // React
const canMove = !injectField('doses').snapshot().readOnly // Angular
```

**If a test of yours fills in a computed repeater's rows**, each field in them is read-only now,
drawn as a read-only box or as its answer in words, and nothing typed into one takes.

## An author's tools are imported from `@formancy/core/authoring` (0.10.0)

**If you import `runScenarios`, `expressionProblems`, `unknownReferences` or
`MIXED_NUMERIC_LITERAL_EXAMPLE` from `@formancy/core`**, import them from
`@formancy/core/authoring` instead, with their types — `Scenario`, `ScenarioOptions`,
`ScenarioResult`, `ScenarioFailure`, `FailureAbout`, `ExpressionProblem`, `UnknownReference`
([0217](docs/decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md)):

```ts
import { createFormEngine } from '@formancy/core' // the engine, as before
import { runScenarios } from '@formancy/core/authoring'
import type { Scenario } from '@formancy/core/authoring'
```

Nothing a form does changes: these are what a builder, a publish or a test runs on a document,
and no form calls any of them. The barrel no longer exports them, so an import of one from it
fails to compile rather than resolving to `undefined`.

## A computed field with no read-only control is drawn as its answer (0.10.0)

**If a test of yours finds a computed field by its control**, it now finds a read-only text box
named by the field's label, holding the answer in words. This applies to a tick box, a choice,
a list, a ranking, a matrix, a rating, a slider, a picker, rich text, a file or a signature that a
`computed` rule writes
([0216](docs/decisions/0216-a-computed-answer-is-read-not-operated.md)):

```ts
screen.getByRole('textbox', { name: 'Eligible' }) // value "Yes", where it was a checkbox
```

**If you register a control by type** — `byType.checkbox`, a design system's select — it is not
mounted for a field a computed rule writes when that type has no read-only box of its own. The
renderer draws the answer instead. Register it for the field's path if it should draw that field
anyway, and draw it read-only from `snapshot.readOnly`.

**A computed radio group, list of ticks, ranking or matrix is one control now**, not a group: a
required one carries `aria-required` on its box and names no hint.

## The review lists a question left unanswered (0.10.0)

**If a test of yours expects the review before sending to be empty, or to have a line for each
answer**, it now has a line for every question the form asks, in its place: one nobody answered
says *Not answered*, the word `answer.none`, with its Change. A question a rule hides, a skipped
page holds, a rule disables or computes, and a `hidden` field have none
([0214](docs/decisions/0214-the-review-names-a-question-left-unanswered.md)). The empty review's
words are said only by a form that asks nothing.

**If you draw your own review from `answersToReview`** in `@formancy/core/words`, its list now
holds those lines too, each with `answered: false`. Leave them out to keep what you drew before,
or draw them apart, as the shipped review does with the `review-unanswered` part:

```ts
const answered = answersToReview(engine, text).filter((answer) => answer.answered)
```

A submission read back, from `answersInWords`, is unchanged: it lists only what was sent.

## A signature's typed box is named after its field (0.9.0)

**If a test of yours finds a signature's typed box by its name**, the name now starts with the
field's label: *Signature: type your name* where it was *Type your name*, so that it contains the
label it is drawn under (WCAG 2.5.3)
([0212](docs/decisions/0212-a-signatures-box-says-what-its-field-says.md)). A pattern finds both:

```ts
screen.getByRole('textbox', { name: /type your name/i }) // the typed box, in English
```

**If you reworded `signature.typed`**, your words are used as they are, without the field's label;
add `{label}` to them for the name to contain it. The shipped words are `{label}: type your name`,
`{label}: Namen eingeben` and `{label} : tapez votre nom`.

**If you style or query the box by its attributes**, it now carries the field's `name`,
`aria-required`, `aria-invalid` and `aria-describedby`, as every other control does.

## A required tag picker, and a field a rule disables (0.9.0)

**If a test of yours looks for a required tag picker's hint**, it finds nothing: the tag picker
is one control to the engine now, so its box carries `aria-required="true"` and its
`aria-describedby` names no hint
([0211](docs/decisions/0211-every-id-a-field-names-is-drawn.md)). Ask the box for the attribute
instead. A list of ticks drawn as boxes is a group and keeps its hint.

**If a test of yours clicks a radio group, a rating or a signature that a rule disables**, the
answer stays as it was: each radio, the signature's typed box and its Clear button carry
`disabled`, and the drawing surface says `aria-disabled` and takes no stroke
([0210](docs/decisions/0210-a-disabled-field-has-nothing-to-operate.md)). A test that saw the
answer change was testing the defect.

## Every answer has the shape its type says (0.8.0)

**If anything posts submissions to the server other than the shipped renderers, check what it
sends.** The engine checks every answer's shape first, in the browser and on the server's
replay, whether or not the field has a constraint, and refuses another shape as `type` with
`422` ([0189](docs/decisions/0189-every-answer-has-the-shape-its-type-says.md)). Every form
version is enforced from the next submission, without a republish.

- A number is a JSON number: `"3"` is refused for a `number` field.
- An unanswered number, date, time, choice or tick box is `null` or absent, never `""`: `""` is
  an answer only to a text field.
- An empty list is `[]` and an untouched matrix `{}`, never `null`.
- A group's value is an object, and so is the answer a rule hid but kept with
  `clearOnHide: false`, which is now checked for its shape though for nothing else.
- A value posted for a `static` field is dropped.
- A computed result that does not fit its field is no longer stored; a decimal into a number
  field is stored as the number it writes.

A prefill (`initialValue`) is held to the same: one that writes `""` for a date shows a `type`
error on it after a submit. Submissions already stored are not re-examined.

## An error is said, not coded (0.8.0)

**If you wrote a conformance driver, or styled the error text, read this.** A field's error text
is now one sentence per code, each a `span` carrying `data-formancy-code`, where it was the codes
joined with commas ([0191](docs/decisions/0191-an-error-is-said-not-coded.md)). The codes are
unchanged in `submit()`, the API and every fixture.

- A driver that split the error text on `", "` reads each `[data-formancy-code]` instead, and
  the suite fails a message whose text is its own code.
- A theme that styled `[data-formancy-part="error"]` still matches it; the sentences inside
  are separated by a space.
- A host that reworded `errors.entry` and used `{codes}` still gets them; the shipped wording
  uses `{problems}`, the sentences.

## A host's own types and tests (0.8.0)

**`BuiltInErrorCode` has `exclusive`**, the code for a list holding an option that is chosen
alone with anything else ([0199](docs/decisions/0199-an-option-can-be-chosen-only-on-its-own.md)).
A `Record<BuiltInErrorCode, …>` of your own — a message for every code, say — does not compile
until it names it.

**`FieldIds` has `count`, and `FieldSnapshot` has `messages` and `optionOrder`**: the id of a
character count, a field's rule messages by code, and a shuffled field's order
([0203](docs/decisions/0203-a-limit-is-counted-while-typing.md),
[0198](docs/decisions/0198-a-rule-says-its-own-message.md),
[0200](docs/decisions/0200-options-can-be-shown-in-a-shuffled-order.md)). Code that reads them
needs nothing; a test double or a host's control that builds either by hand adds them — `{}` and
`undefined` for a field with no rule messages and no shuffle.

**A field with a `maxLength` draws a count and a `role="status"` region of its own.** A test that
asks a page for its one status region — `getByRole('status')` — finds the count's too; ask within
the element you mean, or by what it says.

**`errorSentence` takes the snapshot's `messages` as a fourth argument**, and says a field's rule
message for its code. A control of your own that calls it should pass them; without them a rule's
code is said as itself, as before.

## A radio group, a set of tick boxes and a signature carry the field's control id (0.7.0)

**If a test of yours finds a signature by the field's label**, it finds two elements now, and
Testing Library throws. The label always pointed at the control id, which nothing carried, so
`getByLabelText('Signature')` found only the drawing surface, by its `aria-label`; the box a name
is typed into carries the id now, so the label labels it too
([0186](docs/decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)). Find each
by its role and its own name:

```ts
screen.getByRole('textbox', { name: 'Type your name' }) // the typed box, in English
screen.getByRole('img', { name: 'Signature' }) // the drawing surface, named by the field's label
```

**If you style or select the markup**: a radio group's and a set of tick boxes' fieldsets carry
the control id, in both renderers and in Material, and so does a signature's typed box. Every
option keeps its own, `<control id>:<value>`.

**If you move focus by `ids.control` yourself**, you now find an element for all three, but a
fieldset takes no focus: focus it, and where focus did not land, focus the first control inside,
as the renderers' `focusControl` does. That helper is not exported; from `0.9.0`, `useGoToField`
and `injectGoToField` take the field's path and do it, moving a paged form to its page first
([0213](docs/decisions/0213-a-host-can-take-a-person-to-a-question.md)).

**If you draw a field through the registry**, put the id on your control, or on the group around
several; the React and Angular start pages say how. A component that draws it nowhere is a field
the error summary names and cannot take anybody to, as before.

Nothing is stored differently, no document changes and the spec version does not move.

## An answer is read as the value's own, and `__proto__` names none (0.7.0)

**If a form keys a field or a matrix row `__proto__`, republish it under another key.** No
release could store an answer under it: the engine wrote it into the object's prototype, and the
server's parser refuses a body that carries it. `validateSchema` now refuses it with
`key.unstorable`, so publishing such a document is a `422`. The engine refuses to open one with
a field so keyed — a version stored before answers its public read, and every submission to it
is a `500`, with a line at `error`, until it is republished ([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). One with a matrix row so valued
opens as it did, and takes no submission answering that row, which the parser refuses with a
`400`; a required one takes none at all. Their answers were never stored, so there is nothing
for `renamedFrom` to carry.

**If a form keys a field after a name every object has** — `constructor`, `toString`,
`valueOf`, `hasOwnProperty`, `isPrototypeOf` and the rest of `Object.prototype`'s — it is read
as the answer now, on the next submission, without a republish:

- a required one left empty is refused with `required`, where it was stored as answered;
- a rule reading it unanswered reads `null`, so a field a `visible` rule shows only for an answer
  stays hidden until there is one, where it was shown from the start;
- the export's cell for it is empty where nobody answered, not the source of a function;
- a draft renamed to it carries its answer across, which it did not.

**If a group, a repeater's row or a matrix holds a member keyed `constructor`**, a rule reading
it decides now. The expression library told a map by its `constructor`, so once that member was
answered every rule reading the object failed: a `validate` rule refused the submission and a
`visible` rule showed what it hides. Read again any submission refused for
such a rule, and any field shown that such a rule should have hidden. A map an expression writes
out itself still holds no `constructor`, `prototype` or `__proto__`.

**If a form keys a field `length`**, a list sent where its group or the whole submission should
be answers it no more: a required one is refused with `required`, where the list's length was
taken for the answer and the list was stored.

**If a form's messages are named after what every object has** — `toString`, `valueOf` — a
locale missing one reads the default's words, where the engine handed the renderer a function.
The builders' translation views still count such a message as translated in every locale.

**If your deployment supplies lists or checks**, a name the document gives is looked up among
the ones you configured, as the object's own members, and nothing else. A `select` sourced from
`constructor` is refused at publish where you configure sources, and its answers
`503 source_unavailable` at submission, where they were stored unchecked; a check named
`toString` answers `check_unavailable`. So hand them in as an object's own members: a list or a
check an object holds through its prototype — a getter or a method its class defines, a member
an `Object.create` inherits — is not found, and is refused as above. That is read from the code, not
measured.

**If you call the path model or read a value yourself**: `parsePath` and `formatPath` throw on
`__proto__`, and `getAt` reads only what a value holds as its own, a key only out of an object and
an index only out of a list, so `getAt({}, ['constructor'])` and `getAt([], ['length'])` are
`undefined`. `evaluate` reports `missing_variable` for a declared name the bag does not hold as
its own, `constructor` among them.

**If your builder speaks a language of its own**, `key.unstorable` is a new sentence of the
validator's. `SCHEMA_ERRORS_DE` and `SCHEMA_ERRORS_FR` say it. A catalogue of yours typed as
`SchemaErrorSentences`, which asks for every code, does not compile until it says it too; one
typed as `SchemaErrorWords`, which takes any subset, compiles and shows the English.

Nothing is stored differently, and the spec version does not move.

## A repeater is validated as a field is (0.6.0)

**If a published form says something about a repeater, read it again before you upgrade.** A
form version is immutable and the engine that reads it is not, so these are enforced on the next
submission, without a republish, in the browser and on the server
([0184](docs/decisions/0184-a-repeater-is-validated-as-a-field-is.md)):

- `maxItems` — more rows are refused with `maxItems`, and a draft saved with more rows is refused
  until it loses one. No add button is offered at the maximum.
- `required` on the repeater, or a `required` rule aimed at it — no rows are refused with
  `required`. A row is enough; what a row must hold is still said by the fields in it.
- A `validate` rule whose target is the repeater — it runs now, reading the form as a field's
  rule does, and refuses with its `code`, or `invalid` when it cannot be evaluated. **It has never
  run before**, so nothing has ever shown it to be right: one written wrong refuses every
  submission. Run it against the form's examples, or a submission you know is good.
- `minItems` — a short list is still topped up as the form opens, and a row cannot be removed
  below it. No remove button is offered at the minimum.

And two things that hid less than they said, now hide what they say: a field inside a group a
`visible` rule hides is not drawn and not validated, so a submission refused for a required one
there is accepted; and `clearOnHide: false` on a group or a repeater keeps its answers, where they
were cleared whatever it said.

**If you keep examples for a form** — in the admin, through `PUT /f/:path/examples`, or as
`check_scenarios` input: one that expects the form to be invalid lists every error, and a
repeater outside its bounds now has one at its own path. Add it, as
`"errors": { "items": ["maxItems"] }`; `errors` and `visible` may name a list now, and setting
one whole is still refused.

**If you add or remove rows yourself**, through `engine.addRow`, `removeRow`, `useRepeater` or
`injectRepeater`: past a bound they throw a `RangeError`. Ask first —

```ts
if (engine.canAddRow(['items'])) engine.addRow(['items'])
```

— or read `canAdd` and `canRemove` from `useRepeater` and `injectRepeater`.

**If you read the engine's errors by field**, from `validate`, `submit`, `visibleErrors` or
`firstInvalid`: a repeater's own path, `items`, appears beside its rows' — `{ items: ['maxItems'] }`
— and `getFieldSnapshot(['items'])` answers for it with `type: 'repeater'`.

**If you style or replace the repeater's markup**: its fieldset has the engine's `id` for it, a
`data-state` of `valid` or `invalid`, an `aria-describedby`, a `required-hint` when it is required
and a `data-formancy-part="error"` paragraph when it is invalid, between the rows and the add
button. The Angular renderer no longer tops the rows up to `minItems` in an effect; the engine
does it, when the form opens and when a repeater a rule hid is shown again.

Nothing is stored differently, no document changes and the spec version does not move.
## A deployment with no model says so in a 200 (0.6.0)

**A client may see a new answer.** `GET /model` on a server with no model answers `200` with
`{ "provider": null, "model": null }`, where it answered `404` with
`{ "error": "model_not_configured" }`. With a model it answers `{ "provider": …, "model": … }` as
before, and who may ask is unchanged
([0183](docs/decisions/0183-no-model-is-an-answer.md)).

**If a page of yours asks it** — to decide whether to draw the prompt pane — read the provider
rather than the status: a string is a model, `null` is none. Keep reading a `404` as none while
the page may meet a `0.5.0` server, which is the only release that answers it that way:

```ts
const response = await fetch('/api/model', { headers: { authorization: `Bearer ${session}` } })
const body = response.ok ? ((await response.json()) as { provider: string | null; model: string | null }) : undefined
const model = typeof body?.provider === 'string' && typeof body.model === 'string' ? body : undefined
```

The admin needs nothing: every release that has the route already reads the new answer as none.
`POST /model/complete` on a server with no model still answers `404` `model_not_configured`.
Nothing is stored differently.

## A source may answer a page (0.6.0)

**If you implement an options source, nothing has to change.** A list of rows is read exactly as
before, its true total included. To say that a list goes on without counting it, answer one page:
read one row more than `limit` and say whether you got it
([0177](docs/decisions/0177-a-source-may-say-its-list-goes-on.md)).

```ts
resolve: async ({ kind, query, values, limit, signal }) => {
  if (kind === 'labels') return yourRowsByValue(values, { signal })
  const rows = await yourSearch(query, { limit: limit + 1, signal })
  return { options: rows.slice(0, limit), more: rows.length > limit }
}
```

A row you matched and cannot hand over — a value longer than the 200 characters a select can
store, say — is left out of `options` and counted in `withheld`. A page is read strictly: `more` is
required and a boolean, `withheld` a whole number of 0 or more, and any other key, a `total`
included, refuses the whole answer, which the field shows as a source that failed.

**If you call `resolve` yourself** — a test, or a source that wraps another — its answer is now a
list or a page, and code that treated it as an array does not compile. Narrow it with
`Array.isArray(answer) ? answer : answer.options`, or read it through `acceptRemoteAnswer` from
`@formancy/spec`, which refuses what the controls refuse.

**If you reworded the options words**, in `FormancyProvider`'s `words` or
`provideFormancy(engine, { words })`: a plain select no longer says `options.failed`,
`options.capped` or `options.tooShort`. It says `options.failedListed`, `options.cappedListed` and
`options.searchOnly`, and the new `options.moreListed`; a typeahead says the new `options.more`, and
either control `options.withheld`. Add your words for them; a language you added says them in
English until you do. `options.capped` and `options.tooShort` keep their ids and their parameters,
for the typeahead.

**If your source answers `labels` with nothing**, counting on a search to name what a field holds:
a field a rule disables no longer searches, so it shows the stored value itself. Answer `labels`
with the rows for the values asked.

Nothing is stored differently, no document changes and the spec version does not move.

## A computed field is the engine's (0.6.0)

**Only its rule writes a field a `computed` rule targets**
([0181](docs/decisions/0181-a-computed-value-is-the-engines.md)).

- **If you put a value into one** — `initialValue` as a prefill, or `setValue` — it is no longer
  kept. `setValue` on a computed field does nothing, and the field's value is taken out of the
  initial value before the first pass. It only ever stood while an input the rule reads was empty;
  as soon as the rule could be evaluated it was overwritten.
- **If you draw your own controls** through the registry or `useField` / `injectField`, the field
  snapshot has a new `readOnly`. Draw the field read-only when it is set, as the built-in controls
  do, or a person types into a box that keeps nothing. Code that builds a `FieldSnapshot` by hand,
  a test double say, does not compile until it sets `readOnly`.
- **What is stored changes in one case.** A submission whose computed field the server cannot
  compute, because an input it reads is missing, is stored without that field. Until now it was
  stored with whatever value was sent. A resumed draft in the same state shows the field empty
  rather than the value computed earlier.

No document changes, nothing stored is converted, and the spec version does not move.

## A NUL character is refused (0.5.0)

**A client may see new answers.**

- A request body with a NUL character, U+0000, in any string or any member's name is answered
  `400` with `{"error":"nul_character","pointer":"…","message":"…"}` before the route runs, where
  `pointer` is the JSON Pointer to where it sits
  ([0173](docs/decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)).
  Most such bodies were a `500`. Three were answered: a sign-in with one in its password (`401`,
  or a session for the user below), a model request with one in its text (`200`), and a submission
  with one only in an answer the form drops (`201`, stored without it). A management route answers
  it before it asks for a session, as it answers a body that does not parse.
- A NUL in an address — `%00` in a form's path, a draft's or a file's id — is answered as a name
  nothing has: `404 unknown_form` for a path, where it was a `500`.

**Users.** `POST /users` accepted a password with a NUL in it. Such a user cannot sign in now, and
nothing records which users they are: the password is stored as a hash. No route deletes a user
or changes a password, so their address stays taken.

**If you implement `Storage` yourself:** `getFormByPath`, `getDraft`, `getUserByEmail` and
`findApiKeysByPrefix` find nothing for a value no row could hold, rather than throwing, as
`getFile` does for an id.

**The database.** Nothing changes: no row ever held a NUL, since every write of one failed.

## A 5xx says nothing of what was thrown (0.5.0)

**A client may see new answers.**

- A 5xx the server did not answer on purpose is
  `{"statusCode":500,"error":"Internal Server Error","message":"Internal Server Error"}`: the
  status's name as both words, where `message` was the thrown error's own. A client that showed a
  5xx's `message` shows the status's name. A sign-in or a request to the model refused for want
  of a count keeps `"code": "RATE_LIMIT_UNAVAILABLE"`, and its `message` is now
  `Service Unavailable`. A 4xx is answered as before
  ([0172](docs/decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)).
- `GET` and `PUT /f/:path/files/:id` with an id that is not a uuid answer `404` with
  `{"error":"unknown_file"}`, a response naming such a file `422`, and
  `POST /deliveries/:id/replay` with one `404`, where each was a `500`.
- `PUT /f/:path/files/:id` is limited, thirty a minute per address, counted apart from the offers:
  past that it answers `429` with `Retry-After`. An uploader that resends a file's bytes in a loop
  meets it.

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one:
`getFile` and `getDelivery` answer `undefined` for an id no row has, whatever its shape, rather
than throwing — the id arrives from a URL or a response, as anybody wrote it.

**The database.** Nothing changes.

## Every rate limit is counted in the database (0.5.0)

**The database.** The server adds a table, `rate_limit_counters`, on start with `CREATE UNLOGGED
TABLE IF NOT EXISTS`, as it creates every table: one row per route and client, the key, the count
and when its window ends. There is nothing to run and nothing to backfill: a database from before
it gains the table empty, and every client starts a fresh window, which is what a restart of the
old server did too
([0170](docs/decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
It is **unlogged**: a crash empties it, and it is on no standby, which costs each client one
fresh window. If you grant the application's role privileges table by table, it needs `SELECT`,
`INSERT`, `UPDATE` and `DELETE` on `rate_limit_counters`; without them every count fails, nobody
can sign in, and the public plane has no limit. **Each server process opens four connections
more**, the counter's own, beside the up to ten its storage opens: a database whose
`max_connections` was sized to the server's ten a replica needs fourteen. From the unreleased
change above, a missing grant still refuses a sign-in, and the public plane is counted in that app
instead. The image runs one app in a process.

**If you call `createApp` yourself**, rather than running the server, open the counter with
`const rateLimits = createPostgresRateLimitStore(databaseUrl)`, pass
`rateLimitStore: rateLimits.store`, and call `rateLimits.end()` once the app is closed. It takes
the database's address rather than your pool because it opens connections of its own, so that a
counter which cannot answer holds none of yours. Give it a logger as `log` to be told when it
stops answering and when it answers again (`ratelimit.unanswered`, `ratelimit.answering`); without
one it says nothing, as `createApp` without one keeps no log. Without the store, `createApp`
counts in the process, as every release before this did, and behind N replicas each limit allows
N times what it says. The table comes from `bootstrapSchema`, as the others do.

**A client may see a new answer.** `POST /auth/login` and `POST /model/complete` answer `503`
with `{ "code": "RATE_LIMIT_UNAVAILABLE", "message": … }` when the request could not be counted
against its limit within a second; nothing was checked and nothing was asked, and trying again is
the remedy. The admin says so. The public routes never answer it: while the count cannot be had,
they go through uncounted. From the unreleased change above, they are counted in that process
instead
([0330](docs/decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md)).

## A response is sent with the token its form was handed out with (0.5.0)

**Why you cannot skip this.** A response sent twice — the retry a dropped connection forces, a
replay — was stored twice, with two ids and two webhooks, and nothing told the copies from two
respondents. Now a response is stored under the id its token names, once
([0169](docs/decisions/0169-a-response-is-stored-once.md)), and an anonymous submission without
the token is refused.

**What changes for a client.** Read the token where you already read the schema hash:

```
GET /f/:path           ->  200 { version, schemaHash, schema, submissionToken }   (no-store)
POST /f/:path/drafts   ->  201 { draftId, token, submissionToken }
GET /f/:path/drafts/:id ->  200 { outcome: "resumed", …, submissionToken }
```

and send it back:

```
POST /f/:path/submissions   X-Formancy-Schema-Hash: <hash>
                            X-Formancy-Submission-Token: <submissionToken>
```

Send the draft's once a draft has started or been resumed, and the form's otherwise. Without the
header an anonymous submission is `400 submission_token_required`; with one this server did not
sign for that form, `400 submission_token_invalid` — read the form again for a new one; with one
whose response is stored, `409 submission_token_spent` and the stored `id`. A `409` is therefore
two things now: switch on `error`. A signed-in submitter or an API key may leave the header out.
Nothing in `@formancy/react` or `@formancy/angular` changes: they send nothing.

**Keep a cache off `GET /f/:path`.** The reply is per reading and says `Cache-Control:
no-store`. A cache that keeps it anyway hands one token to everybody behind it, and every response
after the first is refused as already sent.

**The database.** Nothing changes: the token's id is the submission's id, which was already the
primary key. Submissions stored before keep their ids, and no token names them.

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one:

| Method | Does | Must |
|---|---|---|
| `insertSubmission(record, deliveries?, claimFileIds?, audit?)` | Now returns `true` when it stored, `false` when a submission with `record.id` is already stored | Decide that **atomically**, and when it is `false` write nothing at all — no delivery, no claim, no audit row. Two sends of one response both pass every check before it |
| `hasSubmission(id)` | Whether a submission with this id is stored | — |

The PostgreSQL storage inserts the submission first with `ON CONFLICT DO NOTHING` and looks at
what came back, as `spendChallenge` does; `createMemoryStorage` is a second implementation to read
beside yours. `ServerDeps.draftSecret` keeps its name and now signs the token as well as a
draft's key.

## A form's examples are kept beside it (0.5.0)

**The database.** The server adds a table, `form_examples`, on start with `CREATE TABLE IF NOT
EXISTS`, as it creates every table: one row per form, its primary key the form's id and a
foreign key to `forms`, holding the examples and the sample as `jsonb`. There is nothing to run
and nothing to backfill: a database from before it gains the table empty, and every form has no
examples, which is what it had
([0166](docs/decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
If you grant the application's role privileges table by table, it needs `SELECT`, `INSERT` and
`UPDATE` on `form_examples`: a write is an insert that replaces the form's row when there is one.

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one,
add two methods. `ExamplesRecord` is `{ formId, scenarios, sample, updatedAt }`, `sample` being
null when none was kept.

| Method | Does | Must |
|---|---|---|
| `getExamples(formId)` | Returns the form's record, or `undefined` when none was ever kept | — |
| `keepExamples(record, audit?)` | Replaces the form's record whole, and appends `audit` | Write both in **one commit**, as `publishVersion` does, and refuse a record for a form that is not there |

Nothing in the port reads the examples: whether they are examples is `keepExamples` in
`@formancy/server-core`'s question, asked before your method is called. `createMemoryStorage` is
a second implementation to read beside yours, and `packages/server-core/src/examples.test.ts`
says what each rule prevents.

**A client may see more warnings.** A publish's `201` may now carry, in `warnings`, a sentence
for each of the form's examples that held against the version it had and does not hold against
the new one, and one naming anything kept with them that is not an example and so was not run.
It is the same list 0097 put there, so a client that shows it needs nothing new; a
pipeline that fails on any warning will now fail on these too. And the audit log has one more
action, `form.examples.changed`.

## A file is received by one request at a time (0.5.0)

**The database.** `files` gains a nullable `receiving_until timestamptz`, which the server adds
on start with `ADD COLUMN IF NOT EXISTS`, as it added the access and webhook-health columns
before it. There is nothing to run and nothing to backfill: null means nobody is receiving the file, which is true
of every row that exists when you upgrade. The `CHECK` on `state` is unchanged — still
`offered`, `stored`, `claimed`
([0153](docs/decisions/0153-a-file-is-received-by-one-request-at-a-time.md)).

**If you implement `Storage` yourself**, rather than using `@formancy/server`'s PostgreSQL one,
remove `updateFile` and implement three methods. Each must be **one atomic conditional write**
that returns whether it matched — the shape of `spendChallenge`, and for its reason: two
requests for one file both pass every check made before it, and only the storage can decide.

| Method | Writes | Only when |
|---|---|---|
| `leaseFile(id, nowIso, untilIso)` | `receivingUntil = untilIso` | the file is `offered`, and `receivingUntil` is null or not after `nowIso` |
| `settleFile(id, untilIso)` | `state = 'stored'`, `receivingUntil = null` | the file is `offered`, and `receivingUntil` equals `untilIso` |
| `releaseFile(id, untilIso)` | `receivingUntil = null` | `receivingUntil` equals `untilIso` |

`settleFile` writes the state and the lease and **never the submission**. A file's submission is
written only by `insertSubmission`'s claim; the write that ended an upload setting it is the
defect this change removes. `getFile` and `abandonedFiles` return `receivingUntil`, null when
nobody holds the file, and `insertFile` stores it. `createMemoryStorage` in
`@formancy/server-core` is a second implementation to read beside your own, and the
*receiving a file* cases in the repository's `packages/server-core/src/uploads.test.ts` say what
each condition prevents.

**A client may see a new answer.** `PUT /f/:path/files/:id` can reply
`409 { error: "busy", message }`: another request is receiving that file, or this one took
longer than the server holds a file for one request. Either way this upload was not accepted,
and sending the bytes again is the remedy. A client that shows the server's `message` when an upload fails, as the
admin's does, needs nothing new.

## Drafts need a token (0.2.0)

**Why you cannot skip this.** The previous draft routes let anybody read or
overwrite anybody's part-filled form: both were unauthenticated and the id came
from the caller. If you autosave drafts on a public form, treat any draft written
before this change as having been readable
([0062](docs/decisions/0062-a-draft-carries-its-own-key.md)).

**What changes.** Start a draft instead of inventing an id:

```
POST /f/:path/drafts   ->  201 { draftId, token }
```

Then send the token on both of the routes you already use:

```
PUT /f/:path/drafts/:draftId    X-Formancy-Draft-Token: <token>
GET /f/:path/drafts/:draftId    X-Formancy-Draft-Token: <token>
```

Without the header both answer **401**. With a token that does not match, the
`GET` answers **404** — the same as a draft that is not there, on purpose, so the
reply cannot be used to find out which ids exist — and the `PUT` answers **403**.

**Keep the token wherever you kept the id**, and keep it instead of the id rather
than as well: the id is no longer a secret and the token is the only way back into
the draft. Losing it loses the draft, and there is no recovery path, because a
recovery path that works for whoever asks is the hole again.

**Drafts written before the change cannot be resumed**, since no token was ever
minted for them. They are swept on the usual schedule.
