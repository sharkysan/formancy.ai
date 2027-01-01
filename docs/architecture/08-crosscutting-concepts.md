# 8. Cross-cutting concepts

Concepts that appear in more than one building block, and that a reader needs
in order to follow any of them.

## 8.1 The path model

Everything in formancy — the store, the diff, the logic rules, the layouts, the
server's stripping, the export columns — addresses data by the same path
grammar. Getting it right once was the reason repeaters stayed in v0.1.

```
email                      a top-level field
address.city               a field inside a group
contacts[2].email          a field inside the third row of a repeater
contacts[].email           the same field in the repeater's TEMPLATE
```

The rule that matters: **a page contributes nothing**
([0012](../decisions/0012-pages-scope-nothing.md)). A field on page 2 is
addressed exactly as if pages did not exist, so moving a field between pages
never moves data. A group nests; a repeater indexes.

**A path reads what the value holds as its own.** `getAt` and `setAt` in
`packages/core/src/value.ts` ask `Object.hasOwn` at every segment, and read a
key only out of an object and an index only out of a list, as a write puts
them; so does every other reader of an answer by a field's key — the strip, the
export, a draft's migration, the builder's rule overview, the server's walks
for a submission's sourced answers and its files — through `getAt` or the same
call. A key is a name an author chose, and `constructor` is one an author may
choose: read through inheritance, an unanswered one was `function Object`, and
a list answered a field keyed `length` with its own. The expression library
tells a map by its `constructor`, so `@formancy/expressions` hands it an object
holding its own as a `Map`, metered as any value is. The one name no value can
hold, `__proto__`, is no key: `parsePath` and `formatPath` refuse it, as they
refuse a key with a `.` in it, and the spec names it once as `UNSTORABLE_KEY`
([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

## 8.2 Snapshots and change propagation

`getFieldSnapshot(path)` returns a frozen object — value, type, resolved label,
required, visible, disabled, touched, errors, ids, props, and the raw
definition — whose **identity** changes only when one of those changes
([0020](../decisions/0020-identity-stable-snapshots.md)).

Consequences worth knowing before adding state to the engine:

- Anything a renderer reads must be part of the snapshot *and* part of the
  invalidation rules. State added to one without the other is silently stale.
- Nothing that can change outside the invalidation rules may be baked into a
  snapshot. This is precisely why the locale is fixed when the engine is
  constructed rather than being a parameter of every read.

## 8.3 Determinism

The engine never reads `Date.now()`, a timezone, a locale from the environment,
or a random source. All of them arrive in an injected capability object, frozen
per pass ([0019](../decisions/0019-injected-capabilities.md)). A schema with
logic rules **throws** if constructed without one, so this is not a convention
that a caller can forget.

It is what makes server replay a check rather than a second opinion, and it is
also why the engine's tests never need to mock a clock.

Who is filling the form in arrives the same way. `hasRole("reviewer")` reads `roles`, a list of
strings the host's capability source answers beside the clock, asked once a pass and frozen with
it, so the server's replay judges with the roles its deployment hands it and never with anything a
browser sent ([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)). Like the
clock, they come from outside the values handed in, so a reproducible compile, whose caller has
nothing to capture them in, refuses `hasRole` as it refuses `today()` (0228). A document calling
`hasRole` refuses to build over a host with no `roles`, as one with rules refuses to build with no
source, and for a sharper reason: a `disabled` rule that errors fails open
([0022](../decisions/0022-fail-open-fail-closed.md)), so `!hasRole("reviewer")` over a viewer
nobody named would unlock what it was written to lock. Whether a document calls it is the
document's, read once when it is prepared; whether the host can answer is each engine's (0260).
What builds an engine only to check or show a document — `engineRefusal`, `runScenarios`, the
builders' translation previews, the playground as it opens — says no role, the narrowest viewer: saying
nothing would have the engine refuse a sound document for the sake of a host that is not there.
The playground's *Viewing as* switch shows the starter to a reviewer as well, by building the
form's engine again for that viewer with the answers it held, and hands the rules tab the
capabilities it was built with, so the explanation and the form judge one viewer; a line under it
says which panes do not
([0265](../decisions/0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md)).
And a host keeps `roles()` answering for the engine's life: a pass whose capture fails is
abandoned, for the roles as for a clock that throws, and the engine goes on with every rule's last
decision until a capture succeeds. `@formancy/server` takes the roles from the deployment's
`senderRoles`, asked once a request with the principal the server verified and only about a form
that asks, hands the browser that list with the form, and asks again for the replay, so the two
judge one person and the server's view of them is the one stored ([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).

The same argument decides who may change an answer beyond the one written. A person's write, and
only a person's, clears a choice from a list that reads what it changed
([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)):
the browser sends what it holds afterwards, and the replay, built from what was sent and never
writing as a person, has nothing to clear. A rule's write that cleared would clear on the server
too, where the first pass computes every computed field from nothing, and the two would judge
different answers.

The builder is not the engine, and builder-core reads one thing from where it runs: the
author's time zone, at the moment a date and time is typed into the condition editor. Only the
instant goes into the rule, written as every answer is, so what the engine later compares is
the same everywhere it runs
([0235](../decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md)).
Its test pins the zone for each case, because a runner on UTC cannot tell a wall clock from an
instant.

## 8.4 Validation, in three tiers

| Tier | Where | Example |
|---|---|---|
| **Structural** | ajv against the spec's JSON Schema, ahead-of-time compiled | a field with no `key` |
| **Semantic** | `validateSchema`, expressing what JSON Schema cannot | a duplicate key; a rename whose old key still exists; a page below the top level; a pattern that does not compile; a message reference that resolves nowhere |
| **Model** | the engine, against answers | first each answer's shape, read from the format's own table — an object posted for a text field is `type` whether or not the field has a constraint ([0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md)); then `required`, `min`, `maxLength`, anchored `pattern`, the closed format list, and expression-driven rules — on a repeater too, against its rows as a whole: `minItems`, `maxItems`, `required` as a row, and the rules aimed at it ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)) |

A form opened read-only draws none of the model tier's errors, since nothing in it is touched,
and its wizard leaves a page without judging it: the reader can change nothing an error would ask
for. `validate()` still answers a host that asks
([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

Messages in the first two tiers are written for a form author, not for a
compiler. "There is no `en` catalogue, so the language everything falls back to
has no words in it" is the register. Each carries a code and the values it names as
well as that English, so a builder says it in the author's language without reading
the English back ([0122](../decisions/0122-a-validator-error-has-a-code.md)).

## 8.5 Hidden fields

A specified behaviour, not an emergent one
([0013](../decisions/0013-hidden-field-semantics.md)):

- A hidden field is excluded from validation.
- What a rule hides, it hides whole: the fields inside a hidden group and the rows of a
  hidden repeater are hidden and unvalidated with it, and so is a repeater's every row on a
  page the answers walk past
  ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)). The same holds for
  `disabled`.
- `clearOnHide`, default `true`, decides whether its answer is pruned — a group's and a
  repeater's for everything inside them. A rule reading the pruned answer reads it pruned in the
  answer that hid it: the pass runs again over a clear, as over a default filled, at most once more
  for each place a rule runs. What a computed rule writes into a branch whose hiding prunes it, or a
  host or a moved row puts there, the rules of that pass read, and the pass prunes again before it
  ends, running again over what it pruned that it had not computed
  ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)). A list the
  first pass hides gives back the rows it was topped up with, and is topped up when it is shown; what
  that pass prunes from a value handed over is given back where the field ends shown and empty, so
  no answer goes by rows a hidden list was never given
  ([0248](../decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)).
  A hiding that clears an answer a list reads leaves the choice made from that list, since only a
  person's write clears one ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md), 8.3);
  and a person's write clears the choice from a list a rule hides and keeps, `clearOnHide: false`,
  or disables, as from one in front of them, so no stale choice comes back when it is shown.
  A `suggest` rule writes nothing into a field a hiding has cleared, unlike a computed one, because
  the server's replay owns no suggested field and would read it empty there; the field is filled
  once it is shown ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
  Of two suggestions that read each other, a pair, the one shown again is filled from the other,
  which it lets go, so only one of the two is written at a time
  ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)).
  In the pass that hides it, the form's first among them, the suggestion is written and read before
  the hiding clears it, as a default is, and the pass runs again over the cleared field; a computed
  rule that cannot then be evaluated holds nothing
  ([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)). A
  suggestion outside the branch that read it keeps what it wrote, which is sent as an answer and
  stored as sent, and so is what is worked out from it.
- A page the answers walk past hides each field, group and list on it the same way, and leaves
  it out of what a response stores (`submission()`), each by its own `clearOnHide`, while the
  value keeps it: every rule reads it, the server's replay judges it as the browser did, and
  walking back into the page finds it, which the line below does not promise a field a rule
  hid. A skip and a `visible` rule are two reasons to hide a field, and either hides it
  ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)).
- The **server** applies the same semantics from its own evaluation, so a
  client cannot smuggle data into a hidden branch by sending it anyway.
- Hiding then showing again gives back the person's answer if and only if `clearOnHide` is
  `false`. With it on, the field opens as it first did — empty, or with its `default`
  ([0197](../decisions/0197-a-default-is-where-something-fresh-starts.md)). Held by example tests,
  `packages/core/src/engine-logic.test.ts` and `default.test.ts`; until 2026-10-27 this line
  said property tests, and there were none.
- A form opened read-only clears nothing a rule hides, whatever its `clearOnHide`, and writes no
  computed value there, since it runs no computed rule: the record is shown as stored, and a rule
  deciding what is drawn reads the hidden answer there
  ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md),
  §11.2).

## 8.6 Accessibility

Owned centrally, because accessibility implemented separately in each renderer
is accessibility implemented differently in each
([0021](../decisions/0021-engine-owns-aria.md)).

`engine.ids(path)` mints deterministic ids from the form id and the path, so
server-rendered markup and hydrated markup agree and the entire `useId`
mismatch bug class does not exist. `engine.props(path)` returns plain
serialisable objects carrying every ARIA attribute, composed once.

Specified centrally and not left to renderers: `aria-invalid` only when
validated *and* invalid; `aria-required` reactive because requiredness can be
expression-driven; real `fieldset` and `legend` for groups; error text as a
`describedby` target and **not** also a live region — the classic double-announcement
bug; and an error summary with `tabindex="-1"` that receives focus but deliberately does
not get `role="alert"`, because focusing it already announces it.

The polite live regions a form has are each one control's own status — a sourced list's, a
typeahead's, an upload's, a scanner's, and a character count's — and never the error. Until
2026-10-27 this section said there was exactly one per form; there was never a form-wide one.
A character count's region speaks only once typing pauses, and nothing when the form opens, so
a page of counted fields does not talk over the person; the count itself is named in the
control's `aria-describedby` after the description, so it is heard when the box is reached
([0203](../decisions/0203-a-limit-is-counted-while-typing.md)).

The summary's links and a failed submit move focus by the field's control id — on its own page,
which a summary link moves a paged form to first ([0205](../decisions/0205-a-summary-link-goes-to-its-questions-page.md)) — so every field
drawn with a control has an element carrying it: the control, when there is one, and the group,
when the field is answered by several — the rating's `role="radiogroup"`, and the fieldsets of a
radio group, a set of tick boxes, a ranking, a matrix and a repeater, in Material's groups too.
A group takes no focus, so `focusControl` moves it to the first control inside. Each option
keeps its own `<control id>:<value>`, and a signature carries the id on the box its name is
typed into, the one part of it a keyboard can use. `packages/renderer-suite/src/behaviours/control-id.ts`,
run against each renderer, and Material's `controls.test.ts` hold the rule over every type the spec
has and every widget it allows each, so the next group is held to it without a case of its own
([0186](../decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)).

The verification side of this is
[0034](../decisions/0034-accessible-name-only.md): a conformance driver may
find elements only by role and accessible name, so unreachable markup fails the
suite.

## 8.7 Theming

Three concentric mechanisms, each usable without the next:

1. **Prop getters.** A consumer who wants none of formancy's markup spreads
   `engine.props(path)` onto their own elements and still gets correct wiring.
2. **A component registry**, resolving a field to a component with precedence
   per-path > per-type > default. Layout nodes resolve through the *same*
   registry, so the grid system belongs to the consumer too. There is **no
   per-widget entry**: a `widget` is the author's statement of intent in the
   document ([0065](../decisions/0065-a-widget-is-authored-not-registered.md)),
   honoured by the default control for that type — `toggle` is a part name on the
   checkbox, `typeahead` is a combobox the select renders instead of itself
   ([0072](../decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md)) —
   and a registry entry replaces the component either way, which is what keeps the
   two mechanisms from contradicting each other. An earlier version of this
   sentence described a per-widget precedence step that no renderer has ever had.
3. **The unstyled kit** — semantic HTML, zero CSS files, and stable
   `data-formancy-part` and `data-state` hooks, so a Tailwind user writes
   `data-[state=invalid]:border-red-500`.

Beside the three, a host may add content of its own **under** a field rather than replace it:
`fieldAddition`, called with each field's path, draws what it returns as the last thing in the
field's wrapper, in a `field-addition` part the themes dress, and nothing where it returns nothing
([0233](../decisions/0233-a-host-may-add-content-under-a-field.md)). It is how a host shows what an answer points to without a stylesheet of its own
reaching into the paper. And **beside** the box of a select or a typeahead, on the box's line:
`fieldBeside` draws what it returns after the box, the two in a `field-control-row` and the content
in a `field-beside` part, which each theme draws with the box as one field, its frame, underline,
fill or shadow carried across a button there; nothing is wrapped where it returns nothing, and no
other control asks ([0237](../decisions/0237-a-host-may-add-content-beside-a-fields-control.md)).
It is where a host puts an action about the answer, joined to the box as an input group's button is.

**Zero CSS is about appearance, and one property crossed that line.** A control
declares what it needs in order to *work*; a theme declares how it looks
([0101](../decisions/0101-a-control-is-operable-without-a-theme.md)). The test is
not whether a property is CSS but whether removing every stylesheet leaves a
control a person can still operate — and the signature surface failed it, because
`touch-action: none` lived only in the four shipped themes, so a touch drag
scrolled the page for anybody using their own design system. The surface now
declares it inline and the themes do not declare it at all. A theme still owns
the height, the border, the background and the cursor.

**An element a framework adds is not a box.** Angular draws every component in an element
of its own, and React has none, so a stylesheet written for one framework's markup would
place the other's differently, and nothing would report it. Every such element takes no part
in layout, `display: contents`, in the renderer
([0073](../decisions/0073-a-host-element-is-not-a-layout.md)) and in the builder
([0174](../decisions/0174-the-builders-hosts-take-no-part-in-layout.md)). It is set through
CSSOM in the constructor, never as a component style, which a strict `style-src` would block
([0079](../decisions/0079-a-host-is-undone-without-a-stylesheet.md)). A consumer styles the
part, never the element.

Themes are strictly downstream and are never a dependency. The shipped themes
are deliberately *different design languages* rather than palette swaps —
different radii, typefaces, spacing, and different devices for showing an
invalid field — because that is what falsifies the headless claim. If either
had required a component change, the claim would be false.

**Every stylesheet says which side in reading order**, the builder's included: logical
properties, and `:dir(rtl)` for what CSS cannot write logically — an icon's
`background-position`, a bar drawn down one side with an inset shadow
([0113](../decisions/0113-a-theme-is-written-in-reading-order.md)). What the browser
computes is the builder's answer to which way a form reads, too: its drag surface reads
`direction` from the element under the pointer, so a side aimed at is the side a field
lands on. `:dir()` only means that while it reaches the browser — a bundler targeting
older browsers rewrites it as a list of languages — so the apps here build for
`CSS_TARGET`, and a host is told to
([0123](../decisions/0123-the-builder-reads-right-to-left.md)).

**The builders are dressed by one stylesheet**, `workbench.css`, and an application changes
how they look through its `--wb-*` tokens rather than with rules of its own — the admin points
them at its room, which the playground stands in too, and the Angular starter at Material's tokens. Every part
either builder draws has a rule there, which `apps/docs/src/workbench.test.ts` derives from
the builders' sources and checks; the prompt pane, the scenarios and seven other panes had
none until it did
([0143](../decisions/0143-the-workbench-dresses-every-part-a-builder-draws.md)).

**The admin's room is published, not copied.** The palette the admin is drawn in — white sheets
on a tinted ground, one violet for what a person acts on, and the workbench's colours pointed at
them ([0292](../decisions/0292-the-room-is-light-and-has-one-accent.md)) — is
`@formancy/themes/room.css`: custom properties on `:root` and `color-scheme: light`, and no rule
for an element. The admin imports it after `workbench.css` and declares none of it, so an
application in another repository that wears the same room imports the same file rather than a
copy that drifts without saying so; `apps/docs/src/room.test.ts` holds it to being only a
palette, to colours that can be read on every ground it has, to setting every colour the workbench
declares, and the admin to having no second copy
([0178](../decisions/0178-the-rooms-palette-is-published.md)).

**The playground's theme editor reads a theme rather than knowing one.** Every token a theme
declares on its own selector gets a control, discovered from the live stylesheet because
the shipped themes share no vocabulary, and what it hands back is a patch of only what
changed ([0103](../decisions/0103-a-theme-editor-edits-what-a-theme-declares.md)). That
patch is the preset: imported, it is parsed by the browser and filtered by the same rule,
and what it cannot apply is reported rather than dropped
([0124](../decisions/0124-a-theme-preset-is-the-patch-read-back.md)).

## 8.8 Internationalisation

Optional, and resolved in the engine
([0014](../decisions/0014-presentation-sections.md)). Anywhere a person reads
something, the document may carry a literal or `{ "$t": "some.id" }`. Every
reference must resolve in the default locale, enforced when the schema is
validated; a missing translation in another locale falls back to the default
rather than showing an id.

Snapshots carry the resolved label, and `engine.text()` handles option labels
and anything else. Neither renderer reads `def.label` directly, which is how
they are kept from disagreeing.

**The builder's own words are a second, separate catalogue**, and the two are not
to be merged. The document's catalogue is the form's, for the people filling it in,
and is published with the form. The builder's is for the person building it, who may
work in a different language from the form they are building: `@formancy/builder-core`
ships English, German and French, a session carries one, and both builders read it. A message a
translation lacks falls back to English one message at a time, and a locale the runtime
has no data for is English rather than whatever the machine is set to — measured, the
other answer joined one document's lists differently on two machines
([0114](../decisions/0114-the-builder-speaks-the-authors-language.md)).

**The spec's own words are a third**, kept beside the schema rather than in either
catalogue: a property's title and description and a field type's name stay English in
the JSON Schema, which the reference documentation reads, and translations sit beside it
keyed by that English. The set is derived from the schema, so a reworded description fails
a test until its translations follow
([0121](../decisions/0121-the-specs-words-are-translated-beside-it.md)).

**The validator's sentences are a fourth**, keyed by code rather than by English: each
error carries a stable code and the values its sentence names, the English is the spec's
table, and German and French sit in `@formancy/builder-core`, typed as every code so a new
sentence does not compile until it is translated. A session's refusals go through it.
What stays English is what no table here wrote — ajv's wording for a keyword with no
sentence of its own, and a regular-expression engine's reason
([0122](../decisions/0122-a-validator-error-has-a-code.md)).

**The renderers' own words are a fifth, and follow the form, not the builder.** Next, Back,
Submit, a row's buttons, the error summary's heading and every live region's sentence are
`@formancy/core/words`, an entry of `core` the engine never imports, in English, German and
French. The renderers and Material draw them from one function, made from the locale the
document is read in — the engine's, the language the reader chose, where the document has a
catalogue for it, and the document's default where it has not, never the browser's — so a host
that builds a German engine has German buttons without saying so twice, and a reader who chose
a language the form lacks reads one language, not two. `resolvedLocale` in `@formancy/spec`
decides that once, and `resolveText` reads through it. A host adds a language or changes a word
— English included — keyed by locale, a message at a time over English, through
`FormancyProvider` or `provideFormancy`; a `submitLabel`, and a repeater's own `addLabel` and
`removeLabel`, still win. A count follows the rules, and a list the conjunction, of the language
its message is written in. No literal word is
left in a renderer's source, which a test reads the compiler's tree and every template for
([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)). Which sentence a
control over an options source says, and when, is decided once beside those words, by
`optionsStatus`, for the renderers: they hand it what only they know — whether a typeahead's
list is open, whether the field is disabled — and draw what it returns
([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)); [§6.16](06-runtime-view.md) draws
where that sentence comes in the flow.

## 8.9 Error handling

**Fail open on metadata, fail closed on validation**
([0022](../decisions/0022-fail-open-fail-closed.md)). An `offered` rule is metadata: one that cannot
be evaluated withdraws nothing, and its option stays on offer ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

**A computed rule that cannot be worked out holds nothing.** Where its expression cannot be
evaluated, or its result is not an answer the field holds, the field's value is removed — neither
the last one worked out nor a guess — and the rules after it in the pass read it empty. So a
computed value is a function of the other answers, the one the server's replay works out from the
same answers or none where it works out none, by whatever road the browser reached them
([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)). A
suggestion that cannot be worked out keeps its last value instead, which is sent as an answer and
stored as sent ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).

Server verdicts arrive in the identical shape local errors use and render
through the same path, so a renderer has one error model rather than two, and
they are cleared per field on edit.

Error codes, not sentences, are what the engine produces and the API returns. What a person
reads is the renderers' catalogue's: `errorSentence` in `@formancy/core/words` says each code
in the form's language with the field's own limit in it, the renderers call it, and each
sentence carries its code as `data-formancy-code`, which is where the conformance drivers
read it ([0191](../decisions/0191-an-error-is-said-not-coded.md)). A `validate` rule's own
code, or the message its expression returns, is the author's word and is said as itself.

## 8.10 Security

| Concern | Approach |
|---|---|
| Expression sandbox | Non-Turing-complete by construction, plus structural limits, a step budget for each evaluation, counted rather than timed, and a per-slot function allow-list ([0016](../decisions/0016-cel.md), [0017](../decisions/0017-expression-facade.md)) |
| Content-Security-Policy | No `eval` and no dynamic function construction anywhere, and no inline style the renderers, builders or editor write, so a strict CSP needs no configuration ([0040](../decisions/0040-no-eval.md)). formancy.ai is served under a policy for each section, which `pnpm build:web` writes into `_headers` and `test:browser` serves the site under, failing on anything it refuses. A report-only policy with no inline style on the playground must hear only Monaco ([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)). The admin the server serves has a policy of its own, which `test:browser` uses it under ([0291](../decisions/0291-the-server-serves-the-admin.md)) |
| Requests to other sites | formancy.ai serves its own faces and the playground's editor, and `test:browser` opens one of each kind of page the site serves and aborts and names any request to another origin; the playground, which renders documents other people wrote, holds pictures and connections to itself by a content security policy ([0154](../decisions/0154-the-website-makes-no-request-to-any-other-site.md)), and every section's policy now refuses what another site would be asked for ([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)). A form's own pictures are the author's choice (C6 in the safety analysis) |
| What a page keeps in the browser | No cookie, and in storage only what the privacy notice names, the documentation's theme choice: `test:browser` reads every cookie, storage key and IndexedDB database after each page it opens and fails on one the notice does not name, and on a key it allows that `/privacy/` does not name [0232](../decisions/0232-the-website-keeps-nothing-in-a-browser-the-privacy-notice-does-not-name.md) |
| What leaves with the model's turn | On formancy.ai the page calls no model. The relay pane shows the request and a person carries it: what the visitor copies goes on their clipboard, and pasting it into a chat gives it to that service under their own account — the pane says so in its own sentence, of itself alone, naming no service. What the request carries depends on its kind, which the run sets on the prompt: a form's edit carries the whole form, rules included; a translation or a request for examples, part of it and none of its rules. The sentence is the kind's (`relayLeaves`) and says which part. `relay.test.ts` checks each run's request against a list of what its sentence claims, and pins the sentence beside that list in English, German and French, so a reworded sentence fails there and the list has to be read again; the words are not parsed ([0167](../decisions/0167-the-relay-says-what-each-request-carries.md)). The link to a chat is the host's to name and is navigation, never carrying the request; no prompt is put in a URL. Both builders' `relay-pane.test` press every Copy with `fetch`, `XMLHttpRequest`, `sendBeacon` and `window.open` spied, which is what backs the pane's sentence; `two-builders.test` does the same through a round trip in either builder of the playground, and the request gate carries a turn through each builder in Chromium ([0160](../decisions/0160-a-person-carries-the-models-turn.md)). What a host's own `AskModel` sends, and the rest of a host's page, are the host's |
| What leaves for a deployment's model | Nothing, unless the operator names a provider, its key and a model; then the form a builder asks about — the whole document for an edit, part of it and none of its rules for a translation or examples, with the sample a deployment keeps for its examples (0166) — goes from the server, never the browser, to that provider's one host, which the adapter names rather than reading from the environment. The browser sends the kind of request and the user part to its own server; the server writes the briefing, so the key pays for formancy's three requests and not for a system part a session sends. The admin says which provider and model before anybody asks, and every request is audited without its text. Held by `model-route.test.ts`, the two adapters' tests and the admin's `server-model.test.tsx` and, for drafting, `examples.test.tsx`; hazards C8 and C9 ([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)) |
| Trusting the client | Nothing computed by the client is trusted; everything is recomputed and overwritten ([0030](../decisions/0030-never-trust-client-state.md)), and what arrived for a computed field is dropped before the replay, so a field the server cannot compute is stored empty rather than as sent ([0181](../decisions/0181-a-computed-value-is-the-engines.md)). A suggested field is not computed: the replay suggests nothing into what was sent and stores it as an answer ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)) |
| A response sent twice | Every form is handed out with a token naming the id its response will be stored under, signed for that form with the deployment's key, and a draft with one naming the draft. The id is the submission's primary key, so the same response sent again — the retry a lost answer forces, a replay — is refused `409 submission_token_spent`, and nothing is stored, delivered or audited a second time; a refused attempt spends nothing. Required of an anonymous submission. It binds no version, which the schema hash does, and does not expire; and it is not an anti-automation measure — a script reads the form for one, and what prices a script is the challenge. Held by `submitting.test.ts`, the PostgreSQL suite's *a response is stored once* and the admin's `fill-pane.test.tsx`; hazards A8 and D18 ([0169](../decisions/0169-a-response-is-stored-once.md)) |
| A sender's roles | The deployment's `senderRoles` answers them, given the principal the server verified — a session it signed, a key it checked — or none, and only about a form whose rules ask, which the engine decides; the server reads no role from the request, asks again for the replay rather than reading back the list the form went out with, and fails the request closed on an answer that is not a list of strings or does not come within five seconds. What the function reads from the request is unchecked, so one trusting a header the browser can write gives anybody any form, and its whole answer goes to the browser ([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md), SAFETY-ANALYSIS A18) |
| An option a rule withdraws | Presentation, not access control: the controls leave a withdrawn option out of what can be newly chosen, and the engine stores, validates and the replay accepts it from whatever writes it — `setValue`, a draft, a post. A host that must refuse it does so in its own authorisation; and the document lists every option, so its reader sees the withdrawn ones too ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md); hazard A17) |
| A record shown read-only | `readOnly` on the engine stops a write happening by accident — the rows an ordinary form adds, the answers it clears and the computed values it works out again as it opens, the defaults and suggestions of one opened with nothing, and anything a person types — not one somebody means to make: the flag is the browser's, so the server's authorisation still decides who may read and who may write ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md); hazards B15 and C2) |
| A dependency's code in a release | Built, tested and listed by jobs that can only read, signed, pushed and published by jobs that run nothing of a dependency's and compare what they are handed with the digests of the job that made it ([0309](../decisions/0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md)) |
| Another's action in a release | In a job with the rights that action needs and no other, and in none whose identity npm takes ([0318](../decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)) |
| Account enumeration | A decoy hash, made once, so both paths do one verification and nothing else ([0031](../decisions/0031-enumeration-resistant-login.md)) |
| Ending a key, a password or a session | An admin lists and revokes API keys, lists and disables accounts, and changes a password, each audited. A session JWT is verified and then judged against the user record: current role, disabled, credentials version. The token still lives fifteen minutes. A revoked key and a disabled account fail on the next request ([0328](../decisions/0328-an-admin-can-end-a-key-or-an-account-without-sql.md)) |
| Proof of work on a public write | On the image the challenge is on. An anonymous submission, the start of a draft and a file offer each spend a solved challenge; a later draft write stays bound to the draft's key, and a file's bytes to the offer. Somebody signed in skips it. Compose refuses to start without `FORMANCY_CHALLENGE_SECRET`. `GET /challenge` tells the admin whether it is on. Held by `public-challenge.test.ts`, `challenge-settings.test.ts`, `compose.test.ts` and the admin's `challenge-status.test.tsx` ([0059](../decisions/0059-proof-of-work-not-a-captcha.md), [0329](../decisions/0329-the-challenge-is-on-for-a-public-form.md)) |
| What a sender adds to a response | Left out before it is judged, and named in the reply: only answers to the form's fields are kept, and what stands under `__orphaned`, as it was sent; a file is kept as the server's record has it, judged by the field it is named in ([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)) |
| What a response says to an agent | `list_submissions` hands over a page at a time and says that it is a stranger's text and no instruction; a key that can only read is what keeps an agent from acting on it (SAFETY-ANALYSIS C8) |
| Export injection | Type-aware formula neutralisation ([0032](../decisions/0032-csv-formula-neutralisation.md)) |
| A name read through what every object has | An answer, a deployment's list, a deployment's check and a catalogue's message are read by the name a document gives among what the value, the deployment or the catalogue holds as its own, never through `Object.prototype`; an object holding its own `constructor` is handed to the expression library as a `Map`, which it can read; and `__proto__` is refused as a key by the validator and the path model ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). CodeQL's `js/remote-property-injection` alerts 30 and 31 point at `setAt`'s writes, which go into a fresh object and are no prototype pollution; `own-properties.test.ts` in core, server-core and the server and `own-members.test.ts` in expressions hold what was behind them |
| SSRF on webhooks | Resolve DNS in-process, refuse if ANY returned address is private, in whichever way it is written, and also where it stands inside an IPv6 one by the well-known translator's prefix or 6to4 (a network's own prefix, or ISATAP's, cannot be told from the address), connect to the checked address through a pinned agent with Host and SNI preserved; redirects not followed ([0048](../decisions/0048-webhook-delivery.md)) |
| A response made to be long | A body has at most 256 kB, a list at most 1000 rows, refused before a rule is worked out, an expression a budget of steps and the answers it reads, and a pass over the form a budget for all of them ([0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md), [0313](../decisions/0313-a-list-holds-at-most-a-thousand-rows.md), [0017](../decisions/0017-expression-facade.md)) |
| ReDoS from a form author | A pattern is compiled when the form is saved, and `recheck` analyses it at publish and refuses one that can be made to backtrack ([0045](../decisions/0045-reject-backtracking-patterns.md)); what is analysed is what the engine runs, anchored and with the `u` flag, from the one definition in `@formancy/spec` ([0226](../decisions/0226-a-pattern-is-analysed-as-it-runs.md)). The pattern a rule hands `matches()` is written in the rule, or it does not compile, and is analysed with them ([0312](../decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md)). A version an older release published is analysed again only when it is republished |

## 8.11 Logging

**The server keeps a log, and a line is built from a list of fields**
([0168](../decisions/0168-the-log-is-built-from-a-list-of-fields.md)). Its process writes a JSON
line to standard output for every request — method, the route as the route table writes it,
status, milliseconds and Fastify's request id — at `error` when the status is a 5xx, and one for
every error that answered a request, naming what was thrown by its class and code. Every audit
row a request writes carries the same id: the route passes `request.id` to the use-cases
that write their row inside their own transaction — a publish, a change of examples, a change
of access, a submission — as `audit-trail.ts` does for the rest. A route or a background worker adds a line
by naming an event from `LOG_EVENTS` in `server/server-log.ts`; `startBackgroundWork` hands the
outbox, the collector and the sweeper the app's log (0268). The database's notices and the rate
limits' counter come before the app, so `openDatabase` is given the settings `createApp` is and
makes a log of its own from them, by the same rule, to the same place (0170).

"Every request" includes three kinds Fastify's own request line misses, because it is written
when an answer has been sent: a request refused before routing for a URL it cannot decode or a
parameter too long for the router, answered through `frameworkErrors` so it gets the refusal's
line and its own; one that arrives while the server closes, refused with a `503` before routing,
whose line has only its id and status; and one whose client left before the answer was sent,
written as `request.abandoned` when its response closes without having finished, with no status.

What keeps a body, a query string, a header, an answer or a credential out is that a line is
assembled from `LOG_FIELDS` and nothing else, each field kept only when its value is of that
field's kind, and that the words of a call — a message, an error's message or stack, Fastify's
own sentences — are never written. There is no filter over text to get wrong, and no field for
any of those to go in. Fastify's own lines about a request go through the same rule because the
server hands Fastify a `LogController` that writes them.

| Who writes | Through |
|---|---|
| Every request, and every error that answered one | `RequestLines`, Fastify's `logController`, and its `frameworkErrors` for what Fastify refuses before routing |
| A route, about something beside its answer | `request.log`, with a listed event |
| The three background workers | the app's log, from `main.ts`; to standard error by the rule when started without one |
| The database's notices | `databaseNotices`, by SQLSTATE |
| The rate limits' counter, when it stops answering, answers again or fails a sweep | the log `main.ts` makes before the app, by the same rule; nowhere when given none, as `createApp` |
| The libraries | nothing at all ([0115](../decisions/0115-a-library-writes-nothing-to-its-hosts-console.md)) |

`FORMANCY_LOG_LEVEL` is read once, by `server/log-settings.ts`, and refused at startup when it is
not one of pino's level names or `off`. Only `main.ts` passes `createApp` a log; an app built
without one keeps none.

What a failed request answers is held to the same rule from the other side: a 5xx keeps the
shape of Fastify's reply and says only its status, with a `code` only for an error that named
its own status, so nothing a database, a disk or a library said reaches the client
([0172](../decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)). It is done in
`server/error-replies.ts` by two hooks rather than an error handler, because Fastify writes its
line about an error only from its own default handler: `onError` remembers what was thrown, and
`onSend` replaces an error's 5xx body once the status is final. A 4xx from an error that names its
own status, and a 5xx a route answers itself, are left as they were; a fault answered under a 4xx
the reply already had says only that status. Neither hook reads the log, so an app given none
withholds the same words.

`onSend` also drops from an error's reply every header Node's own `validateHeaderName` and
`validateHeaderValue` refuse. Node checks a header when the reply is written, after the route, and
Fastify answers that error with the headers the reply already had, so the error's reply failed on
the same header and went out through Fastify's last resort, which runs no hook — with Node's code
and sentence in it ([0175](../decisions/0175-a-name-goes-into-a-header-encoded.md)). That a
header is not built that way in the first place is the other half: **a response header made
from data is made in `server/header-values.ts`**, where `attachment(name)` puts a name somebody
else chose into `content-disposition` as RFC 6266 and RFC 8187 have it — a quoted ASCII
`filename`, and the exact name percent-encoded in `filename*` when ASCII lost anything. A file's
name and a form's path are the two headers built from data, and `header-values.test.ts` reads the
server's sources through the TypeScript compiler for any argument to a call that writes a header
that is neither a literal type nor made there.

A refusal is not a failure either, and a character PostgreSQL cannot hold — the NUL, U+0000, in
`text` or `jsonb` — was one anybody could turn into a `500` and two lines at `error`. So it is
decided at the two places every route shares
([0173](../decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)): the
PostgreSQL storage finds no row for a lookup by a value with one, so a route answers it as it
answers any name nothing has, in its own order; and `server/nul-characters.ts`, a `preValidation`
hook on the root instance, refuses a body with one in any string or member's name with a `400`
naming where it sits, after the body is parsed and before any route's own `preHandler`, as a body
that does not parse is refused. A file's bytes are not looked at.

The audit log is the other record, and the two do different jobs: the audit log says who did
what to whose data, in the transaction that did it, and is read by people with the right to;
the request log says what the server answered, and how long it took, to whoever reads the
process's output. That is why the request log is the one that can hold no subject.

## 8.12 A temporal answer's shape

CEL has no date type, so a rule and a bound compare a `date`, `time` or `datetime` answer as text,
and text orders as time does only between strings of one fixed width
([0067](../decisions/0067-a-temporal-answer-is-one-fixed-width-string.md)). So a shape is a
property of a field, not only of its type: a `time` or `datetime` may declare a `precision`, 0 to
9 digits after the seconds, and every answer to that field has that one width
([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

- **One function gives the shape**, `temporalShape(type, precision)` in `@formancy/spec`, and
  `temporalExample` an answer in it. The engine, the bound check, the publish check and the
  sentences about a field with a precision read them; `TEMPORAL_SHAPES` is the no-precision case.
  Where a shape is written by hand — the schema's bound patterns, the examples in their
  descriptions — a test holds it to the function. The parts `reprecision.ts` in builder-core cuts
  a value into, to write it at another precision, are held to it as they run: what they give is
  tested against the function's pattern before it is written, and a value that fails it refuses
  the change.
- **A bound may be any width before its field is known, and only its field's after.** The schema's
  patterns admit every width of the type (`temporalAnyShape`), because a bound cannot see its
  field's precision; `validateSchema` holds it to the field's, and on a field with a precision to a
  day that exists.
- **An answer is its field's width**, checked by the engine on both sides of the replay; on a field
  with a precision, on a day the calendar has too. A field without one is version 5's, unchanged.
- **A comparison across widths is refused where it can be seen**: at publish, for a field with a
  precision. One through a list rule's own variable cannot be (§11.2).

## 8.13 A number's look

A number is stored as a number, and how it is shown is the field's to say and nobody's to store
([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)). A
`number` field may say `grouping` and `decimals` (spec 7), and every place a number answer or bound
is written out for a person shows it by one function, `formatNumberForDisplay` in `@formancy/spec` —
both boxes, the review, a submission read back, the error words and the admin's summary of a number
question's range and mean; a rating's steps and a slider's read-out, the scale a widget draws, are
not among them:

- **Its digits are the double's shortest text**, `String`'s, its exponent written out, and a
  rounding is done on that text, half away from zero — never on the double, whose 1.005 is below
  1.005, so `toFixed` gives `1.00`.
- **A person's answer is shown with every digit**, padded to the field's places and never cut, and
  **only a value a computed rule writes is rounded** to them, where it is shown; the engine keeps,
  sends and computes with every digit, so the server's replay judges what the browser sent.
- **One set of separators per form**, carried on the form's words as `FormText.separators`: the
  host's — `numberSeparators` on `FormancyProvider`, `provideFormancyNumberSeparators` in Angular —
  or those of the locale the form is read in. A field's box, its errors, the review and a
  submission read back all read them, so none writes a number another way, and the renderers read
  an entry by one function, `parseNumberEntry`: strictly, so that a group separator stands only in
  a field that groups and only before a group of three, never after a leading zero, and text that
  is no number is handed over as typed rather than guessed at. Outside a form — the admin's
  read-back and summary — the document's default language's separators.
- **Taking focus rewrites the text, and the selection is carried over**, by the digits on either
  side of each end (`plainSelection`), from where the browser put it: a keyboard's select-all as
  focus arrives, a press's caret once the press ends. The renderers put it back after the
  rewrite is drawn, React in a layout effect, Angular after render.
- **A number in a sentence is grouped**, as `Intl` grouped one, unless its field says otherwise; a
  field that says either property is said in its own look, so its box and its line in the review
  agree. The rule is `numberDisplayInWords`, in the spec, which the words and the summary both read
  rather than the summary importing the words' function and splitting their code into a chunk.

## 8.14 Two requests writing one row

Two requests at once are decided by the database, not by whichever check ran first: where a write
could be made twice, it is **one conditional statement whose row count is the answer** — an
`UPDATE … WHERE` the state it expects, or an `INSERT … ON CONFLICT` on the key it must be alone in.
A file's lease, a response's id, a challenge's solution, a publish's base and a rate limit's count
are each one.

That holds because of what PostgreSQL does at `READ COMMITTED` when the second request's statement
meets the first's uncommitted row: it waits, and once the first commits it **tests its condition
again against the row as committed** — the lease is held, the key is taken, the count is one more —
and the row count says so. At `REPEATABLE READ` and `SERIALIZABLE` it refuses the waiting statement
with `40001` instead, and the default level is the deployment's to set. So **every connection the
server writes on asks for `READ COMMITTED` as it starts**, with the startup parameter
`default_transaction_isolation` — `SESSIONS_AT_READ_COMMITTED` in `packages/server/src/isolation.ts`,
which holds the argument ([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)
for the publish, [0267](../decisions/0267-the-servers-connections-start-at-read-committed.md) for the
rest):

- **On the connection, so on everything sent over it.** PostgreSQL ranks a parameter sent at connect
  above the server's, the database's and the role's default, and applies it to each connection as it
  opens, so a default changed after start does not reach the pool either — measured, in
  `isolation.integration.test.ts`. A single write, a transaction and a read are each at the level,
  with no round trip more, and no write names it.
- **The storage refuses a pool that does not ask for it**, or asks for another, as the pool is handed
  in: `createPostgresStorage` is exported over a pool a host makes. The server's start,
  `openDatabase`, refuses before anything connects an address giving the level, or the rate limits'
  counter's `statement_timeout`, another value than the one it asks for
  ([0330](../decisions/0330-an-address-that-names-another-isolation-or-timeout-is-refused-on-postgres-js-4-4.md)).
- **The server checks at start**, before it makes the schema, that a connection did start at
  `read committed`, and refuses to start otherwise: something can set the level after the request,
  for each connection — a connection pooler that drops a startup parameter it does not know, a login
  trigger. One connection of the storage's, once — 0267 lists what that cannot see.

**One race the level does not decide**, and the rule does not claim: **two accounts made for one
email at once.** The second waits on the first's uncommitted row and is then refused `23505`, at
every level — raced, and the same before 0267 as after.

Two more were listed here until
[0270](../decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md), and are now
decided as every other write is, each a single conditional statement whose row count is the answer:

- **Two different responses naming one file.** The loser's claim waits on the other's, matches no row
  once it commits, and is refused `422` with `unknown_file` and nothing written. It threw to roll its
  submission back, a `500`.
- **The collector and a submission's claim.** A pass takes the files it will collect, `collecting`,
  in one `UPDATE` before it removes any bytes, and a claim takes only a file that is `stored`. The
  take skips a row a claim holds rather than waiting for it, `FOR UPDATE SKIP LOCKED`, so a claim
  that comes second waits for the take and matches nothing, and the two never wait for each other:
  a take that waited could deadlock with a claim of two files, which PostgreSQL would end as a
  `500` (§6.6). The pass read the unclaimed files
  and deleted them by id later, removing their bytes in between: a read, and a write on the strength
  of it, the shape the first paragraph's statements are written to avoid, and a submission claiming
  one in that window lost it (B10 in the safety analysis).

Since [0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md) a **draft's
save** meets the take the same way, and the sweep meets a claim as the take does:

- **A save and a pass.** The save stamps each file it takes hold of anew, or lets go of, on the
  file's own row, `last_held_at`, in its transaction, and only a `stored` one; a file it held
  already it locks `FOR KEY SHARE` and does not write: its hold keeps the file from a take only
  while the hold's row is there, which the draft's response deletes without waiting for the save, so
  the lock keeps it until the save commits — a take's `FOR UPDATE SKIP LOCKED` skips it, and a
  claim, whose write changes `submission_id`, which a unique index reads, waits for it. The take
  leaves a file a draft holds and one stamped within the day. A take that waits to lock a file a
  save has just committed tests the file's row again and finds it held a moment ago — a hold in
  `draft_files` alone it would read only as its statement began, which is why the stamp is on the
  row. A save that meets a take waits, finds the file `collecting`, and holds nothing; the take
  skips a save's row.
- **The sweep and a claim.** The draft sweeper deletes expired drafts and stamps the files they
  held, `SKIP LOCKED` on both, so it never waits for a save or for a claim of a file; a claim that
  comes second waits for the stamp and claims the file. It does wait, briefly, for a response sent
  from the expiring draft to commit its release of that draft's holds, since both delete the same
  rows; that response by then waits on nothing the sweep holds.
- **Two saves of one draft** meet on the draft's row, and the later's draft and holds stand.

`racing-writes.integration.test.ts` races every write whose answer depends on the level, at all
three levels, with the other request's transaction open and the write under test reported blocked by
it before it commits, using the harness in `packages/server/src/testing/in-flight.ts` that the
publish's suite shares — the deployment's level set on a role, the write made on the server's pool
connected as it; the email's race too, and the collector's pass against a claim, each way round.
`drafts-hold-files.integration.test.ts` races a draft's save against a pass and its expiry against a
claim, each way round, with the same harness at the same three levels. A new `UPDATE`,
`DELETE` or upsert is at the level because its connection is — and is raced only once somebody adds
its case there.

The **schema's start** is the one write here two replicas make by statements rather than rows, and
statements written to be run again are not thereby safe at once: two starts both made a missing
table and one was refused. Every start takes one advisory lock of its session for the whole schema
and the others wait ([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md));
`concurrent-starts.integration.test.ts` starts two at once on a new database, on one already made
and on one in `0.15.0`'s shape. A statement added to the schema is behind the lock by being in
`bootstrapSchema`.

Each of a start's statements still commits alone, while other replicas serve requests, so **what
holds between two of them is what every other connection meets**. A guard the schema makes is
therefore never dropped by one statement and made by the next: through `0.15.0` every start dropped
the trigger that keeps a published version from changing, and from `0.2.0` the audit log's
append-only trigger, and made each again by the next statement, and a write between the two was not
refused. Both are now replaced in place, `CREATE OR REPLACE TRIGGER`. The check on `files.state`
that 0270 widens is the one guard a start still drops, once, on a database from before it: the old
check is dropped and the wider one added inside one `DO` block, one statement and so one
transaction, which no other connection sees half-done — read from the code and PostgreSQL's
documentation, not tested. `guards-through-starts.integration.test.ts` puts a probe at the start
and the end of every statement that changes the schema; it tries the writes the two triggers
refuse, and asks about nothing else.

**A guard written into a `CREATE TABLE` reaches only a new database.** On a database from before,
`CREATE TABLE IF NOT EXISTS` does nothing, and a column it would have made comes from `ADD COLUMN IF
NOT EXISTS`, which skips everything on a column that exists, a check included. So a check given in
the `CREATE` needs its own step for the databases that have the table already: 0270's on
`files.state` has one; `forms.access_submit`'s had none, and a database first made by `0.1.0` kept
any access written to it through `0.15.0`. Every start now adds that check where it is missing, in
one statement that validates it, so that a start the check refuses leaves nothing half-made for the
release before to meet
([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)), and
`form-access-check.integration.test.ts` takes `forms` to the shapes earlier releases left and
compares its check with a new database's. Nothing compares the rest of an upgraded database's
catalogue with a new one's; that no other `CREATE` gained a constraint on a table an earlier release
made is read from each tag's code.
