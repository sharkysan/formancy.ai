---
title: Roadmap and status
description: What exists in formancy today, what is deliberately missing, and what comes next.
---

Written to be honest rather than encouraging. Everything under "what exists" is
covered by tests in the repository; everything under "what does not" is absent,
not partial.

## What exists

**The spec** (`@formancy/spec`) — the versioned form document, its JSON Schema,
a validator whose messages are written for form authors, a canonical content
hash, and `diffSchemas` with a compatible / lossy / breaking severity model.

**A type per form** (`@formancy/cli`) — `formancy types form.json` prints the TypeScript type
of what the form's submissions hold, from `answersTypeScript` in `@formancy/spec`, which reads
the same table of answer shapes the engine refuses a submission against
([0189](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0189-every-answer-has-the-shape-its-type-says.md),
[0190](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0190-a-form-has-a-type.md)).
See [Typed submissions](/docs/concepts/typed-submissions/).

**Expressions** (`@formancy/expressions`) — CEL behind our own
parse / check / compile / evaluate interface, with structural and runtime
limits, per-kind function allow-lists, injected capabilities, and an exact
decimal type for money.

**The engine** (`@formancy/core`) — one build that runs in a browser and in
Node: the reactive graph, conditional visibility, computed values, row-scoped
rules inside repeaters, model validators, wizard semantics, identity-stable
snapshots, and engine-minted accessibility ids.

**Three renderers** — `@formancy/react` (hooks, unstyled components, error
summary), `@formancy/angular` (signals, zoneless, DI registry) and `@formancy/vue`
(single-file components, composables, slots). All pass the same conformance fixtures, and the
same cases over what a form does with somebody at it
([0305](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md)). `@formancy/angular/material` draws with Angular Material what
Material has an equivalent for, held to the same fixtures
([0132](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0132-material-draws-what-it-has-an-equivalent-for.md)).

**The conformance suite** (`@formancy/conformance`) — published, so third-party
renderers can self-certify.

**Two builders** (`@formancy/builder-react` and `@formancy/builder-angular`, over
`@formancy/builder-core`) — schema editing as commands with undo/redo and valid-target computation, where a
command that would produce an invalid document is refused rather than applied,
and a rename declares `renamedFrom` so collected answers follow the field. Over
that: a structure tree, an arrangement tree for rows and columns, a field
palette, a property panel generated from the spec's own JSON Schema, and a
condition editor that compiles to CEL — all worked by keyboard, the trees with a drag
surface added afterwards and a button for each command, as further routes to the same commands. Rows and
columns can also be dragged on the rendered form itself. A wizard is buildable:
`p` adds a page, and the first one takes the fields already at the top level,
because the engine gives a field that is not inside a page to page one wherever
it sits ([0081](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0081-a-page-absorbs-the-form-it-joins.md)).
Both builders carry every pane, decided once in `builder-core` so the two cannot offer
different things ([0091](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0091-a-second-builder-is-a-binding.md)), and both save a field
as a block — with the rules that live inside it — to insert into the next form
([0135](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0135-a-block-is-a-field-with-its-rules.md)).
`d` duplicates a field in place, with every rule about it aimed at the copy, and the
property panel changes what kind of question a field asks while keeping what still applies
([0192](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0192-a-field-can-be-copied-and-its-kind-changed.md)).
On a choice it adds "Other, please specify" in one step — the option, a text field after it
and the rules that show and require it while "Other" is chosen
([0202](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0202-other-please-specify-is-a-command.md)).
The builder's words come from one catalogue in `builder-core`, English, German and French: a
session refuses, offers destinations and names layout nodes in the language it was
opened in, and every surface of both builders shows and announces everything in it. The
playground's Language switch changes the builder as well as the form
([0114](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0114-the-builder-speaks-the-authors-language.md),
[0116](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0116-what-a-builder-says-is-decided-once.md)).

**The backend** (`@formancy/server`) — Fastify and Postgres: publish with the
engine as the save gate, submissions replayed server-side and stored canonical,
drafts with lazy migration, submissions listing, CSV export unioned across
versions, a management plane behind sessions, API keys and role-based
authorization, per-IP rate limiting counted in the database every replica
shares, per-form origin allowlists on the public plane, a token every form is
handed out with so that a response sent twice is stored once
([0169](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0169-a-response-is-stored-once.md)),
and webhooks delivered from a transactional outbox to an address the server
resolved and checked itself. It keeps a request log, on by default: a
line per request and per error, built from a list of fields that has no place for
a body, a header, an answer or an error's words
([0168](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0168-the-log-is-built-from-a-list-of-fields.md)).

**The apps** — a playground (schema or builder, live form and engine state side
by side, with theme and language switchers), the self-hosted admin (the
builder in a three-pane inspector, a raw schema editor, publish, version
history, submissions and export), and an Angular starter — the builder and a form drawn
with Material side by side, saving the form being built — which
[formancy.ai/angular-form-builder](https://formancy.ai/angular-form-builder/) runs in the
page ([0133](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0133-the-angular-starter-is-the-builder-and-the-form.md)).

**A visual theme editor**, in the playground's third editor mode. Every token the
applied theme declares, discovered from its stylesheet — which is what lets it work on a
theme nobody here wrote, and what a fixed set of controls could not do: the four shipped
themes declare different vocabularies on purpose
([0103](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0103-a-theme-editor-edits-what-a-theme-declares.md)).
It emits a patch rather than a fork, and it does not persist: what you leave with is a
CSS file — and that file is the preset. **Import CSS** reads it back through the same rule
the editor discovers tokens by, replaces what was being edited, and says what it could
not apply: a token the theme does not declare, another theme's tokens, or a declaration
on `:root` that would never reach a themed form
([0124](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0124-a-theme-preset-is-the-patch-read-back.md)).
A stored theme needs somewhere to put it, which is a backend decision nobody has taken.

**A rules overview** in both builders: every rule in the form under the field or page it is
about, in words where the condition editor wrote it and as CEL where somebody did. Given the
answers a preview holds, each says what it does now and why — "Hidden now. Country is
Switzerland: no — it is Germany" — and a rule that cannot be decided says so, and that its
field is shown because of it. The verdicts are tested to agree with the engine; a rule on a
field in a repeater row is listed, and has no verdict, because it has one per row
([0128](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0128-a-form-says-why-a-field-is-hidden.md)).

**Spec version 7 is frozen** ([0269](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)), with rule kinds,
properties and calls in a rule. The `suggest` rule kind's expression fills a field in a new form,
and follows what it reads, until somebody answers the field — a date suggested from today that a
person can change, a name on a badge taken from the name given. From the first value written there
the answer is the person's. A form opened from a draft, a prefill or the server's replay of a
submission is not filled, so what the server stores is what was sent. Both builders offer it only on a field that can take one
([0249](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
Two suggestions that read each other, litres and cubic metres, are a pair, the one loop a form may
have: whichever of the two is typed fills the other, even if it was answered before
([0250](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)).
The `offered` rule kind keeps one of a choice's own options on offer while its condition holds — a
status only an administrator may set to *rejected* — and withdraws it from what can be newly chosen
while it does not, in every choice control of both renderers; a value already chosen stays, listed
and chosen, so a record somebody else set opens as it was. It is presentation, not access control
([0262](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).
A sourced list may name the other answers its source is told, `optionsReads`, so the cantons on
offer follow the country chosen, and a choice is cleared when a person changes an answer it was
narrowed by ([0252](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md),
[0253](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
A `number` field may show its answer with `grouping` and `decimals`, `1'234.50`, and stores the
number ([0254](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
In a rule, `dec` gives a number as the decimal it prints as, rounding takes a mode and
`roundSignificant` keeps significant digits
([0255](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)), and
`hasRole` asks whether whoever is filling the form in holds a role
([0261](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)). It is what a new document is
written in, and `0.15.0` is the first release that reads it.

**Spec version 6 is frozen** ([0239](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)), with one property: a
`time`'s or a `datetime`'s `precision`, how many digits follow the seconds, 0 to 9, so that a test
run timed to the second and a device's log to the microsecond are collected as they are. Every
answer to such a field has that one width; it is typed into in both renderers, and both
builders' condition editors use the renderers' own control for it
([0238](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)). `0.14.0` is
the first release that reads it, and writes it.

**Spec version 5 is frozen** ([0201](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)), with seven properties: a field's `description`, help text
read out with the control rather than as its name; its `autocomplete`, the input purpose
WCAG 1.3.5 asks for, set on the control for a browser to fill ([0195](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0195-a-field-says-what-its-answer-is-for-autofill.md)); its
`placeholder`, an example of the answer that never stands in for the label ([0196](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0196-a-placeholder-is-an-example-never-the-label.md)); and its
`default`, the answer a new form, a new row or a field shown again starts with, which the field checks as an answer and nothing handed in is given ([0197](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0197-a-default-is-where-something-fresh-starts.md)) — the first three
drawn by both renderers and the fourth applied by the engine, all offered by the builder's panel, and the texts extracted for translation ([0194](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0194-spec-5-opens-with-a-fields-description.md)). A `validate` rule says its own `message`, in the form's language, for its code, where its code used to be shown as written, and the builder asks for it ([0198](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0198-a-rule-says-its-own-message.md)). An option of a list of ticks may be one chosen alone — "None of these" — which every control ticks by one function and the engine refuses with anything else ([0199](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0199-an-option-can-be-chosen-only-on-its-own.md)). And a choice's options may be shown in an order the engine chooses once, with the ones that keep their place where they are written, while the answer keeps the written order ([0200](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0200-options-can-be-shown-in-a-shuffled-order.md)). `0.8.0` is the
first release that reads it.

**Spec version 4 is frozen**, with two field types, two widgets and three properties
([0140](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)). The types are the
survey constructs that store an answer no other type holds: `ranking`, the order chosen
([0138](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0138-a-ranking-stores-the-order-chosen.md)), and `matrix`, one question per row
([0139](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0139-a-matrix-answers-one-question-per-row.md)). The widgets, `rating` and
`slider`, are on `number` because neither changes the answer, and `step` is a field
property rather than widget configuration, because it says which values are valid and the
server has to agree ([0104](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0104-spec-4-opens-with-a-widget-not-a-type.md)). An NPS
question is `rating` with `min: 0` and `max: 10`. Options of a radio group or a set of
checkboxes may carry a picture ([0126](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0126-an-option-may-carry-a-picture.md)), and the
`mask` property on a `text` field is the shape an answer is typed into, with the answer
holding only what was typed ([0125](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0125-a-mask-stores-what-was-typed.md)).

## What does not exist yet

- ~~**Dropping *between* two elements** rather than onto one.~~ **Built, and without the gap
  targets this said it would need.** A pointer in the space between two nodes is over their
  container, so the gap is read from where the container's children were drawn and the nearer
  of them is aimed at; the renderers emit nothing new. Before, a field dropped there landed
  above or below the whole container, and between two top-level nodes nothing was offered
  ([0146](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0146-a-drop-between-two-nodes-is-read-from-where-they-were-drawn.md)).
  Where a theme leaves no space between two nodes there is no gap to aim at, and the halves
  of the neighbours decide as they did.
- ~~**Nested condition groups** in the builder's editor.~~ **Built, one level deep.**
  "(A and B) or C" can be written; a group inside a group inside a group cannot, which
  is where the parentheses stop being readable. The comparisons and the value control
  follow the field compared
  ([0127](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0127-a-condition-nests-one-level.md)).
- ~~**Rules on fields inside a repeater row**, from the builder.~~ **Built.** A rule on
  `items[].note` compares the fields of its own row, offered as "Quantity in this row", and
  a rename carries `item.` references along
  ([0129](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0129-a-row-rule-is-written-in-the-row.md)).
  The rules overview gives it a verdict per row, evaluated as the engine evaluates that row
  ([0147](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0147-a-rule-in-a-repeater-row-is-explained-row-by-row.md)).
- ~~**Virus scanning** of uploaded files~~ **Built**, when a deployment runs ClamAV: an
  upload is scanned before it is kept and refused when it cannot be
  ([0131](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0131-an-upload-is-scanned-before-it-is-kept.md)).
- **Resumable uploads.** The deployment's byte ceiling is also the largest single
  file.
- ~~**Per-file upload progress.**~~ **Built**, with cancelling, retrying,
  reordering and thumbnails: the `Uploader` is told the field, a signal and a
  progress callback, and each file is its own upload
  ([0130](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0130-each-file-is-its-own-upload.md)).
  What is not built is a thumbnail of a file stored before the page was opened,
  whose bytes are not in the browser.
- **A presigned upload path.** The object store landed, so bytes survive more
  than one replica — but they still travel through the server, so the request
  body cap is also the largest file anybody can send.
- **Form actions** beyond webhooks.
- **OIDC / SAML.** Local users and API keys only for now.
- ~~**A worked example of saving a partly-filled form.**~~ **Built.** The admin's
  *Try it* opens the published form against the server and does the three things
  [Drafts](/docs/concepts/drafts/) asks a host to get right: it saves two seconds after
  the typing stops rather than per keystroke, it keeps the token the server minted and
  sends it in a header, and it shows the resume notice and refuses to save a draft that
  came back read-only. Not demonstrated there: the **anonymous** submission path, since
  the admin is signed in and skips the challenge.
- ~~**Translated form content.**~~ **Authoring is built.** The admin's *Languages*
  extracts every literal label into a message reference, keeping the words, and a
  translator works down a table per language with untranslated messages marked rather
  than shown as their fallback. A message nothing refers to any more is listed and never
  collected ([0084](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0084-a-translation-is-authored-not-imported.md)).
  One press extracts every text the format has — wherever its schema says a property is text —
  the form is previewed in the language being worked on without editing the document to
  look at it, and a catalogue goes out and comes back as a file carrying the source beside
  every target. Not XLIFF: that is a format with a specification and a namespace, and
  shipping half of one would be worse than shipping none.
- ~~**Concurrent editing of one form.**~~ **Collision control is built**: a publish that
  declares the version it was opened from is refused with `409` when somebody else has
  published since, with the current schema attached — see *Two people editing one form*
  below. Not built: two people editing at the same time with their changes merged. The
  second publish is refused rather than lost, and reconciling it is a person's job.
- **An object store in the compose file.** The design calls for Garage and the
  compose files give a local files volume instead, so uploads do not survive more
  than one replica. (An earlier version of this entry said the one-command path
  was missing, which was simply wrong — `compose.yaml` has given
  `docker compose up -d` for some time, and `compose.published.yaml` now does it
  from the signed image without a checkout.)
- **Multi-tenancy, PDF output, e-signatures, analytics.**
- ~~**A Vue renderer.**~~ **Built**, from the engine protocol that was designed for one. **A builder for Vue
  is not**, and is not planned: a form is made in either builder and drawn in Vue.
- ~~**A command-line tool.**~~ **Built, with one command, and the way this said it would
  have to be.** The type is derived from a form's model by `answersTypeScript` in
  `@formancy/spec`, and `@formancy/cli` declares a `formancy` bin that calls it, so a build
  script and the command get one answer. Getting there took more than a printer: the engine
  checked an answer's shape only where a constraint read it, so a type printed from the
  documentation would have been wrong about stored data, and every answer is now checked
  first ([0189](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0189-every-answer-has-the-shape-its-type-says.md)).
  Migrating a document is still `upgradeSpecVersion`, a function; there is no `migrate`
  command, and this page once credited one.
- **A function that adds up a list.** An expression has `map`, `filter` and `size()`, and nothing
  that turns a list of amounts into their total, so a total over a repeater's rows is written out
  one row at a time under a cap — [Logic](/docs/concepts/logic/#no-function-adds-up-a-list) shows
  how, and what it costs. What adding one would take:
  - **A spec version.** A function is something a document can say, and version 4 is frozen
    ([0140](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)).
    A version 4 reader handed a document calling it would find the document valid and then fail
    to build the form; the version a document declares is how a reader knows beforehand whether
    it can read it
    ([0051](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0051-spec-2-adds-types.md)).
  - **A version gate that reads inside an expression.** The version ledger names a document's
    constructs and not the functions in its rules
    ([0145](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0145-a-version-for-everything-a-document-can-say.md)),
    and `validateSchema` cannot parse one, since the expression language is a layer above the
    spec: today it passes a version 4 document calling `sum`, and only building the engine
    refuses it. What a kind may call would have to depend on the version the document declares.
  - **One definition, in `@formancy/expressions`.** Both renderers and the server's replay run the
    same engine build
    ([0006](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0006-one-engine-build.md)),
    so the function is written once — but it has to decide what the format never had to: a total
    of `decimal` amounts stays a `decimal`, an unanswered row is a rule rather than an error, and
    its cost is metered by the length of the list, so the replay cannot run out of steps where the
    browser did not.
  - **The same total on the server.** A computed value is recomputed on the replay and overwrites
    what the browser sent, so a total has to come out the same, in row order, in both.
  - **A type for what it returns.** Publishing checks each expression against the types the model
    declares
    ([0054](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0054-expressions-that-never-work.md)),
    and a list reaches an expression with elements of no declared type.

Field **type names** for several of these are reserved — `multiselect` and `combobox` are
absent from the type list, the first because several ticks from one list is already a type
of its own and the second because one answer typed into a list is a widget on a select.

**Reserving a name costs nothing; adding the type costs a spec version.** Those
are different things, and an earlier version of this page ran them together. The
format is additive — a new type removes nothing, every older document stays
valid, and `upgradeSpecVersion` stays one line — but the version line is a
contract for *readers*, and a reader that speaks the older version does not
half-understand a type it has never heard of: it renders nothing, collects
nothing, and drops the answer, which looks exactly like a field somebody left
blank ([0051](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0051-spec-2-adds-types.md)).

The practical consequence is that **field types should arrive in batches, not one
at a time.** Each bump is an event for every consumer: a pinned reader, a
regulatory characterisation, a line in `MIGRATIONS.md`. Shipping `signature` on
its own and `datagrid` a fortnight later spends two of those where one would do.

Rule-level properties are reserved one at a time, and **both of the two are there now.**
`runsOn` is in the format and enforced — `both | client | server` on a validate rule and
deliberately nowhere else, because visibility that differed between the browser and the
server would leave the server unable to check what the browser did
([0043](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0043-runs-on.md)).
`async` is not: `logicRule` is `additionalProperties: false`, so a document carrying it is
rejected today, and adding it is a version bump rather than an additive change.

It was deliberately not reserved ahead of use, and it did not need to be: an asynchronous
validator turned out not to be a property at all. `kind: "check"` is a rule kind in spec 3
— a CEL expression is synchronous by construction, so the asynchronous thing could never
be an expression with a flag on it
([0086](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)).

## Field type names that were reserved, and what became of them

Named because a type name is a promise: reserving one costs nothing and renaming
it later costs everybody. Note what reserving does **not** buy — adding any of
these to the spec is a version bump, for the reason under *What does not exist
yet* above, so they are worth grouping into one.

**Every row below has shipped**, which is why this heading no longer says they are
missing. It said so for one row longer than it was true: `toggle` sat here
unstruck while the widget had been in the spec since version 2, and a reader
comparing this repository against a competitor's feature list found it.
`apps/docs/src/claims.test.ts` now fails when a row here names something the
document schema defines and is not struck through — derived from the schema, so
the next reserved name to ship cannot sit here quietly either.

| Type | What it is | Why it is not trivial |
|---|---|---|
| ~~`signature`~~ | **Shipped, in spec 3.** A mark stored as points, or a name typed — never both, and never stroke timing ([0083](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0083-a-signature-is-points-or-a-name.md)) | This row said it needs a pointer *and* a keyboard route, and that is how it was built: typing your name is the second route rather than a fallback, because it is the only one a keyboard has. The legal weight the row mentions is answered by saying plainly what this is not — there is no identity proof, no certificate and no timestamp authority, so a qualified signature under eIDAS needs a qualified provider. Timing is refused rather than omitted: velocity is what makes a signature biometric |
| ~~`datagrid`~~ | **Not a type, and now shipped.** `widget: "datagrid"` on a repeater, with `columns` configuring the arrangement ([0066](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0066-a-widget-may-be-configured.md)), drawn as a grid in both renderers ([0075](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0075-a-datagrid-is-drawn-not-tabulated.md)) | The repeater's data model already handled it, as this row said. The control is built: column headings, per-column width and alignment, row reordering, and a row count that stays out of the accessible name of every field inside it — asserted element for element against the same schema rendered as blocks. **Tab-through-cells is refused rather than missing**: this is not a `role="grid"`, so it never takes the arrow keys, which the controls in the cells already own — a `typeahead` in a row claims Up, Down, Home, End, Enter and Escape. A grid's rows are also flat, because a column holding several answers is a heading that names none of them ([0078](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0078-a-grid-row-is-flat.md)) |
| ~~`qrcode`~~ | **Split, as this row said, and both halves are shipped.** Showing is a `qrcode` layout node that collects nothing ([0070](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0070-a-code-is-an-arrangement-not-a-field.md)); scanning is `widget: "scanner"` on a text field ([0071](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0071-a-scanner-is-supplied-not-built.md)) | Neither half ships a codec. The display half shows the value as text and no picture; the scanning half renders a button and awaits a string from a scanner **the host supplies**, because no renderer may own camera permission policy, a decoder in every consumer's dependency closure, or a viewfinder in a design system it knows nothing about. With no scanner supplied there is no button and the field is the ordinary text input — typing is the primary route, the fallback and the accessibility floor at once |
| ~~`autocomplete`~~ / ~~`tagpicker`~~ | **Both shipped, and neither as a type.** One answer from a list the document already carries is `widget: "typeahead"` on a select, built in both renderers ([0072](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md)); the name `autocomplete` is still spent on the HTML autofill token and not on this. `optionsSource` — a list the deployment resolves rather than the document carrying it — is built too, in both renderers and on the server, which checks membership because the frozen document cannot ([0077](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0077-options-may-come-from-a-named-source.md)). The many-answer tag picker is built too, as `widget: "tagpicker"` on a `selectboxes` and for the same reason: the answer is an array of offered option values in the options' own order, which is what that type stores without it ([0085](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0085-a-tag-picker-is-a-widget-and-a-widget-has-a-version.md)) | This row said the combobox pattern gets built once rather than per renderer. Half of that held: the filter is one function in `@formancy/spec`, so it cannot fold one way in React and another in Angular. The markup was written twice on purpose, because a shared control would be a third renderer and the agreement it reported would be agreement with itself |
| ~~`time`, `datetime`~~ | **Shipped.** One canonical fixed-width string each, per field with a `precision` ([0238](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)), with `earliest`/`latest` bounds ([0067](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0067-a-temporal-answer-is-one-fixed-width-string.md)) | This row said time zones are where form platforms lose data, and the semantics are written down now: a `datetime` is an instant in UTC, a `time` is a wall clock with no zone, and there is deliberately no per-field `timezone` — a zone *name* would put the host's IANA data into the replay contract |
| ~~`toggle`~~ | **Shipped, and not as a type.** `widget: "toggle"` on a checkbox, in spec 2 — still a checkbox, which both renderers mark `data-formancy-part="toggle"`, each with its own test file, and drawn as a switch by every shipped theme, which `pnpm test:browser` asks Chromium about | This row was in a table of things that are not here, unstruck, while the widget had been in the spec since version 2. Its reasoning still holds and is why it is a widget rather than a type: a switch is a checkbox with different paint *unless* it commits immediately, and in a form it must not. What was wrong was the heading above it, not the argument in it — found by somebody reading the repository against a competitor's feature list, which is one of the two stale claims a reader found that nineteen guards had not |

`signature`, `datagrid` and `qrcode` are the three most asked about. That is the
reason they are named here rather than left out as v2-era omissions. All three are
now shipped.

## What comes next

Roughly in order, and subject to change. The ordering is argued below rather
than asserted.

1. **XLIFF**, if somebody asks for it. The exchange format is JSON carrying the source
   beside every target, which converts to XLIFF in a script; a real XLIFF implementation
   is a specification, a namespace and versions, and half of one is worse than none.

Version 7 is frozen with what it gained while it was open
([0269](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)), as version 6 froze
with the property it was opened for ([0239](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)).

### Done since this list was written

**A publish warns about a rule reading a path no field provides.** This list asked for
detection and described the gap wrongly: an unknown *root* has always been refused, because
the engine compiles each rule against the fields that exist. What got through is a member of a
group or of a repeater row — `address.nope`, `item.nope` — which type-check as `dyn`, publish,
and then evaluate as nothing for the life of an immutable version. Those are also the cases
that matter, since a grouped path is exactly where a rename leaves a rule behind.

It **warns rather than refuses**, and that is the decision rather than a half-measure:
tightening what a reader accepts would make documents valid today invalid tomorrow, and the
spec versions are frozen. The warning rides on the `201` and the admin shows it under the
version it created, so a success with a warning is not read as a failure
([0097](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0097-a-publish-may-warn.md)).

A deployment that needs a *gate* can treat those warnings as one; nothing here does that for
them, and `SAFETY-ANALYSIS.md` B1a says so as the main residual.

**Both Angular packages are mounted, and the builder shares the React builder's session.** The
playground's Build pane has a chooser: React or Angular, over the *same* `BuilderSession`. Make
an edit in the Angular tree, switch back, and undo it — the document, the undo stack and both
rendered forms are one set of things, which is
[0091](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0091-a-second-builder-is-a-binding.md)'s
claim as something to do rather than something to read.

Mounting it turned up why it had been easy to leave: **`@formancy/builder-angular` could not be
imported from anywhere in the workspace.** Its manifest carried no `exports` and no `types`, so
there was nothing for a bundler or TypeScript to resolve — and its own ninety-five tests never
noticed, because they import by relative path
([0096](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0096-two-builders-one-session.md)).

**One schema renders in React and Angular on one page**, side by side at first and by a switch since
[0308](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0308-the-playground-draws-one-form-and-a-switch-says-with-what.md). The project's founding
claim — a headless engine that is genuinely framework-neutral — was demonstrated nowhere until
then: both Angular packages were complete, published and mounted by no application.

Putting them on one page needed something the engine could not express. Element ids are minted
from the form id, so two engines over one schema mint identical ones — and a duplicate id does
not merely duplicate: `<label for>` resolves to the first match in the document, so every
control in the second renderer loses its accessible name. Measured, both before and after.
`createFormEngine` now takes a `formId`, which is a rendering concern rather than a document
one; the schema, its hash and what a submission binds to are unchanged
([0095](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0095-one-schema-two-renderers.md)).

Building it also found that the playground's own capabilities — the options source, the
scanner, the uploader, the editor — were local to the React component, so the Angular half
rendered one control fewer and looked fine doing it.

**The Angular builder reached parity.** Dragging on the rendered form was the last thing the
React builder had that it did not. Where a drop lands moved into `@formancy/builder-core`
rather than being copied, so the two cannot disagree about which part of a field is a side
zone; what is per-framework is reading a pointer and drawing a line, which is about 190 lines
either way — a binding, as
[0091](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0091-a-second-builder-is-a-binding.md)
said, and not a free one
([0094](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0094-the-second-builder-reaches-parity.md)).

**Rules follow the paths they read.** `renameField` and `unwrapField` now rewrite a rule's
target, its condition and the metadata the logic panel reopens from, by splicing the source
spans the CEL parser reports — so a field whose name is a prefix of another's is untouched,
and a field name inside a string literal stays the data it is. This list used to say both
commands *refused*. One did; `renameField` did not, and that was the defect: it succeeded
and left the condition reading a path no field had, which still compiles, still publishes,
and evaluates as null for the life of an immutable version. A conditionally visible field
was simply never shown again, with nothing to say so
([0093](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0093-a-rule-follows-the-path-it-reads.md)).

**Collision control on form editing** is built. A publish may declare the version it
started from, and one overtaken by somebody else is refused with the same **409
`FORM_VERSION_CHANGED`** a stale submission gets, carrying the current schema so an editor
can show what changed rather than fetching and diffing to find out why. Declaring is
optional on purpose — a script and an agent compose a document rather than opening
one, and have nothing to declare; the builder opened a version, so the builder declares.
Nothing is overwritten either way, because a published version is immutable; what was
missing was that anybody noticed.

**Spec version 3 is frozen**, as of `0.3.0`. It holds `signature`, the `tagpicker` widget,
the `check` and `skip` rule kinds, and `optionsSource` on a list-valued field — four
constructs in one version rather than four versions, which is the batching rule written
down ([0088](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0088-spec-3-freezes-with-four-constructs.md)).

**Conditional page routing is built**, and is in spec 3 rather than being the only thing in
a version 4: `kind: "skip"` walks past a page while its expression is true, and the fields
on it are hidden, which is what keeps a required answer on a page nobody saw from holding
the form up
([0087](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0087-a-page-can-be-walked-past.md)).
The **builder writes both** of spec 3's rule kinds: a page's panel offers “Skip this page
when” with the condition editor, and a field's offers “Ask the deployment about the answer”,
which takes a check's name rather than a condition — because a check has no expression to
write.

**Un-paging a form from the builder** is built, and it was not the transposition it looked
like. `u` on the structure tree replaces a container with its children, the way
`unwrapLayoutNode` has always done in the arrangement tree — except that a page's questions
join the neighbouring page instead of the top level, because a top-level field that is not
inside a page is asked on step one wherever it sits. Only the last page leaves the form
unpaged
([0089](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0089-a-page-is-unwrapped-into-its-neighbour.md)).
It also found that a page carrying a `skip` rule could not be deleted at all.

## What an adopter weighs

Worth saying plainly which of the features a form platform is chosen for matter,
which are already here, and which are deliberately not coming. Ordered by what
would change an adopter's decision, not by what is easiest.

### The one that decides adoption

**A pointer-driven builder a non-technical person can use.** This is what a form
platform is bought for, and it is the thing a buyer judges in ten minutes. Most of it exists here — the structure tree, the arrangement
tree, the palette, a property panel generated from the spec's own JSON Schema,
and a condition editor that compiles to CEL — and each got its keyboard route
first and a drag surface afterwards. That order is not politeness: WCAG 2.2
SC 2.5.7 requires a complete keyboard path for every drag operation, and a
builder that grows one afterwards never quite gets it.

That includes the gesture that CREATES structure rather than moving it: dragging a
field onto another field's side makes a row of the two, on the rendered form itself,
with the side aimed at deciding the order. The arrangement *tree* deliberately does not
offer that one by drag — in a list of full-width items, left and right point at nothing
— so there it is the `w` key, which was the first route to it and is still the complete
one.

*This paragraph previously ended "what remains is a gesture that creates a row", and
kept saying it after the gesture shipped. A sentence naming what is absent is a sentence
that goes stale silently; the list above is the one place where an absence is named, and
each item there says what would have to exist for it to go.*

### Worth doing, because the hard half already exists

**Save and resume a draft.** **Built, and it was the endpoint
and the token that this said were missing.** A resumed draft is rebound against the exact
version it was written under — `compatible` silently, `lossy` with a migration report,
`breaking` read-only — and the routes are there: `POST /f/:path/drafts` starts one and
hands back the only key to it, `PUT` and `GET` require that key, and both renderers show
the notice when a resumed draft was migrated. The server picks the id and signs it, and
the token comes back exactly once, because an id the caller chose meant anybody who
guessed one could read and overwrite a stranger's part-filled form
([0062](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0062-a-draft-carries-its-own-key.md)).

**Saving a piece of a form to use again.** Built: a field saved as a block carries the
rules that live inside it and the words it names, and inserting one renames what clashes and
moves its rules with it. A block is a copy rather than a reference — a published version has to
mean the same thing for the life of its submissions — so changing a block changes no form that
used it, and storing blocks is the host's: neither the admin nor the server keeps them yet
([0135](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0135-a-block-is-a-field-with-its-rules.md)).

**The components a form platform charges for** — signature, data grid, QR code,
autocomplete, tag picker. Each is small on its own and collectively they are often
a priced tier. See the table above for what each actually costs.

**Translated form content.** Built, including the file a vendor works in. The format
always allowed `label: { $t: "..." }` and the engine always resolved it; what was missing
was any way to produce one. An author extracts, a translator works down a table, and a
message whose field has gone is kept rather than collected. "Self-hosted, nothing phones
home" is a European pitch where this is table stakes rather than a nicety.

**Two people editing one form**, sometimes sold as collision control. Built. The
409-on-stale-hash pattern that was already on the submission path now runs on the publish
route too: an editor declares the version it opened, and one overtaken by somebody else is
refused with the current schema attached, so it can show what changed rather than fetching
and diffing to find out why. Declaring is optional, because a script or an agent composes a
document rather than opening one. Nothing was ever overwritten — published versions are
immutable — and what was missing was that anybody noticed.

### Deferred, with the reason

**PDF output and e-signatures.** The strongest commercial pull among form
platforms, and explicitly in the sold tier here. Paginated PDF reports now exist outside this
repository as [Formancy Report](https://github.com/sharkysan/formancy.ai-report), a
separate module that is not free: source-available, and paid in production
([0179](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0179-the-paid-modules-are-named-as-not-free.md)).
The formancy packages themselves still render no PDF. The honest version of that
feature is not "print the form". And the `signature` field, shipped in spec 3, is not
an e-signature: it collects a drawn mark or a typed name, with no identity proof, no
certificate and no timestamp authority behind it.

**Offline mode.** Expensive, narrow, and it argues with the rule that the server
is the authority on validity. A form that validated offline and is rejected on
reconnect is a worse experience than one that said it needed a connection.

**Display components** — breadcrumbs, cards, menus, tooltips,
progress rings, skeleton placeholders. These are a *page* toolkit, and a form
library that grows one starts competing with its host application's design
system instead of composing with it. The layout kinds here stay structural, and
anything decorative is the consumer's markup through the component registry. This
is a deliberate difference, not a gap.

**Analytics, multi-tenancy, SSO and teams.** The sold tier, by design. The
open-core line is drawn so that the engine, and everything a developer needs to
evaluate and adopt formancy, is free. What is sold is *operating* it for other
people, and the modules built beside it — Formancy Data, Formancy Report and
Formancy Health ([0179](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0179-the-paid-modules-are-named-as-not-free.md)).

**Agent-facing features.** `@formancy/mcp` already exists, so this is extending
something rather than starting it.

### Deliberately not copying

- **A generated API that returns `any`.** Per-form endpoints that hand you
  untyped data. What exists here is the checked half: the server runs every submission
  through the engine, against the version it was filled in on, and refuses one that fails
  it. The typed half is `formancy types`, which prints the type of what a form's
  submissions hold from the same table the engine checks them against, so the type and the
  replay cannot describe an answer two ways. The renderers still hand the data over as
  `unknown`: the type is the integrator's to apply, and it says what the stored data is, not
  what any one submit returned.
- **Markup baked into the renderers.** Bootstrap classes in a renderer's core
  mean that theming it is fighting it. Here the markup belongs to the
  consumer's design system.
- **Charging for accessibility.** It is a property of passing the conformance
  suite, not a tier.
- **An importer for another product's schemas.** A clean-slate spec was chosen on purpose;
  an importer would drag the model it was meant to escape back in.

## Versioning promises

Pre-1.0, breaking changes may land in minor releases and are documented in
`MIGRATIONS.md`. The spec version is separate from package versions and is the
one we treat as load-bearing. Submissions never migrate — see
[Versioning](/docs/concepts/versioning/).

## Contributing

The contributor agreement policy is not settled yet, and the repository is not
open to outside contributions until it is — deliberately, because that choice
cannot be made retroactively. `GOVERNANCE.md` says so plainly rather than
leaving a well-meant pull request to be refused later.
